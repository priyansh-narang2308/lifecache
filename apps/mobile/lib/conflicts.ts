import { formatDistance, restOf, shortName } from '@/lib/places';
import { countOf } from '@/lib/sources';
import {
  conflictKey,
  distanceM,
  localClock,
  resolvePlace,
  type Contradiction,
  type EngineConfig,
  type ExperienceGraph,
  type KnownPlace,
  type Observation,
  type Source,
} from '@lifecache/engine';

const MINUTE = 60_000;

/** A calendar title inside a sentence: "Lunch with Rohan" → "lunch with Rohan"; "CS301 Lab" stays. */
const inSentence = (title: string) => (/^[A-Z][a-z]+\b/.test(title) ? title.charAt(0).toLowerCase() + title.slice(1) : title);

export const CONFLICT_LABEL: Record<Contradiction['type'], string> = {
  spatial: 'Wrong place',
  temporal: 'Started late',
  existence: "Didn't happen",
  physical: 'GPS noise',
  provenance: 'Forwarded media',
};

export type Tone = 'ok' | 'conflict';

export type MapPoint = {
  lat: number;
  lng: number;
  tone: Tone;
  /** Named places get a pin and a label; bare readings are drawn as dots. */
  label?: string;
  /** Draw the reading's accuracy circle. */
  accuracyM?: number;
};

export type ConflictVisual =
  | { kind: 'map'; points: MapPoint[]; link?: { from: MapPoint; to: MapPoint; label: string } }
  | { kind: 'time'; planned: number; actual: number; actualLabel: string }
  | { kind: 'record'; id: string };

export type ConflictSide = {
  /** Who is speaking: "Calendar says", "Phone says". */
  label: string;
  /** What they say, in a few words. */
  value: string;
  /** What that rests on, one fact per line: ["8 location readings", "1 voice note"]. */
  lines: string[];
  items: Observation[];
};

export type ConflictView = {
  /** Stable across rebuilds of the same data; the user's answer is saved under it. */
  key: string;
  type: Contradiction['type'];
  typeLabel: string;
  question: string;
  /** The side LifeCache did not trust. Its records are kept and shown. */
  disputed: ConflictSide;
  /** The side LifeCache went with. */
  favoured: ConflictSide;
  visual?: ConflictVisual;
  reason: string;
  /** Button text for "LifeCache got this wrong", phrased as the user's own answer. */
  correction: string;
};

/** ["8 location readings", "2 messages", "1 voice note"], most numerous first. */
export function summarise(items: Observation[]): string[] {
  const counts = new Map<Source, number>();
  for (const o of items) counts.set(o.source, (counts.get(o.source) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([source, n]) => countOf(source, n));
}

function centroid(points: { lat: number; lng: number }[]) {
  const n = Math.max(1, points.length);
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / n,
    lng: points.reduce((s, p) => s + p.lng, 0) / n,
  };
}

/** A clock time written in a message ("starting around 10:12"), on the same day as `near`. */
function spokenTime(texts: (string | undefined)[], near: number, tz: number): number | undefined {
  for (const text of texts) {
    const m = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/.exec(text ?? '');
    if (!m) continue;
    const [h, min] = localClock(near, tz).split(':').map(Number) as [number, number];
    return near + ((Number(m[1]) - h) * 60 + (Number(m[2]) - min)) * MINUTE;
  }
  return undefined;
}

/** Turns one engine contradiction into what the conflict sheet shows. */
export function buildConflictView(
  c: Contradiction,
  graph: ExperienceGraph,
  config: EngineConfig
): ConflictView {
  const tz = config.utcOffsetMinutes;
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const get = (ids: string[]) =>
    ids.map((id) => byId.get(id)).filter((o): o is Observation => Boolean(o));
  const placeById = (id?: string) => config.places.find((p) => p.id === id);
  const outliers = new Set(graph.outlierFixIds);

  const event = graph.events.find((e) => e.id === c.eventId);
  // Where the readings put the event; after the user corrects a place, that's where it was before.
  const place = placeById(c.resolution?.previousPlaceId ?? event?.placeId);
  const plan = get(c.disputedIds).find((o) => o.source === 'calendar');
  // The event's trustworthy readings: all of them, not just the few the engine cites.
  const readings = event
    ? get(event.observationIds).filter(
        (o) => o.source === 'location' && o.geo && !outliers.has(o.id)
      )
    : [];
  const favouredItems = get(c.favouredIds);
  const disputedItems = get(c.disputedIds).filter((o) => !c.favouredIds.includes(o.id));
  const dots = (obs: Observation[], tone: Tone, accuracy = false): MapPoint[] =>
    obs.map((o) => ({
      lat: o.geo!.lat,
      lng: o.geo!.lng,
      tone,
      accuracyM: accuracy ? o.geo!.accuracyM : undefined,
    }));
  const pin = (p: KnownPlace, tone: Tone): MapPoint => ({
    lat: p.lat,
    lng: p.lng,
    tone,
    label: shortName(p),
  });

  const base = {
    key: conflictKey(c),
    type: c.type,
    typeLabel: CONFLICT_LABEL[c.type],
    reason: c.reason,
  };

  switch (c.type) {
    case 'spatial': {
      const planned = placeById(resolvePlace(String(plan?.meta.location ?? ''), config.places));
      const items = [...readings, ...favouredItems.filter((o) => o.source !== 'location')];
      const there = place ? pin(place, 'ok') : undefined;
      const plannedPin = planned ? pin(planned, 'conflict') : undefined;
      return {
        ...base,
        question: `Where was ${inSentence(String(plan?.text ?? 'it'))}?`,
        disputed: {
          label: 'Calendar says',
          value: planned ? shortName(planned) : String(plan?.meta.location ?? 'Another room'),
          lines: [...(planned ? restOf(planned) : []), 'The plan, not a record'],
          items: disputedItems,
        },
        favoured: {
          label: 'Phone says',
          value: place ? shortName(place) : 'Somewhere else',
          lines: [...(place ? restOf(place) : []), ...summarise(items)],
          items,
        },
        visual:
          there && plannedPin
            ? {
                kind: 'map',
                points: [...dots(readings, 'ok'), there, plannedPin],
                link: {
                  from: plannedPin,
                  to: there,
                  label: formatDistance(distanceM(planned!, place!)),
                },
              }
            : undefined,
        correction: `It was ${planned ? shortName(planned) : String(plan?.meta.location ?? 'the planned room')}`,
      };
    }

    case 'temporal': {
      const planned = plan?.time.at ?? event?.start ?? 0;
      const said = spokenTime(
        favouredItems.filter((o) => o.source !== 'location').map((o) => o.text),
        planned,
        tz
      );
      const speaker = favouredItems.some((o) => o.source === 'message')
        ? 'Messages say'
        : favouredItems.some((o) => o.source === 'voice')
          ? 'Your note says'
          : 'Phone says';
      return {
        ...base,
        question: `When did ${inSentence(String(plan?.text ?? 'it'))} start?`,
        disputed: {
          label: 'Calendar says',
          value: `Starts ${localClock(planned, tz)}`,
          lines: ['The planned start'],
          items: disputedItems,
        },
        favoured: {
          label: speaker,
          value: said ? `Around ${localClock(said, tz)}` : 'Later than planned',
          lines: summarise(favouredItems),
          items: favouredItems,
        },
        visual: said
          ? { kind: 'time', planned, actual: said, actualLabel: speaker.replace(/ says?$/, '') }
          : undefined,
        correction: `It started at ${localClock(planned, tz)}`,
      };
    }

    case 'physical': {
      const jumped = get(c.disputedIds).filter((o) => o.geo);
      const centre = place ?? centroid(readings.map((o) => o.geo!));
      const far = jumped.length ? distanceM(centre, centroid(jumped.map((o) => o.geo!))) : 0;
      const worst = Math.max(...jumped.map((o) => o.geo!.accuracyM ?? 0));
      const accuracies = readings.map((o) => o.geo!.accuracyM ?? 0);
      const centrePin: MapPoint = place
        ? pin(place, 'ok')
        : { ...centre, tone: 'ok', label: 'You' };
      const jumpPoints = dots(jumped, 'conflict', true);
      return {
        ...base,
        question: place ? `Did you leave ${shortName(place)}?` : 'Did you really move?',
        disputed: {
          label: jumped.length === 1 ? 'One reading says' : `${jumped.length} readings say`,
          value: `${formatDistance(far)} away`,
          lines: [`Accuracy only ±${worst} m`],
          items: jumped,
        },
        favoured: {
          label: 'Other readings say',
          value: place ? `Still at ${shortName(place)}` : 'You stayed put',
          lines: [
            countOf('location', readings.length),
            `±${Math.min(...accuracies)}–${Math.max(...accuracies)} m accuracy`,
          ],
          items: readings,
        },
        visual: {
          kind: 'map',
          points: [...dots(readings, 'ok'), ...jumpPoints, centrePin],
          link: jumpPoints[0]
            ? { from: centrePin, to: jumpPoints[0], label: formatDistance(far) }
            : undefined,
        },
        correction: 'I did leave',
      };
    }

    case 'provenance': {
      const photos = get(c.disputedIds);
      const first = photos[0];
      const arrived = first ? localClock(first.time.at, tz) : '';
      const sender = first?.meta.sender ? ` from ${first.meta.sender}` : '';
      const one = photos.length === 1;
      return {
        ...base,
        question: one ? 'When was this photo taken?' : 'When were these photos taken?',
        disputed: {
          label: 'File time says',
          value: `Taken ${arrived}`,
          lines: [one ? 'That is when it arrived' : 'That is when they arrived'],
          items: photos,
        },
        favoured: {
          label: 'WhatsApp says',
          value: 'Taken earlier',
          lines: [`Arrived ${arrived}${sender}`, 'Real time unknown'],
          items: favouredItems,
        },
        visual: first ? { kind: 'record', id: first.id } : undefined,
        correction: one ? `It was taken at ${arrived}` : `They were taken at ${arrived}`,
      };
    }

    case 'existence': {
      const planned = placeById(resolvePlace(String(plan?.meta.location ?? ''), config.places));
      const start = plan?.time.at ?? 0;
      const end = plan?.time.end ?? start + 30 * MINUTE;
      const there = place ? pin(place, 'ok') : undefined;
      const plannedPin = planned ? pin(planned, 'conflict') : undefined;
      const cancelled = favouredItems.some((o) => o.source === 'message' || o.source === 'voice');
      // Where you were during the planned hour is the evidence, not just the few readings the engine cites.
      const during = readings.filter((o) => o.time.at >= start && o.time.at <= end);
      const items = during.length
        ? [...favouredItems.filter((o) => o.source !== 'location'), ...during]
        : favouredItems;
      return {
        ...base,
        question: `Did ${inSentence(String(plan?.text ?? 'it'))} happen?`,
        disputed: {
          label: 'Calendar says',
          value: String(plan?.text ?? 'A plan'),
          lines: [
            ...(plan?.meta.location ? [String(plan.meta.location)] : []),
            `${localClock(start, tz)}–${localClock(end, tz)}`,
          ],
          items: disputedItems,
        },
        favoured: {
          label: 'Phone says',
          value: place
            ? `You were at ${shortName(place)}`
            : cancelled
              ? 'It was called off'
              : "It didn't happen",
          lines: summarise(items),
          items,
        },
        visual:
          there && plannedPin
            ? {
                kind: 'map',
                points: [...dots(during, 'ok'), there, plannedPin],
                link: {
                  from: plannedPin,
                  to: there,
                  label: formatDistance(distanceM(planned!, place!)),
                },
              }
            : undefined,
        correction: 'It did happen',
      };
    }
  }
}
