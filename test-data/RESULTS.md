## Measured: synthetic test set (run 2026-12-13 21:32 UTC)

Data: 16 free-licence Commons photos (test-data/CREDITS.md), each placed on the printed card and
"photographed" by scripts/run-eval.mjs with random perspective, rotation, scale, lighting, blur and noise
(**synthetic, not real vault photos**). Pieces: 16; photos: 80; pairs: 324.
Card found in 80 of 80 photos.

Same piece vs different piece (score = RANSAC inliers, threshold **24**):

| truth \ predicted | same | different | N |
|---|---|---|---|
| same piece (re-shot) | 48 | 0 | 48 |
| different piece | 0 | 260 | 260 |
| of which look-alike pairs | 0 | 30 | 30 |

Inliers, same pairs: min 72, median 299, max 838. Different pairs: min 0, median 0, max 0. Look-alike pairs: min 0, median 0, max 0.

Altered piece (a fifth painted over), threshold on the changed area **0.03**: flagged Changed 15 of 16, flagged
Replaced 1 of 16; unaltered re-shots wrongly flagged Changed: 4 of 48.

Matching time per pair in desktop Chromium: median 107 ms (a phone will be slower; not measured).

Caveat: re-shots of the same source photo are an easy case (same lighting and pose of the piece itself). The look-alike
rows are the meaningful ones. None of this is evidence about real vault photos.
