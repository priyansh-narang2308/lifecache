import { emitLocation, type LocationNoise } from "../emit/location.js";
import { noisyFix, round6 } from "../geo.js";
import type {
  Anomaly,
  AnomalyKind,
  CalendarEvidence,
  DayPack,
  DocumentEvidence,
  Evidence,
  MessageEvidence,
  Persona,
  Place,
  PhotoEvidence,
  ScreenshotEvidence,
  TruthEvent,
  UsageEvidence,
  VoiceEvidence,
} from "../model.js";
import { buildPlaces, placeById } from "../places.js";
import { Rng } from "../rng.js";
import { at, fileStamp, IST, MINUTE, SECOND, type Millis } from "../time.js";

export type AnomalyMode = "all" | "random" | "none";

type MessageDraft = Omit<MessageEvidence, "id" | "source" | "app">;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/**
 * Shared builder for scenarios: seeded timing helpers plus one method per
 * evidence type, producing the same realistic files as the presentation day.
 */
export class ScenarioKit {
  readonly zone = IST;
  readonly rng: Rng;
  readonly timing: Rng;
  readonly places: Place[] = buildPlaces();
  readonly evidence: Evidence[] = [];
  readonly anomalies: Anomaly[] = [];
  private readonly enabledAnomalies: Set<AnomalyKind>;
  private readonly drafts: MessageDraft[] = [];
  private readonly usageDrafts: UsageEvidence[] = [];
  private readonly messageIds = new Map<MessageDraft, string>();
  private counters = { photo: 0, shot: 0, voice: 0, cal: 0, doc: 0, wa: 6 };

  constructor(
    readonly seed: number,
    readonly date: string,
    optional: AnomalyKind[],
    mode: AnomalyMode,
  ) {
    this.rng = new Rng(seed);
    this.timing = this.rng.fork("timing");
    const pick = this.rng.fork("anomalies");
    this.enabledAnomalies = new Set(
      optional.filter(
        (k) => mode === "all" || (mode === "random" && pick.chance(0.6)),
      ),
    );
  }

  has(kind: AnomalyKind): boolean {
    return this.enabledAnomalies.has(kind);
  }

  local(time: string): Millis {
    return at(this.date, time, this.zone);
  }

  /** Shift by whole minutes in [−spread, +spread]. */
  jitter(t: Millis, spread: number): Millis {
    return t + this.timing.int(-spread, spread) * MINUTE;
  }

  /** Add random seconds so evidence never lands on round minutes. */
  secs(t: Millis): Millis {
    return t + this.timing.int(0, 59) * SECOND;
  }

  place(id: string): Place {
    return placeById(this.places, id);
  }

  private gps(placeId: string, rng: Rng) {
    const p = this.place(placeId);
    return round6(
      noisyFix(rng, p, p.indoor ? rng.float(15, 35) : rng.float(5, 12)),
    );
  }

  location(
    truth: TruthEvent[],
    noise: LocationNoise = {},
  ): { driftIds: string[] } {
    const { fixes, driftIds } = emitLocation(
      this.rng.fork("location"),
      this.places,
      truth,
      noise,
    );
    this.evidence.push(...fixes);
    return { driftIds };
  }

  cameraPhoto(o: {
    truthEventId: string;
    at: Millis;
    placeId: string;
    withGps?: boolean;
    scene: PhotoEvidence["scene"];
  }): PhotoEvidence {
    const photo: PhotoEvidence = {
      id: `photo-${pad(++this.counters.photo)}`,
      source: "photo",
      truthEventId: o.truthEventId,
      origin: "camera",
      fileName: `IMG_${fileStamp(o.at, this.zone)}.jpg`,
      capturedAt: o.at,
      recordedAt: o.at,
      hasExif: true,
      gps:
        o.withGps === false
          ? undefined
          : this.gps(o.placeId, this.rng.fork(`gps-${this.counters.photo}`)),
      scene: o.scene,
    };
    this.evidence.push(photo);
    return photo;
  }

  /** A photo someone else took, received later over WhatsApp: no EXIF, file time = arrival. */
  forwardedPhoto(o: {
    truthEventId: string;
    capturedAt: Millis;
    receivedAt: Millis;
    scene: PhotoEvidence["scene"];
  }): PhotoEvidence {
    const day = fileStamp(o.receivedAt, this.zone).slice(0, 8);
    const photo: PhotoEvidence = {
      id: `photo-${pad(++this.counters.photo)}`,
      source: "photo",
      truthEventId: o.truthEventId,
      origin: "whatsapp",
      fileName: `IMG-${day}-WA${pad(++this.counters.wa, 4)}.jpg`,
      capturedAt: o.capturedAt,
      recordedAt: o.receivedAt,
      hasExif: false,
      scene: o.scene,
    };
    this.evidence.push(photo);
    return photo;
  }

  screenshot(o: {
    truthEventId: string;
    at: Millis;
    app: string;
    header: string;
    lines: string[];
  }): ScreenshotEvidence {
    const shot: ScreenshotEvidence = {
      id: `shot-${pad(++this.counters.shot)}`,
      source: "screenshot",
      truthEventId: o.truthEventId,
      t: o.at,
      fileName: `Screenshot_${fileStamp(o.at, this.zone, "-")}.png`,
      app: o.app,
      header: o.header,
      lines: o.lines,
    };
    this.evidence.push(shot);
    return shot;
  }

  voice(o: {
    truthEventId: string;
    at: Millis;
    transcript: string;
  }): VoiceEvidence {
    const note: VoiceEvidence = {
      id: `voice-${pad(++this.counters.voice)}`,
      source: "voice",
      truthEventId: o.truthEventId,
      t: o.at,
      fileName: `Recording_${fileStamp(o.at, this.zone)}.m4a`,
      transcript: o.transcript,
    };
    this.evidence.push(note);
    return note;
  }

  calendar(o: {
    truthEventId?: string;
    title: string;
    start: Millis;
    end: Millis;
    location: string;
    description?: string;
  }): CalendarEvidence {
    const n = ++this.counters.cal;
    const entry: CalendarEvidence = {
      id: `cal-${pad(n)}`,
      source: "calendar",
      uid: `${this.seed}-${n}@lifesim`,
      ...o,
    };
    this.evidence.push(entry);
    return entry;
  }

  document(o: {
    truthEventId: string;
    fileName: string;
    title: string;
    createdAt: Millis;
    modifiedAt: Millis;
    pages: DocumentEvidence["pages"];
  }): DocumentEvidence {
    const doc: DocumentEvidence = {
      id: `doc-${pad(++this.counters.doc)}`,
      source: "document",
      ...o,
    };
    this.evidence.push(doc);
    return doc;
  }

  /** Queue a chat message; ids are assigned in time order by finish(). */
  message(
    chat: string,
    me: string,
    t: Millis,
    sender: string,
    text: string,
    truthEventId: string,
    attachment?: string,
  ): MessageDraft {
    const draft: MessageDraft = {
      chat,
      t,
      sender,
      text,
      truthEventId,
      attachment,
      outgoing: sender === me,
    };
    this.drafts.push(draft);
    return draft;
  }

  usage(
    packageName: string,
    appLabel: string,
    start: Millis,
    minutes: number,
    truthEventId: string,
  ): void {
    this.usageDrafts.push({
      id: "",
      source: "usage",
      packageName,
      appLabel,
      start,
      end:
        start + Math.round(minutes * MINUTE) + this.timing.int(0, 40) * SECOND,
      truthEventId,
    });
  }

  messageId(draft: MessageDraft): string {
    const id = this.messageIds.get(draft);
    if (!id) throw new Error("messageId() called before finish()");
    return id;
  }

  anomaly(
    kind: AnomalyKind,
    description: string,
    evidenceIds: string[] = [],
    window?: { start: Millis; end: Millis },
  ): void {
    this.anomalies.push({ kind, description, evidenceIds, window });
  }

  /** Assign message and usage ids in time order and assemble the pack. */
  finish(scenario: string, persona: Persona, truth: TruthEvent[]): DayPack {
    [...this.drafts]
      .sort((a, b) => a.t - b.t)
      .forEach((draft, i) => {
        const id = `msg-${pad(i + 1)}`;
        this.messageIds.set(draft, id);
        this.evidence.push({
          id,
          source: "message",
          app: "WhatsApp",
          ...draft,
        });
      });
    [...this.usageDrafts]
      .sort((a, b) => a.start - b.start)
      .forEach((u, i) => this.evidence.push({ ...u, id: `use-${pad(i + 1)}` }));
    return {
      scenario,
      seed: this.seed,
      date: this.date,
      zone: this.zone,
      persona,
      places: this.places,
      truth,
      evidence: this.evidence,
      anomalies: this.anomalies,
    };
  }
}
