# Demo pictures

Photos to upload during a live demo, in order. `tests/demo-pictures.spec.ts` uploads these exact files into a local
build on a Pixel 7 screen and checks every verdict in the tables below. `expected-screens/` has a screenshot of each
step and `expected-screens/run.json` has the raw numbers (last run 18 Dec 2026).

Run it again with: `npm run build && npx playwright test tests/demo-pictures.spec.ts`

These verdicts hold for the build in this branch. Going by the repo history, the public site was deployed before the
matcher change, so check which build is live before demoing from the URL.

How to upload: on the phone, open Pledge (or a record, then Re-scan this piece), tap Upload photo, and pick the file.

What these pictures are: AI-generated or catalog images pasted onto a drawn card by our simulator. None is a phone
photo, and the pasted square around the bangle is visible. Say so if a judge asks.

Boards: `DEMO_BOARD_carved_only.png` has steps 1 and 3 only and is safe for public material. `DEMO_BOARD.png` also has
step 2 with the CaratLane photos; it is for internal use and is git-ignored. The repo has no script that builds the boards, so they
do not pick up the corrections below. In particular, the board's caption for 1d and its line "even a near-identical twin"
say more than the data supports.

## 1_carved_bangle: the main story (our own AI-generated images, safe to show)

| step | where | file | weight to type | app says | why |
|---|---|---|---|---|---|
| 1a | Pledge | 1a_pledge.jpg | label "Carved bangle", 12.40 | signed record | the record is signed and kept on the phone |
| 1b | Re-scan | 1b_rescan_same_piece.jpg | 12.41 | **Same** | 604 matched points, 0.0 % changed, 0.01 g is within tolerance |
| 1b again | Re-scan | 1b_rescan_same_piece.jpg | 12.10 | **Replaced** | the photo matches, but the piece is 0.30 g lighter |
| 1c | Re-scan | 1c_rescan_twin_bangle.jpg | 12.40 | **Replaced** | a second, near-identical bangle: 27 points, 40 needed |
| 1d | Re-scan | 1d_rescan_brass_copy.jpg | 11.20 | **Replaced** | the twin from 1c recoloured brass: 30 points, 40 needed, and 1.20 g lighter |
| 1e | Re-scan | 1e_rescan_altered.jpg | 12.40 | **Changed** | same piece with one part painted over: 14.2 % differs, shown in red |

About 1d: the photo fails to match because it shows the twin, as in 1c. The brass tint is not what the app caught. When
we recoloured the same bangle brass and kept its shape, the photo matched (476 and 585 points, test-data/ext/RESULTS.md)
and the app would have said Same at an equal weight. Present 1d as a weight catch.

## 2_plain_bangle: a perforated bangle (CaratLane catalog photos, internal testing only, git-ignored)

| step | where | file | weight | app says |
|---|---|---|---|---|
| 2a | Pledge | 2a_pledge.jpg | "Plain perforated bangle", 9.80 | signed record |
| 2b | Re-scan | 2b_rescan_same_piece.jpg | 9.80 | **Same** (431 points) |
| 2c | Re-scan | 2c_rescan_lookalike.jpg | 9.80 | **Replaced** (a different bangle with a similar pattern, 0 points) |

These photos are CaratLane's. Don't put them in the submitted deck or show them publicly unless you credit them.

## 3_no_card

3a_photo_without_card.jpg: at Pledge or Re-scan the app refuses the photo ("No reference card found"), offers
"Take the photo again", and does not sign or compare. Tested on three photos without a card: this one and two catalog photos (test-data/ext/RESULTS.md). An ordinary
cluttered phone photo and a half-visible card have not been tried.

## Other files
- `0_print_this_reference_card.svg`: print it at 100 % (no "fit to page"). It must measure 15 cm by 10 cm on paper. A
  live demo with the phone camera needs the printed card.
- `slides/`: the Gemini "which one is the replica?" question slide and its reveal. The two catalog comparison sheets
  are CaratLane photos, for internal use only, and are git-ignored.

## What to say, and what not to claim
- Say: a swap that looks right by eye still fails on weight, a photo without the card is refused, and every flag goes
  to the appraiser.
- You can say it told one near-identical twin apart. Don't make it a general claim: it rests on one AI image pair
  (27 and 31 points against 40), and real re-shots of the same piece sometimes score in that range too.
- Don't say it recognises a piece from any angle. The same bangle in a different catalog photo matched in 1 of 50
  pairs. Pledge and re-scan need the piece lying flat on the card, the same way up.
- Don't say it always recognises the real piece. 13 of 50 simulated re-shots of the same catalog photo were not called
  Same (12 Replaced, 1 Changed). Each of those would send a genuine piece to the appraiser.
- Don't say the photo catches a tinted copy. A brass tint on the same shape is caught only by weight.
- The 40 threshold was chosen on these same test images, so the numbers are in-sample.
- All of these are studio or AI images placed on the card in software. No phone photo of real gold has been tested.
  The real test is still 5 or 6 cheap bangles photographed on the printed card.
