# Demo pictures

Photos to upload during a live demo, in order. Every verdict below comes from the real app.
`tests/demo-pictures.spec.ts` uploaded these exact files into the patched build on a Pixel 7 screen (18 Dec 2026),
and 4 demo tests passed (15 in the full pre-commit suite). `expected-screens/` has a screenshot of each step, and `expected-screens/run.json` has
the raw numbers.

Run it again with: `npm run build && npx playwright test tests/demo-pictures.spec.ts`

How to upload: on the phone, open Pledge (or a record, then Re-scan this piece), tap Upload, and pick the file.

Files: `DEMO_BOARD.png` is the full one-page board (all steps; includes the CaratLane photos, internal use only). `DEMO_BOARD_carved_only.png` has steps 1 and 3 only and is safe for public material.

## 1_carved_bangle: the main story (our own AI-generated images, safe to show)

| step | where | file | weight to type | app says | why |
|---|---|---|---|---|---|
| 1a | Pledge | 1a_pledge.jpg | label "Carved bangle", 12.40 | signed record | the record is signed and kept on the phone |
| 1b | Re-scan | 1b_rescan_same_piece.jpg | 12.41 | **Same** | 604 matched points, 0.0 % changed, 0.01 g is within tolerance |
| 1b again | Re-scan | 1b_rescan_same_piece.jpg | 12.10 | **Replaced** | the photo matches, but it is 0.30 g lighter |
| 1c | Re-scan | 1c_rescan_twin_bangle.jpg | 12.40 | **Replaced** | a near-identical second bangle: 27 points vs the 40 needed |
| 1d | Re-scan | 1d_rescan_brass_copy.jpg | 11.20 | **Replaced** | brass-tinted copy: the photo of this copy did not match (30 points, below the 40 needed), and it is also 1.20 g lighter; both flag it |
| 1e | Re-scan | 1e_rescan_altered.jpg | 12.40 | **Changed** | same piece with one part painted over: 14.2 % differs, shown in red |

## 2_plain_bangle: a plain bangle (CaratLane catalog photos, internal testing only, git-ignored)

| step | where | file | weight | app says |
|---|---|---|---|---|
| 2a | Pledge | 2a_pledge.jpg | "Plain perforated bangle", 9.80 | signed record |
| 2b | Re-scan | 2b_rescan_same_piece.jpg | 9.80 | **Same** (431 points) |
| 2c | Re-scan | 2c_rescan_lookalike.jpg | 9.80 | **Replaced** (a different bangle with a similar pattern, 0 points) |

These photos are CaratLane's. Don't put them in the submitted deck or show them publicly unless you credit them.

## 3_no_card

3a_photo_without_card.jpg: at Pledge or Re-scan, the app now refuses the photo ("No reference card found"), offers
"Take the photo again", and doesn't sign or compare.

## Other files
- `0_print_this_reference_card.svg`: print it at 100 % (no "fit to page"). The live demo on a phone needs the physical card.
- `slides/`: the Gemini "which one is the replica?" question slide and its reveal (OK for the deck, labelled
  "Illustrative image"). The two catalog comparison sheets are CaratLane photos, for internal use only.

## What to say, and what not to claim
- Say: it tells different pieces apart, even a near-identical twin. A swap that matches by eye still fails on weight.
  Every flag goes to the appraiser.
- Don't say it recognises a piece from any angle. The same bangle shot from a different angle was matched in only 1 of
  50 catalog pairs. Pledge and re-scan need the piece lying flat on the card, the same way up.
- Don't say the photo alone catches a tinted copy. In the Gemini recoloured pair (476-585 points, test-data/ext/RESULTS.md)
  a same-shape copy differing only in tint read as Same on the photo, so tint alone is caught only by weight. That is a
  different image from step 1d's brass copy, whose photo did not match (30 points) and which weight also flags.
- The 40 threshold was chosen on these same test images (in-sample). The margin over a near-identical twin rests on 2-3
  pairs, and real phone photos of real gold may score lower.
- All of these are studio or AI images placed on the card in software, not phone photos of real gold. The real test is
  still 5 or 6 cheap bangles photographed on the printed card.
