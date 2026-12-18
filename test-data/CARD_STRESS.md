# Card stress test: printed card, photographed by a phone (SOFTWARE SIMULATION)

**This is a simulation. No card was printed and no phone took a photo.** `tools/stress.ts` draws the card SVG at 12 px/mm (~300 dpi),
adds off-white paper tint, paper grain and ink softness, puts a cut-out ornament on it with a soft shadow, then "photographs" it
(pinhole camera: tilt, rotation, distance; table / dark cloth / cluttered background with the card's own shadow; blur; exposure,
white balance, vignette; hand shadow; glare spot; sensor noise; JPEG). The photo is decoded again and scored with the app's own
`rectify()` + `compare()` (`scripts/card-stress.mjs`; photos are deterministic, seeds fixed). Real paper, real printers, real lenses,
rolling shutter, phone HDR/sharpening and a real hand are not modelled. Treat the boundaries below as "where the software starts to
struggle", not as guarantees.

Setup: 2 ornaments (GEM_left = AI-generated gold bangle, KB00625_4_lar = catalogue brass bangle, both cut out from `test-data/ext/src`),
one pledge photo each under good conditions (4000x3000, tilt 4 deg, card 60% of frame, q90), then one re-scan per condition with the
ornament moved/turned a little on the card. "Same piece" = re-scan vs its own pledge; "different piece" = the re-scan vs the
other ornament's pledge. Verdict rule = the app's (Same needs >= 40 inliers and < 3% area changed; weight is not simulated).
41 conditions x 2 pieces = 82 re-scans, one random draw per condition (no repeats, so a single result can flip near a boundary;
the KB piece is the weaker matcher: 100-170 inliers in good conditions against 550-750 for GEM). "Card in frame" = share of the frame
area the card covers. Marker position error against the true geometry: 0.05-0.28 mm (median 0.12) in the 77 photos where a card was found.

## Result

Before the fix: card found in 65/82, Same 51, Changed 9, Replaced 5, no card 17. After: card found in **77/82**, Same **68**,
Changed 8, Replaced 1, no card 5. A different piece was never called Same or Changed (77/77 Replaced) before or after.

| condition | card in frame | card found before > after | same piece, before | same piece, AFTER (inliers) | different piece, AFTER (inliers) |
|---|---|---|---|---|---|
| base: flat, 55% of frame, 4000x3000 | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (730/103) | Replaced / Replaced (0/0) |
| tilt 10 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (576/152) | Replaced / Replaced (0/0) |
| tilt 20 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (610/141) | Replaced / Replaced (0/0) |
| tilt 30 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (610/132) | Replaced / Replaced (0/0) |
| tilt 40 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (654/122) | Replaced / Replaced (0/0) |
| tilt 50 deg | 47% | 2/2 > 2/2 | Same / Same | **Same / Same** (599/133) | Replaced / Replaced (0/0) |
| tilt 30 deg about the other axis | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (585/171) | Replaced / Replaced (0/0) |
| rotated 15 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (571/132) | Replaced / Replaced (0/0) |
| rotated 45 deg | 33% | 2/2 > 2/2 | Replaced / Replaced | **Same / Same** (568/127) | Replaced / Replaced (0/0) |
| phone upright: card turned 90 deg in frame | 46% | 2/2 > 2/2 | Same / Same | **Same / Same** (656/134) | Replaced / Replaced (0/0) |
| rotated 180 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (591/158) | Replaced / Replaced (0/0) |
| portrait frame 3000x4000, card turned 90 deg | 70% | 2/2 > 2/2 | Same / Same | **Same / Same** (569/115) | Replaced / Replaced (0/0) |
| portrait frame 3000x4000, card sideways (small) | 45% | 2/2 > 2/2 | Same / Same | **Same / Same** (611/121) | Replaced / Replaced (0/0) |
| card 85% of frame | 77% | 2/2 > 2/2 | Same / Same | **Same / Same** (748/144) | Replaced / Replaced (0/0) |
| card 40% of frame | 40% | 2/2 > 2/2 | Same / Same | **Same / Same** (612/171) | Replaced / Replaced (0/0) |
| card 30% of frame | 30% | 2/2 > 2/2 | Same / Same | **Same / Same** (569/135) | Replaced / Replaced (0/0) |
| card 20% of frame | 20% | 2/2 > 2/2 | Same / Same | **Same / Same** (538/128) | Replaced / Replaced (0/0) |
| warm white balance | 55% | 2/2 > 2/2 | Changed / Changed | **Same / Same** (619/95) | Replaced / Replaced (0/0) |
| cool white balance | 55% | 2/2 > 2/2 | Changed / Replaced | **Same / Same** (616/119) | Replaced / Replaced (0/0) |
| dim light 60% | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (569/135) | Replaced / Replaced (0/0) |
| dim light 40% | 55% | 1/2 > 2/2 | Changed / no card | **Same / Same** (477/128) | Replaced / Replaced (0/0) |
| dim light 25% | 55% | 0/2 > 2/2 | no card / no card | **Same / Same** (280/103) | Replaced / Replaced (0/0) |
| harsh light + glare spot on ornament | 55% | 2/2 > 2/2 | Changed / Replaced | **Changed / Replaced** (454/0) | Replaced / Replaced (0/0) |
| glare spot on one marker (BR) | 55% | 0/2 > 0/2 | no card / no card | **no card / no card** (0/0) | no card / no card (0/0) |
| strong glare on a marker (BR), wide | 55% | 0/2 > 0/2 | no card / no card | **no card / no card** (0/0) | no card / no card (0/0) |
| hand shadow on the card, markers clear | 55% | 2/2 > 2/2 | Changed / Changed | **Changed / Changed** (209/89) | Replaced / Replaced (0/0) |
| hand shadow OVER one marker (TL) | 55% | 2/2 > 2/2 | Same / Changed | **Same / Changed** (609/140) | Replaced / Replaced (0/0) |
| shadow edge cutting through a marker (TL) | 55% | 0/2 > 2/2 | no card / no card | **Changed / Changed** (592/115) | Replaced / Replaced (0/0) |
| defocus blur light | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (477/120) | Replaced / Replaced (0/0) |
| defocus blur heavy | 55% | 0/2 > 2/2 | no card / no card | **Same / Same** (184/44) | Replaced / Replaced (0/0) |
| motion blur | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (494/146) | Replaced / Replaced (0/0) |
| high sensor noise | 55% | 0/2 > 2/2 | no card / no card | **Same / Same** (519/122) | Replaced / Replaced (0/0) |
| dark cloth background | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (585/143) | Replaced / Replaced (0/0) |
| cluttered patterned background | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (593/146) | Replaced / Replaced (0/0) |
| JPEG q60 | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (599/137) | Replaced / Replaced (0/0) |
| 1600x1200 resolution | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (594/144) | Replaced / Replaced (0/0) |
| 1600x1200, card 30% of frame | 30% | 2/2 > 2/2 | Same / Same | **Same / Same** (541/137) | Replaced / Replaced (0/0) |
| 1600x1200, tilt 30 deg | 55% | 2/2 > 2/2 | Same / Same | **Same / Same** (551/155) | Replaced / Replaced (0/0) |
| combo typical: tilt 15, rot 20, warm, 80% light, 1600x1200, cloth, q70 | 50% | 2/2 > 2/2 | Changed / Replaced | **Same / Same** (463/126) | Replaced / Replaced (0/0) |
| combo hard: tilt 25, rot 35, 40%, clutter, dim 60%, hand shadow, blur, q65 | 38% | 0/2 > 2/2 | no card / no card | **Changed / Changed** (57/43) | Replaced / Replaced (0/0) |
| combo worst: tilt 30, rot 60, 30%, clutter, dim 50%, shadow over marker, 1600x1200 | 30% | 0/2 > 1/2 | no card / no card | **Same / no card** (303/0) | Replaced / no card (0/0) |


(Each cell lists piece 1 / piece 2. "before" = original `src/card.ts`, "AFTER" = with the fix; inliers in brackets.)

## Failure boundaries (after the fix)

* **Glare on a marker: card not found.** A bright spot on one marker (tested: sigma 9 mm and 16 mm at the bottom-right marker) turns its
  black square white, so only 3 markers exist; 0/4 photos found a card and the app refuses ("No reference card found"). Not fixed:
  guessing the 4th corner from 3 would give a wrong scale under tilt.
* **Glare on the ornament:** card found, but the piece scores Changed (454 inliers) or Replaced (0 inliers): the highlight hides it.
* **Hand shadow across the ornament area (markers clear):** Changed on both pieces. Safe direction (goes to the appraiser) but a false alarm.
  A shadow over or through a marker is now found, but 3 of the 4 photos still give Changed.
* **Heavy defocus** (sigma ~3 px on 4000 px): card found, one piece Same with only 44 inliers (threshold 40). Treat as the limit.
* **Hard combinations** (tilt 25 + rotation 35 + card 38% + clutter + dim + hand shadow + blur): Changed (57 and 43 inliers).
  Tilt 30 + rotation 60 + card 30% + clutter + 50% light + shadow over a marker at 1600x1200: found for one piece, not the other.
* Not a boundary on this data: tilt up to 50 deg, any rotation (15, 45, 90, 180 deg, portrait frame), card down to 20% of the frame
  (30% at 1600x1200), warm/cool light, light down to 25%, motion blur, noise (sigma 16), dark cloth or cluttered background, JPEG q60, 1600x1200.

## What was fixed (`src/card.ts`; thresholds in `config.ts` untouched)

1. **Card turned about 45 deg was mis-ordered** (corners picked by smallest x+y): the same piece scored 0 inliers against its own pledge.
   Corners are now sorted by angle round the centre, must form a convex quadrilateral, and the long edge goes on top as before.
2. **Marker search is more robust.** Pass 0 is the old rule. Only if it finds no card, three more passes run (blur + lower threshold,
   blur + lowest threshold, division by local brightness). Photos above 2000 px are searched at 2000 px on the long side; contours are
   rejected by area before the expensive polygon test. Effect: dim light 40% / 25%, heavy defocus, sensor noise and a shadow edge on a
   marker now find the card; worst rectify time fell from 56 s to 1.1 s (desktop Chromium; a phone is slower).
3. **Light cast and very dark photos are corrected from the paper's white** (the white ring of each marker, middle two of four readings):
   a warm/cool cast is pulled to neutral keeping brightness, and a photo whose paper reads below 150/255 is lifted to 190. Neutral paper
   in normal light gets gain 1, so nothing else changes. Warm/cool light and the typical combo went from Changed/Replaced to Same.
   *Rejected first version:* always normalising the paper to 255. It lifted every demo photo and hid the painted patch in
   `1e_rescan_altered` (Changed 14.4% became Same 0.6%) and cut the KB piece's inliers by a quarter.

Regression checks with the final `src/card.ts`: `npm run build` OK; full `npx playwright test` (incl. samples.spec.ts): 17 passed, 1 skipped
(zz-record, by design); `node scripts/run-eval.mjs`: 324 pairs, every row identical to before (different pairs max 0 inliers, 0 different
called same); `scripts/ext-eval.mjs`: 448 pairs identical to before (2 brass-recolour pairs called Same are pre-existing and documented in
config.ts; the 3 card-less catalogue photos are still "no card"); `scripts/samples-probe.mjs`: A-01 Altered = Changed 14.2%, C-03 as expected.

## How to take the photo (from the data above)

1. **Keep all four black corner squares fully visible and clean:** no finger, no shadow, no glare on them. This is the one thing that stopped detection outright.
2. **No glare.** Tilt card or phone until no bright spot sits on a corner square or on the ornament. Matt paper, no flash straight on; shiny gold reflects, so light it from the side.
3. **No hand or phone shadow** across the card; a shadow over the ornament gives a false "Changed".
4. **Light:** normal room or window light. The software coped down to a quarter of normal brightness, but switch the light on rather than rely on it.
5. **Card size:** card should fill at least a third of the picture (20% still worked in the simulation, so that leaves margin). Move closer instead of zooming.
6. **Tilt:** hold the phone roughly above the card. Up to 50 deg worked in the simulation, but the piece is then foreshortened; aim for under 20 deg.
7. **Any rotation is fine** (phone upright, card sideways, upside down).
8. **Hold still and focus** (tap on the card). Blur is the next thing to break it.
9. Plain table or cloth under the card is best; a busy background did not matter in the test.
10. Print the card at 100% on plain white matt paper; the printed ruler must measure 10 cm (`demo-pictures/0_print_this_reference_card_A4.pdf`).

Files: `scripts/card-stress.mjs`, `tools/stress.ts`, `scripts/make-card-pdf.mjs`, `test-data/stress/results-before.json`, `results.json`, `samples/` (thumbnail per condition), `table.md`.
