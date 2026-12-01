import { FITTED } from "./calibration.generated";

/**
 * Confidence calibration (Platt scaling per rule): p' = σ(a · logit(p) + b).
 *
 * The raw confidences come from hand-set reliabilities and rules. Calibration
 * rescales them so that claims shown as "80% sure" are right about 80% of the
 * time. Parameters are fitted by `pnpm bench --fit` on one half of the LifeSim
 * benchmark and evaluated on the other half (see calibration.generated.ts).
 * Rules without fitted parameters keep their raw confidence.
 */
export interface PlattParams {
  a: number;
  b: number;
  /** Claims the parameters were fitted on. */
  n: number;
}

const clamp = (p: number) => Math.min(0.99, Math.max(0.01, p));
export const logit = (p: number) => Math.log(clamp(p) / (1 - clamp(p)));
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function calibrate(rule: string, p: number, params: Record<string, PlattParams> = FITTED.rules): number {
  const c = params[rule];
  return c ? clamp(sigmoid(c.a * logit(p) + c.b)) : p;
}

/**
 * The raw score a calibrated confidence came from: the inverse of `calibrate`.
 * Returns `p` unchanged for rules without fitted parameters.
 */
export function uncalibrate(rule: string, p: number, params: Record<string, PlattParams> = FITTED.rules): number {
  const c = params[rule];
  return c ? clamp(sigmoid((logit(p) - c.b) / c.a)) : p;
}

/** Fit Platt parameters by gradient descent on log loss, lightly regularised towards the identity. */
export function fitPlatt(samples: { p: number; y: number }[], iterations = 4000, rate = 0.3, l2 = 0.01): PlattParams {
  let a = 1;
  let b = 0;
  const xs = samples.map((s) => logit(s.p));
  for (let it = 0; it < iterations; it++) {
    let ga = 0;
    let gb = 0;
    samples.forEach((s, i) => {
      const q = sigmoid(a * xs[i]! + b);
      ga += (q - s.y) * xs[i]!;
      gb += q - s.y;
    });
    a -= rate * (ga / samples.length + l2 * (a - 1));
    b -= rate * (gb / samples.length + l2 * b);
  }
  return { a, b, n: samples.length };
}
