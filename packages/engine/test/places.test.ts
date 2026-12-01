import { describe, expect, it } from "vitest";
import { suggestPlaces } from "../src/places";
import type { KnownPlace, Observation } from "../src/types";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 26, 3, 30);
const offset = (lat: number, lng: number, n: number, e: number) => ({
  lat: lat + n / 111_320,
  lng: lng + e / (111_320 * Math.cos((lat * Math.PI) / 180)),
});

const HOME: KnownPlace = { id: "home", name: "Home", lat: 18.566, lng: 73.81, radiusM: 40 };
const GYM = { lat: 18.55, lng: 73.83 };

let seq = 0;
const fix = (at: number, p: { lat: number; lng: number }, n = 0, e = 0, accuracyM = 20): Observation => ({
  id: `f${++seq}`,
  source: "location",
  time: { at, clock: "system-event" },
  geo: { ...offset(p.lat, p.lng, n, e), accuracyM },
  label: "Location reading",
  meta: {},
});
const stay = (p: { lat: number; lng: number }, from: number, minutes: number, accuracyM = 20) =>
  Array.from({ length: minutes / 5 + 1 }, (_, k) => fix(from + k * 5 * MIN, p, (k % 3) * 8 - 8, (k % 2) * 10 - 5, accuracyM));

describe("suggestPlaces", () => {
  it("suggests an unnamed place you spent time at, merging repeat visits", () => {
    const obs = [...stay(HOME, T0, 60), ...stay(GYM, T0 + 90 * MIN, 30), ...stay(HOME, T0 + 150 * MIN, 60), ...stay(GYM, T0 + 240 * MIN, 25)];
    const [gym, ...rest] = suggestPlaces(obs, [HOME]);
    expect(rest).toEqual([]);
    expect(gym).toMatchObject({ visits: 2, minutes: 55 });
    expect(Math.abs(gym!.lat - GYM.lat) * 111_320).toBeLessThan(15);
    expect(gym!.radiusM).toBeGreaterThanOrEqual(25);
  });

  it("ignores stays at named places, short stops and poor readings", () => {
    const obs = [...stay(HOME, T0, 60), ...stay(GYM, T0 + 90 * MIN, 5), ...stay({ lat: 18.54, lng: 73.84 }, T0 + 120 * MIN, 40, 400)];
    expect(suggestPlaces(obs, [HOME])).toEqual([]);
  });

  it("still suggests a spot a short walk outside a named place", () => {
    const GATE: KnownPlace = { id: "gate", name: "Main Gate", lat: 18.531, lng: 73.847, radiusM: 60 };
    const library = offset(GATE.lat, GATE.lng, 115, -55); // ≈127 m from the gate's centre
    expect(suggestPlaces(stay(library, T0, 25), [GATE])).toHaveLength(1);
  });

  it("finds the named place again once it is removed", () => {
    expect(suggestPlaces(stay(HOME, T0, 60), [])).toHaveLength(1);
  });
});

describe("suggestPlaces with photos", () => {
  const camera = (at: number, p: { lat: number; lng: number }): Observation => ({
    id: `p${++seq}`,
    source: "photo",
    time: { at, clock: "exif" },
    geo: { ...p, accuracyM: 10 },
    label: "Photo",
    meta: {},
  });

  it("suggests a spot photographed over an hour, with no location log", () => {
    const [cafe, ...rest] = suggestPlaces([0, 25, 50, 70].map((m) => camera(T0 + m * MIN, GYM)), []);
    expect(rest).toEqual([]);
    expect(cafe).toMatchObject({ visits: 1, minutes: 70 });
  });

  it("doesn't count days between two photos of the same spot as time spent there", () => {
    expect(suggestPlaces([camera(T0, GYM), camera(T0 + 2 * 86_400_000, GYM)], [])).toEqual([]);
  });
});
