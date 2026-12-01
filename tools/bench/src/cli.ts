import { readdir, readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  answerQuestion,
  band,
  CALIBRATION,
  fitPlatt,
  knownPeople,
  localClock,
  narrate,
  parseQuestion,
  reconstruct,
  validateNarration,
  type ExperienceGraph,
  type PlattParams,
} from "@lifecache/engine";
import { calendarTimeline, stayPointTimeline, type ScoredEvent } from "./baselines";
import { loadPack, type LoadedPack } from "./loadPack";
import { labelledClaims, scoreEngineExtras, scoreSystem, type EngineExtras, type SystemScore, type Truth } from "./metrics";

const { values } = parseArgs({
  options: {
    packs: { type: "string" },
    show: { type: "string" },
    fit: { type: "boolean", default: false },
  },
});

const repoRoot = resolve(import.meta.dirname, "../../..");
// pnpm runs this from the package folder; paths given on the command line are from where you typed it.
const here = process.env.INIT_CWD ?? process.cwd();

async function packDirs(root: string): Promise<string[]> {
  const entries = await readdir(root);
  const dirs: string[] = [];
  for (const name of entries.sort()) {
    const dir = join(root, name);
    if ((await stat(dir)).isDirectory() && (await stat(join(dir, "manifest.json")).catch(() => null))) dirs.push(dir);
  }
  return dirs;
}

/** Stays and journeys; moments and lone plans aren't part of the truth timeline. */
function engineEvents(graph: ExperienceGraph): ScoredEvent[] {
  return graph.events.filter((e) => e.kind === "stay" || e.kind === "commute").map((e) => ({
    start: e.start,
    end: e.end,
    placeId: e.placeId,
    kind: e.kind === "commute" ? "commute" : "stay",
    observationIds: e.observationIds,
  }));
}

function engineInstants(graph: ExperienceGraph) {
  const place = new Map(graph.events.map((e) => [e.id, e.placeId]));
  return graph.claims
    .filter((c) => c.type === "arrival" || c.type === "departure")
    .map((c) => ({ kind: c.type as "arrival" | "departure", at: c.at, placeId: place.get(c.eventId) }));
}

function boundaryInstants(events: ScoredEvent[]) {
  const stays = events.filter((e) => e.kind === "stay");
  return stays.flatMap((e, i) => [
    ...(i > 0 ? [{ kind: "arrival" as const, at: e.start, placeId: e.placeId }] : []),
    ...(i < stays.length - 1 ? [{ kind: "departure" as const, at: e.end, placeId: e.placeId }] : []),
  ]);
}

interface PackResult {
  pack: string;
  anomalies: string[];
  engine: SystemScore & EngineExtras;
  stayPoint: SystemScore;
  calendar: SystemScore;
  narration: NarrationScore;
}

interface NarrationScore {
  answers: number;
  sentences: number;
  /** Sentences that pass the citation validator. */
  faithful: number;
}

/**
 * Ask about the whole day and about each event (as if a week later), narrate each
 * answer, and count the sentences that pass the citation validator.
 */
function scoreNarration(graph: ExperienceGraph, pack: LoadedPack): NarrationScore {
  const DAY = 86_400_000;
  const tz = pack.config.utcOffsetMinutes * 60_000;
  const midnight = Math.floor((graph.events[0]!.start + tz) / DAY) * DAY - tz;
  const ctx = { now: midnight + 6 * DAY + 18 * 3_600_000, utcOffsetMinutes: pack.config.utcOffsetMinutes, places: pack.config.places, people: knownPeople(graph) };
  const questions = ["What did I do last week?", ...graph.events.map((e) => `What about ${e.title}?`)];
  const score: NarrationScore = { answers: 0, sentences: 0, faithful: 0 };
  for (const q of questions) {
    const answer = answerQuestion(graph, parseQuestion(q, ctx));
    if (answer.status === "nothing-then") continue;
    const { sentences } = narrate(answer, graph, pack.config);
    score.answers += 1;
    score.sentences += sentences.length;
    score.faithful += sentences.filter((s) => validateNarration([s], graph, pack.config).length === 0).length;
  }
  return score;
}

async function evaluate(pack: LoadedPack): Promise<{ result: PackResult; graph: ExperienceGraph }> {
  const truth: Truth = JSON.parse(await readFile(join(pack.dir, "truth", "truth.json"), "utf8"));
  const graph = reconstruct(pack.observations, pack.config);
  const stayPoint = stayPointTimeline(pack.observations, pack.config);
  const calendar = calendarTimeline(pack.observations, pack.config);
  return {
    graph,
    result: {
      pack: pack.dir.split("/").pop()!,
      anomalies: truth.anomalies.map((a) => a.kind),
      engine: { ...scoreSystem(engineEvents(graph), truth, engineInstants(graph)), ...scoreEngineExtras(graph, truth) },
      stayPoint: scoreSystem(stayPoint, truth, boundaryInstants(stayPoint)),
      calendar: scoreSystem(calendar, truth, boundaryInstants(calendar)),
      narration: scoreNarration(graph, pack),
    },
  };
}

function printTimeline(graph: ExperienceGraph, pack: LoadedPack): void {
  const tz = pack.config.utcOffsetMinutes;
  const t = (ms: number) => localClock(ms, tz);
  console.log(`\nReconstructed timeline — ${pack.dir.split("/").pop()}\n`);
  for (const event of graph.events) {
    console.log(`■ ${t(event.start)}–${t(event.end)}  ${event.title}  [${band(event.confidence)} ${Math.round(event.confidence * 100)}%]${event.people.length ? `  with ${event.people.join(", ")}` : ""}`);
    for (const c of graph.claims.filter((c) => c.eventId === event.id && c.type !== "presence")) {
      const tag = c.label === "evidence" ? "EVIDENCE " : "INFERENCE";
      console.log(`    ${t(c.at)}  ${tag}  ${c.statement}  (${c.rule}, ${band(c.confidence)})`);
    }
    for (const c of graph.claims.filter((c) => c.eventId === event.id && c.rule === "bridge-gap")) {
      console.log(`    ${t(c.at)}  INFERENCE  ${c.statement}  (${c.rule}, ${band(c.confidence)})`);
    }
    for (const x of graph.contradictions.filter((x) => x.eventId === event.id)) {
      console.log(`    ⚠ ${x.type.toUpperCase()}: ${x.summary}`);
    }
  }
}

const pct = (x: number) => (Number.isNaN(x) ? "  n/a" : `${(x * 100).toFixed(0).padStart(4)}%`);
const num = (x: number) => (Number.isNaN(x) ? "n/a" : x.toFixed(1).padStart(5));
const mean = (xs: number[]) => xs.filter((x) => !Number.isNaN(x)).reduce((s, x, _, a) => s + x / a.length, 0);

function printSummary(results: PackResult[]): void {
  const rows: [string, (s: SystemScore) => number, (x: number) => string][] = [
    ["Event F1 (IoU ≥ 0.5)", (s) => s.eventF1, pct],
    ["Event precision", (s) => s.eventPrecision, pct],
    ["Event recall", (s) => s.eventRecall, pct],
    ["Median boundary error (min)", (s) => s.medianBoundaryErrorMin, num],
    ["Correct place (matched events)", (s) => s.placeAccuracy, pct],
    ["Evidence attributed correctly", (s) => s.attributionAccuracy, pct],
    ["Arrivals/departures within 10 min", (s) => s.instantHitRate, pct],
  ];
  console.log(`\nBenchmark — ${results.length} synthetic day${results.length > 1 ? "s" : ""} (oracle perception, labelled places)\n`);
  console.log(`${"Metric".padEnd(36)}  LifeCache  Stay-point  Calendar`);
  for (const [name, get, fmt] of rows) {
    const cols = [results.map((r) => get(r.engine)), results.map((r) => get(r.stayPoint)), results.map((r) => get(r.calendar))].map(mean);
    console.log(`${name.padEnd(36)}  ${fmt(cols[0]!).padStart(9)}  ${fmt(cols[1]!).padStart(10)}  ${fmt(cols[2]!).padStart(8)}`);
  }
  const e = results.map((r) => r.engine);
  const gaps = e.filter((x) => x.gapBridged !== null);
  console.log(`\nLifeCache only`);
  console.log(`  Contradictions found (recall)       ${pct(mean(e.map((x) => x.contradictionRecall)))}   (baselines: 0%)`);
  console.log(`  Contradiction precision             ${pct(mean(e.map((x) => x.contradictionPrecision)))}`);
  console.log(`  Location gaps bridged               ${gaps.filter((x) => x.gapBridged).length}/${gaps.length}`);
  const dead = e.filter((x) => x.honestWhenPhoneOff !== null);
  if (dead.length) console.log(`  Honest while the phone was off      ${dead.filter((x) => x.honestWhenPhoneOff).length}/${dead.length}`);
  console.log(`  Claim accuracy (place/arrive/leave) ${pct(mean(e.map((x) => x.claimAccuracy)))}  over ${e.reduce((s, x) => s + x.claimsScored, 0)} claims`);
  const heldOut = results.filter((r) => !CALIBRATION.fittedOn.includes(r.pack)).map((r) => r.engine);
  if (heldOut.length) {
    console.log(
      `  Brier score, ${heldOut.length} held-out days     ${mean(heldOut.map((x) => x.brier)).toFixed(3)}  vs ${mean(heldOut.map((x) => x.brierConstant)).toFixed(3)} for a constant guess (lower = better)`,
    );
  }
  const n = results.reduce((s, r) => ({ answers: s.answers + r.narration.answers, sentences: s.sentences + r.narration.sentences, faithful: s.faithful + r.narration.faithful }), { answers: 0, sentences: 0, faithful: 0 });
  console.log(`  Narration faithfulness              ${pct(n.sentences ? n.faithful / n.sentences : NaN)}  of ${n.sentences} sentences in ${n.answers} answers pass the citation validator`);
  if (CALIBRATION.fittedOn.length) console.log(`  (calibration fitted on ${CALIBRATION.fittedOn.length} other days; they are excluded from the Brier score)`);
}

/** Fit Platt calibration per rule on half of the packs (alternating) and write it into the engine. */
async function fitCalibration(dirs: string[]): Promise<void> {
  // Every other day, so both halves contain every scenario type.
  const train = dirs.filter((_, i) => i % 2 === 0);
  const byRule = new Map<string, { p: number; y: number }[]>();
  for (const dir of train) {
    const pack = await loadPack(dir);
    const truth: Truth = JSON.parse(await readFile(join(dir, "truth", "truth.json"), "utf8"));
    const graph = reconstruct(pack.observations, pack.config, { calibrate: false });
    for (const s of labelledClaims(graph, truth)) {
      if (!byRule.has(s.rule)) byRule.set(s.rule, []);
      byRule.get(s.rule)!.push(s);
    }
  }
  const rules: Record<string, PlattParams> = {};
  for (const [rule, samples] of byRule) {
    if (samples.length < 20) continue;
    const fit = fitPlatt(samples);
    rules[rule] = { a: +fit.a.toFixed(4), b: +fit.b.toFixed(4), n: fit.n };
    console.log(`  ${rule.padEnd(14)} a=${rules[rule]!.a}  b=${rules[rule]!.b}  (${samples.length} claims, ${Math.round((100 * samples.filter((s) => s.y).length) / samples.length)}% correct)`);
  }
  const fittedOn = train.map((d) => d.split("/").pop()!);
  const file = resolve(repoRoot, "packages/engine/src/calibration.generated.ts");
  await writeFile(
    file,
    `// Generated by \`pnpm bench --fit\`. Do not edit by hand.
import type { PlattParams } from "./calibration";

export const FITTED: { fittedOn: string[]; generatedAt: string; rules: Record<string, PlattParams> } = ${JSON.stringify(
      { fittedOn, generatedAt: new Date().toISOString(), rules },
      null,
      2,
    )};
`,
  );
  console.log(`\nFitted on ${train.length} days, wrote ${file}`);
}

const root = values.packs ? resolve(here, values.packs) : resolve(repoRoot, "demo-packs");
if (values.fit) {
  await fitCalibration(await packDirs(root));
} else if (values.show) {
  const pack = await loadPack(resolve(here, values.show));
  const { graph, result } = await evaluate(pack);
  printTimeline(graph, pack);
  printSummary([result]);
} else {
  const dirs = await packDirs(root);
  if (dirs.length === 0) {
    console.error(`No packs in ${root}. Generate some with: pnpm gen --count 50 --seed 1000`);
    process.exit(1);
  }
  const results: PackResult[] = [];
  for (const dir of dirs) results.push((await evaluate(await loadPack(dir))).result);
  printSummary(results);
  const outDir = resolve(repoRoot, "bench-results");
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, "latest.json"), JSON.stringify({ generatedAt: new Date().toISOString(), packs: results }, null, 2));
  console.log(`\nPer-pack results: ${join(outDir, "latest.json")}`);
}
