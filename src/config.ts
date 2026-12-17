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
  /** RANSAC inliers at or above this: the same piece. Set 18 Dec from scripts/sweep.mjs on both test sets (was 24 with
   * fastThreshold 20), so it is an in-sample choice. The closest different piece is one AI-generated twin image, two
   * simulated re-shots scoring 27 and 31. Genuine same-piece re-shots also score in that range (12 to 39 for 7 of the 50
   * catalog pairs), so no threshold separates them on this data; 40 errs towards "Replaced", which goes to the appraiser. */
  sameMinInliers: 40,
  /** Share of the ornament's area that differs after alignment, at or above this: "Changed". Set from the M3 table. */
  changedMinFraction: 0.03,
  /** ORB corner threshold (OpenCV default 20). 5 finds corners on smooth gold. At 5 with threshold 40, 37 of 50
   * simulated re-shots of catalog bangle photos (9 designs) are called Same (test-data/ext/results.json). The earlier
   * figure of 21 of 50 at fastThreshold 20 was reported during the sweep, but its raw rows were overwritten: UNVERIFIED.
   * No different piece scores above 31, except a same-shape brass recolour, which scores 476 to 585 (called Same). */
  orbFastThreshold: 5,
  /** Contrast boost before ORB (CLAHE clip limit; 0 = off). */
  claheClip: 0,
  orbFeatures: 1500,
  ratio: 0.8,
  ransacPx: 4,
};

export type Config = typeof CONFIG;
