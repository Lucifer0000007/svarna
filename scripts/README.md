# scripts/

Run from the repository root. `npm run build`, `npm run dev` and `npm run eval` call some of these.

| script | what it does |
|---|---|
| `copy-vendor.mjs` | Copies OpenCV.js (13 MB) into `public/vendor/` before dev and build; runs automatically |
| `postbuild.mjs` | Writes `dist/sw.js`, the offline service worker that precaches every built file; runs after `vite build` |
| `run-eval.mjs` | Builds the synthetic test set from `test-data/source/` and prints the measured table (`--regen` rebuilds the photos). Overwrites `test-data/results.json` and `test-data/RESULTS.md`; the committed `RESULTS.md` carries hand-written notes, so restore it with `git checkout -- test-data` afterwards |
| `card-stress.mjs` | Card stress test: simulated phone photos of the printed card under many conditions, scored by the app's own code; writes `test-data/stress/results.json` (summary in `test-data/CARD_STRESS.md`) |
| `sweep.mjs` | Dev only: compares matcher settings (ORB, CLAHE) on both test sets; needs the local `test-data/ext/` folder |
| `ext-eval.mjs` | Catalogue-photo check; needs a local `test-data/ext/` folder (third-party photos, not in the repo) |
| `fetch-commons.mjs` | Downloads Wikimedia Commons thumbnails for the test set from a JSON list |
| `make-samples.py` | Builds `public/samples/` (images and `samples.json`) for the in-app Sample vault |
| `samples-probe.mjs` | Runs every candidate sample re-scan through the built app (`npm run build` first) and records the verdicts; used by `make-samples.py --final` |
| `make-card-pdf.mjs` | Builds the A4 print file of the reference card at exactly 150 x 100 mm, with crop marks and a 10 cm ruler |
| `make-board.mjs` | Builds the demo boards in `demo-pictures/` from the photos and `expected-screens/run.json` |
