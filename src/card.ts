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

/** Centres of the four corner markers in image pixels, ordered TL, TR, BR, BL; null when fewer than four are found. */
export function findMarkers(cv: CV, src: CV): { x: number; y: number }[] | null {
  const gray = new cv.Mat();
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  const bin = new cv.Mat();
  const block = (Math.max(31, Math.round(Math.min(src.cols, src.rows) / 12)) | 1);
  cv.adaptiveThreshold(gray, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, block, 12);
  const contours = new cv.MatVector();
  const hier = new cv.Mat();
  cv.findContours(bin, contours, hier, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE);
  const minArea = (src.cols * src.rows) / 6000;
  const found: { x: number; y: number; area: number }[] = [];
  const h = hier.data32S;
  for (let i = 0; i < contours.size(); i++) {
    const outer = contours.get(i);
    const area = squareish(cv, outer, minArea);
    const child = h[i * 4 + 2];
    if (area && child >= 0) {
      const inner = contours.get(child);
      const ia = squareish(cv, inner, minArea / 8);
      const ratio = ia / area;
      // the white square is 7/12 of the marker's side (ratio ~0.34) and holds the black dot
      if (ia && ratio > 0.15 && ratio < 0.6 && h[child * 4 + 2] >= 0) {
        const mo = cv.moments(outer);
        found.push({ x: mo.m10 / mo.m00, y: mo.m01 / mo.m00, area });
      }
      inner.delete();
    }
    outer.delete();
  }
  gray.delete(); bin.delete(); contours.delete(); hier.delete();
  if (found.length < 4) return null;
  // keep the four largest of similar size (a nested duplicate is dropped by distance)
  found.sort((a, b) => b.area - a.area);
  const pick: typeof found = [];
  for (const f of found) {
    if (pick.every((p) => Math.hypot(p.x - f.x, p.y - f.y) > Math.sqrt(f.area))) pick.push(f);
    if (pick.length === 4) break;
  }
  if (pick.length < 4 || pick[3].area < pick[0].area / 6) return null;
  const tl = pick.reduce((a, b) => (b.x + b.y < a.x + a.y ? b : a));
  const br = pick.reduce((a, b) => (b.x + b.y > a.x + a.y ? b : a));
  const rest = pick.filter((p) => p !== tl && p !== br);
  if (rest.length !== 2) return null;
  const [tr, bl] = rest[0].x - rest[0].y > rest[1].x - rest[1].y ? [rest[0], rest[1]] : [rest[1], rest[0]];
  // The card is wider than tall (marker centres 138 x 88 mm apart). If the "top" edge is the short one, the photo was
  // taken with the phone turned a quarter (portrait), and mapping it as it stands stretches the piece: the same bangle
  // then scored 14 and 0 points against its own pledge (18 Dec probe). Turn the order so the long edge is the top again.
  // Which long edge ends up on top (a half turn) does not matter: the matcher is rotation-invariant (612 points at 180°).
  const d = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  if (d(tl, tr) + d(bl, br) < d(tr, br) + d(tl, bl)) return [bl, tl, tr, br];
  return [tl, tr, br, bl];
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
