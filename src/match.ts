// Matching one rectified photo against another: ORB keypoints on the ornament only (the card's grid is masked out),
// ratio-tested Hamming matches, then a RANSAC homography. The inlier count is the score. After alignment, the share of
// the ornament that looks different is the "changed" fraction, drawn as a heatmap. The same code runs in the app and in
// the M3 evaluation (scripts/run-eval.mjs drives it in Chromium), so the measured table is about this exact code.
import { CONFIG } from './config';
import type { CV } from './cv';

export interface Compare {
  inliers: number;
  goodMatches: number;
  keypointsA: number;
  keypointsB: number;
  /** Share of the area around the ornament that differs after alignment (0..1); null when the photos could not be aligned. */
  changedFraction: number | null;
  /** Ornament bounding box in mm (pledge, re-scan). */
  sizeA: { w: number; h: number };
  sizeB: { w: number; h: number };
  /** Re-scan aligned onto the pledge with the differing areas in red; null when not aligned. */
  heatmap: HTMLCanvasElement | null;
}

/** Grey image for keypoints, optionally contrast-boosted (CLAHE) so smooth polished metal still yields corners. */
function grey(cv: CV, rgba: CV): CV {
  const g = new cv.Mat();
  cv.cvtColor(rgba, g, cv.COLOR_RGBA2GRAY);
  if (CONFIG.claheClip > 0) {
    const c = new cv.CLAHE(CONFIG.claheClip, new cv.Size(8, 8));
    c.apply(g, g);
    c.delete();
  }
  return g;
}

/** Ornament mask: saturated (gold) or dark (stones, enamel) pixels; the card's grey grid is neither. */
export function ornamentMask(cv: CV, rgba: CV): CV {
  const rgb = new cv.Mat();
  cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
  const hsv = new cv.Mat();
  cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
  const sat = new cv.Mat();
  const lo1 = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 60, 40, 0]);
  const hi1 = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 255, 255, 0]);
  cv.inRange(hsv, lo1, hi1, sat);
  const dark = new cv.Mat();
  const lo2 = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 0, 0, 0]);
  const hi2 = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 255, 110, 0]);
  cv.inRange(hsv, lo2, hi2, dark);
  const mask = new cv.Mat();
  cv.bitwise_or(sat, dark, mask);
  const k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7));
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k);
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k);
  // keep a 3 mm margin clear: the area's printed border and warp edges are not the ornament
  const m = 3 * CONFIG.pxPerMm;
  cv.rectangle(mask, new cv.Point(0, 0), new cv.Point(mask.cols - 1, mask.rows - 1), new cv.Scalar(0), m);
  for (const x of [rgb, hsv, sat, lo1, hi1, dark, lo2, hi2, k]) x.delete();
  return mask;
}

function bboxMm(cv: CV, mask: CV) {
  if (cv.countNonZero(mask) === 0) return { w: 0, h: 0 };
  // boundingRect of a single-channel image = the box around its non-zero pixels
  const r = cv.boundingRect(mask);
  return { w: +(r.width / CONFIG.pxPerMm).toFixed(1), h: +(r.height / CONFIG.pxPerMm).toFixed(1) };
}

export function compare(cv: CV, a: HTMLCanvasElement, b: HTMLCanvasElement, wantHeatmap = true): Compare {
  const A = cv.imread(a);
  const B = cv.imread(b);
  const mA = ornamentMask(cv, A);
  const mB = ornamentMask(cv, B);
  const gA = grey(cv, A);
  const gB = grey(cv, B);
  // nfeatures, scaleFactor, nlevels, edgeThreshold, firstLevel, WTA_K, scoreType (0 = HARRIS), patchSize, fastThreshold
  const orb = new cv.ORB(CONFIG.orbFeatures, 1.2, 8, 31, 0, 2, 0, 31, CONFIG.orbFastThreshold);
  const kA = new cv.KeyPointVector();
  const kB = new cv.KeyPointVector();
  const dA = new cv.Mat();
  const dB = new cv.Mat();
  orb.detectAndCompute(gA, mA, kA, dA);
  orb.detectAndCompute(gB, mB, kB, dB);
  const out: Compare = {
    inliers: 0, goodMatches: 0, keypointsA: kA.size(), keypointsB: kB.size(), changedFraction: null,
    sizeA: bboxMm(cv, mA), sizeB: bboxMm(cv, mB), heatmap: null,
  };
  const cleanup: CV[] = [A, B, mA, mB, gA, gB, orb, kA, kB, dA, dB];
  if (dA.rows >= 2 && dB.rows >= 2) {
    const bf = new cv.BFMatcher(cv.NORM_HAMMING, false);
    const knn = new cv.DMatchVectorVector();
    bf.knnMatch(dB, dA, knn, 2);
    const src: number[] = [];
    const dst: number[] = [];
    for (let i = 0; i < knn.size(); i++) {
      const pair = knn.get(i);
      if (pair.size() === 2) {
        const m = pair.get(0);
        const n = pair.get(1);
        if (m.distance < CONFIG.ratio * n.distance) {
          const pb = kB.get(m.queryIdx).pt;
          const pa = kA.get(m.trainIdx).pt;
          src.push(pb.x, pb.y);
          dst.push(pa.x, pa.y);
        }
      }
      pair.delete();
    }
    out.goodMatches = src.length / 2;
    cleanup.push(bf, knn);
    if (out.goodMatches >= 8) {
      const s = cv.matFromArray(out.goodMatches, 1, cv.CV_32FC2, src);
      const d = cv.matFromArray(out.goodMatches, 1, cv.CV_32FC2, dst);
      const inl = new cv.Mat();
      const H = cv.findHomography(s, d, cv.RANSAC, CONFIG.ransacPx, inl);
      cleanup.push(s, d, inl, H);
      if (!H.empty() && saneHomography(H)) {
        out.inliers = cv.countNonZero(inl);
        const diff = differ(cv, A, B, mA, mB, H, wantHeatmap);
        out.changedFraction = diff.fraction;
        out.heatmap = diff.canvas;
      }
    }
  }
  for (const x of cleanup) x.delete();
  return out;
}

/** Reject degenerate fits: the re-scan is in the same card frame, so the warp is near a rigid motion (scale 0.6..1.6). */
function saneHomography(H: CV): boolean {
  const h = H.data64F;
  const det = h[0] * h[4] - h[1] * h[3];
  return det > 0.36 && det < 2.6 && Math.abs(h[6]) < 0.002 && Math.abs(h[7]) < 0.002;
}

function differ(cv: CV, A: CV, B: CV, mA: CV, mB: CV, H: CV, wantCanvas: boolean): { fraction: number; canvas: HTMLCanvasElement | null } {
  const size = new cv.Size(A.cols, A.rows);
  const warped = new cv.Mat();
  cv.warpPerspective(B, warped, H, size, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255, 255, 255, 255));
  const wmB = new cv.Mat();
  cv.warpPerspective(mB, wmB, H, size, cv.INTER_NEAREST);
  // where to look: around the ornament in either photo (a removed part leaves the pledge mask, an added one the re-scan's)
  const roi = new cv.Mat();
  cv.bitwise_or(mA, wmB, roi);
  const k5 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5 * CONFIG.pxPerMm, 5 * CONFIG.pxPerMm));
  cv.dilate(roi, roi, k5);
  // colour difference in Lab: chroma (a, b) counts fully, lightness at 0.3 so a change of lighting is not a change of piece
  const lab = (m: CV) => {
    const rgb = new cv.Mat();
    cv.cvtColor(m, rgb, cv.COLOR_RGBA2RGB);
    const l = new cv.Mat();
    cv.cvtColor(rgb, l, cv.COLOR_RGB2Lab);
    cv.GaussianBlur(l, l, new cv.Size(7, 7), 0);
    rgb.delete();
    return l;
  };
  const la = lab(A);
  const lb = lab(warped);
  // cancel a global change of exposure or white balance: map each Lab channel of the re-scan to the pledge's mean and
  // spread, measured over each photo's own ornament (an over-exposed re-scan otherwise reads as "changed" everywhere)
  const ca = new cv.MatVector();
  const cb = new cv.MatVector();
  cv.split(la, ca);
  cv.split(lb, cb);
  const outB = new cv.MatVector();
  for (let i = 0; i < 3; i++) {
    const a = ca.get(i);
    const b = cb.get(i);
    const ma = new cv.Mat(); const sa = new cv.Mat(); const mb = new cv.Mat(); const sb = new cv.Mat();
    cv.meanStdDev(a, ma, sa, mA);
    cv.meanStdDev(b, mb, sb, wmB);
    const k = sb.data64F[0] > 1 ? sa.data64F[0] / sb.data64F[0] : 1;
    const g = Math.min(2, Math.max(0.5, k));
    const nb = new cv.Mat();
    b.convertTo(nb, -1, g, ma.data64F[0] - g * mb.data64F[0]);
    outB.push_back(nb);
    for (const x of [a, b, ma, sa, mb, sb, nb]) x.delete();
  }
  cv.merge(outB, lb);
  ca.delete(); cb.delete(); outB.delete();
  const d = new cv.Mat();
  cv.absdiff(la, lb, d);
  const ch = new cv.MatVector();
  cv.split(d, ch);
  const de = new cv.Mat();
  cv.addWeighted(ch.get(1), 1, ch.get(2), 1, 0, de);
  cv.addWeighted(de, 1, ch.get(0), 0.3, 0, de);
  const bin = new cv.Mat();
  cv.threshold(de, bin, 24, 255, cv.THRESH_BINARY);
  const k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9));
  cv.morphologyEx(bin, bin, cv.MORPH_OPEN, k);
  cv.bitwise_and(bin, roi, bin);
  // share of the ornament's neighbourhood (not of its own pixels: a thin chain has almost none)
  const area = Math.max(cv.countNonZero(roi), 1);
  const fraction = Math.min(1, cv.countNonZero(bin) / area);
  let canvas: HTMLCanvasElement | null = null;
  if (wantCanvas) {
    const vis = warped.clone();
    const red = new cv.Mat(vis.rows, vis.cols, vis.type(), [230, 30, 30, 255]);
    const blend = new cv.Mat();
    cv.addWeighted(vis, 0.45, red, 0.55, 0, blend);
    blend.copyTo(vis, bin);
    canvas = document.createElement('canvas');
    cv.imshow(canvas, vis);
    vis.delete(); red.delete(); blend.delete();
  }
  for (const x of [warped, wmB, roi, k5, la, lb, d, ch, de, bin, k]) x.delete();
  return { fraction, canvas };
}
