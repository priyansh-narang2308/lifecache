import { noisyFix, round6 } from "../geo.js";
import { emitLocation, type LocationNoise } from "../emit/location.js";
import type {
  Anomaly,
  AnomalyKind,
  CalendarEvidence,
  DayPack,
  DocumentEvidence,
  Evidence,
  MessageEvidence,
  Persona,
  PhotoEvidence,
  ScreenshotEvidence,
  TruthEvent,
  UsageEvidence,
  VoiceEvidence,
} from "../model.js";
import { buildPlaces, placeById } from "../places.js";
import { Rng } from "../rng.js";
import { at, clock, fileStamp, IST, MINUTE, SECOND, weekday, type Millis } from "../time.js";

export interface PresentationDayOptions {
  seed: number;
  /** Local date of the day, "YYYY-MM-DD". Defaults to Thursday 26 Nov 2026. */
  date?: string;
  /** "all" enables every optional anomaly (demo pack); "random" enables each with p = 0.6 (benchmark). */
  anomalies?: "all" | "random" | "none";
  persona?: Persona;
}

export const DEFAULT_PERSONA: Persona = {
  name: "Arjun",
  course: "B.Tech CSE, 3rd year",
  friends: ["Aditi", "Rohan"],
  professor: "Prof. Mehta",
};

const OPTIONAL_ANOMALIES: AnomalyKind[] = [
  "calendar_wrong_room",
  "schedule_delay",
  "location_gap",
  "indoor_gps_drift",
  "photo_missing_gps",
  "calendar_unattended",
];

const CHAT = "CSE Project Team";
const DECK = "Final_Presentation_v3.pdf";

/**
 * "What happened during my college presentation last Thursday?" — the example
 * from the SNH-AD-05 brief, generated as a full day with realistic noise.
 */
export function presentationDay(options: PresentationDayOptions): DayPack {
  const seed = options.seed;
  const date = options.date ?? "2026-11-26";
  const persona = options.persona ?? DEFAULT_PERSONA;
  const zone = IST;
  const rng = new Rng(seed);
  const timing = rng.fork("timing");
  const places = buildPlaces();

  const mode = options.anomalies ?? "all";
  const anomalyRng = rng.fork("anomalies");
  const enabled = new Set<AnomalyKind>(
    OPTIONAL_ANOMALIES.filter((kind) => mode === "all" || (mode === "random" && anomalyRng.chance(0.6))),
  );

  const [aditi = "Aditi", rohan = "Rohan"] = persona.friends;
  const local = (time: string) => at(date, time, zone);
  /** Shift by whole minutes in [-spread, +spread]. */
  const jitter = (t: Millis, spread: number) => t + timing.int(-spread, spread) * MINUTE;
  /** Add random seconds, so evidence never lands on round minutes. */
  const secs = (t: Millis) => t + timing.int(0, 59) * SECOND;

  // ---------------- Truth: what really happened ----------------
  const dayStart = local("07:45");
  const leaveHome = jitter(local("08:35"), 4);
  const arriveCampus = jitter(local("09:12"), 2);
  const breakfastEnd = jitter(local("09:36"), 2);
  const prepEnd = jitter(local("09:58"), 1);
  const calendarStart = local("10:00");
  const sessionStart = enabled.has("schedule_delay")
    ? calendarStart + timing.int(10, 14) * MINUTE
    : calendarStart + timing.int(0, 2) * MINUTE;
  const ownTalkStart = sessionStart + timing.int(30, 33) * MINUTE;
  const ownTalkEnd = ownTalkStart + timing.int(11, 13) * MINUTE;
  const leaveVenue = Math.max(jitter(local("11:15"), 3), ownTalkEnd + 25 * MINUTE);
  const socialEnd = jitter(local("12:05"), 4);
  const arriveHome = socialEnd + timing.int(38, 46) * MINUTE;
  const dayEnd = local("14:30");

  const truth: TruthEvent[] = [
    { id: "ev-01", title: "Morning at home, final run-through of slides", kind: "home", placeId: "home", start: dayStart, end: leaveHome, people: [] },
    { id: "ev-02", title: "Metro commute to campus", kind: "commute", placeId: "gate", start: leaveHome, end: arriveCampus, people: [], route: ["home", "metro", "gate"] },
    { id: "ev-03", title: "Arrived at campus", kind: "arrival", placeId: "gate", start: arriveCampus, end: arriveCampus, people: [], instant: true },
    { id: "ev-04", title: `Breakfast at the canteen with ${aditi}`, kind: "meal", placeId: "canteen", start: arriveCampus + 3 * MINUTE, end: breakfastEnd, people: [aditi] },
    { id: "ev-05", title: "Last-minute prep in the library", kind: "prep", placeId: "library", start: breakfastEnd + 2 * MINUTE, end: prepEnd, people: [aditi, rohan] },
    // The team reaches the hall right after prep; the session itself may start late (schedule_delay).
    { id: "ev-06", title: `CS301 project presentations (session from ${clock(sessionStart, zone)}) — Team 3 presents ${clock(ownTalkStart, zone)}–${clock(ownTalkEnd, zone)}`, kind: "presentation", placeId: "seminar_b", start: prepEnd + 2 * MINUTE, end: leaveVenue, people: [aditi, rohan, persona.professor] },
    { id: "ev-07", title: "Left Seminar Hall B", kind: "departure", placeId: "seminar_b", start: leaveVenue, end: leaveVenue, people: [], instant: true },
    { id: "ev-08", title: "Celebration chai at the canteen", kind: "social", placeId: "canteen", start: leaveVenue + 4 * MINUTE, end: socialEnd, people: [aditi, rohan] },
    { id: "ev-09", title: "Metro commute home", kind: "commute", placeId: "home", start: socialEnd + 3 * MINUTE, end: arriveHome, people: [], route: ["gate", "metro", "home"] },
    { id: "ev-10", title: "Back home for the afternoon", kind: "home", placeId: "home", start: arriveHome, end: dayEnd, people: [] },
  ];
  const anomalies: Anomaly[] = [];

  // ---------------- Evidence: what the phone recorded ----------------
  const evidence: Evidence[] = [];

  // Location log
  const gapStart = sessionStart + timing.int(18, 22) * MINUTE;
  const locationNoise: LocationNoise = {
    gap: enabled.has("location_gap") ? { start: gapStart, end: gapStart + timing.int(30, 36) * MINUTE } : undefined,
    drift: enabled.has("indoor_gps_drift") ? { start: sessionStart, end: leaveVenue, count: 2 } : undefined,
  };
  const { fixes, driftIds } = emitLocation(rng.fork("location"), places, truth, locationNoise);
  evidence.push(...fixes);
  if (locationNoise.gap) {
    anomalies.push({
      kind: "location_gap",
      description: "Phone switched to battery saver during the session, so the location log has no fixes for about half an hour.",
      evidenceIds: [],
      window: locationNoise.gap,
    });
  }
  if (driftIds.length > 0) {
    anomalies.push({
      kind: "indoor_gps_drift",
      description: "Indoor GPS readings jumped 120–170 m to a neighbouring building with poor accuracy.",
      evidenceIds: driftIds,
    });
  }

  // Photos
  const photoRng = rng.fork("photos");
  const photoGps = (placeId: string) => {
    const p = placeById(places, placeId);
    return round6(noisyFix(photoRng, p, p.indoor ? photoRng.float(15, 35) : photoRng.float(5, 12)));
  };
  const breakfastPhotoAt = secs(arriveCampus + 8 * MINUTE);
  const slidePhotoAt = secs(sessionStart + 21 * MINUTE);
  const friendPhotoAt = secs(ownTalkStart + 4 * MINUTE);
  const friendSendsAt = secs(ownTalkEnd + 8 * MINUTE);
  const selfieAt = secs(leaveVenue + 10 * MINUTE);
  const datePart = fileStamp(slidePhotoAt, zone).slice(0, 8);

  const photos: PhotoEvidence[] = [
    {
      id: "photo-01", source: "photo", truthEventId: "ev-04", origin: "camera",
      fileName: `IMG_${fileStamp(breakfastPhotoAt, zone)}.jpg`,
      capturedAt: breakfastPhotoAt, recordedAt: breakfastPhotoAt, hasExif: true, gps: photoGps("canteen"),
      scene: { title: "Poha and chai", caption: "Breakfast tray at the canteen counter", palette: "food" },
    },
    {
      id: "photo-02", source: "photo", truthEventId: "ev-06", origin: "camera",
      fileName: `IMG_${fileStamp(slidePhotoAt, zone)}.jpg`,
      capturedAt: slidePhotoAt, recordedAt: slidePhotoAt, hasExif: true, gps: photoGps("seminar_b"),
      scene: { title: "Team 2 — Campus IoT Mesh", caption: "Projector slide in a seminar hall", palette: "stage" },
    },
    {
      // Taken by Rohan on his phone, sent over WhatsApp: no EXIF, file time = when it was received.
      id: "photo-03", source: "photo", truthEventId: "ev-06", origin: "whatsapp",
      fileName: `IMG-${datePart}-WA0007.jpg`,
      capturedAt: friendPhotoAt, recordedAt: friendSendsAt, hasExif: false,
      scene: { title: `${persona.name} presenting`, caption: "Speaker at the podium, slide: Smart Campus Energy Monitor", palette: "people" },
    },
    {
      id: "photo-04", source: "photo", truthEventId: "ev-08", origin: "camera",
      fileName: `IMG_${fileStamp(selfieAt, zone)}.jpg`,
      capturedAt: selfieAt, recordedAt: selfieAt, hasExif: true,
      gps: enabled.has("photo_missing_gps") ? undefined : photoGps("canteen"),
      scene: { title: "Team 3 selfie", caption: "Three friends with chai glasses, thumbs up", palette: "people" },
    },
  ];
  evidence.push(...photos);
  anomalies.push({
    kind: "forwarded_photo_time",
    description: `A photo of ${persona.name} presenting was taken during the talk but arrived over WhatsApp later; its file time is the receive time and it has no EXIF or GPS.`,
    evidenceIds: ["photo-03"],
  });
  if (enabled.has("photo_missing_gps")) {
    anomalies.push({
      kind: "photo_missing_gps",
      description: "The canteen selfie has EXIF time but no GPS (camera location tagging was off).",
      evidenceIds: ["photo-04"],
    });
  }

  // Screenshots
  const notesShotAt = secs(prepEnd - 14 * MINUTE);
  const chatShotAt = secs(ownTalkEnd + 3 * MINUTE);
  const mailShotAt = secs(socialEnd - 25 * MINUTE);
  const screenshots: ScreenshotEvidence[] = [
    {
      id: "shot-01", source: "screenshot", truthEventId: "ev-05", t: notesShotAt,
      fileName: `Screenshot_${fileStamp(notesShotAt, zone, "-")}.png`, app: "PowerPoint",
      header: "Final_Presentation_v3 — Speaker notes",
      lines: [
        "Slide 1 — Smart Campus Energy Monitor",
        `Team 3: ${persona.name}, ${aditi}, ${rohan}`,
        "Open with: 18% of hostel power is wasted at night",
        "Slide 4 — live dashboard (keep under 2 min)",
        "Close with cost model + ask for pilot in Block A",
      ],
    },
    {
      id: "shot-02", source: "screenshot", truthEventId: "ev-06", t: chatShotAt,
      fileName: `Screenshot_${fileStamp(chatShotAt, zone, "-")}.png`, app: "WhatsApp",
      header: CHAT,
      lines: [
        `You: ${DECK} (PDF, 6 pages)`,
        "You: Final deck for the report",
        `${aditi}: Done!! That went really well`,
        `${rohan}: Prof was nodding at the cost slide`,
      ],
    },
    {
      id: "shot-03", source: "screenshot", truthEventId: "ev-08", t: mailShotAt,
      fileName: `Screenshot_${fileStamp(mailShotAt, zone, "-")}.png`, app: "Gmail",
      header: `${persona.professor} — CS301 presentation feedback`,
      lines: [
        "Team 3, good work today.",
        "1. Explain the cost model more clearly.",
        "2. Bring a live demo of the dashboard next Thursday.",
        "3. Final report due 3 December.",
      ],
    },
  ];
  evidence.push(...screenshots);

  // Voice notes
  const sessionNoteAt = secs(sessionStart + 3 * MINUTE);
  const feedbackNoteAt = secs(leaveVenue + 7 * MINUTE);
  const voice: VoiceEvidence[] = [
    {
      id: "voice-01", source: "voice", truthEventId: "ev-06", t: sessionNoteAt,
      fileName: `Recording_${fileStamp(sessionNoteAt, zone)}.m4a`,
      transcript: `Quick note. ${persona.professor} says each team gets ten minutes plus five for questions. We are third, after the IoT team. It's in Seminar Hall B, not room two zero four.`,
    },
    {
      id: "voice-02", source: "voice", truthEventId: "ev-08", t: feedbackNoteAt,
      fileName: `Recording_${fileStamp(feedbackNoteAt, zone)}.m4a`,
      transcript: `Feedback from ${persona.professor}. Explain the cost model more clearly, and he wants a live demo of the dashboard next Thursday.`,
    },
  ];
  evidence.push(...voice);

  // Calendar (the plan, which is not always what happened)
  const calendar: CalendarEvidence[] = [
    {
      id: "cal-01", source: "calendar", truthEventId: "ev-06", uid: `cs301-team3-${seed}@lifesim`,
      title: "CS301 Project Presentation", start: calendarStart, end: local("10:45"),
      location: enabled.has("calendar_wrong_room") ? "Room 204, Academic Block A" : "Seminar Hall B, Admin Block",
      description: "Team 3 — Smart Campus Energy Monitor",
    },
    ...(enabled.has("calendar_unattended")
      ? [{
          id: "cal-02", source: "calendar" as const, uid: `lunch-${seed}@lifesim`,
          title: `Lunch with ${rohan} & ${aditi}`, start: local("13:00"), end: local("14:00"),
          location: "Northfield Canteen",
        }]
      : []),
  ];
  evidence.push(...calendar);
  // WhatsApp group chat (exported as a .txt)
  const me = persona.name;
  type Draft = Omit<MessageEvidence, "id" | "source" | "app" | "chat">;
  const m = (t: Millis, sender: string, text: string, truthEventId: string, attachment?: string): Draft => ({
    t, sender, text, truthEventId, attachment, outgoing: sender === me,
  });
  const msgLeaving = m(secs(leaveHome + MINUTE), me, "Leaving home now 🚇", "ev-02");
  const msgReached = m(secs(arriveCampus + 2 * MINUTE), me, "Reached campus, at canteen", "ev-04");
  const msgRules = m(secs(sessionStart + 4 * MINUTE), me, "Prof says 10 min + 5 Q&A each. We're third", "ev-06");
  const msgRoom = m(sessionStart + 5 * MINUTE + 8 * SECOND, rohan, "Seminar Hall B right? Calendar says 204", "ev-06");
  const msgDeck = m(secs(ownTalkEnd + MINUTE), me, "Final deck for the report", "ev-06", DECK);
  const msgSkipLunch = m(secs(socialEnd + 2 * MINUTE), me, "Heading home, skipping the 1 pm lunch, will join the call later", "ev-09");
  const drafts: Draft[] = [
    msgLeaving,
    msgReached,
    m(secs(arriveCampus + 3 * MINUTE), aditi, "Coming, order me a poha", "ev-04"),
    msgRules,
    msgRoom,
    m(msgRoom.t + timing.int(20, 50) * SECOND, me, "Yes Hall B, come fast", "ev-06"),
    msgDeck,
    m(secs(ownTalkEnd + 2 * MINUTE), aditi, "Done!! That went really well", "ev-06"),
    m(friendSendsAt, rohan, "you nailed it 🔥", "ev-06", photos[2]!.fileName),
    m(secs(leaveVenue + MINUTE), aditi, "Canteen? Celebration chai ☕", "ev-07"),
    msgSkipLunch,
    // On a delayed day, someone says so at the time: the evidence a delay leaves behind.
    ...(enabled.has("schedule_delay")
      ? [m(secs(calendarStart + 4 * MINUTE), aditi, `Prof is running late, starting around ${clock(sessionStart, zone)}`, "ev-06")]
      : []),
  ];
  const messageId = new Map<Draft, string>();
  [...drafts]
    .sort((a, b) => a.t - b.t)
    .forEach((draft, i) => {
      const id = `msg-${String(i + 1).padStart(2, "0")}`;
      messageId.set(draft, id);
      evidence.push({ id, source: "message", app: "WhatsApp", chat: CHAT, ...draft });
    });

  if (enabled.has("calendar_wrong_room")) {
    anomalies.push({
      kind: "calendar_wrong_room",
      description: "The calendar says Room 204, but GPS, a voice note and a chat message place the presentation in Seminar Hall B.",
      evidenceIds: ["cal-01", "voice-01", messageId.get(msgRoom)!],
    });
  }
  if (enabled.has("schedule_delay")) {
    anomalies.push({
      kind: "schedule_delay",
      description: `Calendar start is 10:00, but the session really started at ${clock(sessionStart, zone)}.`,
      evidenceIds: ["cal-01", ...[...messageId.entries()].filter(([d]) => d.text.startsWith("Prof is running late")).map(([, id]) => id)],
      window: { start: calendarStart, end: sessionStart },
    });
  }
  if (enabled.has("calendar_unattended")) {
    anomalies.push({
      kind: "calendar_unattended",
      description: "A lunch was planned at the canteen for 13:00, but the location log shows home and a message says lunch was cancelled.",
      evidenceIds: ["cal-02", messageId.get(msgSkipLunch)!],
    });
  }

  // App usage sessions (Android UsageStats)
  const usageRng = rng.fork("usage");
  const session = (packageName: string, appLabel: string, start: Millis, minutes: number, truthEventId: string): UsageEvidence => ({
    id: "", source: "usage", packageName, appLabel, start, end: start + Math.round(minutes * MINUTE) + usageRng.int(0, 40) * SECOND, truthEventId,
  });
  const usage: UsageEvidence[] = [
    session("com.microsoft.office.powerpoint", "PowerPoint", secs(dayStart + 20 * MINUTE), 8, "ev-01"),
    session("com.spotify.music", "Spotify", secs(leaveHome + 3 * MINUTE), (arriveCampus - leaveHome) / MINUTE - 6, "ev-02"),
    session("com.whatsapp", "WhatsApp", msgReached.t - 20 * SECOND, 2, "ev-04"),
    session("com.google.android.GoogleCamera", "Camera", breakfastPhotoAt - 25 * SECOND, 1, "ev-04"),
    session("com.microsoft.office.powerpoint", "PowerPoint", secs(breakfastEnd + 4 * MINUTE), 13, "ev-05"),
    session("com.android.chrome", "Chrome", secs(prepEnd - 4 * MINUTE), 3, "ev-05"),
    session("com.google.android.apps.recorder", "Recorder", sessionNoteAt - 5 * SECOND, 1, "ev-06"),
    session("com.whatsapp", "WhatsApp", msgRules.t - 15 * SECOND, 2, "ev-06"),
    session("com.google.android.GoogleCamera", "Camera", slidePhotoAt - 20 * SECOND, 1, "ev-06"),
    session("com.whatsapp", "WhatsApp", msgDeck.t - 30 * SECOND, 3, "ev-06"),
    session("com.whatsapp", "WhatsApp", friendSendsAt + 10 * SECOND, 1, "ev-06"),
    session("com.google.android.apps.recorder", "Recorder", feedbackNoteAt - 5 * SECOND, 1, "ev-08"),
    session("com.google.android.GoogleCamera", "Camera", selfieAt - 30 * SECOND, 1, "ev-08"),
    session("com.google.android.gm", "Gmail", mailShotAt - 90 * SECOND, 2, "ev-08"),
    session("com.google.android.apps.maps", "Maps", secs(socialEnd + 4 * MINUTE), 4, "ev-09"),
  ];
  usage
    .sort((a, b) => a.start - b.start)
    .forEach((u, i) => evidence.push({ ...u, id: `use-${String(i + 1).padStart(2, "0")}` }));

  // The shared deck
  const deck: DocumentEvidence = {
    id: "doc-01", source: "document", truthEventId: "ev-05", fileName: DECK,
    title: "Smart Campus Energy Monitor — Team 3",
    createdAt: at(addDays(date, -2), "21:10", zone),
    modifiedAt: secs(breakfastEnd + 12 * MINUTE),
    pages: [
      { heading: "Smart Campus Energy Monitor", bullets: [`Team 3 — ${persona.name}, ${aditi}, ${rohan}`, `CS301 · ${persona.professor}`] },
      { heading: "The problem", bullets: ["18% of hostel power is wasted at night", "No per-room visibility today"] },
      { heading: "Our solution", bullets: ["Smart plugs + a campus dashboard", "Alerts when rooms are empty"] },
      { heading: "Live dashboard", bullets: ["Per-block usage in real time", "Night-time waste heatmap"] },
      { heading: "Cost model", bullets: ["₹1,200 per room", "Payback in 14 months"] },
      { heading: "Ask", bullets: ["Pilot in Academic Block A next semester"] },
    ],
  };
  evidence.push(deck);

  if (weekday(date) !== 4) {
    // Not an error, just a reminder that the brief's example says "last Thursday".
    console.warn(`Note: ${date} is not a Thursday.`);
  }

  return { scenario: "presentation-day", seed, date, zone, persona, places, truth, evidence, anomalies };
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}
