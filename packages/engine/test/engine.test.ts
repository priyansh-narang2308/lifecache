import { describe, expect, it } from "vitest";
import { calibrate, uncalibrate } from "../src/calibration";
import { findOutlierFixes } from "../src/clean";
import { placeMentions } from "../src/text";
import { reconstruct } from "../src/reconstruct";
import { segment } from "../src/segment";
import type { EngineConfig, KnownPlace, Observation } from "../src/types";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 26, 3, 30); // 09:00 IST

/** Move a point by metres north/east. */
const offset = (lat: number, lng: number, n: number, e: number) => ({
  lat: lat + n / 111_320,
  lng: lng + e / (111_320 * Math.cos((lat * Math.PI) / 180)),
});

const HALL: KnownPlace = { id: "hall", name: "Seminar Hall B", lat: 18.532, lng: 73.848, radiusM: 25, aliases: ["Hall B"] };
const ROOM: KnownPlace = { id: "room", name: "Room 204", lat: offset(18.532, 73.848, -250, 230).lat, lng: offset(18.532, 73.848, -250, 230).lng, radiusM: 15, aliases: ["204"] };
const CAFE: KnownPlace = { id: "cafe", name: "Canteen", lat: offset(18.532, 73.848, -90, -50).lat, lng: offset(18.532, 73.848, -90, -50).lng, radiusM: 30 };
const HOME: KnownPlace = { id: "home", name: "Home", lat: 18.566, lng: 73.81, radiusM: 40 };
const config: EngineConfig = { utcOffsetMinutes: 330, places: [HALL, ROOM, CAFE, HOME] };

let seq = 0;
const fix = (at: number, place: KnownPlace, accuracyM = 20, n = 0, e = 0): Observation => ({
  id: `fix-${++seq}`,
  source: "location",
  time: { at, clock: "system-event" },
  geo: { ...offset(place.lat, place.lng, n, e), accuracyM },
  label: "Location reading",
  meta: {},
});

/** Readings every 5 minutes at a place, with small alternating noise. */
const stayAt = (place: KnownPlace, from: number, to: number) => {
  const out: Observation[] = [];
  for (let t = from, k = 0; t < to; t += 5 * MIN, k++) out.push(fix(t, place, 20, (k % 3) * 6 - 6, (k % 2) * 8 - 4));
  return out;
};

describe("placeMentions", () => {
  it("prefers the longest name and detects negation", () => {
    const m = placeMentions("It's in Seminar Hall B, not room 204.", config.places);
    expect(m).toContainEqual({ placeId: "hall", negated: false });
    expect(m).toContainEqual({ placeId: "room", negated: true });
  });

  it("does not match names inside other words", () => {
    expect(placeMentions("Hallway at 2041", config.places)).toEqual([]);
  });
});

describe("findOutlierFixes", () => {
  it("flags a poor-accuracy reading that jumps away from agreeing neighbours", () => {
    const fixes = [fix(T0, HALL), fix(T0 + 5 * MIN, HALL, 130, 160, 40), fix(T0 + 10 * MIN, HALL)];
    expect([...findOutlierFixes(fixes)]).toEqual([fixes[1]!.id]);
  });

  it("keeps a good-accuracy reading even if it moved", () => {
    const fixes = [fix(T0, HALL), fix(T0 + 5 * MIN, CAFE), fix(T0 + 10 * MIN, CAFE)];
    expect(findOutlierFixes(fixes).size).toBe(0);
  });
});

describe("segment", () => {
  it("splits a day into stays at known places and a move between them", () => {
    const travel = [10, 15, 20, 25].map((m, i) => fix(T0 + 60 * MIN + m * MIN, HOME, 12, -3000 + i * 700, 3200 - i * 800));
    const fixes = [...stayAt(HOME, T0, T0 + 60 * MIN), ...travel, ...stayAt(HALL, T0 + 90 * MIN, T0 + 150 * MIN)];
    const { episodes } = segment(fixes, config.places);
    expect(episodes.map((e) => e.kind)).toEqual(["stay", "move", "stay"]);
    expect(episodes[0]!.placeId).toBe("home");
    expect(episodes[2]!.placeId).toBe("hall");
  });

  it("bridges a gap when the readings on both sides are at the same place", () => {
    const fixes = [...stayAt(HALL, T0, T0 + 30 * MIN), ...stayAt(HALL, T0 + 65 * MIN, T0 + 90 * MIN)];
    const { episodes } = segment(fixes, config.places);
    expect(episodes).toHaveLength(1);
    expect(episodes[0]!.bridgedGaps).toHaveLength(1);
  });
});

describe("reconstruct", () => {
  const calendar = (title: string, location: string, start: number, end: number): Observation => ({
    id: `cal-${title}`,
    source: "calendar",
    time: { at: start, end, clock: "planned" },
    text: title,
    label: `Calendar: ${title}`,
    meta: { location },
  });

  const day: Observation[] = [
    ...stayAt(HALL, T0, T0 + 90 * MIN),
    ...stayAt(HOME, T0 + 3 * 60 * MIN, T0 + 6 * 60 * MIN),
    calendar("Project Presentation", "Room 204", T0 + 30 * MIN, T0 + 75 * MIN),
    calendar("Lunch", "Canteen", T0 + 4 * 60 * MIN, T0 + 5 * 60 * MIN),
    {
      id: "voice-1",
      source: "voice",
      time: { at: T0 + 45 * MIN, clock: "system-event" },
      text: "We are in Seminar Hall B, not room 204",
      label: "Voice note",
      meta: {},
    },
    {
      id: "photo-wa",
      source: "photo",
      time: { at: T0 + 80 * MIN, clock: "received" },
      label: "Photo IMG-20261126-WA0001.jpg",
      meta: { fileName: "IMG-20261126-WA0001.jpg" },
    },
  ];

  it("is deterministic", () => {
    expect(JSON.stringify(reconstruct(day, config))).toBe(JSON.stringify(reconstruct([...day].reverse(), config)));
  });

  it("flags a calendar room that GPS and a voice note disagree with", () => {
    const g = reconstruct(day, config);
    const spatial = g.contradictions.find((c) => c.type === "spatial");
    expect(spatial).toBeDefined();
    expect(spatial!.disputedIds).toContain("cal-Project Presentation");
    expect(spatial!.favouredIds).toContain("voice-1");
  });

  it("keeps GPS noise and two-sided messages out of the case against the calendar", () => {
    const jump = fix(T0 + 52 * MIN, HALL, 130, -170, 30);
    const both: Observation = {
      id: "msg-both",
      source: "message",
      time: { at: T0 + 35 * MIN, clock: "message-sent" },
      text: "Seminar Hall B right? Calendar says 204",
      label: "Message",
      meta: { chat: "Team", sender: "Rohan" },
    };
    const g = reconstruct([...day, jump, both], config);
    const spatial = g.contradictions.find((c) => c.type === "spatial")!;
    expect(g.outlierFixIds).toContain(jump.id);
    expect(spatial.favouredIds).not.toContain(jump.id);
    expect(spatial.favouredIds).toContain("msg-both");
    expect(spatial.disputedIds).not.toContain("msg-both");
    const counted = Number(/(\d+) location readings/.exec(spatial.summary)?.[1]);
    const event = g.events.find((e) => e.id === spatial.eventId)!;
    const clean = event.observationIds.filter((id) => id.startsWith("fix-") && !g.outlierFixIds.includes(id));
    expect(counted).toBe(clean.length);
  });

  it("names geotagged photos separately when counting a stay's position fixes", () => {
    const photo: Observation = {
      id: "photo-geo",
      source: "photo",
      time: { at: T0 + 40 * MIN, clock: "exif" },
      geo: { lat: HALL.lat, lng: HALL.lng, accuracyM: 10 },
      label: "Photo",
      meta: {},
    };
    const g = reconstruct([...day, photo], config);
    const presence = g.claims.find((c) => c.rule === "place-model" && c.evidenceIds.includes("photo-geo"))!;
    const readings = presence.evidenceIds.filter((id) => id.startsWith("fix-")).length;
    expect(presence.statement).toContain(`(${readings} location readings and 1 geotagged photo)`);
  });

  it("marks a plan at another site as probably not having happened", () => {
    const g = reconstruct(day, config);
    expect(g.contradictions.some((c) => c.type === "existence")).toBe(true);
    expect(g.claims.some((c) => c.rule === "plan-unsupported" && c.label === "inference")).toBe(true);
  });

  it("never treats a forwarded photo's file time as its capture time", () => {
    const g = reconstruct(day, config);
    expect(g.contradictions.some((c) => c.type === "provenance" && c.disputedIds.includes("photo-wa"))).toBe(true);
    const taken = g.claims.find((c) => c.rule === "forwarded-capture-window")!;
    expect(taken.label).toBe("inference");
  });

  it("labels every claim as evidence or inference and backs it with observations", () => {
    const g = reconstruct(day, config);
    const ids = new Set(g.observations.map((o) => o.id));
    for (const c of g.claims) {
      expect(["evidence", "inference"]).toContain(c.label);
      expect(c.evidenceIds.length + c.counterEvidenceIds.length).toBeGreaterThan(0);
      for (const id of [...c.evidenceIds, ...c.counterEvidenceIds]) expect(ids.has(id)).toBe(true);
    }
  });
});

describe("reconstruct — plans", () => {
  const LAB: KnownPlace = { id: "lab", name: "Computer Lab 3", ...offset(ROOM.lat, ROOM.lng, 50, 30), radiusM: 15 };
  const places = { utcOffsetMinutes: 330, places: [HALL, ROOM, LAB, CAFE, HOME] };
  const plan = (id: string, title: string, location: string, start: number, end: number): Observation => ({
    id, source: "calendar", time: { at: start, end, clock: "planned" }, text: title, label: title, meta: { location },
  });
  const message = (id: string, at: number, text: string, extra: Record<string, string | boolean> = {}): Observation => ({
    id, source: "message", time: { at, clock: "message-sent" }, text, label: "Message", meta: { chat: "Class", sender: "Neha", outgoing: false, ...extra },
  });

  it("treats a plan as not happening when a message cancels it, even on the same site", () => {
    const day = [
      ...stayAt(CAFE, T0, T0 + 120 * MIN),
      plan("cal-hs", "HS101 Communication", "Seminar Hall B", T0 + 30 * MIN, T0 + 80 * MIN),
      message("m-cancel", T0 + 10 * MIN, "HS101 cancelled today"),
    ];
    const g = reconstruct(day, places);
    expect(g.events.some((e) => e.title.startsWith("HS101"))).toBe(false);
    const existence = g.contradictions.find((c) => c.type === "existence");
    expect(existence?.favouredIds).toContain("m-cancel");
  });

  it("never matches a plan at an unknown location to a known place", () => {
    const g = reconstruct([...stayAt(HOME, T0, T0 + 180 * MIN), plan("cal-movie", "Movie night", "PVR, Phoenix Mall", T0 + 60 * MIN, T0 + 150 * MIN)], places);
    expect(g.events[0]!.title).toBe("At Home");
    expect(g.contradictions.some((c) => c.type === "existence")).toBe(true);
  });

  it("splits one stay along back-to-back plans in rooms GPS can't separate", () => {
    const day = [
      ...stayAt(ROOM, T0, T0 + 120 * MIN),
      plan("cal-a", "CS302 Data Structures", "Room 204", T0, T0 + 55 * MIN),
      plan("cal-b", "CS310 Lab", "Computer Lab 3", T0 + 60 * MIN, T0 + 120 * MIN),
    ];
    const g = reconstruct(day, places);
    expect(g.events.map((e) => [e.title, e.placeId])).toEqual([
      ["CS302 Data Structures", "room"],
      ["CS310 Lab", "lab"],
    ]);
    expect(g.contradictions.filter((c) => c.type === "spatial")).toHaveLength(0);
    expect(g.claims.some((c) => c.rule === "plan-split" && c.label === "inference")).toBe(true);
  });

  it("needs positive evidence before saying something started late", () => {
    const onTime = reconstruct([...stayAt(HALL, T0 - 10 * MIN, T0 + 90 * MIN), plan("cal-p", "Project review", "Seminar Hall B", T0, T0 + 60 * MIN)], places);
    expect(onTime.contradictions.some((c) => c.type === "temporal")).toBe(false);

    const late = reconstruct(
      [...stayAt(HALL, T0 - 10 * MIN, T0 + 90 * MIN), plan("cal-p", "Project review", "Seminar Hall B", T0, T0 + 60 * MIN), message("m-late", T0 + 4 * MIN, "Prof is running late, starting around 10:15")],
      places,
    );
    expect(late.contradictions.find((c) => c.type === "temporal")?.favouredIds).toContain("m-late");
  });

  it("places forwarded photos where their caption says they were taken", () => {
    const day: Observation[] = [
      ...stayAt(CAFE, T0, T0 + 60 * MIN),
      ...stayAt(HOME, T0 + 4 * 60 * MIN, T0 + 6 * 60 * MIN),
      { id: "p-fwd", source: "photo", time: { at: T0 + 5 * 60 * MIN, clock: "received" }, label: "Photo", meta: { fileName: "IMG-20261126-WA0010.jpg" } },
      message("m-photo", T0 + 5 * 60 * MIN, "Pics from the canteen!", { attachment: "IMG-20261126-WA0010.jpg" }),
    ];
    const g = reconstruct(day, places);
    const cafeEvent = g.events.find((e) => e.placeId === "cafe")!;
    expect(cafeEvent.observationIds).toContain("p-fwd");
    expect(g.claims.some((c) => c.rule === "caption-place")).toBe(true);
  });
});

describe("calibration", () => {
  const params = { rule: { a: 1.7, b: 0.4, n: 100 } };

  it("uncalibrate recovers the raw score", () => {
    for (const p of [0.2, 0.55, 0.71, 0.9]) expect(uncalibrate("rule", calibrate("rule", p, params), params)).toBeCloseTo(p, 6);
  });

  it("leaves rules without fitted parameters unchanged", () => {
    expect(calibrate("other", 0.7, params)).toBe(0.7);
    expect(uncalibrate("other", 0.7, params)).toBe(0.7);
  });
});
