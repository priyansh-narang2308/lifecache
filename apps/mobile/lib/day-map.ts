import {
  distanceM,
  type EngineConfig,
  type ExperienceGraph,
  type KnownPlace,
  type LifeEvent,
  type Observation,
} from '@lifecache/engine';

type Point = { lat: number; lng: number };

/** Stays this far apart with no journey recorded between them are joined by an inferred (dashed) line. */
const UNSEEN_TRIP_M = 1_000;
const MAJOR_CONFLICTS = new Set(['spatial', 'temporal', 'existence']);

export type PlaceVisit = {
  place: KnownPlace;
  /** 1-based positions in the day's sequence of stops, e.g. Home = [1, 6]. */
  stops: number[];
  /** The stay events at this place, in time order. */
  eventIds: string[];
  /** A visit here has a conflict (wrong room, late start, didn't happen). */
  conflict: boolean;
};

export type PathSegment = {
  points: Point[];
  /** recorded = backed by readings; inferred = a journey nothing recorded. */
  kind: 'recorded' | 'inferred';
};

export type DayMap = {
  places: PlaceVisit[];
  /** The day's route: place to place, following the readings on journeys. */
  path: PathSegment[];
  /** Every trustworthy GPS reading, drawn faintly under the route. */
  readings: Point[];
  stopCount: number;
  /** Straight-line distance between consecutive stops, in metres. */
  travelledM: number;
};

const pointOf = (o: Observation): Point => ({ lat: o.geo!.lat, lng: o.geo!.lng });

/**
 * The day as an itinerary: each stay is one point at its place (indoor GPS jitter
 * would turn it into a scribble), journeys follow their readings, and stays far
 * apart with nothing recorded between them are joined by an inferred line.
 */
export function buildDayMap(
  graph: ExperienceGraph,
  config: EngineConfig,
  events: LifeEvent[] = graph.events
): DayMap {
  const placeById = new Map(config.places.map((p) => [p.id, p]));
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const outliers = new Set(graph.outlierFixIds);
  const conflicted = new Set(
    graph.contradictions
      .filter((c) => MAJOR_CONFLICTS.has(c.type) && c.eventId)
      .map((c) => c.eventId!)
  );
  const fixesOf = (ids: string[]) =>
    ids
      .map((id) => byId.get(id))
      .filter(
        (o): o is Observation => o?.source === 'location' && Boolean(o.geo) && !outliers.has(o.id)
      )
      .sort((a, b) => a.time.at - b.time.at);

  const visits = new Map<string, PlaceVisit>();
  const path: PathSegment[] = [];
  let lastStay: KnownPlace | undefined;
  /** Readings from journeys since the last stay. */
  let journey: Point[] = [];
  let travelledM = 0;
  let stopCount = 0;

  for (const event of events) {
    const place = event.placeId ? placeById.get(event.placeId) : undefined;
    if (event.kind !== 'stay' || !place) {
      journey.push(...fixesOf(event.observationIds).map(pointOf));
      continue;
    }

    stopCount += 1;
    const visit = visits.get(place.id) ?? { place, stops: [], eventIds: [], conflict: false };
    visit.stops.push(stopCount);
    visit.eventIds.push(event.id);
    visit.conflict ||= conflicted.has(event.id);
    visits.set(place.id, visit);

    if (lastStay && lastStay.id !== place.id) {
      const apart = distanceM(lastStay, place);
      travelledM += apart;
      // A far jump with no readings on the way was never recorded: draw it as inferred.
      const kind = journey.length === 0 && apart > UNSEEN_TRIP_M ? 'inferred' : 'recorded';
      path.push({ kind, points: [lastStay, ...journey, place] });
    }
    lastStay = place;
    journey = [];
  }

  return {
    places: [...visits.values()],
    path: path.filter((s) => s.points.length > 1),
    readings: fixesOf(graph.observations.map((o) => o.id)).map(pointOf),
    stopCount,
    travelledM,
  };
}
