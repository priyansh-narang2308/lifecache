import { accuracyOf, distanceM } from "./geo";
import type { Observation } from "./types";

const GOOD_ACCURACY_M = 75;
const NEIGHBOUR_WINDOW_MS = 45 * 60_000;

/**
 * Flag location fixes that jump away from where good neighbouring fixes agree
 * the person was (indoor GPS drift, multipath). Flagged fixes are kept as
 * observations but excluded from segmentation and shown as a "physical"
 * contradiction.
 *
 * A fix is an outlier when:
 *  - the nearest good-accuracy fixes before and after it (within 45 min) agree with each other,
 *  - it lies far from them (> max(100 m, 2.5 × their accuracy)), and
 *  - its own reported accuracy is clearly worse than theirs.
 * Next to a gap in the log only one good neighbour may exist; then the test is
 * stricter: > max(150 m, 3 × its accuracy) away, and at least twice as inaccurate.
 */
export function findOutlierFixes(fixes: Observation[]): Set<string> {
  const sorted = [...fixes].filter((f) => f.geo).sort((a, b) => a.time.at - b.time.at);
  const outliers = new Set<string>();

  const isGood = (f: Observation) => accuracyOf(f.geo!) <= GOOD_ACCURACY_M;

  for (let i = 0; i < sorted.length; i++) {
    const fix = sorted[i]!;
    const prev = findNeighbour(sorted, i, -1, isGood);
    const next = findNeighbour(sorted, i, +1, isGood);
    const ownAccuracy = accuracyOf(fix.geo!);
    if (ownAccuracy <= GOOD_ACCURACY_M) continue;

    if (prev && next) {
      const accPrev = accuracyOf(prev.geo!);
      const accNext = accuracyOf(next.geo!);
      const neighboursAgree = distanceM(prev.geo!, next.geo!) < Math.max(60, accPrev + accNext);
      if (!neighboursAgree) continue;
      const mid = { lat: (prev.geo!.lat + next.geo!.lat) / 2, lng: (prev.geo!.lng + next.geo!.lng) / 2 };
      const far = distanceM(fix.geo!, mid) > Math.max(100, 2.5 * Math.max(accPrev, accNext));
      const worse = ownAccuracy >= 1.5 * Math.max(accPrev, accNext);
      if (far && worse) outliers.add(fix.id);
    } else if (prev || next) {
      const only = (prev ?? next)!;
      const accOnly = accuracyOf(only.geo!);
      const far = distanceM(fix.geo!, only.geo!) > Math.max(150, 3 * accOnly);
      const worse = ownAccuracy >= 2 * accOnly;
      if (far && worse) outliers.add(fix.id);
    }
  }
  return outliers;
}

function findNeighbour(
  sorted: Observation[],
  from: number,
  step: -1 | 1,
  accept: (f: Observation) => boolean,
): Observation | undefined {
  const origin = sorted[from]!.time.at;
  for (let j = from + step; j >= 0 && j < sorted.length; j += step) {
    const candidate = sorted[j]!;
    if (Math.abs(candidate.time.at - origin) > NEIGHBOUR_WINDOW_MS) return undefined;
    if (accept(candidate)) return candidate;
  }
  return undefined;
}
