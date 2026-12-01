import type { ClockKind } from "./types";

/**
 * Starting reliability of a timestamp, by where it came from. These are the
 * priors described in the engine design; they are tuned on the LifeSim
 * benchmark and reported with a calibration check, not assumed correct.
 */
export const CLOCK_RELIABILITY: Record<ClockKind, number> = {
  exif: 0.98,
  "system-event": 0.97,
  "message-sent": 0.95,
  "file-mtime": 0.7,
  received: 0.3,
  planned: 0.6,
};

const clamp = (p: number) => Math.min(0.99, Math.max(0.01, p));
const logit = (p: number) => Math.log(clamp(p) / (1 - clamp(p)));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * Combine a prior with supporting and contradicting evidence in log-odds space.
 * Each piece of evidence with reliability r shifts the log-odds by w · logit(r).
 * The weight w < 1 discounts correlation between sources (two messages in the
 * same chat are not fully independent).
 */
export function combine(prior: number, supports: number[] = [], counters: number[] = [], weight = 0.5): number {
  let x = logit(prior);
  for (const r of supports) x += weight * logit(r);
  for (const r of counters) x -= weight * logit(r);
  return clamp(sigmoid(x));
}

export type ConfidenceBand = "high" | "medium" | "low";

export function band(confidence: number): ConfidenceBand {
  if (confidence >= 0.85) return "high";
  if (confidence >= 0.6) return "medium";
  return "low";
}
