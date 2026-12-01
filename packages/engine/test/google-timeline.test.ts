import { describe, expect, it } from "vitest";
import { parseGoogleTimeline, parseLatLng } from "../src/importers/google-timeline";

const T = Date.parse("2026-10-19T04:30:00.000Z"); // 10:00 IST
const iso = (minutes: number) => new Date(T + minutes * 60_000).toISOString();

describe("parseLatLng", () => {
  it("reads every way Google writes a coordinate", () => {
    expect(parseLatLng("18.5204°, 73.8567°")).toEqual({ lat: 18.5204, lng: 73.8567 });
    expect(parseLatLng("geo:18.5204,73.8567")).toEqual({ lat: 18.5204, lng: 73.8567 });
    expect(parseLatLng("-33.8688, 151.2093")).toEqual({ lat: -33.8688, lng: 151.2093 });
    expect(parseLatLng("not a place")).toBeUndefined();
    expect(parseLatLng("123, 456")).toBeUndefined();
  });
});

describe("parseGoogleTimeline", () => {
  it("reads the Android phone export: visits become readings every 10 minutes, raw signals are kept", () => {
    const { format, observations } = parseGoogleTimeline({
      semanticSegments: [
        {
          startTime: iso(0),
          endTime: iso(30),
          visit: { topCandidate: { semanticType: "WORK", placeLocation: { latLng: "18.5204°, 73.8567°" } } },
        },
        { startTime: iso(30), endTime: iso(50), timelinePath: [{ point: "18.53°, 73.86°", time: iso(40) }] },
      ],
      rawSignals: [{ position: { LatLng: "18.54°, 73.87°", accuracyMeters: 12, timestamp: iso(55) } }],
    });
    expect(format).toBe("phone-android");
    expect(observations.map((o) => (o.time.at - T) / 60_000)).toEqual([0, 10, 20, 30, 40, 55]);
    expect(observations[0]).toMatchObject({ id: `google-timeline/${T}`, source: "location", geo: { lat: 18.5204, lng: 73.8567, accuracyM: 25 }, meta: { place: "work" } });
    expect(observations[5]!.geo).toEqual({ lat: 18.54, lng: 73.87, accuracyM: 12 });
  });

  it("reads the iPhone export, where path points are minutes after the segment's start", () => {
    const { format, observations } = parseGoogleTimeline([
      { startTime: iso(0), endTime: iso(20), visit: { topCandidate: { placeLocation: "geo:18.5204,73.8567" } } },
      { startTime: iso(20), endTime: iso(40), timelinePath: [{ point: "geo:18.53,73.86", durationMinutesOffsetFromStartTime: "15" }] },
    ]);
    expect(format).toBe("phone-ios");
    expect(observations.map((o) => (o.time.at - T) / 60_000)).toEqual([0, 10, 20, 35]);
  });

  it("reads Takeout Records.json in either timestamp style", () => {
    const { format, observations } = parseGoogleTimeline({
      locations: [
        { latitudeE7: 185204000, longitudeE7: 738567000, accuracy: 20, timestamp: iso(0) },
        { latitudeE7: 185205000, longitudeE7: 738568000, timestampMs: String(T + 5 * 60_000) },
      ],
    });
    expect(format).toBe("records");
    expect(observations.map((o) => o.geo)).toEqual([
      { lat: 18.5204, lng: 73.8567, accuracyM: 20 },
      { lat: 18.5205, lng: 73.8568 },
    ]);
  });

  it("reads Semantic Location History with the visited place's name", () => {
    const { format, observations } = parseGoogleTimeline({
      timelineObjects: [
        { placeVisit: { location: { latitudeE7: 185204000, longitudeE7: 738567000, name: "Blue Tokai" }, duration: { startTimestamp: iso(0), endTimestamp: iso(15) } } },
        { activitySegment: { simplifiedRawPath: { points: [{ latE7: 185300000, lngE7: 738600000, timestamp: iso(25) }] } } },
      ],
    });
    expect(format).toBe("semantic");
    expect(observations.map((o) => o.meta.place)).toEqual(["Blue Tokai", "Blue Tokai", "Blue Tokai", undefined]);
  });

  it("leaves out old readings, thins bursts and recognises files that aren't exports", () => {
    const { observations, skipped } = parseGoogleTimeline(
      { locations: [0, 0.5, 1, 30].map((m) => ({ latitudeE7: 185204000, longitudeE7: 738567000, timestamp: iso(m - 10) })) },
      { since: T - 9.75 * 60_000 },
    );
    expect(skipped).toBe(1); // the reading 10 minutes before
    expect(observations.map((o) => (o.time.at - T) / 60_000)).toEqual([-9.5, 20]);
    expect(parseGoogleTimeline({ hello: "world" })).toEqual({ format: undefined, observations: [], skipped: 0 });
  });
});
