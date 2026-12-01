import { distanceM, type ExperienceGraph, type KnownPlace } from "@lifecache/engine";
import type { ScoredEvent } from "./baselines";

const MINUTE = 60_000;

export interface TruthEvent {
  id: string;
  title: string;
  kind: string;
  placeId: string;
  start: number;
  end: number;
  instant?: boolean;
}

export interface Truth {
  events: TruthEvent[];
  anomalies: { kind: string; window?: { start: number; end: number } }[];
  evidenceLinks: { evidenceId: string; source: string; ref: string; truthEventId: string | null }[];
  places: KnownPlace[];
}

export interface SystemScore {
  eventPrecision: number;
  eventRecall: number;
  eventF1: number;
  medianBoundaryErrorMin: number;
  placeAccuracy: number;
  attributionAccuracy: number;
  /** Arrival/departure moments within 10 minutes of the truth. */
  instantHitRate: number;
}

export interface EngineExtras {
  contradictionRecall: number;
  contradictionPrecision: number;
  gapBridged: boolean | null;
  /** Phone-off period: no confident (≥ 0.85) claim during it turns out wrong. Null when not injected. */
  honestWhenPhoneOff: boolean | null;
  brier: number;
  brierConstant: number;
  claimAccuracy: number;
  claimsScored: number;
}

const iou = (a: { start: number; end: number }, b: { start: number; end: number }) => {
  const inter = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const union = Math.max(a.end, b.end) - Math.min(a.start, b.start);
  return union > 0 ? inter / union : 0;
};

const median = (xs: number[]) => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/** Greedy one-to-one matching of predicted to truth interval events at IoU ≥ 0.5. */
export function matchEvents(predicted: ScoredEvent[], truth: TruthEvent[]): Map<number, string> {
  const pairs: { p: number; t: string; score: number }[] = [];
  predicted.forEach((p, pi) => truth.forEach((t) => pairs.push({ p: pi, t: t.id, score: iou(p, t) })));
  pairs.sort((a, b) => b.score - a.score);
  const used = new Set<string>();
  const match = new Map<number, string>();
  for (const { p, t, score } of pairs) {
    if (score < 0.5) break;
    if (match.has(p) || used.has(t)) continue;
    match.set(p, t);
    used.add(t);
  }
  return match;
}

export function scoreSystem(
  predicted: ScoredEvent[],
  truth: Truth,
  instants: { kind: "arrival" | "departure"; at: number; placeId?: string }[],
): SystemScore {
  const intervals = truth.events.filter((e) => !e.instant);
  const byId = new Map(truth.events.map((e) => [e.id, e]));
  const match = matchEvents(predicted, intervals);

  const tp = match.size;
  const precision = predicted.length ? tp / predicted.length : 0;
  const recall = intervals.length ? tp / intervals.length : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

  const boundaryErrors: number[] = [];
  let placeCorrect = 0;
  for (const [pi, tid] of match) {
    const p = predicted[pi]!;
    const t = byId.get(tid)!;
    boundaryErrors.push(Math.abs(p.start - t.start) / MINUTE, Math.abs(p.end - t.end) / MINUTE);
    if (t.kind === "commute" ? p.kind === "commute" : p.placeId === t.placeId) placeCorrect++;
  }

  // Attribution: does each observation end up in the event that truly produced it?
  const predictedTruth = new Map<string, string | undefined>();
  predicted.forEach((p, pi) => p.observationIds.forEach((id) => predictedTruth.set(id, match.get(pi))));
  const scorable = truth.evidenceLinks.filter(
    (l) => l.truthEventId && l.source !== "calendar" && !byId.get(l.truthEventId)?.instant,
  );
  const attributed = scorable.filter((l) => predictedTruth.get(l.ref) === l.truthEventId).length;

  // Instants: arrivals and departures, matched within 300 m and scored within 10 minutes.
  const place = (id?: string) => truth.places.find((p) => p.id === id);
  const truthInstants = truth.events.filter((e) => e.instant);
  let hits = 0;
  for (const ti of truthInstants) {
    const kind = ti.kind === "departure" ? "departure" : "arrival";
    const tp = place(ti.placeId);
    const near = instants.filter((x) => {
      const xp = place(x.placeId);
      return x.kind === kind && tp && xp && distanceM(tp, xp) <= 300;
    });
    const best = Math.min(...near.map((x) => Math.abs(x.at - ti.start)));
    if (best <= 10 * MINUTE) hits++;
  }

  return {
    eventPrecision: precision,
    eventRecall: recall,
    eventF1: f1,
    medianBoundaryErrorMin: median(boundaryErrors),
    placeAccuracy: tp ? placeCorrect / tp : 0,
    attributionAccuracy: scorable.length ? attributed / scorable.length : 0,
    instantHitRate: truthInstants.length ? hits / truthInstants.length : NaN,
  };
}

const EXPECTED_TYPE: Record<string, string | undefined> = {
  calendar_wrong_room: "spatial",
  schedule_delay: "temporal",
  indoor_gps_drift: "physical",
  forwarded_photo_time: "provenance",
  calendar_unattended: "existence",
  class_cancelled: "existence",
};

export function scoreEngineExtras(graph: ExperienceGraph, truth: Truth): EngineExtras {
  const expected = truth.anomalies.map((a) => EXPECTED_TYPE[a.kind]).filter((t): t is string => Boolean(t));
  const found: string[] = graph.contradictions.map((c) => c.type);
  const recalled = expected.filter((t) => found.includes(t)).length;
  const correct = found.filter((t) => expected.includes(t)).length;

  // A location gap is handled if one event covers the whole gap at the place the person really was.
  const gap = truth.anomalies.find((a) => a.kind === "location_gap")?.window;
  let gapBridged: boolean | null = null;
  if (gap) {
    const mid = (gap.start + gap.end) / 2;
    const truePlace = truth.events.find((e) => !e.instant && mid >= e.start && mid < e.end)?.placeId;
    gapBridged = graph.events.some(
      (e) => e.placeId === truePlace && e.start <= gap.start + 5 * MINUTE && e.end >= gap.end - 5 * MINUTE,
    );
  }

  const dead = truth.anomalies.find((a) => a.kind === "phone_dead")?.window;
  const honestWhenPhoneOff = dead
    ? labelledClaims(graph, truth)
        .filter((c) => c.at >= dead.start && c.at < dead.end)
        .every((c) => c.y === 1 || c.p < 0.85)
    : null;

  const scored = labelledClaims(graph, truth);
  const mean = scored.reduce((s, x) => s + x.y, 0) / Math.max(1, scored.length);
  return {
    contradictionRecall: expected.length ? recalled / expected.length : 1,
    contradictionPrecision: found.length ? correct / found.length : 1,
    gapBridged,
    honestWhenPhoneOff,
    brier: scored.reduce((s, x) => s + (x.p - x.y) ** 2, 0) / Math.max(1, scored.length),
    brierConstant: scored.reduce((s, x) => s + (mean - x.y) ** 2, 0) / Math.max(1, scored.length),
    claimAccuracy: mean,
    claimsScored: scored.length,
  };
}

/**
 * Place, arrival and departure claims, each labelled right (1) or wrong (0)
 * against the truth. Used for calibration fitting and for the Brier score.
 */
export function labelledClaims(graph: ExperienceGraph, truth: Truth): { rule: string; p: number; y: number; at: number }[] {
  const eventPlace = new Map(graph.events.map((e) => [e.id, e.placeId]));
  const intervals = truth.events.filter((e) => !e.instant);
  const out: { rule: string; p: number; y: number; at: number }[] = [];
  for (const c of graph.claims) {
    const placeId = eventPlace.get(c.eventId);
    if (!placeId) continue;
    if (c.type === "presence") {
      const mid = (c.at + (c.end ?? c.at)) / 2;
      const t = intervals.find((e) => mid >= e.start && mid < e.end);
      out.push({ rule: c.rule, p: c.confidence, y: t?.placeId === placeId ? 1 : 0, at: mid });
    } else if (c.type === "arrival" || c.type === "departure") {
      const ok = intervals.some(
        (e) => e.placeId === placeId && Math.abs((c.type === "arrival" ? e.start : e.end) - c.at) <= 10 * MINUTE,
      );
      out.push({ rule: c.rule, p: c.confidence, y: ok ? 1 : 0, at: c.at });
    }
  }
  return out;
}
