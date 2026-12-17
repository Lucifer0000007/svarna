## Measured: synthetic test set (run 2026-12-17 20:17 UTC)

Data: 16 free-licence Commons photos (test-data/CREDITS.md), each placed on the printed card and
"photographed" by scripts/run-eval.mjs with random perspective, rotation, scale, lighting, blur and noise
(**synthetic, not real vault photos**). Pieces: 16; photos: 80; pairs: 324.
Card found in 80 of 80 photos.

Same piece vs different piece (score = RANSAC inliers, threshold **55**):

| truth \ predicted | same | different | N |
|---|---|---|---|
| same piece (re-shot) | 48 | 0 | 48 |
| different piece | 0 | 260 | 260 |
| of which look-alike pairs | 0 | 30 | 30 |

Inliers, same pairs: min 118, median 557, max 1011. Different pairs: min 0, median 0, max 0. Look-alike pairs: min 0, median 0, max 0.

Altered piece (a fifth painted over), threshold on the changed area **0.03**: flagged Changed 15 of 16, flagged
Replaced 1 of 16; unaltered re-shots wrongly flagged Changed: 2 of 48.

Matching time per pair in desktop Chromium: median 140 ms (a phone will be slower; not measured).

Caveat: re-shots of the same source photo are an easy case (same lighting and pose of the piece itself). The look-alike
rows are the meaningful ones. None of this is evidence about real vault photos.

Note (18 Dec, corrected in review): the app runs at sameMinInliers **40** with ORB fastThreshold 5 (src/config.ts), not at the midpoint 55 used for the table above. At 40 this set gives: same piece 48 of 48 over the threshold (46 called Same, 2 flagged Changed), different piece 0 of 260, altered piece 16 of 16 flagged Changed (the 15 + 1 above is at 55).

40 was picked on this set plus the catalog set in test-data/ext (scripts/sweep.mjs), so every figure here is in-sample. What the raw files show (test-data/ext/results.json, local only):
- Simulated re-shots of the same catalog bangle photo (9 designs, 50 pairs): 37 called Same, 1 Changed, 12 Replaced. This is the easiest case and it still misses 13 of 50. One design (KB00847) is missed on all 4 pairs.
- Before and after, re-run 18 Dec with both settings in one sweep (`node scripts/sweep.mjs '[{"orbFastThreshold":20},{"orbFastThreshold":5}]'`, rows in test-data/ext/sweep.json). Old settings (fastThreshold 20, threshold 24): 21 of the 50 re-shots reach the threshold. New settings (fastThreshold 5, threshold 40): 38 reach it, of which 37 are called Same and 1 Changed. So "21 to 37" compares a count over the threshold with a count of Same verdicts; like for like it is 21 to 38. The lookalike pair scored 19 and 23 against 24 before, and 27 and 31 against 40 now. Two of the 13 misses are re-shots where the card was not found; the app would refuse those and ask for a new photo.
- The same bangle in a different catalog photo (another angle): 1 of 50 called Same.
- Lookalike and unrelated designs: 0 of 317 called Same. They all score 0, the same score as the same bangle from another angle, so this shows the matcher recognises a photo, not a piece.
- Near-identical twin: one AI-generated image pair, two simulated re-shots, scoring 27 and 31. Genuine same-piece re-shots also score 12 to 39 in 7 of the 50 pairs, so the "9 points of margin" holds on one side only.
- Same shape recoloured brass (AI image): 2 of 2 called Same on the photo (476 and 585 points). Only the weight catches it.
- Altered catalog pieces (25): 10 Changed, 14 Replaced, 1 Same.
- The card was not found in 2 of 108 generated photos that do contain it. The app would refuse those; the harness scored them anyway.

test-data/ext/live-results.json no longer holds the live-site run. A later run with no server overwrote it with five connection-refused errors. The screenshots in test-data/ext/live-shots (01:32 to 01:59 on 18 Dec) are what is left of the run against the pre-patch build, and they are not evidence for the current settings.
