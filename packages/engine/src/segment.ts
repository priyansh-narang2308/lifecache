import { accuracyOf, distanceM } from "./geo";
import type { Episode, KnownPlace, Millis, Observation } from "./types";

/**
 * Stay/move segmentation as a hidden Markov model over places.
 *
 * Hidden state per location fix: one of the known places, or AWAY (moving or
 * somewhere unnamed). Each fix is a noisy reading of the true state:
 *   emission(place) = 2-D Gaussian on the distance to the place centre, with
 *                     variance = fix accuracy² + place radius²
 *   emission(AWAY)  = the density of a reading 3σ from the nearest place,
 *                     so AWAY wins once a fix is clearly outside every place
 * Transitions favour staying put, decaying with the time between fixes, but
 * never below "could be anywhere" (after days of silence, the same place is as
 * likely as any other, not ruled out):
 *   P(stay) = max(exp(−Δt / τ), 1/S)
 * Viterbi gives the most likely state sequence; forward–backward gives the
 * posterior probability of each fix's state, used as place confidence.
 *
 * Compared with a fixed distance threshold, this copes with noisy indoor
 * readings between rooms ~100 m apart and with gaps in the log.
 */

const AWAY = -1;
const TAU_MS = 60 * 60_000;
const MIN_STAY_MS = 4 * 60_000;
const MIN_STAY_FIXES = 3;
/** Gaps longer than this inside one stay are recorded as bridged gaps. */
export const GAP_MS = 15 * 60_000;
/** A stay at a named place is never bridged across a gap this long (days apart are separate visits). */
const MAX_BRIDGE_MS = 12 * 60 * 60_000;
/** Readings away from every named place more than this far apart are separate stretches. */
const AWAY_SPLIT_MS = 60 * 60_000;
/** Readings away from named places that stay within this distance of their middle are a stay somewhere unnamed. */
const STILL_M = 150;
const MIN_UNNAMED_STAY_MS = 10 * 60_000;
/** Readings that stray this briefly between two stays at the same spot don't end the stay. */
const MAX_WOBBLE_MS = 5 * 60_000;
/**
 * The longest silence an arrival or departure time is estimated across: between
 * named places, the same as a stay may be bridged; next to somewhere unnamed, an hour.
 */
export function boundaryWindowMs(a: Episode, b: Episode): number {
  return a.placeId !== undefined && b.placeId !== undefined ? MAX_BRIDGE_MS : AWAY_SPLIT_MS;
}

export interface SegmentResult {
  episodes: Episode[];
  /** Decoded place per fix id (undefined = AWAY). */
  fixPlace: Map<string, string | undefined>;
  /** Posterior probability of the decoded state per fix id. */
  fixConfidence: Map<string, number>;
}

function logEmission(fix: Observation, place: KnownPlace): number {
  const sigma2 = accuracyOf(fix.geo!) ** 2 + place.radiusM ** 2;
  const d = distanceM(fix.geo!, place);
  return -(d * d) / (2 * sigma2) - Math.log(2 * Math.PI * sigma2);
}

function logEmissionAway(fix: Observation, places: KnownPlace[]): number {
  if (!places.length) return 0; // nothing named yet: every reading is "somewhere"
  let best = -Infinity;
  for (const place of places) {
    const sigma2 = accuracyOf(fix.geo!) ** 2 + place.radiusM ** 2;
    best = Math.max(best, -4.5 - Math.log(2 * Math.PI * sigma2)); // density at 3σ
  }
  return best;
}

const logSumExp = (xs: number[]) => {
  const m = Math.max(...xs);
  return m === -Infinity ? m : m + Math.log(xs.reduce((s, x) => s + Math.exp(x - m), 0));
};

export function segment(fixes: Observation[], places: KnownPlace[]): SegmentResult {
  const obs = [...fixes].filter((f) => f.geo).sort((a, b) => a.time.at - b.time.at);
  const states = [...places.map((_, i) => i), AWAY];
  const S = states.length;
  const n = obs.length;
  const fixPlace = new Map<string, string | undefined>();
  const fixConfidence = new Map<string, number>();
  if (n === 0) return { episodes: [], fixPlace, fixConfidence };

  const emit = obs.map((fix) => states.map((s) => (s === AWAY ? logEmissionAway(fix, places) : logEmission(fix, places[s]!))));
  const logTrans = (i: number, from: number, to: number) => {
    const dt = obs[i]!.time.at - obs[i - 1]!.time.at;
    const stay = Math.min(Math.max(Math.exp(-dt / TAU_MS), 1 / S), 0.999);
    return from === to ? Math.log(stay) : Math.log((1 - stay) / (S - 1));
  };
  const logPrior = Math.log(1 / S);

  // Viterbi
  const score: number[][] = [states.map((_, s) => logPrior + emit[0]![s]!)];
  const back: number[][] = [states.map(() => -1)];
  for (let i = 1; i < n; i++) {
    const row: number[] = [];
    const ptr: number[] = [];
    for (let to = 0; to < S; to++) {
      let best = -Infinity;
      let arg = 0;
      for (let from = 0; from < S; from++) {
        const v = score[i - 1]![from]! + logTrans(i, from, to);
        if (v > best) {
          best = v;
          arg = from;
        }
      }
      row.push(best + emit[i]![to]!);
      ptr.push(arg);
    }
    score.push(row);
    back.push(ptr);
  }
  const path = new Array<number>(n);
  let last = 0;
  for (let s = 1; s < S; s++) if (score[n - 1]![s]! > score[n - 1]![last]!) last = s;
  path[n - 1] = last;
  for (let i = n - 1; i > 0; i--) path[i - 1] = back[i]![path[i]!]!;

  // Forward–backward for posteriors
  const fwd: number[][] = [states.map((_, s) => logPrior + emit[0]![s]!)];
  for (let i = 1; i < n; i++) {
    fwd.push(states.map((_, to) => logSumExp(states.map((_, from) => fwd[i - 1]![from]! + logTrans(i, from, to))) + emit[i]![to]!));
  }
  const bwd: number[][] = new Array(n);
  bwd[n - 1] = states.map(() => 0);
  for (let i = n - 2; i >= 0; i--) {
    bwd[i] = states.map((_, from) => logSumExp(states.map((_, to) => logTrans(i + 1, from, to) + emit[i + 1]![to]! + bwd[i + 1]![to]!)));
  }

  obs.forEach((fix, i) => {
    const state = states[path[i]!]!;
    const z = logSumExp(states.map((_, s) => fwd[i]![s]! + bwd[i]![s]!));
    fixPlace.set(fix.id, state === AWAY ? undefined : places[state]!.id);
    fixConfidence.set(fix.id, Math.exp(fwd[i]![path[i]!]! + bwd[i]![path[i]!]! - z));
  });

  return { episodes: toEpisodes(obs, fixPlace, fixConfidence), fixPlace, fixConfidence };
}

interface Run {
  placeId: string | undefined;
  fixes: Observation[];
  /** Set when a too-short stay was turned into part of a move. */
  waypoint?: string;
  waypoints?: string[];
  /** Readings away from named places that didn't move: a stay somewhere unnamed. */
  still?: boolean;
}

const timeOf = (f: Observation) => f.time.at;
const firstAt = (r: Run) => timeOf(r.fixes[0]!);
const lastAt = (r: Run) => timeOf(r.fixes[r.fixes.length - 1]!);

/** The longest gap a run may span, and may be stretched across to meet its neighbours. */
const bridgeLimit = (r: Run) => (r.placeId === undefined ? AWAY_SPLIT_MS : MAX_BRIDGE_MS);

/** Split a run wherever nothing was recorded for longer than it can be bridged. */
function splitAtGaps(run: Run): Run[] {
  const parts: Run[] = [{ ...run, fixes: [run.fixes[0]!] }];
  for (let i = 1; i < run.fixes.length; i++) {
    const fix = run.fixes[i]!;
    if (timeOf(fix) - timeOf(run.fixes[i - 1]!) > bridgeLimit(run)) parts.push({ ...run, fixes: [fix] });
    else parts[parts.length - 1]!.fixes.push(fix);
  }
  return parts;
}

/**
 * Split readings away from named places into stays and travel (stay points, Li et
 * al. 2008): a run of readings that keeps within STILL_M of its first one for at
 * least MIN_UNNAMED_STAY_MS, with MIN_STAY_FIXES readings, is a stay.
 */
function stayPoints(run: Run): Run[] {
  const fixes = run.fixes;
  const out: Run[] = [];
  let travel: Observation[] = [];
  const flush = () => {
    if (travel.length) out.push({ ...run, fixes: travel });
    travel = [];
  };
  for (let i = 0; i < fixes.length; ) {
    let j = i + 1;
    while (j < fixes.length && distanceM(fixes[i]!.geo!, fixes[j]!.geo!) <= STILL_M) j++;
    if (timeOf(fixes[j - 1]!) - timeOf(fixes[i]!) >= MIN_UNNAMED_STAY_MS && j - i >= MIN_STAY_FIXES) {
      flush();
      out.push({ ...run, fixes: fixes.slice(i, j), still: true, waypoints: [] });
      i = j;
    } else {
      travel.push(fixes[i++]!);
    }
  }
  flush();
  // Two stays at the same spot with only a brief wobble between them are one stay.
  for (let k = out.length - 3; k >= 0; k--) {
    const [a, wobble, b] = [out[k]!, out[k + 1]!, out[k + 2]!];
    if (!a.still || wobble.still || !b.still) continue;
    const brief = lastAt(wobble) - firstAt(wobble) <= MAX_WOBBLE_MS;
    if (brief && distanceM(middle(a.fixes), middle(b.fixes)) <= STILL_M) {
      out.splice(k, 3, { ...a, fixes: [...a.fixes, ...wobble.fixes, ...b.fixes] });
    }
  }
  return out;
}

/** Median point of some readings: robust to the odd stray reading. */
function middle(fixes: Observation[]): { lat: number; lng: number } {
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
  };
  return { lat: median(fixes.map((f) => f.geo!.lat)), lng: median(fixes.map((f) => f.geo!.lng)) };
}

/** Turn the decoded per-fix states into stay and move episodes with estimated boundaries. */
function toEpisodes(
  obs: Observation[],
  fixPlace: Map<string, string | undefined>,
  fixConfidence: Map<string, number>,
): Episode[] {
  // 1. Runs of identical decoded state.
  const runs: Run[] = [];
  for (const fix of obs) {
    const placeId = fixPlace.get(fix.id);
    const current = runs[runs.length - 1];
    if (current && current.placeId === placeId) current.fixes.push(fix);
    else runs.push({ placeId, fixes: [fix] });
  }

  // 2. Very short stays (passing through a place) become AWAY, so they join the surrounding move.
  for (const run of runs) {
    if (run.placeId === undefined) continue;
    const duration = lastAt(run) - firstAt(run);
    const isFirstOrLast = run === runs[0] || run === runs[runs.length - 1];
    if (!isFirstOrLast && duration < MIN_STAY_MS && run.fixes.length < MIN_STAY_FIXES) {
      run.waypoint = run.placeId;
      run.placeId = undefined;
    }
  }
  const joined: Run[] = [];
  for (const run of runs) {
    const prev = joined[joined.length - 1];
    if (prev && prev.placeId === run.placeId) {
      prev.fixes.push(...run.fixes);
      if (run.waypoint) prev.waypoints!.push(run.waypoint);
    } else {
      joined.push({ ...run, fixes: [...run.fixes], waypoints: run.waypoint ? [run.waypoint] : [] });
    }
  }

  // 3. Long silences split runs: a week between two photos at home is two visits, not one stay.
  // 3b. Inside a stretch away from named places, find where you stopped: readings
  //     that stay together for a while are a stay somewhere unnamed, the rest is travel.
  const merged = joined.flatMap(splitAtGaps).flatMap((run) => (run.placeId === undefined ? stayPoints(run) : [run]));

  // 4. Away from every named place but not moving: a stay somewhere unnamed. Short still
  //    stretches between two places are pauses on the way, unless nothing was recorded around them.
  merged.forEach((run, k) => {
    if (run.placeId !== undefined || run.still) return;
    const centre = middle(run.fixes);
    if (run.fixes.some((f) => distanceM(f.geo!, centre) > STILL_M)) return;
    const isolated =
      (k === 0 || firstAt(run) - lastAt(merged[k - 1]!) > AWAY_SPLIT_MS) &&
      (k === merged.length - 1 || firstAt(merged[k + 1]!) - lastAt(run) > AWAY_SPLIT_MS);
    const settled = lastAt(run) - firstAt(run) >= MIN_UNNAMED_STAY_MS && run.fixes.length >= MIN_STAY_FIXES;
    run.still = isolated || settled;
  });

  // 5. Boundaries: halfway between the last fix of one run and the first fix of the next,
  //    unless the silence between them is too long to say anything about.
  const touches = (a: Run | undefined, b: Run | undefined) =>
    Boolean(a && b) && firstAt(b!) - lastAt(a!) <= Math.min(bridgeLimit(a!), bridgeLimit(b!));
  // A journey still went from and to its neighbours across a silence (phone off on the way),
  // but not across days.
  const sameOuting = (a: Run | undefined, b: Run | undefined) => Boolean(a && b) && firstAt(b!) - lastAt(a!) <= MAX_BRIDGE_MS;
  const episodes: Episode[] = [];
  merged.forEach((run, k) => {
    const prev = merged[k - 1];
    const next = merged[k + 1];
    const start: Millis = touches(prev, run) ? Math.round((lastAt(prev!) + firstAt(run)) / 2) : firstAt(run);
    const end: Millis = touches(run, next) ? Math.round((lastAt(run) + firstAt(next!)) / 2) : lastAt(run);

    // A gap means the location log went quiet. When photos are the only positions there is
    // no log to go quiet, so nothing is bridged.
    const bridgedGaps: Episode["bridgedGaps"] = [];
    const logged = run.fixes.some((f) => f.source === "location");
    for (let i = 1; logged && i < run.fixes.length; i++) {
      const a = timeOf(run.fixes[i - 1]!);
      const b = timeOf(run.fixes[i]!);
      if (b - a > GAP_MS) bridgedGaps.push({ start: a, end: b });
    }
    const confidence = run.fixes.reduce((s, f) => s + (fixConfidence.get(f.id) ?? 0), 0) / run.fixes.length;

    const isStay = run.placeId !== undefined || run.still === true;
    const waypoints = run.waypoints ?? [];
    episodes.push({
      id: `ep-${String(k + 1).padStart(2, "0")}`,
      kind: isStay ? "stay" : "move",
      start,
      end,
      placeId: run.placeId,
      // Somewhere unnamed is certain only about not being a named place; cap how sure it sounds.
      placeConfidence: run.still ? Math.min(confidence, 0.9) : confidence,
      fixIds: run.fixes.map((f) => f.id),
      bridgedGaps,
      fromPlaceId: isStay || !sameOuting(prev, run) ? undefined : prev!.placeId,
      toPlaceId: isStay ? undefined : (sameOuting(run, next) ? next!.placeId : undefined) ?? waypoints[waypoints.length - 1],
      ...(run.still ? { center: middle(run.fixes) } : {}),
    });
  });
  return episodes;
}
