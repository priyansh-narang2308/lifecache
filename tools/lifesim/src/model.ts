import type { Millis, Zone } from "./time.js";

/**
 * Two layers, kept strictly apart:
 *  - Truth: what really happened (written to truth.json, used only for scoring).
 *  - Evidence: what the phone recorded (written as realistic files the app ingests).
 * The reconstruction engine must never see the truth layer.
 */

export type PlaceKind = "home" | "transit" | "campus" | "building" | "room" | "food" | "outdoor";

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  lat: number;
  lng: number;
  /** Rough radius of the place in metres. */
  radiusM: number;
  indoor: boolean;
}

export type EventKind =
  | "home"
  | "commute"
  | "arrival"
  | "meal"
  | "prep"
  | "presentation"
  | "social"
  | "departure"
  | "class"
  | "study"
  | "visit";

export interface TruthEvent {
  id: string;
  title: string;
  kind: EventKind;
  /** Where it happened. Commutes use the destination; the route lives in `route`. */
  placeId: string;
  start: Millis;
  end: Millis;
  people: string[];
  /** Ordered place ids travelled through (commutes only). */
  route?: string[];
  /** True for instant moments such as "arrived at campus". */
  instant?: boolean;
}

export type AnomalyKind =
  | "calendar_wrong_room"
  | "schedule_delay"
  | "location_gap"
  | "indoor_gps_drift"
  | "forwarded_photo_time"
  | "photo_missing_gps"
  | "calendar_unattended"
  | "class_cancelled"
  | "phone_dead";

export interface Anomaly {
  kind: AnomalyKind;
  description: string;
  /** Evidence items involved, so the benchmark can check they were flagged. */
  evidenceIds: string[];
  window?: { start: Millis; end: Millis };
}

// ---------- Evidence ----------

interface EvidenceBase {
  id: string;
  /** Ground-truth link, written only to truth.json. */
  truthEventId?: string;
}

export interface LocationFix extends EvidenceBase {
  source: "location";
  t: Millis;
  lat: number;
  lng: number;
  accuracyM: number;
}

export interface PhotoEvidence extends EvidenceBase {
  source: "photo";
  fileName: string;
  /** When the photo was really taken (truth). */
  capturedAt: Millis;
  /** Timestamp the file actually carries (EXIF, or file time if there is no EXIF). */
  recordedAt: Millis;
  hasExif: boolean;
  gps?: { lat: number; lng: number };
  /** What the picture shows, used to render the image. */
  scene: { title: string; caption: string; palette: "food" | "stage" | "people" | "campus" | "indoor" };
  origin: "camera" | "whatsapp";
}

export interface ScreenshotEvidence extends EvidenceBase {
  source: "screenshot";
  fileName: string;
  t: Millis;
  app: string;
  header: string;
  lines: string[];
}

export interface VoiceEvidence extends EvidenceBase {
  source: "voice";
  fileName: string;
  /** Recording start. */
  t: Millis;
  transcript: string;
}

export interface CalendarEvidence extends EvidenceBase {
  source: "calendar";
  uid: string;
  title: string;
  start: Millis;
  end: Millis;
  location: string;
  description?: string;
}

export interface MessageEvidence extends EvidenceBase {
  source: "message";
  app: "WhatsApp";
  chat: string;
  sender: string;
  t: Millis;
  text: string;
  attachment?: string;
  outgoing: boolean;
}

export interface UsageEvidence extends EvidenceBase {
  source: "usage";
  packageName: string;
  appLabel: string;
  start: Millis;
  end: Millis;
}

export interface DocumentEvidence extends EvidenceBase {
  source: "document";
  fileName: string;
  title: string;
  createdAt: Millis;
  modifiedAt: Millis;
  pages: { heading: string; bullets: string[] }[];
}

export type Evidence =
  | LocationFix
  | PhotoEvidence
  | ScreenshotEvidence
  | VoiceEvidence
  | CalendarEvidence
  | MessageEvidence
  | UsageEvidence
  | DocumentEvidence;

export interface Persona {
  name: string;
  course: string;
  friends: string[];
  professor: string;
}

export interface DayPack {
  scenario: string;
  seed: number;
  date: string;
  zone: Zone;
  persona: Persona;
  places: Place[];
  truth: TruthEvent[];
  evidence: Evidence[];
  anomalies: Anomaly[];
}
