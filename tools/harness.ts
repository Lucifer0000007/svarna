// Dev-only harness page (not part of the app build). Driven by scripts/run-eval.mjs through Playwright Chromium:
// 1. gen(): builds SYNTHETIC card photos from the Commons source images (print the card, place the piece, "photograph"
//    it with a random camera: perspective, rotation, scale, lighting, blur, noise).
// 2. evaluate(): runs the app's own rectify() + compare() on pledge/re-scan pairs and returns raw scores.
import { cardSvg, rectify } from '../src/card';
import { CONFIG } from '../src/config';
import { loadCv } from '../src/cv';
import { compare } from '../src/match';

const PPM = 8; // print resolution of the synthetic card (px per mm)

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('load ' + src));
    i.src = src;
  });
}

let cardImg: HTMLImageElement | null = null;
async function printedCard(): Promise<HTMLCanvasElement> {
  if (!cardImg) cardImg = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cardSvg()));
  const c = document.createElement('canvas');
  c.width = CONFIG.card.wMm * PPM;
  c.height = CONFIG.card.hMm * PPM;
  c.getContext('2d')?.drawImage(cardImg, 0, 0, c.width, c.height);
  return c;
}

/** Cut the piece out of its photo: the Commons photos have plain backgrounds, so keep pixels far from the border colour. */
export function cutout(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  // background colour = median of the border pixels
  const border: number[][] = [];
  for (let i = 0; i < c.width; i += 4) for (const y of [0, c.height - 1]) { const k = (y * c.width + i) * 4; border.push([p[k], p[k + 1], p[k + 2]]); }
  for (let j = 0; j < c.height; j += 4) for (const xx of [0, c.width - 1]) { const k = (j * c.width + xx) * 4; border.push([p[k], p[k + 1], p[k + 2]]); }
  const med = [0, 1, 2].map((ch) => border.map((b) => b[ch]).sort((a, b) => a - b)[border.length >> 1]);
  for (let k = 0; k < p.length; k += 4) {
    const dist = Math.hypot(p[k] - med[0], p[k + 1] - med[1], p[k + 2] - med[2]);
    p[k + 3] = dist < 38 ? 0 : dist < 60 ? Math.round(((dist - 38) / 22) * 255) : 255;
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** Keep only the main piece(s): drop alpha blobs smaller than 15 % of the largest (reflections, specks of background). */
export async function keepMain(c: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const cv = await loadCv('/vendor/opencv.js');
  const m = cv.imread(c);
  const ch = new cv.MatVector();
  cv.split(m, ch);
  const alpha = ch.get(3);
  const bin = new cv.Mat();
  cv.threshold(alpha, bin, 128, 255, cv.THRESH_BINARY);
  const cs = new cv.MatVector();
  const hier = new cv.Mat();
  cv.findContours(bin, cs, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  let big = 0;
  for (let i = 0; i < cs.size(); i++) { const ci = cs.get(i); big = Math.max(big, cv.contourArea(ci)); ci.delete(); }
  const keep = cv.Mat.zeros(bin.rows, bin.cols, cv.CV_8UC1);
  for (let i = 0; i < cs.size(); i++) {
    const ci = cs.get(i);
    if (cv.contourArea(ci) >= 0.15 * big) cv.drawContours(keep, cs, i, new cv.Scalar(255), -1);
    ci.delete();
  }
  const k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
  cv.dilate(keep, keep, k);
  cv.bitwise_and(alpha, keep, alpha);
  const parts = new cv.MatVector();
  for (let i = 0; i < 3; i++) { const p = ch.get(i); parts.push_back(p); p.delete(); }
  parts.push_back(alpha);
  cv.merge(parts, m);
  const out = document.createElement('canvas');
  cv.imshow(out, m);
  for (const x of [m, ch, alpha, bin, cs, hier, keep, k, parts]) x.delete();
  return out;
}

interface Place { dxMm: number; dyMm: number; rot: number; alter?: boolean }

/** The card with the piece placed in its area (centre + offset, rotated). `alter` paints over a part (a missing stone). */
async function placed(piece: HTMLCanvasElement, pl: Place, r: () => number): Promise<HTMLCanvasElement> {
  const card = await printedCard();
  const x = card.getContext('2d') as CanvasRenderingContext2D;
  const A = CONFIG.area;
  const aw = (A.x1 - A.x0) * PPM;
  const ah = (A.y1 - A.y0) * PPM;
  const s = Math.min((aw * 0.62) / piece.width, (ah * 0.62) / piece.height);
  x.save();
  x.translate((A.x0 + (A.x1 - A.x0) / 2 + pl.dxMm) * PPM, (A.y0 + (A.y1 - A.y0) / 2 + pl.dyMm) * PPM);
  x.rotate((pl.rot * Math.PI) / 180);
  x.shadowColor = 'rgba(0,0,0,0.25)';
  x.shadowBlur = 6;
  x.drawImage(piece, (-piece.width * s) / 2, (-piece.height * s) / 2, piece.width * s, piece.height * s);
  if (pl.alter) {
    // a dull grey patch over ~a fifth of the piece: a stone or a section swapped for base metal
    x.shadowBlur = 0;
    x.fillStyle = '#8d8a80';
    const w = piece.width * s;
    const hh = piece.height * s;
    x.beginPath();
    x.ellipse((r() - 0.5) * w * 0.3, (r() - 0.5) * hh * 0.3, w * 0.22, hh * 0.2, r() * 3, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
  return card;
}

/** "Photograph" the card: random perspective, rotation and scale on a table, then lighting, blur and sensor noise. */
async function photograph(card: HTMLCanvasElement, r: () => number, hard: number): Promise<HTMLCanvasElement> {
  const cv = await loadCv('/vendor/opencv.js');
  const W = 1600;
  const H = 1200;
  const src = cv.imread(card);
  const cw = card.width;
  const ch = card.height;
  const scale = (0.62 + r() * 0.2) * (W / cw);
  const rot = ((r() - 0.5) * 2 * 22 * hard * Math.PI) / 180;
  const cx = W / 2 + (r() - 0.5) * 120;
  const cy = H / 2 + (r() - 0.5) * 90;
  const corners = [[-cw / 2, -ch / 2], [cw / 2, -ch / 2], [cw / 2, ch / 2], [-cw / 2, ch / 2]].map(([px, py]) => {
    const jx = (r() - 0.5) * 0.12 * hard * cw;
    const jy = (r() - 0.5) * 0.12 * hard * ch;
    const qx = (px + jx) * scale;
    const qy = (py + jy) * scale;
    return [cx + qx * Math.cos(rot) - qy * Math.sin(rot), cy + qx * Math.sin(rot) + qy * Math.cos(rot)];
  });
  const from = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, cw, 0, cw, ch, 0, ch]);
  const to = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flat());
  const M = cv.getPerspectiveTransform(from, to);
  const table = new cv.Mat(H, W, cv.CV_8UC4, [58 + r() * 30, 44 + r() * 20, 32 + r() * 15, 255]);
  const warped = new cv.Mat();
  cv.warpPerspective(src, warped, M, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
  const mask = new cv.Mat();
  const ones = new cv.Mat(ch, cw, cv.CV_8UC1, [255, 0, 0, 0]);
  cv.warpPerspective(ones, mask, M, new cv.Size(W, H));
  warped.copyTo(table, mask);
  // lighting: gain and offset, then blur and noise
  const gain = 0.8 + r() * 0.35 * hard + 0.05;
  const bias = (r() - 0.5) * 40 * hard;
  table.convertTo(table, -1, gain, bias);
  const sigma = 0.3 + r() * 1.6 * hard;
  cv.GaussianBlur(table, table, new cv.Size(0, 0), sigma);
  const out = document.createElement('canvas');
  cv.imshow(out, table);
  // sensor noise (uniform, +-9*hard per channel)
  const ctx = out.getContext('2d') as CanvasRenderingContext2D;
  const img = ctx.getImageData(0, 0, W, H);
  for (let k = 0; k < img.data.length; k += 4) { const n = (r() - 0.5) * 18 * hard; img.data[k] += n; img.data[k + 1] += n; img.data[k + 2] += n; }
  ctx.putImageData(img, 0, 0);
  for (const m of [src, from, to, M, table, warped, mask, ones]) m.delete();
  return out;
}

export interface GenItem { name: string; jpeg: string }

/** For one source photo: a pledge shot, `n` re-shots of the same piece (moved a little on the card, new camera), one altered re-shot. */
export async function genPiece(file: string, seed: number, n = 3): Promise<GenItem[]> {
  const r = rng(seed);
  const piece = await keepMain(cutout(await loadImage('/test-data/source/' + file)));
  const base = file.replace(/\.\w+$/, '');
  const out: GenItem[] = [];
  const shot = async (name: string, pl: Place, hard: number) => out.push({ name: `${base}_${name}.jpg`, jpeg: (await photograph(await placed(piece, pl, r), r, hard)).toDataURL('image/jpeg', 0.9) });
  await shot('pledge', { dxMm: 0, dyMm: 0, rot: 0 }, 0.5);
  for (let i = 1; i <= n; i++) await shot(`re${i}`, { dxMm: (r() - 0.5) * 12, dyMm: (r() - 0.5) * 10, rot: (r() - 0.5) * 30 }, 1);
  await shot('altered', { dxMm: (r() - 0.5) * 8, dyMm: (r() - 0.5) * 8, rot: (r() - 0.5) * 20, alter: true }, 1);
  return out;
}

export interface PairResult { a: string; b: string; inliers: number; changed: number | null; kpA: number; kpB: number; cardA: boolean; cardB: boolean; ms: number }

const rectCache = new Map<string, { canvas: HTMLCanvasElement; cardFound: boolean }>();
async function rect(path: string) {
  const hit = rectCache.get(path);
  if (hit) return hit;
  const cv = await loadCv('/vendor/opencv.js');
  const v = rectify(cv, await loadImage(path));
  rectCache.set(path, v);
  return v;
}

export async function evalPairs(pairs: [string, string][]): Promise<PairResult[]> {
  const cv = await loadCv('/vendor/opencv.js');
  const res: PairResult[] = [];
  for (const [a, b] of pairs) {
    const A = await rect(a);
    const B = await rect(b);
    const t = performance.now();
    const m = compare(cv, A.canvas, B.canvas, false);
    res.push({ a, b, inliers: m.inliers, changed: m.changedFraction, kpA: m.keypointsA, kpB: m.keypointsB, cardA: A.cardFound, cardB: B.cardFound, ms: Math.round(performance.now() - t) });
  }
  return res;
}

export async function rectifyOne(path: string): Promise<{ cardFound: boolean; w: number; h: number; jpeg: string }> {
  const v = await rect(path);
  return { cardFound: v.cardFound, w: v.canvas.width, h: v.canvas.height, jpeg: v.canvas.toDataURL('image/jpeg', 0.85) };
}

/** Experiments only: override matcher settings in this page (the app reads the same CONFIG object). */
export function setConfig(o: Partial<typeof CONFIG>) { Object.assign(CONFIG, o); return { ...CONFIG }; }

Object.assign(globalThis, { harness: { genPiece, evalPairs, rectifyOne, setConfig } });
document.body.dataset.ready = '1';
