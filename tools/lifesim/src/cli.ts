import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { DayPack } from "./model.js";
import { classDay } from "./scenarios/classDay.js";
import { presentationDay } from "./scenarios/presentationDay.js";
import { tripDay } from "./scenarios/tripDay.js";
import { clock } from "./time.js";
import { writePack } from "./writePack.js";

const { values } = parseArgs({
  options: {
    seed: { type: "string", default: "42" },
    date: { type: "string" },
    out: { type: "string" },
    anomalies: { type: "string" },
    scenario: { type: "string" },
    count: { type: "string", default: "1" },
    "no-audio": { type: "boolean", default: false },
  },
});

const seed = Number(values.seed);
const count = Number(values.count);
if (!Number.isInteger(seed) || !Number.isInteger(count) || count < 1) {
  console.error("Usage: pnpm gen [--scenario presentation|class|trip|mixed] [--seed 42] [--count 1] [--date YYYY-MM-DD] [--anomalies all|random|none] [--out dir] [--no-audio]");
  process.exit(1);
}
const mode = (values.anomalies ?? (count > 1 ? "random" : "all")) as "all" | "random" | "none";
if (!["all", "random", "none"].includes(mode)) {
  console.error(`--anomalies must be all, random or none (got "${mode}")`);
  process.exit(1);
}

const SCENARIOS = {
  presentation: (seed: number, anomalies: typeof mode) => presentationDay({ seed, date: values.date, anomalies }),
  class: (seed: number, anomalies: typeof mode) => classDay({ seed, date: values.date, anomalies }),
  trip: (seed: number, anomalies: typeof mode) => tripDay({ seed, date: values.date, anomalies }),
} satisfies Record<string, (seed: number, anomalies: typeof mode) => DayPack>;
type ScenarioName = keyof typeof SCENARIOS;
const names = Object.keys(SCENARIOS) as ScenarioName[];
const scenarioArg = values.scenario ?? (count > 1 ? "mixed" : "presentation");
if (scenarioArg !== "mixed" && !names.includes(scenarioArg as ScenarioName)) {
  console.error(`--scenario must be one of ${names.join(", ")} or mixed (got "${scenarioArg}")`);
  process.exit(1);
}

const repoRoot = resolve(import.meta.dirname, "../../..");
// pnpm runs this from the package folder; paths given on the command line are from where you typed it.
const here = process.env.INIT_CWD ?? process.cwd();
const baseOut = values.out ? resolve(here, values.out) : resolve(repoRoot, "demo-packs");

for (let i = 0; i < count; i++) {
  const packSeed = seed + i;
  const scenario: ScenarioName = scenarioArg === "mixed" ? names[i % names.length]! : (scenarioArg as ScenarioName);
  const pack = SCENARIOS[scenario](packSeed, mode);
  const outDir = count === 1 && values.out ? baseOut : resolve(baseOut, `${pack.scenario}-seed-${packSeed}`);
  const result = await writePack(pack, outDir, { audio: !values["no-audio"] });

  console.log(`\n✔ ${outDir}`);
  console.log(`  ${result.files} files · ${pack.evidence.length} evidence items · ${pack.anomalies.length} anomalies`);
  if (result.audioSkipped) console.log("  (voice notes skipped: text-to-speech unavailable or --no-audio)");
  if (count === 1) {
    console.log("\n  Ground truth:");
    for (const e of pack.truth) {
      const span = e.instant ? clock(e.start, pack.zone) : `${clock(e.start, pack.zone)}–${clock(e.end, pack.zone)}`;
      console.log(`   ${span.padEnd(12)} ${e.title}`);
    }
    console.log("\n  Hidden problems:");
    for (const a of pack.anomalies) console.log(`   • ${a.kind}`);
  }
}
