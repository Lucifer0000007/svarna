# Architecture

Everything runs in the phone's browser. The web server only hosts static files; there is no backend and nothing is uploaded.

## Flow of one re-scan

```mermaid
flowchart TD
    A["Capture<br/>camera or photo upload"] --> B["Card detection<br/>find the 4 corner markers"]
    B -->|"fewer than 4 markers"| X["Refused: no reference card found<br/>(nothing is signed or compared)"]
    B --> C["Warp to the card frame<br/>150 x 100 mm at 4 px/mm"]
    C --> D["Look check<br/>ORB keypoints on the ornament,<br/>ratio test, RANSAC homography<br/>score = inliers"]
    D --> E["Change map<br/>align, Lab colour difference,<br/>share of area that differs (red)"]
    C --> F["Size<br/>ornament box in mm<br/>shown to the appraiser, not judged"]
    G["Weight<br/>typed in by staff"] --> H
    D --> H
    E --> H["Verdict<br/>Same / Changed / Replaced"]
    H --> I["Every flag goes to a human appraiser"]
    P["Pledge: same steps A to C,<br/>plus weight and timestamp"] --> R["ECDSA P-256 signed record<br/>in IndexedDB on this phone"]
    R -->|"pledge photo and weight"| D
```

The verdict rule (`src/verdict.ts`): fewer than 40 inliers, or a weight gap over 0.02 g, gives **Replaced**. Otherwise a
changed area of 3 % or more gives **Changed**. Otherwise **Same**. All thresholds are in `src/config.ts`.

## Module map (`src/`)

| file | what it does |
|---|---|
| `main.ts` | The whole UI: hash-routed screens (home, pledge, re-scan, records, sample vault, demo, reference card, about), capture, verdict view |
| `card.ts` | The printed reference card as SVG; finds the four corner markers, warps the photo to 4 px/mm, corrects light cast from the paper white (`rectify`) |
| `match.ts` | ORB + ratio test + RANSAC homography on the ornament only; change map after alignment; ornament size in mm (`compare`) |
| `verdict.ts` | The pure verdict rule: Same, Changed or Replaced from inliers, changed area and weights |
| `config.ts` | Every tunable number in one place: card size, 4 px/mm, thresholds, ORB settings |
| `sign.ts` | WebCrypto ECDSA P-256 device key (non-extractable); sign and verify records; SHA-256 of the image |
| `store.ts` | IndexedDB: signed records and the device key, on this phone only |
| `explain.ts` | Fixed English and Hindi sentence templates for each verdict, and read-aloud through the browser's speech engine |
| `cv.ts` | Lazy loader for OpenCV.js (13 MB, fetched on first match, then cached by the service worker) |
| `style.css` | Styles |
| `env.d.ts` | Type declarations for Vite and the build-stamp constant |

## Other pieces

| path | role |
|---|---|
| `scripts/postbuild.mjs` | Writes `dist/sw.js`, a cache-first service worker that precaches every built file (offline after the first visit) |
| `public/samples/` | Sample vault photos and `samples.json` (expected verdicts, checked by `tests/samples.spec.ts`) |
| `public/demo/` | The built-in "Try the demo" ring photos |
| `tools/harness.ts`, `tools/stress.ts` | Dev-only simulators that place a piece on the card and "photograph" it; they call the app's own `rectify()` and `compare()` |
