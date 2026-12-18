// The printed reference card: an SVG at true size (150 x 100 mm), four corner markers (a black square with a white square
// and a black dot inside, so the detector can tell them from jewellery), a 5 mm grid and the ornament area. A photo of the
// card is cropped and rescaled to the card frame (4 px per mm), which is what makes sizes and the difference map comparable.
import { CONFIG } from './config';
import type { CV } from './cv';

const { wMm, hMm, markerMm, markerInset } = CONFIG.card;
const A = CONFIG.area;

export function cardSvg(): string {
  const m = (cx: number, cy: number) => {
    const o = markerMm / 2;
    return `<rect x="${cx - o}" y="${cy - o}" width="${markerMm}" height="${markerMm}" fill="#000"/>` +
      `<rect x="${cx - 3.5}" y="${cy - 3.5}" width="7" height="7" fill="#fff"/>` +
      `<rect x="${cx - 1.5}" y="${cy - 1.5}" width="3" height="3" fill="#000"/>`;
  };
  let grid = '';
  for (let x = A.x0; x <= A.x1 + 0.01; x += 5) grid += `<line x1="${x}" y1="${A.y0}" x2="${x}" y2="${A.y1}"/>`;
  for (let y = A.y0; y <= A.y1 + 0.01; y += 5) grid += `<line x1="${A.x0}" y1="${y}" x2="${A.x1}" y2="${y}"/>`;
  const i = markerInset;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${wMm}mm" height="${hMm}mm" viewBox="0 0 ${wMm} ${hMm}">` +
    `<rect width="${wMm}" height="${hMm}" fill="#fff"/>` +
    `<g stroke="#d5dbe0" stroke-width="0.2">${grid}</g>` +
    `<rect x="${A.x0}" y="${A.y0}" width="${A.x1 - A.x0}" height="${A.y1 - A.y0}" fill="none" stroke="#9aa5ad" stroke-width="0.35"/>` +
    m(i, i) + m(wMm - i, i) + m(wMm - i, hMm - i) + m(i, hMm - i) +
    `<text x="${wMm / 2}" y="${hMm - 1.2}" font-size="2.6" text-anchor="middle" fill="#6b757c" font-family="sans-serif">Svarna Saboot reference card · 150 x 100 mm · print at 100% · place the ornament inside the box</text>` +
    `</svg>`;
}

export interface Rectified {
  /** The ornament area of the card, in the card frame (CONFIG.pxPerMm). */
  canvas: HTMLCanvasElement;
  /** False when no card was found and the whole photo was used instead: sizes are then not comparable. */
  cardFound: boolean;
}

function squareish(cv: CV, c: CV, minArea: number) {
  const peri = cv.arcLength(c, true);
  const ap = new cv.Mat();
  cv.approxPolyDP(c, ap, 0.06 * peri, true);
  const ok = ap.rows === 4 && cv.isContourConvex(ap) && cv.contourArea(ap) > minArea;
  ap.delete();
  if (!ok) return 0;
  const r = cv.boundingRect(c);
  const aspect = r.width / r.height;
  return aspect > 0.5 && aspect < 2 ? cv.contourArea(c) : 0;
}

type Pt = { x: number; y: number };

/** Marker candidates in a binary image (dark = 255): a black square holding a white square that holds a black dot. */
function markerCandidates(cv: CV, bin: CV): (Pt & { area: number })[] {
  const contours = new cv.MatVector();
  const hier = new cv.Mat();
  cv.findContours(bin, contours, hier, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE);
  const minArea = (bin.cols * bin.rows) / 6000;
  const found: (Pt & { area: number })[] = [];
  const h = hier.data32S;
  for (let i = 0; i < contours.size(); i++) {
    const child = h[i * 4 + 2];
    if (child < 0) continue;
    const outer = contours.get(i);
    // cheap area test first: sensor noise makes tens of thousands of tiny contours, and approxPolyDP on each is slow
    const area = cv.contourArea(outer) < minArea * 0.8 ? 0 : squareish(cv, outer, minArea);
    if (area && h[child * 4 + 2] >= 0) {
      const inner = contours.get(child);
      const ia = squareish(cv, inner, minArea / 8);
      const ratio = ia / area;
      // the white square is 7/12 of the marker's side (ratio ~0.34) and holds the black dot
      if (ia && ratio > 0.15 && ratio < 0.6) {
        const mo = cv.moments(outer);
        found.push({ x: mo.m10 / mo.m00, y: mo.m01 / mo.m00, area });
      }
      inner.delete();
    }
    outer.delete();
  }
  contours.delete(); hier.delete();
  return found;
}

/** The four markers out of the candidates, ordered clockwise from the corner that starts a long edge; null if they do not form a card. */
function pickFour(found: (Pt & { area: number })[]): Pt[] | null {
  if (found.length < 4) return null;
  // keep the four largest of similar size (a nested duplicate is dropped by distance)
  found.sort((a, b) => b.area - a.area);
  const pick: typeof found = [];
  for (const f of found) {
    if (pick.every((p) => Math.hypot(p.x - f.x, p.y - f.y) > Math.sqrt(f.area))) pick.push(f);
    if (pick.length === 4) break;
  }
  if (pick.length < 4 || pick[3].area < pick[0].area / 6) return null;
  // Order by angle round the centre (clockwise on screen). The old rule "smallest x+y is top-left" mixed up the corners of a
  // card turned about 45 degrees (rotated 45 deg: 0 inliers against its own pledge, 18 Dec card stress test).
  const cx = pick.reduce((a, p) => a + p.x, 0) / 4;
  const cy = pick.reduce((a, p) => a + p.y, 0) / 4;
  let q: Pt[] = pick.map(({ x, y }) => ({ x, y })).sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // four markers of a card form a convex quadrilateral; anything else is clutter
  const cross = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const signs = q.map((_, k) => Math.sign(cross(q[k], q[(k + 1) % 4], q[(k + 2) % 4])));
  if (!signs.every((s) => s === signs[0] && s !== 0)) return null;
  // The card is wider than tall (marker centres 138 x 88 mm apart). If the "top" edge is the short one, the photo was
  // taken with the phone turned a quarter (portrait), and mapping it as it stands stretches the piece: the same bangle
  // then scored 14 and 0 points against its own pledge (18 Dec probe). Turn the order so the long edge is the top again.
  // Which long edge ends up on top (a half turn) does not matter: the matcher is rotation-invariant (612 points at 180 deg).
  const d = (p: Pt, r: Pt) => Math.hypot(p.x - r.x, p.y - r.y);
  if (d(q[0], q[1]) + d(q[2], q[3]) < d(q[1], q[2]) + d(q[3], q[0])) q = [q[1], q[2], q[3], q[0]];
  return q;
}

/** Binary "dark" images to search, most trusted first. Pass 0 is the original rule; the others only run when it finds no card. */
function binarise(cv: CV, gray: CV, pass: number): CV {
  const bin = new cv.Mat();
  const m = Math.min(gray.cols, gray.rows);
  const block = (Math.max(31, Math.round(m / 12)) | 1);
  if (pass === 0) {
    cv.adaptiveThreshold(gray, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, block, 12);
    return bin;
  }
  const sm = new cv.Mat();
  const sigma = (pass === 3 ? 2 : 1) * Math.max(1, m / 800);
  cv.GaussianBlur(gray, sm, new cv.Size(0, 0), sigma);
  if (pass === 1) cv.adaptiveThreshold(sm, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, block, 6);
  else if (pass === 3) cv.adaptiveThreshold(sm, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, block, 3);
  else {
    // pass 2: divide by the local brightness (dim light, a shadow or a bright patch across the card), then cut at 55 %
    const bg = new cv.Mat();
    const flat = new cv.Mat();
    // the brightness map is smooth, so it is made on a 1/8 size copy (a sigma of m/8 on the full image takes 20 s)
    const small = new cv.Mat();
    cv.resize(gray, small, new cv.Size(Math.max(1, gray.cols >> 3), Math.max(1, gray.rows >> 3)), 0, 0, cv.INTER_AREA);
    cv.GaussianBlur(small, small, new cv.Size(0, 0), m / 64);
    cv.resize(small, bg, new cv.Size(gray.cols, gray.rows), 0, 0, cv.INTER_LINEAR);
    small.delete();
    cv.divide(sm, bg, flat, 160, cv.CV_8U);
    cv.threshold(flat, bin, 88, 255, cv.THRESH_BINARY_INV);
    bg.delete(); flat.delete();
  }
  sm.delete();
  return bin;
}
const PASSES = 4;

/** Centres of the four corner markers in image pixels, ordered clockwise starting a long edge; null when no card is found. */
export function findMarkers(cv: CV, src: CV): Pt[] | null {
  const gray0 = new cv.Mat();
  cv.cvtColor(src, gray0, cv.COLOR_RGBA2GRAY);
  // search at most 2000 px on the long side: a 12 MP phone photo is 4x slower for no gain, and noise is averaged out
  const f = Math.max(src.cols, src.rows) > 2000 ? 2000 / Math.max(src.cols, src.rows) : 1;
  let gray = gray0;
  if (f < 1) { gray = new cv.Mat(); cv.resize(gray0, gray, new cv.Size(Math.round(src.cols * f), Math.round(src.rows * f)), 0, 0, cv.INTER_AREA); }
  let pts: Pt[] | null = null;
  for (let pass = 0; pass < PASSES && !pts; pass++) {
    const bin = binarise(cv, gray, pass);
    pts = pickFour(markerCandidates(cv, bin));
    bin.delete();
  }
  if (gray !== gray0) gray.delete();
  gray0.delete();
  return pts && pts.map((p) => ({ x: p.x / f, y: p.y / f }));
}

/** Paper white as the camera saw it: the white ring of each marker (2.5 mm from its centre). The middle two of the four readings
 * are averaged, so one marker lost to a shadow or glare does not matter. Returns per-channel gains that (a) remove a colour cast of
 * the light (warm or cool: channels pulled to their mean, brightness kept) and (b) lift a dark photo (paper below 150 of 255) to 190.
 * A photo with neutral paper of normal brightness gets [1, 1, 1]: the ornament thresholds in match.ts were tuned on those. */
function paperGain(cv: CV, src: CV, pts: Pt[]): number[] {
  const i = markerInset;
  const mm = [i, i, wMm - i, i, wMm - i, hMm - i, i, hMm - i];
  const a = cv.matFromArray(4, 1, cv.CV_32FC2, mm);
  const b = cv.matFromArray(4, 1, cv.CV_32FC2, pts.flatMap((p) => [p.x, p.y]));
  const M = cv.getPerspectiveTransform(a, b);
  const T = Array.from(M.data64F as Float64Array);
  a.delete(); b.delete(); M.delete();
  const px = src.data as Uint8Array;
  const reads: number[][] = [];
  for (let k = 0; k < 4; k++) {
    const per: number[][] = [[], [], []];
    for (const [dx, dy] of [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5], [2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-2.5, -2.5]]) {
      const X = mm[k * 2] + dx, Y = mm[k * 2 + 1] + dy;
      const w = T[6] * X + T[7] * Y + T[8];
      const u = Math.round((T[0] * X + T[1] * Y + T[2]) / w), v = Math.round((T[3] * X + T[4] * Y + T[5]) / w);
      if (u < 1 || v < 1 || u >= src.cols - 1 || v >= src.rows - 1) continue;
      for (let c = 0; c < 3; c++) { let s = 0; for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) s += px[((v + yy) * src.cols + u + xx) * 4 + c]; per[c].push(s / 9); }
    }
    if (per[0].length >= 4) reads.push(per.map((r) => r.sort((p, q) => p - q)[r.length >> 1]));
  }
  if (reads.length < 3) return [1, 1, 1];
  const paper = [0, 1, 2].map((c) => {
    const v = reads.map((r) => r[c]).sort((p, q) => p - q);
    return Math.max(1, reads.length === 4 ? (v[1] + v[2]) / 2 : v[1]);
  });
  const L = (paper[0] + paper[1] + paper[2]) / 3;
  const cast = Math.max(...paper) / Math.min(...paper) >= 1.12;
  const lift = L < 150 ? 190 / L : 1;
  return paper.map((p) => Math.min(4, Math.max(0.5, (cast ? L / p : 1) * lift)));
}

/** Crop and rescale a photo to the card's ornament area. Falls back to the whole photo when no card is found. */
export function rectify(cv: CV, input: HTMLCanvasElement | HTMLImageElement): Rectified {
  const ppm = CONFIG.pxPerMm;
  const outW = (A.x1 - A.x0) * ppm;
  const outH = (A.y1 - A.y0) * ppm;
  const src = cv.imread(input);
  const pts = findMarkers(cv, src);
  const dst = new cv.Mat();
  let cardFound = false;
  if (pts) {
    const i = markerInset;
    // map the marker centres to where they sit in the card frame, shifted so the ornament area starts at (0,0)
    const to = [i, i, wMm - i, i, wMm - i, hMm - i, i, hMm - i].map((v, k) => (v - (k % 2 === 0 ? A.x0 : A.y0)) * ppm);
    const from = cv.matFromArray(4, 1, cv.CV_32FC2, pts.flatMap((p) => [p.x, p.y]));
    const toM = cv.matFromArray(4, 1, cv.CV_32FC2, to);
    const M = cv.getPerspectiveTransform(from, toM);
    cv.warpPerspective(src, dst, M, new cv.Size(outW, outH), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255, 255, 255, 255));
    from.delete(); toM.delete(); M.delete();
    cardFound = true;
    // Lighting: take out a warm/cool cast and lift a dark photo, judged on the paper's white, so the same piece looks
    // alike in the pledge and in the re-scan. Normal light on neutral paper is left untouched (paperGain returns 1).
    const g = paperGain(cv, src, pts);
    if (g.some((v) => v !== 1)) {
      const px = dst.data as Uint8Array;
      const d = new Uint8ClampedArray(px.buffer, px.byteOffset, dst.cols * dst.rows * 4);
      for (let p = 0; p < d.length; p += 4) { d[p] *= g[0]; d[p + 1] *= g[1]; d[p + 2] *= g[2]; }
    }
  } else {
    // no card: letterbox the whole photo into the area so matching still works (size check is then switched off)
    const s = Math.min(outW / src.cols, outH / src.rows);
    const tmp = new cv.Mat();
    cv.resize(src, tmp, new cv.Size(Math.round(src.cols * s), Math.round(src.rows * s)), 0, 0, cv.INTER_AREA);
    dst.create(outH, outW, src.type());
    dst.setTo(new cv.Scalar(255, 255, 255, 255));
    const roi = dst.roi(new cv.Rect(Math.floor((outW - tmp.cols) / 2), Math.floor((outH - tmp.rows) / 2), tmp.cols, tmp.rows));
    tmp.copyTo(roi);
    roi.delete(); tmp.delete();
  }
  const canvas = document.createElement('canvas');
  cv.imshow(canvas, dst);
  src.delete(); dst.delete();
  return { canvas, cardFound };
}
