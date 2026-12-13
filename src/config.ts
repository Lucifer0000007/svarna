// Every tunable number in one place. SAME_MIN_INLIERS and CHANGED_MIN_FRACTION are set from the M3 evaluation
// (scripts/run-eval.mjs prints the table they come from); see README "Measured".
export const CONFIG = {
  /** Reference card, in millimetres. Marker centres sit 10 mm in from each corner. */
  card: { wMm: 150, hMm: 100, markerMm: 12, markerInset: 10 },
  /** Rectified card resolution. */
  pxPerMm: 4,
  /** The ornament area printed on the card (inside the markers). */
  area: { x0: 20, y0: 4, x1: 130, y1: 96 },
  /** Weight tolerance in grams: a gap above this is reported (PROMPT.md: 0.02 g, configurable). */
  weightTolG: 0.02,
  /** RANSAC inliers at or above this: the same piece. Set from the M3 table. */
  sameMinInliers: 31,
  /** Share of the ornament's area that differs after alignment, at or above this: "Changed". Set from the M3 table. */
  changedMinFraction: 0.07,
  orbFeatures: 1500,
  ratio: 0.8,
  ransacPx: 4,
} as const;

export type Config = typeof CONFIG;
