import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reconstruct } from "@lifecache/engine";
import { presentationDay, writePack } from "@lifecache/lifesim";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { stayPointTimeline } from "../src/baselines";
import { loadPack, type LoadedPack } from "../src/loadPack";
import { scoreEngineExtras, scoreSystem, type Truth } from "../src/metrics";

/** Regression guard: the demo day must stay fully reconstructed as the engine evolves. */
describe("demo day (seed 42, every hidden problem)", () => {
  let dir: string;
  let pack: LoadedPack;
  let truth: Truth;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "lifecache-bench-"));
    await writePack(presentationDay({ seed: 42 }), dir, { audio: true });
    pack = await loadPack(dir);
    truth = JSON.parse(await readFile(join(dir, "truth", "truth.json"), "utf8"));
  }, 60_000);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("reads every evidence file the generator wrote", () => {
    const linked = new Set(truth.evidenceLinks.map((l) => l.ref));
    const loaded = new Set(pack.observations.map((o) => o.id));
    for (const ref of linked) expect(loaded.has(ref)).toBe(true);
  });

  it("finds every event at the right place and catches every hidden problem", () => {
    const graph = reconstruct(pack.observations, pack.config);
    const events = graph.events.map((e) => ({ ...e, kind: e.kind === "commute" ? ("commute" as const) : ("stay" as const) }));
    const score = scoreSystem(events, truth, []);
    expect(score.eventF1).toBe(1);
    expect(score.placeAccuracy).toBe(1);
    const extras = scoreEngineExtras(graph, truth);
    expect(extras.contradictionRecall).toBe(1);
    expect(extras.contradictionPrecision).toBe(1);
    expect(extras.gapBridged).toBe(true);
  });

  it("beats classic stay-point detection", () => {
    const graph = reconstruct(pack.observations, pack.config);
    const engineEvents = graph.events.map((e) => ({ ...e, kind: e.kind === "commute" ? ("commute" as const) : ("stay" as const) }));
    const engine = scoreSystem(engineEvents, truth, []);
    const baseline = scoreSystem(stayPointTimeline(pack.observations, pack.config), truth, []);
    expect(engine.eventF1).toBeGreaterThan(baseline.eventF1);
    expect(engine.attributionAccuracy).toBeGreaterThan(baseline.attributionAccuracy);
  });
});

describe.each([
  ["class day", "class" as const, 1],
  ["trip day", "trip" as const, 0.8],
])("%s demo (seed 42, every hidden problem)", (_, scenario, minF1) => {
  let dir: string;
  let pack: LoadedPack;
  let truth: Truth;

  beforeAll(async () => {
    const { classDay, tripDay } = await import("@lifecache/lifesim");
    dir = await mkdtemp(join(tmpdir(), `lifecache-${scenario}-`));
    await writePack((scenario === "class" ? classDay : tripDay)({ seed: 42 }), dir, { audio: true });
    pack = await loadPack(dir);
    truth = JSON.parse(await readFile(join(dir, "truth", "truth.json"), "utf8"));
  }, 60_000);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("catches every hidden problem with no false alarms", () => {
    const graph = reconstruct(pack.observations, pack.config);
    const extras = scoreEngineExtras(graph, truth);
    expect(extras.contradictionRecall).toBe(1);
    expect(extras.contradictionPrecision).toBe(1);
    if (extras.honestWhenPhoneOff !== null) expect(extras.honestWhenPhoneOff).toBe(true);
    const events = graph.events.map((e) => ({ ...e, kind: e.kind === "commute" ? ("commute" as const) : ("stay" as const) }));
    expect(scoreSystem(events, truth, []).eventF1).toBeGreaterThanOrEqual(minF1);
  });
});
