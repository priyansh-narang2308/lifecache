import type { GeoPoint, Millis, Observation } from "../types";

/**
 * Google Maps Timeline exports → location readings.
 *
 * Four shapes exist in the wild:
 *  - Timeline.json from a phone (2024+), Android: { semanticSegments, rawSignals },
 *    coordinates written "18.5204°, 73.8567°"
 *  - the same export from iOS: a top-level array of segments, coordinates "geo:18.5204,73.8567"
 *  - Takeout Records.json (before 2024): { locations: [{ latitudeE7, longitudeE7, … }] }
 *  - Takeout Semantic Location History, one file per month: { timelineObjects: [placeVisit | activitySegment] }
 *
 * Raw readings are kept as they are. A visit (Google's own "you were at X from … to …")
 * becomes a reading every 10 minutes across it, so the engine sees a stay rather than
 * two isolated points; its place name rides along in meta.
 */

const VISIT_STEP_MS = 10 * 60_000;
/** Readings closer together than this add nothing but weight. */
const MIN_GAP_MS = 60_000;
const VISIT_ACCURACY_M = 25;

type Reading = { at: Millis; geo: GeoPoint; place?: string };

export interface TimelineImport {
  observations: Observation[];
  /** Which export shape was recognised; undefined when the file isn't a Timeline export. */
  format?: "phone-android" | "phone-ios" | "records" | "semantic";
  /** Readings before `since` that were left out. */
  skipped: number;
}

/** "18.5204°, 73.8567°", "geo:18.5204,73.8567" or "18.5204, 73.8567". */
export function parseLatLng(text: unknown): { lat: number; lng: number } | undefined {
  if (typeof text !== "string") return undefined;
  const m = /(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)°?/.exec(text.replace(/^geo:/, ""));
  if (!m) return undefined;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
}

const fromE7 = (o: { latitudeE7?: number; longitudeE7?: number; latE7?: number; lngE7?: number } | undefined) => {
  const lat = o?.latitudeE7 ?? o?.latE7;
  const lng = o?.longitudeE7 ?? o?.lngE7;
  return typeof lat === "number" && typeof lng === "number" ? { lat: lat / 1e7, lng: lng / 1e7 } : undefined;
};

/** ISO strings, or milliseconds as numbers or strings (older exports). */
function time(value: unknown): Millis | undefined {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return undefined;
  const t = /^\d+$/.test(value) ? Number(value) : Date.parse(value);
  return Number.isFinite(t) ? t : undefined;
}

function visit(start: Millis | undefined, end: Millis | undefined, at: { lat: number; lng: number } | undefined, place?: string): Reading[] {
  if (start === undefined || end === undefined || !at || end < start) return [];
  const out: Reading[] = [];
  for (let t = start; t < end; t += VISIT_STEP_MS) out.push({ at: t, geo: { ...at, accuracyM: VISIT_ACCURACY_M }, place });
  out.push({ at: end, geo: { ...at, accuracyM: VISIT_ACCURACY_M }, place });
  return out;
}

type Segment = {
  startTime?: string;
  endTime?: string;
  visit?: { topCandidate?: { placeLocation?: string | { latLng?: string }; semanticType?: string } };
  timelinePath?: { point?: string; time?: string; durationMinutesOffsetFromStartTime?: string }[];
};

function fromSegments(segments: Segment[]): Reading[] {
  const out: Reading[] = [];
  for (const s of segments) {
    const start = time(s.startTime);
    const end = time(s.endTime);
    const candidate = s.visit?.topCandidate;
    if (candidate) {
      const where = typeof candidate.placeLocation === "string" ? candidate.placeLocation : candidate.placeLocation?.latLng;
      const kind = candidate.semanticType;
      out.push(...visit(start, end, parseLatLng(where), kind && !/unknown/i.test(kind) ? kind.toLowerCase() : undefined));
    }
    for (const p of s.timelinePath ?? []) {
      const offset = Number(p.durationMinutesOffsetFromStartTime);
      const at = time(p.time) ?? (start !== undefined && Number.isFinite(offset) ? start + offset * 60_000 : undefined);
      const geo = parseLatLng(p.point);
      if (at !== undefined && geo) out.push({ at, geo });
    }
  }
  return out;
}

type RawSignal = { position?: { LatLng?: string; latLng?: string; accuracyMeters?: number; timestamp?: string } };

function fromRawSignals(signals: RawSignal[]): Reading[] {
  const out: Reading[] = [];
  for (const s of signals) {
    const p = s.position;
    const at = time(p?.timestamp);
    const geo = parseLatLng(p?.LatLng ?? p?.latLng);
    if (at !== undefined && geo) out.push({ at, geo: { ...geo, ...(p?.accuracyMeters ? { accuracyM: p.accuracyMeters } : {}) } });
  }
  return out;
}

type RecordsLocation = { latitudeE7?: number; longitudeE7?: number; accuracy?: number; timestamp?: string; timestampMs?: string };

function fromRecords(locations: RecordsLocation[]): Reading[] {
  const out: Reading[] = [];
  for (const l of locations) {
    const at = time(l.timestamp ?? l.timestampMs);
    const geo = fromE7(l);
    if (at !== undefined && geo) out.push({ at, geo: { ...geo, ...(l.accuracy ? { accuracyM: l.accuracy } : {}) } });
  }
  return out;
}

type Duration = { startTimestamp?: string; endTimestamp?: string; startTimestampMs?: string; endTimestampMs?: string };
type TimelineObject = {
  placeVisit?: { location?: { latitudeE7?: number; longitudeE7?: number; name?: string }; duration?: Duration };
  activitySegment?: { simplifiedRawPath?: { points?: { latE7?: number; lngE7?: number; timestamp?: string; timestampMs?: string }[] } };
};

function fromSemantic(objects: TimelineObject[]): Reading[] {
  const out: Reading[] = [];
  for (const o of objects) {
    if (o.placeVisit) {
      const d = o.placeVisit.duration;
      out.push(...visit(time(d?.startTimestamp ?? d?.startTimestampMs), time(d?.endTimestamp ?? d?.endTimestampMs), fromE7(o.placeVisit.location), o.placeVisit.location?.name));
    }
    for (const p of o.activitySegment?.simplifiedRawPath?.points ?? []) {
      const at = time(p.timestamp ?? p.timestampMs);
      const geo = fromE7(p);
      if (at !== undefined && geo) out.push({ at, geo });
    }
  }
  return out;
}

/**
 * Parse a Timeline export. `since` leaves out older readings (a years-long history
 * would make every rebuild slow for little gain). Ids are `<idPrefix>/<time>`, so
 * importing the same export twice replaces rather than duplicates.
 */
export function parseGoogleTimeline(json: unknown, options: { since?: Millis; idPrefix?: string } = {}): TimelineImport {
  let format: TimelineImport["format"];
  let readings: Reading[] = [];
  if (Array.isArray(json)) {
    format = "phone-ios";
    readings = fromSegments(json as Segment[]);
  } else if (json && typeof json === "object") {
    const o = json as { semanticSegments?: Segment[]; rawSignals?: RawSignal[]; locations?: RecordsLocation[]; timelineObjects?: TimelineObject[] };
    if (o.semanticSegments || o.rawSignals) {
      format = "phone-android";
      readings = [...fromSegments(o.semanticSegments ?? []), ...fromRawSignals(o.rawSignals ?? [])];
    } else if (o.locations) {
      format = "records";
      readings = fromRecords(o.locations);
    } else if (o.timelineObjects) {
      format = "semantic";
      readings = fromSemantic(o.timelineObjects);
    }
  }

  const since = options.since ?? -Infinity;
  const recent = readings.filter((r) => r.at >= since).sort((a, b) => a.at - b.at);
  const kept: Reading[] = [];
  for (const r of recent) {
    const last = kept[kept.length - 1];
    if (!last || r.at - last.at >= MIN_GAP_MS) kept.push(r);
  }
  return {
    format,
    skipped: readings.length - recent.length,
    observations: kept.map((r) => ({
      id: `${options.idPrefix ?? "google-timeline"}/${r.at}`,
      source: "location",
      time: { at: r.at, clock: "system-event" },
      geo: r.geo,
      label: "Location reading",
      meta: { from: "google-timeline", ...(r.place ? { place: r.place } : {}) },
    })),
  };
}
