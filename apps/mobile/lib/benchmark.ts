/**
 * Results of the LifeSim benchmark, shown in the app. Source of truth:
 * docs/benchmark.md (regenerate with `pnpm bench --packs demo-packs/bench` in tools/bench).
 */

/** The methods compared, in display order. */
export const METHODS = ['LifeCache', 'Stay-point', 'Calendar'] as const;
export type Method = (typeof METHODS)[number];

export type Comparison = { label: string; detail: string; scores: Record<Method, number> };

export const BENCHMARK = {
  days: 60,
  /** Brier score of place, arrival and departure claims on days the calibration never saw. */
  heldOutDays: 30,
  brier: 0.01,
  brierConstantGuess: 0.026,

  /** LifeCache against the two simpler methods, 0–1. */
  comparisons: [
    {
      label: 'Events found',
      detail: 'F1, an event counts when it overlaps the real one by half',
      scores: { LifeCache: 0.97, 'Stay-point': 0.75, Calendar: 0.33 },
    },
    {
      label: 'Events that really happened',
      detail: 'Precision',
      scores: { LifeCache: 0.99, 'Stay-point': 0.66, Calendar: 0.82 },
    },
    {
      label: 'Right place',
      detail: 'Of the events found',
      scores: { LifeCache: 1, 'Stay-point': 0.97, Calendar: 0.46 },
    },
    {
      label: 'Evidence on the right event',
      detail: 'Photos, messages and notes attached correctly',
      scores: { LifeCache: 0.97, 'Stay-point': 0.81, Calendar: 0.3 },
    },
    {
      label: 'Arrivals and departures',
      detail: 'Within 10 minutes of the real time',
      scores: { LifeCache: 0.93, 'Stay-point': 0.78, Calendar: 0 },
    },
  ] satisfies Comparison[],

  /** Events found (F1), averaged over each day type's 20 days. */
  byDayType: [
    { label: 'Presentation day', lifecache: 1, stayPoint: 0.76 },
    { label: 'Class day', lifecache: 0.99, stayPoint: 0.68 },
    { label: 'Trip day', lifecache: 0.91, stayPoint: 0.8 },
  ],

  /** What only LifeCache attempts. */
  contradictionsFound: 1,
  contradictionPrecision: 1,
  gapsBridged: [16, 21],
  honestWhilePhoneOff: [12, 12],
  claimAccuracy: 0.96,
  claimsScored: 979,
  narrationSentences: 2604,
  narrationFaithful: 1,
} as const;
