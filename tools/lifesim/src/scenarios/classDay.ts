import type { DayPack, Persona, TruthEvent } from "../model.js";
import { clock, MINUTE, SECOND } from "../time.js";
import { ScenarioKit, type AnomalyMode } from "./kit.js";
import { DEFAULT_PERSONA } from "./presentationDay.js";

export interface ClassDayOptions {
  seed: number;
  /** Defaults to Tuesday 24 Nov 2026. */
  date?: string;
  anomalies?: AnomalyMode;
  persona?: Persona;
}

const CHAT = "CSE 3rd Year";

/**
 * An ordinary timetable day. Harder than it looks for an engine:
 *  - Room 204 and Computer Lab 3 are only ~60 m apart (indoor GPS can't separate them cleanly),
 *  - the lab sits in a basement with no GPS (location_gap),
 *  - a class gets cancelled while the student stays on the same campus (class_cancelled),
 *    so "a stay nearby at the planned time" is not proof the class happened.
 */
export function classDay(options: ClassDayOptions): DayPack {
  const persona = options.persona ?? DEFAULT_PERSONA;
  const k = new ScenarioKit(
    options.seed,
    options.date ?? "2026-11-24",
    [
      "class_cancelled",
      "location_gap",
      "indoor_gps_drift",
      "photo_missing_gps",
    ],
    options.anomalies ?? "all",
  );
  const [aditi = "Aditi", rohan = "Rohan"] = persona.friends;
  const rep = "Neha (CR)";
  const me = persona.name;
  const { local, jitter, secs } = {
    local: k.local.bind(k),
    jitter: k.jitter.bind(k),
    secs: k.secs.bind(k),
  };
  const cancelled = k.has("class_cancelled");

  // ---------------- Truth ----------------
  const dayStart = local("07:30");
  const leaveHome = jitter(local("08:15"), 4);
  const arriveCampus = jitter(local("08:52"), 2);
  const class1End = jitter(local("09:55"), 1);
  const labStart = class1End + 3 * MINUTE;
  const labEnd = jitter(local("11:00"), 2);
  const libraryStart = labEnd + 4 * MINUTE;
  const hallStart = labEnd + 6 * MINUTE;
  const hallEnd = jitter(local("12:05"), 2);
  const lunchStart = jitter(local("12:30"), 2);
  const lunchEnd = jitter(local("13:10"), 3);
  const studyEnd = jitter(local("15:30"), 5);
  const arriveHome = studyEnd + 3 * MINUTE + k.timing.int(36, 42) * MINUTE;
  const dayEnd = local("18:00");

  const truth: TruthEvent[] = [
    {
      id: "ev-01",
      title: "Morning at home",
      kind: "home",
      placeId: "home",
      start: dayStart,
      end: leaveHome,
      people: [],
    },
    {
      id: "ev-02",
      title: "Metro commute to campus",
      kind: "commute",
      placeId: "gate",
      start: leaveHome,
      end: arriveCampus,
      people: [],
      route: ["home", "metro", "gate"],
    },
    {
      id: "ev-03",
      title: "CS302 Data Structures lecture",
      kind: "class",
      placeId: "room_204",
      start: arriveCampus + 3 * MINUTE,
      end: class1End,
      people: [rohan],
    },
    {
      id: "ev-04",
      title: "CS310 lab session",
      kind: "class",
      placeId: "lab_3",
      start: labStart,
      end: labEnd,
      people: [rohan, aditi],
    },
    cancelled
      ? {
          id: "ev-05",
          title: "HS101 cancelled — self-study in the library",
          kind: "study",
          placeId: "library",
          start: libraryStart,
          end: lunchStart - 3 * MINUTE,
          people: [],
        }
      : {
          id: "ev-05",
          title: "HS101 Communication Skills",
          kind: "class",
          placeId: "seminar_b",
          start: hallStart,
          end: hallEnd,
          people: [aditi],
        },
    ...(cancelled
      ? []
      : [
          {
            id: "ev-05b",
            title: "Library before lunch",
            kind: "study" as const,
            placeId: "library",
            start: hallEnd + 3 * MINUTE,
            end: lunchStart - 3 * MINUTE,
            people: [],
          },
        ]),
    {
      id: "ev-06",
      title: `Lunch at the canteen with ${rohan}`,
      kind: "meal",
      placeId: "canteen",
      start: lunchStart,
      end: lunchEnd,
      people: [rohan],
    },
    {
      id: "ev-07",
      title: "Study group in the library",
      kind: "study",
      placeId: "library",
      start: lunchEnd + 4 * MINUTE,
      end: studyEnd,
      people: [aditi, rohan],
    },
    {
      id: "ev-08",
      title: "Metro commute home",
      kind: "commute",
      placeId: "home",
      start: studyEnd + 3 * MINUTE,
      end: arriveHome,
      people: [],
      route: ["gate", "metro", "home"],
    },
    {
      id: "ev-09",
      title: "Evening at home",
      kind: "home",
      placeId: "home",
      start: arriveHome,
      end: dayEnd,
      people: [],
    },
  ];

  // ---------------- Evidence ----------------
  const labGap = k.has("location_gap")
    ? { start: labStart + 8 * MINUTE, end: labEnd - 6 * MINUTE }
    : undefined;
  const { driftIds } = k.location(truth, {
    gap: labGap,
    drift: k.has("indoor_gps_drift")
      ? { start: lunchEnd + 10 * MINUTE, end: studyEnd, count: 2 }
      : undefined,
  });
  if (labGap)
    k.anomaly(
      "location_gap",
      "The lab is in a basement: no location fixes for most of the session.",
      [],
      labGap,
    );
  if (driftIds.length)
    k.anomaly(
      "indoor_gps_drift",
      "Library readings jumped to a neighbouring building with poor accuracy.",
      driftIds,
    );

  const whiteboard = k.cameraPhoto({
    truthEventId: "ev-03",
    at: secs(arriveCampus + 30 * MINUTE),
    placeId: "room_204",
    withGps: !k.has("photo_missing_gps"),
    scene: {
      title: "AVL rotations",
      caption: "Whiteboard with tree diagrams",
      palette: "indoor",
    },
  });
  if (k.has("photo_missing_gps"))
    k.anomaly("photo_missing_gps", "The whiteboard photo has no GPS.", [
      whiteboard.id,
    ]);
  k.cameraPhoto({
    truthEventId: "ev-06",
    at: secs(lunchStart + 7 * MINUTE),
    placeId: "canteen",
    scene: {
      title: "Thali",
      caption: "Lunch tray at the canteen",
      palette: "food",
    },
  });

  k.screenshot({
    truthEventId: "ev-01",
    at: secs(dayStart + 18 * MINUTE),
    app: "Chrome",
    header: "Timetable — Tuesday",
    lines: [
      "09:00 CS302 Data Structures · Room 204",
      "10:00 CS310 Lab · Computer Lab 3",
      "11:15 HS101 Communication · Seminar Hall B",
      "14:00 Study group · Central Library",
    ],
  });
  k.screenshot({
    truthEventId: "ev-04",
    at: secs(labStart + 20 * MINUTE),
    app: "Chrome",
    header: "AVL tree rotations — notes",
    lines: [
      "Left-left case: single right rotation",
      "Left-right case: rotate left, then right",
      "Balance factor must stay in {-1, 0, 1}",
    ],
  });

  const studyVoiceAt = secs(lunchEnd + 45 * MINUTE);
  k.voice({
    truthEventId: "ev-07",
    at: studyVoiceAt,
    transcript:
      "Reminder. Submit the lab record by Friday, and revise AVL rotations before the quiz.",
  });

  k.document({
    truthEventId: "ev-04",
    fileName: "Lab_Record_Week9.pdf",
    title: "CS310 Lab Record — Week 9",
    createdAt: local("09:00") - 6 * 24 * 60 * MINUTE,
    modifiedAt: secs(labEnd - 12 * MINUTE),
    pages: [
      {
        heading: "Week 9 — Balanced trees",
        bullets: ["Implemented AVL insert", "Tested 1,000 random keys"],
      },
      { heading: "Output", bullets: ["Height stays within 1.44 log n"] },
    ],
  });

  k.calendar({
    truthEventId: "ev-03",
    title: "CS302 Data Structures",
    start: local("09:00"),
    end: local("09:55"),
    location: "Room 204, Academic Block A",
  });
  k.calendar({
    truthEventId: "ev-04",
    title: "CS310 Lab",
    start: local("10:00"),
    end: local("11:00"),
    location: "Computer Lab 3, Academic Block A",
  });
  const hs101 = k.calendar({
    truthEventId: cancelled ? undefined : "ev-05",
    title: "HS101 Communication Skills",
    start: local("11:15"),
    end: local("12:05"),
    location: "Seminar Hall B, Admin Block",
  });
  k.calendar({
    truthEventId: "ev-07",
    title: "Study group",
    start: local("14:00"),
    end: local("15:00"),
    location: "Central Library",
  });

  k.message(
    CHAT,
    me,
    secs(leaveHome + MINUTE),
    me,
    "On the way, 10 min late maybe",
    "ev-02",
  );
  const cancelMsg = cancelled
    ? k.message(
        CHAT,
        me,
        secs(labEnd - 9 * MINUTE),
        rep,
        "HS101 cancelled today, Prof is out. Attendance not marked",
        "ev-04",
      )
    : k.message(
        CHAT,
        me,
        secs(labEnd - 9 * MINUTE),
        rep,
        "Reminder: HS101 in Seminar Hall B today",
        "ev-04",
      );
  if (cancelled)
    k.message(
      CHAT,
      me,
      cancelMsg.t + 40 * SECOND,
      me,
      "Library then 📚",
      "ev-04",
    );
  k.message(
    CHAT,
    me,
    secs(lunchStart - 25 * MINUTE),
    rohan,
    "Lunch at 12:30 canteen?",
    cancelled ? "ev-05" : "ev-05b",
  );
  k.message(
    CHAT,
    me,
    secs(lunchStart - 24 * MINUTE),
    me,
    "Yes",
    cancelled ? "ev-05" : "ev-05b",
  );
  k.message(
    CHAT,
    me,
    secs(studyEnd + 4 * MINUTE),
    aditi,
    "Good session today, same time Thursday?",
    "ev-08",
  );

  k.usage(
    "com.android.chrome",
    "Chrome",
    secs(dayStart + 15 * MINUTE),
    4,
    "ev-01",
  );
  k.usage(
    "com.spotify.music",
    "Spotify",
    secs(leaveHome + 3 * MINUTE),
    (arriveCampus - leaveHome) / MINUTE - 6,
    "ev-02",
  );
  k.usage(
    "com.google.android.GoogleCamera",
    "Camera",
    whiteboard.capturedAt - 20 * SECOND,
    1,
    "ev-03",
  );
  k.usage(
    "com.android.chrome",
    "Chrome",
    secs(labStart + 15 * MINUTE),
    9,
    "ev-04",
  );
  k.usage(
    "com.google.android.apps.docs",
    "Docs",
    secs(labEnd - 20 * MINUTE),
    10,
    "ev-04",
  );
  k.usage("com.whatsapp", "WhatsApp", cancelMsg.t + 10 * SECOND, 2, "ev-04");
  k.usage(
    "com.google.android.apps.recorder",
    "Recorder",
    studyVoiceAt - 5 * SECOND,
    1,
    "ev-07",
  );
  k.usage(
    "com.google.android.apps.docs",
    "Docs",
    secs(lunchEnd + 20 * MINUTE),
    30,
    "ev-07",
  );
  k.usage(
    "com.google.android.apps.maps",
    "Maps",
    secs(studyEnd + 6 * MINUTE),
    3,
    "ev-08",
  );

  const pack = k.finish("class-day", persona, truth);
  if (cancelled) {
    k.anomaly(
      "class_cancelled",
      `HS101 at ${clock(hs101.start, k.zone)} was cancelled; the student stayed on campus in the library, ~200 m from the planned hall.`,
      [hs101.id, k.messageId(cancelMsg)],
    );
  }
  return pack;
}
