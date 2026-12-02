import { describe, expect, it } from "vitest";
import type { Claim, Contradiction, EngineConfig, ExperienceGraph, LifeEvent, Observation } from "@lifecache/engine";
import { buildTimeline, countDayTones, filterDayParts } from "../../../apps/mobile/lib/timeline";

const IST = 330;
const ist = (h: number, m = 0) => Date.UTC(2026, 10, 26, h, m) - IST * 60_000;

const config: EngineConfig = {
  utcOffsetMinutes: IST,
  places: [{ id: "hall", name: "Seminar Hall B", lat: 18.532, lng: 73.848, radiusM: 25 }],
};

const obs: Observation[] = [
  { id: "p1", source: "photo", time: { at: ist(10, 10), clock: "exif" }, label: "Photo", meta: {} },
];

const events: LifeEvent[] = [
  { id: "ev-commute", kind: "commute", title: "Travel to Campus", start: ist(9, 10), end: ist(9, 35), observationIds: [], people: [], confidence: 0.7 },
  { id: "ev-pres", kind: "stay", title: "Presentation", start: ist(10, 0), end: ist(11, 15), placeId: "hall", observationIds: ["p1"], people: [], confidence: 0.85 },
  { id: "ev-home", kind: "stay", title: "At Home", start: ist(14, 0), end: ist(16, 0), observationIds: [], people: [], confidence: 0.9 },
];

const claims: Claim[] = [
  { id: "c1", eventId: "ev-pres", type: "action", statement: "Took a photo", at: ist(10, 10), label: "evidence", rule: "exif-capture", evidenceIds: ["p1"], counterEvidenceIds: [], confidence: 0.95 },
  { id: "c2", eventId: "ev-pres", type: "arrival", statement: "Probably arrived around 09:58", at: ist(9, 58), label: "inference", rule: "bridge-gap", evidenceIds: [], counterEvidenceIds: [], confidence: 0.7 },
];

const contradictions: Contradiction[] = [
  { id: "cx1", type: "spatial", eventId: "ev-pres", summary: "Calendar said Room 204", favouredIds: ["p1"], disputedIds: [], reason: "GPS" },
];

const graph: ExperienceGraph = { observations: obs, episodes: [], events, claims, contradictions, outlierFixIds: [] };

describe("timeline tone filtering", () => {
  const parts = buildTimeline(graph, config, events, ist(0));

  it("counts matching events across all, evidence, inferred and conflict filters", () => {
    expect(countDayTones(parts)).toEqual({
      all: 3,
      evidence: 2, // ev-pres (has photo moment) + ev-home (evidence tone)
      inferred: 2, // ev-commute (inferred tone) + ev-pres (has bridge-gap inference)
      conflict: 1, // ev-pres (spatial contradiction)
    });
  });

  it("filters out non-matching events and empty day sections", () => {
    const conflicts = filterDayParts(parts, "conflict");
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.label).toBe("Morning");
    expect(conflicts[0]!.events.map((e) => e.event.id)).toEqual(["ev-pres"]);
    expect(conflicts[0]!.from).toBe(ist(10, 0));

    const inferred = filterDayParts(parts, "inferred");
    expect(inferred.map((p) => p.label)).toEqual(["Morning"]);
    expect(inferred[0]!.events.map((e) => e.event.id)).toEqual(["ev-commute", "ev-pres"]);
  });
});
