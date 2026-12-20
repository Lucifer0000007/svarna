# Svarna Saboot

*Proof that the gold in the packet is the gold that was pledged.*

On 4 February 2026 the Karnataka High Court heard a case in which 34 packets of pledged jewellery at one bank branch had
been replaced with fakes. Gold goes into the vault in a sealed packet, and a seal proves the bag is shut. Nothing in the
process proves what is inside.

Svarna Saboot ("gold proof") is a phone web app that re-scans a pledged ornament and checks it against its signed pledge
record: **Same**, **Changed** or **Replaced**. Every flag goes to a human appraiser. It works offline.

**Live: https://svarna-saboot.vercel.app**

## Try it in 60 seconds, no jewellery needed

1. Open the link on a phone (or any browser) and tap **Sample vault**, then **Load sample vault**.
2. Open **A-01 Carved bangle** and tap **Same photo**. Verdict: Same.
3. Go back and tap **Lookalike bangle**. Verdict: Replaced.
4. Go back and tap **Altered**. Verdict: Changed, with the altered area in red.
5. After one online visit, switch on airplane mode and do it again. It still works.

If the Sample vault does not load, **Try the demo** on the home screen runs the same checks on a built-in ring.
The script for presenting it is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

<p>
  <img src="docs/assets/home.png" width="19%" alt="Home screen">
  <img src="docs/assets/sample-vault.png" width="19%" alt="Sample vault">
  <img src="docs/assets/verdict-same.png" width="19%" alt="Verdict: Same">
  <img src="docs/assets/verdict-replaced.png" width="19%" alt="Verdict: Replaced">
  <img src="docs/assets/verdict-changed.png" width="19%" alt="Verdict: Changed, difference marked in red">
</p>

## How it works

A lookalike has to pass three checks at once:

- **Look.** The new photo is matched against the pledge photo with ORB keypoints and a RANSAC homography. The number of
  agreeing points is the score. After alignment, the share of the piece that looks different is drawn in red.
- **Size.** A printed reference card with four corner markers gives the scale. Each photo is cropped to the card and
  rescaled to 4 px per mm, so sizes in millimetres are shown side by side for the appraiser.
- **Weight.** Staff type the reading from the vault scale. A gap over 0.02 g gives Replaced.

The pledge record (photo, weight, time) is signed with an ECDSA P-256 key that never leaves the phone and is stored in
IndexedDB. Nothing is uploaded; the server only hosts files. A diagram and a map of the source files are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart LR
    A[Photo on the card] --> B[Find 4 markers, warp to 4 px/mm]
    B --> C[Look: ORB + RANSAC]
    C --> D[Change map]
    D --> E[Weight check]
    E --> F[Same / Changed / Replaced]
    F --> G[Signed record in IndexedDB]
```

## What we measured

All numbers are from test images, not real gold, and none comes from a phone camera. They are copied from
[test-data/RESULTS.md](test-data/RESULTS.md) and [test-data/CARD_STRESS.md](test-data/CARD_STRESS.md); the full set with
caveats is in [docs/RESULTS.md](docs/RESULTS.md).

| test (test images, not real gold) | result |
|---|---|
| 16 Wikimedia Commons photos on the card, "re-photographed" by software: 324 pairs, threshold 40 | same piece: 48 of 48 over the threshold (46 called Same, 2 flagged Changed). Different piece: 0 of 260 called Same, including 30 look-alike pairs. Altered piece: 16 of 16 flagged Changed |
| Catalogue bangle photos, simulated re-shots of the same photo (9 designs, 50 pairs) | 37 called Same, 1 Changed, 12 Replaced. It misses 13 of 50 |
| Same bangle in a different catalogue photo (another angle) | 1 of 50 called Same |
| Lookalike and unrelated designs | 0 of 317 called Same |
| Same shape recoloured brass (AI image) | 2 of 2 called Same on the photo; only the weight catches it |
| Card stress test: 41 simulated phone-photo conditions x 2 pieces = 82 re-scans | card found in 77 of 82, Same 68, Changed 8, Replaced 1, no card 5; a different piece was never called Same or Changed (77 of 77 Replaced) |
| Sample vault: 11 ornaments, 63 re-scan photos | expected verdicts 22 Same, 29 Replaced, 11 Changed, 1 refused; checked by an automated test (a regression check, not an accuracy figure) |

The threshold of 40 was chosen on these same images, so the figures are in-sample.

## Honest limits

Also on the app's About screen.

- It does not test purity. A gold-plated replica that looks and weighs the same needs an appraiser's tests.
- It does not tell two identical factory-made pieces apart. Same design and same weight means it says Same.
- Size is shown, not judged. The verdict comes from the look and the weight; our size reading of the same piece still
  varies by a few millimetres between photos.
- The weight is typed in. The app does not read the scale itself.
- It needs the same pose. The same bangle photographed from another angle matched in only 1 of 50 test pairs.
- It can miss the real piece. 13 of 50 simulated re-shots of the same bangle photo were not called Same. A miss shows as
  Replaced or Changed, so it goes to the appraiser.
- The photo does not catch a change of tint. In our test a brass-coloured copy with the same shape matched on the photo.
- Accuracy is measured on test images only: free-licence, catalogue and AI-generated pictures placed on the card in
  software. No phone photo of real gold has been tested.
- The device key is a browser key, not a hardware Keystore. It shows a record was not edited on this phone; it does not
  show who held the phone.
- The app never decides alone. Every result goes to a human appraiser.

Live camera capture on a printed card has not been tried on a real phone.

## Deck vs this prototype

The submitted deck plans an Android app (Kotlin, CameraX, NPU, Gemma, hardware Keystore). This repository is the web
prototype of the matching, weight and signed-record steps of that plan, built so it can be tried from a link.

| deck | this prototype |
|---|---|
| Kotlin app with CameraX | Web app (TypeScript, Vite, PWA) in the phone's browser; camera through getUserMedia or a photo upload |
| MobileNet on the NPU plus OpenCV keypoints | OpenCV.js keypoints (ORB + RANSAC) only. No neural network |
| Gemma 3 1B explains flags aloud, Hindi or English | Fixed sentence templates in English and Hindi, read by the phone's speech engine. No language model |
| Android Keystore signs every record in hardware | WebCrypto ECDSA key kept in the browser. Not hardware-backed |
| Close-ups at a locked angle, motion sensors | One photo on the printed card. No angle lock, no motion sensors |
| Three checks: look, size, weight | Look and weight decide. Size is measured and shown, not judged |
| Runs fully offline | Offline after the first visit, once the files are cached |
| Speed, battery and heat measured on the iQOO 16 | Not measured on any phone. Timings here are desktop Chromium |
| No purity testing, no telling identical factory twins apart | Same |

## Why lenders pay

RBI's Lending Against Gold and Silver Collateral Directions, 2025, ask for an image of every ornament at pledge (para 27)
and a check against it at release (para 36). Paras 44 and 45 make the lender pay for anything lost or wrong, and para 46
sets Rs 5,000 a day for a late release. Gold loans outstanding in India stand at Rs 23 lakh crore (CRIF data, as reported). That
figure is the size of the whole market, not of losses to swaps. The deck proposes a per-branch annual licence and says
plainly that the price is a proposal to validate with pilot lenders.

## Run it locally

Tested with Node.js 24.

```
npm ci
npm run dev                     # http://localhost:5174
npm run build                   # dist/ and dist/sw.js
npx playwright test             # end-to-end tests on a Pixel 7 viewport
node scripts/run-eval.mjs       # the synthetic test-set table
```

`npx playwright test` builds nothing: run `npm run build` first. `run-eval.mjs` rewrites `test-data/RESULTS.md`; restore the
annotated copy with `git checkout -- test-data`. Deploying is covered in [docs/DEPLOY.md](docs/DEPLOY.md).

## Repository map

```
README.md           this file
index.html          app shell
src/                the app: card.ts, match.ts, verdict.ts, sign.ts, store.ts, explain.ts, main.ts, config.ts
public/             static files: sample vault photos, demo ring, reference card PDF, icons, manifest
tests/              Playwright end-to-end tests
scripts/            build, evaluation and sample-building scripts (see scripts/README.md)
tools/              dev-only simulators used by the evaluation scripts
test-data/          test images and measured results (see test-data/README.md)
demo-pictures/      photos and notes for a live demo with a printed card
docs/
  ARCHITECTURE.md   flow diagram and module map
  DEMO_SCRIPT.md    the 60-second demo
  DEPLOY.md         deploying to Vercel
  RESULTS.md        measured numbers, with labels
  assets/           screenshots
  pitch/            the Round 1 deck as PDF
vercel.json         static hosting headers
```

## Built for

iQOO Builders Cup India 2026, FinTech and Commerce track, by Team Overflow. Round 1 deck:
[docs/pitch/Svarna_Saboot_iQOO_Round1.pdf](docs/pitch/Svarna_Saboot_iQOO_Round1.pdf).

## Credits and licences

- Code: MIT, see [LICENSE](LICENSE).
- Test and sample photos B-02 to K-11 are from Wikimedia Commons under CC BY-SA 3.0 or 4.0. Each keeps its own licence;
  authors are listed in [test-data/CREDITS.md](test-data/CREDITS.md) and on screen in the Sample vault.
- Sample A-01 and the images in `public/samples/gemini/` are AI-generated illustrations (Gemini).
- OpenCV.js, through the `@techstark/opencv-js` package, does the image matching.
