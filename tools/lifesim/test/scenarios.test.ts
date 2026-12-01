import { describe, expect, it } from "vitest";
import type { DayPack, Evidence } from "../src/model.js";
import { classDay } from "../src/scenarios/classDay.js";
import { presentationDay } from "../src/scenarios/presentationDay.js";
import { tripDay } from "../src/scenarios/tripDay.js";

const of = <S extends Evidence["source"]>(pack: DayPack, source: S) =>
  pack.evidence.filter((e): e is Extract<Evidence, { source: S }> => e.source === source);

const scenarios = {
  presentation: (seed: number) => presentationDay({ seed }),
  class: (seed: number) => classDay({ seed }),
  trip: (seed: number) => tripDay({ seed }),
};

describe.each(Object.entries(scenarios))("%s day", (_, make) => {
  it("is deterministic per seed", () => {
    expect(JSON.stringify(make(5))).toBe(JSON.stringify(make(5)));
    expect(JSON.stringify(make(5))).not.toBe(JSON.stringify(make(6)));
  });

  it("has ordered, non-overlapping truth events and valid evidence links", () => {
    const pack = make(42);
    for (let i = 1; i < pack.truth.length; i++) expect(pack.truth[i]!.start).toBeGreaterThanOrEqual(pack.truth[i - 1]!.end);
    const ids = new Set(pack.truth.map((e) => e.id));
    for (const e of pack.evidence) if (e.truthEventId) expect(ids.has(e.truthEventId)).toBe(true);
    const evidenceIds = new Set(pack.evidence.map((e) => e.id));
    for (const a of pack.anomalies) for (const id of a.evidenceIds) expect(evidenceIds.has(id)).toBe(true);
  });

  it("puts every location fix and camera photo inside its true event", () => {
    const pack = make(42);
    const event = (id?: string) => pack.truth.find((e) => e.id === id)!;
    for (const f of of(pack, "location")) expect(f.t).toBeGreaterThanOrEqual(event(f.truthEventId).start);
    for (const p of of(pack, "photo")) {
      const e = event(p.truthEventId);
      expect(p.capturedAt).toBeGreaterThanOrEqual(e.start);
      expect(p.capturedAt).toBeLessThan(e.end);
    }
  });
});

describe("class day", () => {
  it("keeps a cancelled class in the calendar but not in the truth", () => {
    const pack = classDay({ seed: 42, anomalies: "all" });
    expect(of(pack, "calendar").some((c) => c.title.startsWith("HS101"))).toBe(true);
    expect(pack.truth.some((e) => e.title.startsWith("HS101 cancelled"))).toBe(true);
    expect(pack.anomalies.map((a) => a.kind)).toContain("class_cancelled");
  });
});

describe("trip day", () => {
  it("records nothing while the phone is dead", () => {
    const pack = tripDay({ seed: 42, anomalies: "all" });
    const dead = pack.anomalies.find((a) => a.kind === "phone_dead")!.window!;
    const recorded = [
      ...of(pack, "location").map((f) => f.t),
      ...of(pack, "usage").map((u) => u.start),
      ...of(pack, "photo").filter((p) => p.origin === "camera").map((p) => p.capturedAt),
    ];
    expect(recorded.filter((t) => t >= dead.start && t < dead.end)).toHaveLength(0);
  });
});
