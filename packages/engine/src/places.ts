import { findOutlierFixes } from "./clean";
import { accuracyOf, distanceM } from "./geo";
import type { KnownPlace, Millis, Observation } from "./types";

const MINUTE = 60_000;
/** A stay: readings within this distance of where it started... */
const STAY_RADIUS_M = 75;
/** ...for at least this long. */
const MIN_STAY_MS = 10 * MINUTE;
/** Readings worse than this can't place a stay. */
const MAX_ACCURACY_M = 100;
/** Stays this close together are visits to the same place. */
const MERGE_M = 120;
/**
 * A stay counts as at a named place when its centre is within the place's radius plus a GPS margin:
 * twice the stay's median reading accuracy (indoor readings drift), and never less than this.
 */
const MIN_MARGIN_M = 30;
/** Only suggest places you spent at least this long at. */
/** A stay ends when nothing placed you for this long: hours apart are separate visits. */
const MAX_SILENCE_MS = 2 * 60 * 60_000;
const MIN_TOTAL_MS = 15 * MINUTE;

export interface PlaceSuggestion {
  lat: number;
  lng: number;
  /** A radius that covers the readings, rounded for display. */
  radiusM: number;
  visits: number;
  /** Total time spent there. */
  minutes: number;
  firstAt: Millis;
  lastAt: Millis;
  fixIds: string[];
}

type Stay = { fixes: Observation[]; start: Millis; end: Millis };

const centroid = (fixes: Observation[]) => ({
  lat: fixes.reduce((s, f) => s + f.geo!.lat, 0) / fixes.length,
  lng: fixes.reduce((s, f) => s + f.geo!.lng, 0) / fixes.length,
});

/**
 * Places you spend time at that have no name yet, most time first: stay points
 * (Li et al. 2008) over the clean location readings and geotagged camera photos,
 * minus stays a named place already explains, with repeat visits to the same spot merged.
 */
export function suggestPlaces(observations: Observation[], places: KnownPlace[]): PlaceSuggestion[] {
  const located = observations.filter(
    (o) => o.geo && (o.source === "location" || (o.source === "photo" && o.time.clock === "exif")),
  );
  const outliers = findOutlierFixes(located);
  const fixes = located
    .filter((o) => !outliers.has(o.id) && accuracyOf(o.geo!) <= MAX_ACCURACY_M)
    .sort((a, b) => a.time.at - b.time.at);

  // 1. Stay points: a run of readings that stays near its first reading for long enough.
  const stays: Stay[] = [];
  for (let i = 0; i < fixes.length; ) {
    let j = i + 1;
    while (
      j < fixes.length &&
      distanceM(fixes[i]!.geo!, fixes[j]!.geo!) <= STAY_RADIUS_M &&
      fixes[j]!.time.at - fixes[j - 1]!.time.at <= MAX_SILENCE_MS
    )
      j++;
    const run = fixes.slice(i, j);
    const span = run[run.length - 1]!.time.at - run[0]!.time.at;
    if (span >= MIN_STAY_MS) {
      stays.push({ fixes: run, start: run[0]!.time.at, end: run[run.length - 1]!.time.at });
      i = j;
    } else {
      i += 1;
    }
  }

  // 2. Drop stays a named place already explains.
  const unnamed = stays.filter((s) => {
    const c = centroid(s.fixes);
    const accuracies = s.fixes.map((f) => accuracyOf(f.geo!)).sort((a, b) => a - b);
    const margin = Math.max(MIN_MARGIN_M, 2 * accuracies[Math.floor(accuracies.length / 2)]!);
    return !places.some((p) => distanceM(c, p) <= p.radiusM + margin);
  });

  // 3. Merge visits to the same spot.
  const groups: Stay[][] = [];
  for (const stay of unnamed) {
    const c = centroid(stay.fixes);
    const group = groups.find((g) => distanceM(centroid(g.flatMap((s) => s.fixes)), c) <= MERGE_M);
    if (group) group.push(stay);
    else groups.push([stay]);
  }

  return groups
    .map((group): PlaceSuggestion => {
      const all = group.flatMap((s) => s.fixes);
      const c = centroid(all);
      const spread = Math.max(...all.map((f) => distanceM(c, f.geo!)));
      return {
        ...c,
        radiusM: Math.min(150, Math.max(25, Math.ceil(spread / 25) * 25)),
        visits: group.length,
        minutes: Math.round(group.reduce((s, x) => s + (x.end - x.start), 0) / MINUTE),
        firstAt: group[0]!.start,
        lastAt: group[group.length - 1]!.end,
        fixIds: all.map((f) => f.id),
      };
    })
    .filter((s) => s.minutes * MINUTE >= MIN_TOTAL_MS)
    .sort((a, b) => b.minutes - a.minutes || a.firstAt - b.firstAt);
}
