# Svarna Saboot ("gold proof")

A phone check for gold-loan vaults: was the ornament in the sealed packet swapped for a replica?

RBI's 2025 gold-loan Directions require an image of each ornament at pledge (para 27) and a check against it at release
(para 36). Today that check is done by eye. Svarna Saboot records the pledge photo, size and weight, signs the record with
the phone's device key, and at audit or release compares a new photo and weight against it:

- **Same**: the photo matches and the weight is within 0.02 g. The appraiser still makes the final check.
- **Changed**: the photo matches but part of the piece looks different (shown in red). Send to the appraiser.
- **Replaced**: a different piece, or a weight gap over 0.02 g. Send to the appraiser.

The app never decides alone. Explanations come in English and Hindi, as text and read aloud.

**Live demo:** https://svarna-saboot.vercel.app
→ tap **Try the demo**.

## How it works
- Mobile web app (PWA), all in the browser: camera via getUserMedia (file upload as fallback), OpenCV.js 5.0 (WASM)
  for matching, IndexedDB for records. Nothing is uploaded; the host only serves static files. Works offline after the
  first visit (service worker).
- Reference card (`#/card`, 150 x 100 mm): four nested-square corner markers are found in the photo and the card is
  cropped and rescaled to 4 px/mm, so sizes and the difference map are comparable.
- Matching: ORB keypoints on the ornament only (the card's grid is masked out), ratio test, RANSAC homography. The
  inlier count is the score. After alignment, a Lab colour difference around the ornament gives the "changed" area.
- Signing: WebCrypto ECDSA P-256, private key generated non-extractable and kept in IndexedDB ("device key"; the
  Android hardware-Keystore version is later work). Every record is verified when opened; the Debug panel can edit a
  stored record to show the "signature invalid" state. Records export as JSON or as a QR (details + photo hash).

## Run it
```
npm install
npm run dev            # http://localhost:5174
npm run build          # dist/ (+ dist/sw.js)
npx playwright test    # e2e checks on a Pixel 7 viewport (builds must exist: npm run build first)
node scripts/run-eval.mjs [--regen]   # M3: synthetic test set + the table below
bash scripts/deploy.sh # see DEPLOY.md
```

## Measured (M3)
Numbers below are copied from `test-data/RESULTS.md`, written by `node scripts/run-eval.mjs`.

### Measured: synthetic test set (run 2026-12-17 20:17 UTC)

Data: 16 free-licence Commons photos (test-data/CREDITS.md), each placed on the printed card and
"photographed" by scripts/run-eval.mjs with random perspective, rotation, scale, lighting, blur and noise
(**synthetic, not real vault photos**). Pieces: 16; photos: 80; pairs: 324.
Card found in 80 of 80 photos.

Same piece vs different piece (score = RANSAC inliers, threshold **40**, ORB fastThreshold 5; see the 18 Dec note in test-data/RESULTS.md):

| truth \ predicted | same | different | N |
|---|---|---|---|
| same piece (re-shot) | 48 | 0 | 48 |
| different piece | 0 | 260 | 260 |
| of which look-alike pairs | 0 | 30 | 30 |

Inliers, same pairs: min 118, median 557, max 1011. Different pairs: min 0, median 0, max 0. Look-alike pairs: min 0, median 0, max 0.

Altered piece (a fifth painted over), threshold on the changed area **0.03**: flagged Changed 16 of 16 at threshold 40;
unaltered re-shots wrongly flagged Changed: 2 of 48.

Matching time per pair in desktop Chromium: median 140 ms (a phone will be slower; not measured).

Caveat: re-shots of the same source photo are an easy case (same lighting and pose of the piece itself). The look-alike
rows are the meaningful ones. None of this is evidence about real vault photos.

### Catalog and AI-image check (18 Dec, test-data/ext, local only)
CaratLane catalog photos of 9 bangle designs and three AI-generated bangle images, placed on the card by the same
simulator. The images are third-party or AI-made and are not in git. Counts are from test-data/ext/results.json at
threshold 40:

| case | pairs | called Same |
|---|---|---|
| simulated re-shot of the same photo | 50 | 37 (1 Changed, 12 Replaced) |
| same bangle, different catalog photo (another angle) | 50 | 1 |
| lookalike or unrelated design | 317 | 0 |
| AI twin bangle (one image pair, two re-shots; 27 and 31 points) | 2 | 0 |
| AI brass recolour of the same shape | 2 | 2 (wrong) |

The threshold was tuned on these same pairs. See the note at the end of test-data/RESULTS.md.

What this does and does not show:
- **All of it is synthetic.** 16 Commons photos, each pasted on a rendered card and "re-photographed" by a simulator.
  No real vault photo, real phone camera or real jewellery was used.
- The thresholds (40 inliers with ORB fastThreshold 5, 3 % changed area; see the 18 Dec note in test-data/RESULTS.md) were chosen on this same data, so these are in-sample numbers.
- "Look-alike" pairs here are two *different photos* of two similar pieces, so their surfaces, lighting and pose differ
  and they score 0 inliers. Same-piece pairs score 118 or more, so the gap is wide on this data; it will not be on real photos.
- Change detection is the weak part: 2 of 48 unaltered re-shots were flagged Changed (strong lighting changes), so on
  real photos expect over-flagging, which sends more pieces to the appraiser, not fewer. Two real factory-identical pieces would be far harder; see the limits below.

## Honest limits (also on the app's About screen)
- It does not test purity: a plated replica of the same design and weight needs the appraiser's tests.
- It does not claim to tell two identical factory-made pieces apart.
- It needs the same pose: the same bangle in a different catalog photo matched in 1 of 50 pairs.
- It can miss the real piece: 13 of 50 simulated re-shots of the same catalog photo were not called Same.
- The photo does not catch a change of tint: a brass recolour of the same shape matched (2 of 2). Only the weight catches it.
- Accuracy is measured on test images only (free-licence, catalog and AI-generated pictures placed on the card in
  software). No phone photo of real gold has been tested.
- The device key is a browser key: it shows the record was not edited on this phone, not who held the phone.
- Not verified on a phone yet: camera capture on Android/iOS, Hindi speech on Chrome Android, matching speed on a phone.
- Records verify only on the phone that signed them (the record's key must be this phone's key). Checking a record on
  another phone needs a trusted list of branch device keys: later work.

## Credits
Test and demo photos: Wikimedia Commons, CC BY-SA 3.0 / 4.0, authors listed in `test-data/CREDITS.md`. The demo ring
is "Black Opal Ring with Diamond" and the swapped one "Opal Ring", both by Danmekis (CC BY-SA 3.0). Signing, IndexedDB and
service-worker code adapted from the team's earlier `saboot-clean` prototype.
