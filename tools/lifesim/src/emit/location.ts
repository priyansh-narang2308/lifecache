import { distanceM, lerp, noisyFix, offsetM, round6, type LatLng } from "../geo.js";
import type { LocationFix, Place, TruthEvent } from "../model.js";
import { placeById } from "../places.js";
import type { Rng } from "../rng.js";
import { MINUTE, SECOND, type Millis } from "../time.js";

export interface LocationNoise {
  /** No fixes at all in this window (phone on battery saver, location off, phone dead). */
  gap?: { start: Millis; end: Millis };
  /** Replace a few indoor fixes in this window with readings that jump to a neighbouring building. */
  drift?: { start: Millis; end: Millis; count: number };
}

interface RawFix {
  t: Millis;
  at: LatLng;
  accuracyM: number;
  truthEventId: string;
}

/** Where the person really is along a multi-stop route, at fraction f of the trip. */
function positionOnRoute(stops: LatLng[], f: number): LatLng {
  const legs = stops.slice(1).map((stop, i) => distanceM(stops[i]!, stop));
  const total = legs.reduce((a, b) => a + b, 0);
  let remaining = Math.min(Math.max(f, 0), 1) * total;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i]!;
    if (remaining <= leg || i === legs.length - 1) {
      return lerp(stops[i]!, stops[i + 1]!, leg === 0 ? 0 : remaining / leg);
    }
    remaining -= leg;
  }
  return stops[stops.length - 1]!;
}

/**
 * Background location log, the way a phone's fused location provider records it:
 * irregular intervals, worse accuracy indoors, and optional gaps and drift.
 */
export function emitLocation(
  rng: Rng,
  places: Place[],
  events: TruthEvent[],
  noise: LocationNoise = {},
): { fixes: LocationFix[]; driftIds: string[] } {
  const raw: RawFix[] = [];

  for (const event of events) {
    if (event.instant) continue;

    if (event.kind === "commute" && event.route) {
      const stops = event.route.map((id) => placeById(places, id));
      for (let t = event.start + rng.int(30, 90) * SECOND; t < event.end; t += rng.int(2, 4) * MINUTE) {
        const truth = positionOnRoute(stops, (t - event.start) / (event.end - event.start));
        const accuracyM = rng.float(6, 18);
        raw.push({ t, at: noisyFix(rng, truth, accuracyM), accuracyM, truthEventId: event.id });
      }
      continue;
    }

    const place = placeById(places, event.placeId);
    // The person settles somewhere inside the place and stays roughly there.
    const seat = offsetM(place, rng.normal(0, place.radiusM / 3), rng.normal(0, place.radiusM / 3));
    for (let t = event.start + rng.int(30, 120) * SECOND; t < event.end; t += rng.int(4, 7) * MINUTE) {
      const accuracyM = place.indoor ? rng.float(18, 45) : rng.float(6, 15);
      raw.push({ t, at: noisyFix(rng, seat, accuracyM), accuracyM, truthEventId: event.id });
    }
  }

  raw.sort((a, b) => a.t - b.t);

  // Indoor drift: a few readings snap to a neighbouring building with poor accuracy.
  const driftIdx = new Set<number>();
  if (noise.drift) {
    const { start, end, count } = noise.drift;
    const candidates = raw
      .map((fix, i) => ({ fix, i }))
      .filter(({ fix }) => fix.t >= start && fix.t < end && !inWindow(fix.t, noise.gap));
    for (let k = 0; k < count && candidates.length > 0; k++) {
      const [chosen] = candidates.splice(rng.int(0, candidates.length - 1), 1);
      const angle = rng.float(0, 2 * Math.PI);
      const jumpM = rng.float(120, 170);
      chosen!.fix.at = offsetM(chosen!.fix.at, Math.cos(angle) * jumpM, Math.sin(angle) * jumpM);
      chosen!.fix.accuracyM = rng.float(90, 160);
      driftIdx.add(chosen!.i);
    }
  }

  const fixes: LocationFix[] = [];
  const driftIds: string[] = [];
  raw.forEach((fix, i) => {
    if (inWindow(fix.t, noise.gap)) return;
    const id = `loc-${String(fixes.length + 1).padStart(3, "0")}`;
    if (driftIdx.has(i)) driftIds.push(id);
    fixes.push({
      id,
      source: "location",
      t: fix.t,
      ...round6(fix.at),
      accuracyM: Math.round(fix.accuracyM),
      truthEventId: fix.truthEventId,
    });
  });

  return { fixes, driftIds };
}

function inWindow(t: Millis, window?: { start: Millis; end: Millis }): boolean {
  return window !== undefined && t >= window.start && t < window.end;
}
