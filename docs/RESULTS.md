# Results

Every number below is copied from the two result files in `test-data/`. **All of it is measured on test images, not on
real gold and not with a phone camera.** Read the original files for the full wording and caveats:

- [`test-data/RESULTS.md`](../test-data/RESULTS.md): matching on a synthetic test set, plus the catalogue-photo check
- [`test-data/CARD_STRESS.md`](../test-data/CARD_STRESS.md): the printed card, "photographed" under 41 simulated conditions

## 1. Synthetic test set (run 2026-12-17 20:17 UTC, `node scripts/run-eval.mjs`)

16 free-licence Wikimedia Commons photos, each placed on the printed card and "photographed" by software with random
perspective, rotation, scale, lighting, blur and noise (**synthetic, not real vault photos**). Pieces: 16; photos: 80; pairs: 324.
Card found in 80 of 80 photos.

Same piece vs different piece (score = RANSAC inliers, threshold **55**):

| truth \ predicted | same | different | N |
|---|---|---|---|
| same piece (re-shot) | 48 | 0 | 48 |
| different piece | 0 | 260 | 260 |
| of which look-alike pairs | 0 | 30 | 30 |

Inliers, same pairs: min 118, median 557, max 1011. Different pairs: min 0, median 0, max 0. Look-alike pairs: min 0, median 0, max 0.

Altered piece (a fifth painted over), threshold on the changed area **0.03**: flagged Changed 15 of 16, flagged Replaced
1 of 16; unaltered re-shots wrongly flagged Changed: 2 of 48. Matching time per pair in desktop Chromium: median 140 ms
(a phone will be slower; not measured).

The app runs at sameMinInliers **40** with ORB fastThreshold 5 (`src/config.ts`), not at 55. At 40 this set gives: same
piece 48 of 48 over the threshold (46 called Same, 2 flagged Changed), different piece 0 of 260, altered piece 16 of 16
flagged Changed. Threshold 40 was picked on this set plus the catalogue set below, so every figure is in-sample.

Caveat from the source file: re-shots of the same source photo are an easy case; the look-alike rows are the meaningful ones.

## 2. Catalogue-photo check (18 Dec; images are local only, not in this repo)

From `test-data/RESULTS.md`, which quotes `test-data/ext/results.json`:

- Simulated re-shots of the same catalogue bangle photo (9 designs, 50 pairs): 37 called Same, 1 Changed, 12 Replaced.
  This is the easiest case and it still misses 13 of 50.
- The same bangle in a different catalogue photo (another angle): 1 of 50 called Same.
- Lookalike and unrelated designs: 0 of 317 called Same.
- Near-identical twin: one AI-generated image pair, two simulated re-shots, scoring 27 and 31. Genuine same-piece re-shots
  also score 12 to 39 in 7 of the 50 pairs, so the "9 points of margin" holds on one side only.
- Same shape recoloured brass (AI image): 2 of 2 called Same on the photo (476 and 585 points). Only the weight catches it.
- Altered catalogue pieces (25): 10 Changed, 14 Replaced, 1 Same.

## 3. Card stress test (software simulation; no card was printed and no phone took a photo)

41 conditions x 2 pieces = 82 re-scans, one random draw per condition. Before the fix: card found in 65/82, Same 51,
Changed 9, Replaced 5, no card 17. After: card found in **77/82**, Same **68**, Changed 8, Replaced 1, no card 5. A
different piece was never called Same or Changed (77/77 Replaced) before or after. Marker position error against the
true geometry: 0.05-0.28 mm (median 0.12) in the 77 photos where a card was found.

Failure boundaries after the fix: glare on a marker (card not found), glare on the ornament, a hand shadow across the
ornament area, heavy defocus, and hard combinations. Details and the photo-taking guidance are in `test-data/CARD_STRESS.md`.

## 4. Sample vault (`public/samples/samples.json`, checked by `tests/samples.spec.ts`)

11 ornaments (A-01 AI-generated; B-02 to K-11 Wikimedia Commons) with 63 re-scan photos. Expected verdicts: 22 Same,
29 Replaced, 11 Changed, 1 refused (no card in the photo). The expected values were taken from the app's own runs, so this
is a regression check that the app still behaves as shown, not an accuracy figure.

## What none of this shows

No real gold, no real vault, no phone camera, no printed card photographed by a person. The next step is 5 or 6 cheap
bangles photographed on the printed card.
