import { distanceM, resolvePlace, type EngineConfig, type Observation } from "@lifecache/engine";

/** The minimal event shape every system (engine or baseline) is scored on. */
export interface ScoredEvent {
  start: number;
  end: number;
  placeId?: string;
  kind: "stay" | "commute";
  observationIds: string[];
}

function attachByTime(events: ScoredEvent[], observations: Observation[]): void {
  for (const o of observations) {
    if (o.source === "calendar") continue;
    const t = o.time.at;
    const target =
      events.find((e) => t >= e.start && t < e.end) ??
      [...events].sort((a, b) => Math.min(Math.abs(t - a.start), Math.abs(t - a.end)) - Math.min(Math.abs(t - b.start), Math.abs(t - b.end)))[0];
    target?.observationIds.push(o.id);
  }
}

/**
 * Baseline 1 — calendar-trusting timeline: what you get by putting files in
 * time order and trusting the calendar for what happened where. One event per
 * calendar entry at its stated place and time; everything else hangs off the
 * nearest entry.
 */
export function calendarTimeline(observations: Observation[], config: EngineConfig): ScoredEvent[] {
  const events: ScoredEvent[] = observations
    .filter((o) => o.source === "calendar")
    .map((o) => ({
      start: o.time.at,
      end: o.time.end ?? o.time.at + 30 * 60_000,
      placeId: resolvePlace(String(o.meta.location ?? ""), config.places),
      kind: "stay" as const,
      observationIds: [],
    }))
    .sort((a, b) => a.start - b.start);
  attachByTime(events, observations);
  return events;
}

/**
 * Baseline 2 — classic stay-point detection (Li et al., 2008): consecutive
 * fixes within 100 m for at least 5 minutes form a stay, labelled with the
 * nearest known place within 150 m. No noise model, no gap handling, no
 * contradictions.
 */
export function stayPointTimeline(observations: Observation[], config: EngineConfig, distM = 100, minMs = 5 * 60_000): ScoredEvent[] {
  const fixes = observations.filter((o) => o.source === "location" && o.geo).sort((a, b) => a.time.at - b.time.at);
  const stays: ScoredEvent[] = [];
  let i = 0;
  while (i < fixes.length) {
    let j = i + 1;
    while (j < fixes.length && distanceM(fixes[i]!.geo!, fixes[j]!.geo!) < distM) j++;
    const group = fixes.slice(i, j);
    if (group[group.length - 1]!.time.at - group[0]!.time.at >= minMs) {
      const centre = {
        lat: group.reduce((s, f) => s + f.geo!.lat, 0) / group.length,
        lng: group.reduce((s, f) => s + f.geo!.lng, 0) / group.length,
      };
      const nearest = [...config.places].sort((a, b) => distanceM(centre, a) - distanceM(centre, b))[0];
      stays.push({
        start: group[0]!.time.at,
        end: group[group.length - 1]!.time.at,
        placeId: nearest && distanceM(centre, nearest) <= 150 ? nearest.id : undefined,
        kind: "stay",
        observationIds: [],
      });
      i = j;
    } else {
      i++;
    }
  }
  const events: ScoredEvent[] = [];
  stays.forEach((stay, k) => {
    const prev = stays[k - 1];
    if (prev && stay.start - prev.end > 5 * 60_000) {
      events.push({ start: prev.end, end: stay.start, kind: "commute", observationIds: [] });
    }
    events.push(stay);
  });
  attachByTime(events, observations);
  return events;
}
