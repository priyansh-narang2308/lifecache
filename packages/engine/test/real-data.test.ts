import { describe, expect, it } from "vitest";
import { momentTitle } from "../src/events";
import { reconstruct } from "../src/reconstruct";
import { templateNarration, validateNarration } from "../src/narrate";
import type { EngineConfig, KnownPlace, Observation } from "../src/types";

/**
 * A real phone's data is sparse and unlabelled: photos with and without GPS,
 * days apart, often before any place has been named.
 */
const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 10, 4, 30); // 10:00 IST

const offset = (p: { lat: number; lng: number }, n: number, e: number) => ({
  lat: p.lat + n / 111_320,
  lng: p.lng + e / (111_320 * Math.cos((p.lat * Math.PI) / 180)),
});

const PARK = { lat: 18.52, lng: 73.86 };
const HOME: KnownPlace = { id: "home", name: "Home", lat: 18.566, lng: 73.81, radiusM: 40 };

let seq = 0;
const photo = (at: number, where?: { lat: number; lng: number }): Observation => ({
  id: `photo-${++seq}`,
  source: "photo",
  time: { at, clock: "exif" },
  ...(where ? { geo: { ...where, accuracyM: 10 } } : {}),
  label: `Photo ${seq}`,
  meta: {},
});
const screenshot = (at: number): Observation => ({
  id: `shot-${++seq}`,
  source: "screenshot",
  time: { at, clock: "system-event" },
  label: `Screenshot ${seq}`,
  meta: {},
});

const none: EngineConfig = { utcOffsetMinutes: 330, places: [] };

describe("real phone data", () => {
  it("turns geotagged photos with no named places into a stay somewhere unnamed", () => {
    const obs = [0, 20, 45, 70].map((m, k) => photo(T0 + m * MIN, offset(PARK, k * 15, -k * 10)));
    const graph = reconstruct(obs, none);
    expect(graph.events).toHaveLength(1);
    expect(graph.events[0]).toMatchObject({ kind: "stay", title: "Somewhere you haven't named", start: T0, end: T0 + 70 * MIN });
    expect(graph.events[0]!.observationIds).toHaveLength(4);
    expect(graph.events.every((e) => Number.isFinite(e.confidence))).toBe(true);
  });

  it("names an unnamed stay by the named place it is near", () => {
    const nearHome = offset(HOME, 600, 0);
    const obs = [0, 15, 30].map((m) => photo(T0 + m * MIN, nearHome));
    const graph = reconstruct(obs, { ...none, places: [HOME] });
    expect(graph.events.map((e) => e.title)).toEqual(["Near Home"]);
  });

  it("keeps visits on different days apart instead of one week-long stay", () => {
    const obs = [photo(T0, HOME), photo(T0 + 10 * MIN, HOME), photo(T0 + 3 * DAY, HOME), photo(T0 + 3 * DAY + 5 * MIN, HOME)];
    const graph = reconstruct(obs, { ...none, places: [HOME] });
    expect(graph.events.map((e) => [e.title, e.end - e.start])).toEqual([
      ["At Home", 10 * MIN],
      ["At Home", 5 * MIN],
    ]);
  });

  it("shows photos without GPS and screenshots as moments instead of dropping them", () => {
    const obs = [photo(T0), photo(T0 + 10 * MIN), screenshot(T0 + 30 * MIN), photo(T0 + 5 * 60 * MIN)];
    const graph = reconstruct(obs, none);
    expect(graph.events.map((e) => [e.kind, e.title])).toEqual([
      ["moment", "2 photos and a screenshot"],
      ["moment", "A photo"],
    ]);
    expect(graph.claims.filter((c) => c.rule === "exif-capture")).toHaveLength(3);
  });

  it("places a moment between stays in time order and narrates it", () => {
    const obs = [
      ...[0, 10, 20].map((m) => photo(T0 + m * MIN, PARK)),
      screenshot(T0 + 3 * 60 * MIN),
      ...[0, 10, 20].map((m) => photo(T0 + 6 * 60 * MIN + m * MIN, PARK)),
    ];
    const graph = reconstruct(obs, none);
    expect(graph.events.map((e) => e.kind)).toEqual(["stay", "moment", "stay"]);
    const config = none;
    const answer = { question: { text: "", placeIds: [], excludedPlaceIds: [], people: [], topics: [], asks: "what" as const }, status: "answered" as const, eventIds: graph.events.map((e) => e.id) };
    const sentences = templateNarration(answer, graph, config);
    expect(sentences.some((s) => s.text.includes("screenshot"))).toBe(true);
    expect(validateNarration(sentences, graph, config)).toEqual([]);
  });

  it("doesn't estimate arrivals across days or call gaps between photos location gaps", () => {
    const day1 = [0, 30, 60].map((m) => photo(T0 + m * MIN, PARK));
    const day3 = [0, 40, 80].map((m) => photo(T0 + 2 * DAY + m * MIN, offset(PARK, 0, 2_000)));
    const graph = reconstruct([...day1, ...day3], none);
    expect(graph.events).toHaveLength(2);
    expect(graph.claims.filter((c) => c.type === "arrival" || c.type === "departure")).toEqual([]);
    expect(graph.claims.filter((c) => c.rule === "bridge-gap")).toEqual([]);
  });

  it("shows a calendar entry nothing else covers as a plan, not as something that didn't happen", () => {
    const meeting: Observation = {
      id: "cal-1",
      source: "calendar",
      time: { at: T0 + DAY, end: T0 + DAY + 30 * MIN, clock: "planned" },
      text: "Design review",
      label: "Calendar: Design review",
      meta: { location: "Room 4" },
    };
    const graph = reconstruct([...[0, 20, 40].map((m) => photo(T0 + m * MIN, PARK)), meeting], none);
    const planned = graph.events.find((e) => e.kind === "planned")!;
    expect(planned).toMatchObject({ title: "Design review", start: T0 + DAY });
    const rules = graph.claims.filter((c) => c.eventId === planned.id).map((c) => c.rule);
    expect(rules).toEqual(["calendar-entry", "plan-unverified"]);
    expect(graph.claims.some((c) => c.rule === "plan-unsupported")).toBe(false);
    // Not filed under the newest event, a day earlier.
    expect(graph.claims.filter((c) => c.evidenceIds.includes("cal-1")).every((c) => c.eventId === planned.id)).toBe(true);

    const answer = { question: { text: "", placeIds: [], excludedPlaceIds: [], people: [], topics: [], asks: "what" as const }, status: "answered" as const, eventIds: [planned.id] };
    const sentences = templateNarration(answer, graph, none);
    expect(sentences.map((s) => s.text)).toEqual(["Your calendar had Design review from 10:00 to 10:30; nothing on the phone confirms or rules it out."]);
    expect(validateNarration(sentences, graph, none)).toEqual([]);
  });

  it("finds stays inside a continuous location log when nothing is named yet", () => {
    const LIB = offset(PARK, 4_000, 0);
    const reading = (at: number, where: { lat: number; lng: number }): Observation => ({
      id: `fix-${++seq}`,
      source: "location",
      time: { at, clock: "system-event" },
      geo: { ...where, accuracyM: 20 },
      label: "Location reading",
      meta: {},
    });
    const every5 = (from: number, minutes: number, where: { lat: number; lng: number }) =>
      Array.from({ length: minutes / 5 }, (_, k) => reading(from + k * 5 * MIN, where));
    const walk = Array.from({ length: 6 }, (_, k) => reading(T0 + 60 * MIN + k * 5 * MIN, offset(PARK, ((k + 1) * 4_000) / 7, 0)));
    const graph = reconstruct([...every5(T0, 60, PARK), ...walk, ...every5(T0 + 90 * MIN, 120, LIB)], none);
    expect(graph.events.map((e) => e.kind)).toEqual(["stay", "commute", "stay"]);
    expect(graph.events.map((e) => e.title)).toEqual([
      "Somewhere you haven't named",
      "On the move",
      "Somewhere you haven't named",
    ]);
  });

  it("titles moments by what they hold", () => {
    expect(momentTitle([screenshot(T0)])).toBe("A screenshot");
    expect(momentTitle([photo(T0), photo(T0), screenshot(T0)])).toBe("2 photos and a screenshot");
  });
});
