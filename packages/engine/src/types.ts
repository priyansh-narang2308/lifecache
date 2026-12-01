/**
 * LifeCache engine data model.
 *
 * Observations are what the phone recorded. Everything else (episodes, events,
 * claims, contradictions) is derived and always points back to observations.
 * Observations are never edited or deleted.
 */

export type Millis = number;

export type Source =
  | "photo"
  | "screenshot"
  | "voice"
  | "location"
  | "calendar"
  | "message"
  | "usage"
  | "document"
  | "notification";

/**
 * Where an observation's timestamp comes from. This decides how far it can be trusted.
 * - exif: camera clock at the moment of capture
 * - system-event: OS-logged event (location fix, app usage, recording start)
 * - message-sent: chat message timestamp
 * - file-mtime: file modification time (weak evidence of when something happened)
 * - received: forwarded media; the real capture time is unknown and earlier
 * - planned: calendar entry; an intention, not an observation
 */
export type ClockKind = "exif" | "system-event" | "message-sent" | "file-mtime" | "received" | "planned";

export interface ObservedTime {
  at: Millis;
  end?: Millis;
  clock: ClockKind;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracyM?: number;
}

export interface Observation {
  id: string;
  source: Source;
  time: ObservedTime;
  geo?: GeoPoint;
  /** Searchable text: OCR, transcript, message body, calendar title, document title. */
  text?: string;
  /** Short human-readable label, e.g. "Photo IMG_20261126_102107.jpg". */
  label: string;
  /** Source-specific details (file name, sender, app package, calendar location...). */
  meta: Record<string, string | number | boolean | undefined>;
}

/** A place the user (or a gazetteer) has named. */
export interface KnownPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
  /** Other names people use for it, e.g. "Hall B", "Seminar Hall". */
  aliases?: string[];
}

export interface EngineConfig {
  /** Offset of the user's local time from UTC, in minutes (IST = 330). */
  utcOffsetMinutes: number;
  places: KnownPlace[];
}

// ---------- Derived ----------

/** A continuous stretch at one place (stay) or between places (move). */
export interface Episode {
  id: string;
  kind: "stay" | "move";
  start: Millis;
  end: Millis;
  placeId?: string;
  /** Mean posterior probability of the decoded place across the episode's fixes. */
  placeConfidence: number;
  fixIds: string[];
  /** Fix-free stretches inside the episode that were bridged by inference. */
  bridgedGaps: { start: Millis; end: Millis }[];
  fromPlaceId?: string;
  toPlaceId?: string;
  /** For a stay somewhere unnamed: the middle of its readings. */
  center?: GeoPoint;
}

/**
 * stay: at one place (named, or somewhere unnamed) · commute: between places ·
 * moment: things the phone recorded with no location to place them (photos without GPS, notes…) ·
 * planned: a calendar entry at a time nothing else on the phone covers.
 */
export type EventKind = "stay" | "commute" | "moment" | "planned";

export interface LifeEvent {
  id: string;
  kind: EventKind;
  title: string;
  start: Millis;
  end: Millis;
  placeId?: string;
  episodeId?: string;
  /** Observations attached to this event. */
  observationIds: string[];
  people: string[];
  confidence: number;
  /**
   * Set when a stay was split along timetable boundaries (rooms too close for GPS
   * to separate). Parts of the same original stay share this value.
   */
  splitFrom?: string;
}

export type ClaimType = "presence" | "arrival" | "departure" | "action" | "activity" | "plan";

export interface Claim {
  id: string;
  eventId: string;
  type: ClaimType;
  /** Plain-language statement, e.g. "Took a photo". Times are separate fields. */
  statement: string;
  at: Millis;
  end?: Millis;
  /** evidence = one trustworthy observation says so; inference = derived by a rule or model. */
  label: "evidence" | "inference";
  /** The rule or model that produced it, e.g. "exif-capture", "bridge-gap". */
  rule: string;
  evidenceIds: string[];
  counterEvidenceIds: string[];
  confidence: number;
}

export type ContradictionType = "spatial" | "temporal" | "physical" | "provenance" | "existence";

export interface Contradiction {
  id: string;
  type: ContradictionType;
  /** Plain-language summary of both sides and the decision. */
  summary: string;
  /** Observations on each side. `favoured` won; `disputed` lost but is kept. */
  favouredIds: string[];
  disputedIds: string[];
  eventId?: string;
  reason: string;
  /** The user's answer, when they gave one (see corrections.ts). */
  resolution?: Resolution;
}

/** What the user said about a contradiction. */
export interface Resolution {
  verdict: "confirmed" | "corrected";
  at: Millis;
  /** For a corrected place: where the readings had put the event before the user moved it. */
  previousPlaceId?: string;
}

/** A user's answer to one contradiction, kept by the app and fed back into reconstruction. */
export interface Correction {
  /** conflictKey() of the contradiction it answers. */
  key: string;
  verdict: Resolution["verdict"];
  at: Millis;
}

export interface ExperienceGraph {
  observations: Observation[];
  episodes: Episode[];
  events: LifeEvent[];
  claims: Claim[];
  contradictions: Contradiction[];
  /** Location fixes flagged as physically implausible. */
  outlierFixIds: string[];
}
