import type { DayPack, Persona, TruthEvent } from "../model.js";
import { clock, MINUTE, SECOND } from "../time.js";
import { ScenarioKit, type AnomalyMode } from "./kit.js";
import { DEFAULT_PERSONA } from "./presentationDay.js";

export interface TripDayOptions {
  seed: number;
  /** Defaults to Saturday 28 Nov 2026. */
  date?: string;
  anomalies?: AnomalyMode;
  persona?: Persona;
}

const CHAT = "Aditi";

/**
 * A weekend outing across the city. It stresses things a campus day doesn't:
 *  - places kilometres apart and long journeys,
 *  - a brunch that starts late (schedule_delay),
 *  - the phone dying for over an hour, so a whole journey is missing (phone_dead),
 *  - trip photos that a friend forwards in the evening (forwarded_photo_time),
 *  - an evening plan that never happens (calendar_unattended).
 */
export function tripDay(options: TripDayOptions): DayPack {
  const persona = options.persona ?? DEFAULT_PERSONA;
  const k = new ScenarioKit(
    options.seed,
    options.date ?? "2026-11-28",
    [
      "schedule_delay",
      "phone_dead",
      "calendar_unattended",
      "photo_missing_gps",
    ],
    options.anomalies ?? "all",
  );
  const [aditi = "Aditi"] = persona.friends;
  const me = persona.name;
  const local = k.local.bind(k);
  const jitter = k.jitter.bind(k);
  const secs = k.secs.bind(k);
  const late = k.has("schedule_delay");
  const dead = k.has("phone_dead");

  // ---------------- Truth ----------------
  const dayStart = local("08:30");
  const leaveHome = jitter(local("09:20"), 4);
  const arriveMuseum = leaveHome + k.timing.int(36, 42) * MINUTE;
  const brunchPlanned = local("11:30");
  const leaveMuseum = late
    ? brunchPlanned + k.timing.int(22, 28) * MINUTE
    : brunchPlanned - k.timing.int(6, 10) * MINUTE;
  const arriveCafe = leaveMuseum + k.timing.int(6, 8) * MINUTE;
  const leaveCafe = arriveCafe + k.timing.int(60, 70) * MINUTE;
  const arriveFort = leaveCafe + k.timing.int(14, 18) * MINUTE;
  const leaveFort = jitter(local("15:40"), 6);
  const arriveHome = leaveFort + k.timing.int(42, 50) * MINUTE;
  const dayEnd = local("21:30");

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
      title: "Metro to the museum",
      kind: "commute",
      placeId: "museum",
      start: leaveHome,
      end: arriveMuseum,
      people: [],
      route: ["home", "metro", "museum"],
    },
    {
      id: "ev-03",
      title: `City Heritage Museum with ${aditi}`,
      kind: "visit",
      placeId: "museum",
      start: arriveMuseum,
      end: leaveMuseum,
      people: [aditi],
    },
    {
      id: "ev-04",
      title: "Walk to the cafe",
      kind: "commute",
      placeId: "cafe",
      start: leaveMuseum,
      end: arriveCafe,
      people: [aditi],
      route: ["museum", "cafe"],
    },
    {
      id: "ev-05",
      title: `Brunch at Riverside Cafe with ${aditi}`,
      kind: "meal",
      placeId: "cafe",
      start: arriveCafe,
      end: leaveCafe,
      people: [aditi],
    },
    {
      id: "ev-06",
      title: "Auto to Old Fort",
      kind: "commute",
      placeId: "fort",
      start: leaveCafe,
      end: arriveFort,
      people: [aditi],
      route: ["cafe", "fort"],
    },
    {
      id: "ev-07",
      title: `Old Fort Gardens with ${aditi}`,
      kind: "visit",
      placeId: "fort",
      start: arriveFort,
      end: leaveFort,
      people: [aditi],
    },
    {
      id: "ev-08",
      title: "Metro home",
      kind: "commute",
      placeId: "home",
      start: leaveFort,
      end: arriveHome,
      people: [],
      route: ["fort", "metro", "home"],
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
  // Phone dies at the fort and is only charged again after reaching home.
  const deadWindow = dead
    ? {
        start: arriveFort + k.timing.int(55, 65) * MINUTE,
        end: arriveHome + k.timing.int(10, 16) * MINUTE,
      }
    : undefined;
  const inDead = (t: number) =>
    deadWindow !== undefined && t >= deadWindow.start && t < deadWindow.end;
  k.location(truth, { gap: deadWindow });
  if (deadWindow) {
    k.anomaly(
      "phone_dead",
      `Battery died at the fort at ${clock(deadWindow.start, k.zone)}; nothing was recorded until it was charged at home at ${clock(deadWindow.end, k.zone)}.`,
      [],
      deadWindow,
    );
  }

  const museumShots = [12, 38, 71].map((m, i) =>
    k.cameraPhoto({
      truthEventId: "ev-03",
      at: secs(arriveMuseum + m * MINUTE),
      placeId: "museum",
      scene: {
        title: ["Textile gallery", "Bronze collection", "Courtyard"][i]!,
        caption: "Museum gallery",
        palette: "indoor",
      },
    }),
  );
  const brunchPhoto = k.cameraPhoto({
    truthEventId: "ev-05",
    at: secs(arriveCafe + 9 * MINUTE),
    placeId: "cafe",
    withGps: !k.has("photo_missing_gps"),
    scene: {
      title: "Masala dosa",
      caption: "Brunch on the riverside deck",
      palette: "food",
    },
  });
  if (k.has("photo_missing_gps"))
    k.anomaly("photo_missing_gps", "The brunch photo has no GPS.", [
      brunchPhoto.id,
    ]);
  const fortShots = [10, 34].map((m) =>
    k.cameraPhoto({
      truthEventId: "ev-07",
      at: secs(arriveFort + m * MINUTE),
      placeId: "fort",
      scene: {
        title: "Old Fort ramparts",
        caption: "Gardens and ramparts",
        palette: "campus",
      },
    }),
  );

  // Aditi forwards her photos from the fort in the evening.
  const forwardAt = secs(local("19:40"));
  const forwarded = [25, 48, 61]
    .filter((m) => arriveFort + m * MINUTE < leaveFort)
    .map((m, i) =>
      k.forwardedPhoto({
        truthEventId: "ev-07",
        capturedAt: arriveFort + m * MINUTE,
        receivedAt: forwardAt + i * 4 * SECOND,
        scene: {
          title: `${me} at the fort`,
          caption: "Ramparts at golden hour",
          palette: "people",
        },
      }),
    );
  k.anomaly(
    "forwarded_photo_time",
    `${aditi} sent ${forwarded.length} photos from the fort at ${clock(forwardAt, k.zone)}; their file times are the evening, not when they were taken.`,
    forwarded.map((p) => p.id),
  );

  k.screenshot({
    truthEventId: "ev-02",
    at: secs(leaveHome + 12 * MINUTE),
    app: "Chrome",
    header: "City Heritage Museum — e-ticket",
    lines: [
      "Saturday 28 Nov · 10:00 slot",
      "2 adults · General admission",
      "Show this QR at the entrance",
    ],
  });
  k.screenshot({
    truthEventId: "ev-05",
    at: secs(leaveCafe - 4 * MINUTE),
    app: "Maps",
    header: "Riverside Cafe → Old Fort Gardens",
    lines: ["18 min by auto · 3.1 km", "Opens 9 am – 6 pm"],
  });

  const cafeNoteAt = secs(arriveCafe + 30 * MINUTE);
  k.voice({
    truthEventId: "ev-05",
    at: cafeNoteAt,
    transcript:
      "Note to self. The museum's textile gallery is worth a second visit, and Riverside Cafe does the best filter coffee.",
  });

  const brunch = k.calendar({
    truthEventId: "ev-05",
    title: `Brunch with ${aditi}`,
    start: brunchPlanned,
    end: brunchPlanned + 60 * MINUTE,
    location: "Riverside Cafe",
  });
  if (late)
    k.anomaly(
      "schedule_delay",
      `Brunch was planned for 11:30 but started around ${clock(arriveCafe, k.zone)}.`,
      [brunch.id],
      { start: brunchPlanned, end: arriveCafe },
    );
  const movie = k.has("calendar_unattended")
    ? k.calendar({
        title: "Movie night: Interstellar (re-release)",
        start: local("18:30"),
        end: local("21:15"),
        location: "PVR, Phoenix Mall",
      })
    : undefined;

  k.message(
    CHAT,
    me,
    secs(leaveHome - 4 * MINUTE),
    me,
    "Leaving now, see you at the museum",
    "ev-01",
  );
  k.message(
    CHAT,
    me,
    secs(arriveMuseum - MINUTE),
    aditi,
    "Here, at the entrance",
    "ev-02",
  );
  if (late)
    k.message(
      CHAT,
      me,
      secs(brunchPlanned - 8 * MINUTE),
      me,
      "Running late for brunch, still in the bronze gallery 😅",
      "ev-03",
    );
  const skip = movie
    ? k.message(
        CHAT,
        me,
        secs(local("18:05")),
        me,
        "Skipping the movie tonight, too tired after the fort",
        "ev-09",
      )
    : undefined;
  forwarded.forEach((p, i) =>
    k.message(
      CHAT,
      me,
      p.recordedAt,
      aditi,
      i === 0 ? "Pics from the fort!" : "",
      "ev-07",
      p.fileName,
    ),
  );

  k.usage(
    "com.android.chrome",
    "Chrome",
    secs(leaveHome + 10 * MINUTE),
    3,
    "ev-02",
  );
  k.usage(
    "com.google.android.apps.maps",
    "Maps",
    secs(leaveHome + 2 * MINUTE),
    6,
    "ev-02",
  );
  museumShots.forEach((p) =>
    k.usage(
      "com.google.android.GoogleCamera",
      "Camera",
      p.capturedAt - 20 * SECOND,
      1,
      "ev-03",
    ),
  );
  k.usage(
    "com.google.android.GoogleCamera",
    "Camera",
    brunchPhoto.capturedAt - 15 * SECOND,
    1,
    "ev-05",
  );
  k.usage(
    "com.google.android.apps.recorder",
    "Recorder",
    cafeNoteAt - 5 * SECOND,
    1,
    "ev-05",
  );
  k.usage(
    "com.google.android.apps.maps",
    "Maps",
    secs(leaveCafe - 5 * MINUTE),
    4,
    "ev-05",
  );
  fortShots.forEach((p) => {
    if (!inDead(p.capturedAt))
      k.usage(
        "com.google.android.GoogleCamera",
        "Camera",
        p.capturedAt - 20 * SECOND,
        1,
        "ev-07",
      );
  });
  k.usage("com.whatsapp", "WhatsApp", forwardAt + 30 * SECOND, 3, "ev-09");

  const pack = k.finish("trip-day", persona, truth);
  if (movie && skip) {
    k.anomaly(
      "calendar_unattended",
      "Movie night was planned at the mall, but the phone stayed at home and a message says it was skipped.",
      [movie.id, k.messageId(skip)],
    );
  }
  return pack;
}
