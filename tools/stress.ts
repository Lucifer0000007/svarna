// Dev-only: "phone photo of a PRINTED card" simulator + scorer (driven by scripts/card-stress.mjs).
// SOFTWARE SIMULATION ONLY: nothing here was printed or photographed. Pipeline per photo: card SVG rasterised at 12 px/mm
// (~300 dpi) -> paper tint/texture/print softness -> ornament cut-out with soft shadow -> pinhole camera (tilt, rotation,
// distance) onto a table/cloth/clutter background with the card's own shadow -> blur -> exposure, white balance, vignette,
// hand shadow, specular glare -> sensor noise -> JPEG -> decoded again and passed to the app's own rectify()/compare().
import { cardSvg, findMarkers, rectify } from '../src/card';
import { loadCv } from '../src/cv';
import { compare } from '../src/match';
import { cutout, keepMain, loadImage, rng } from './harness';

let SAVE = false;
export function setSave(v: boolean) { SAVE = v; }
const PPM = 12;
const CW = 150, CH = 100;
const MARKERS: [number, number][] = [[10, 10], [140, 10], [140, 90], [10, 90]];

export interface Cond {
  name: string; W: number; H: number;
  tilt: number; phi: number; rot: number; fill: number;
  wb: [number, number, number]; bright: number; noise: number; blur: number; motion: number; q: number;
  bg: 'wood' | 'cloth' | 'clutter'; vignette: number;
  glare: { x: number; y: number; sigma: number; amp: number } | null;
  shadow: { x: number; y: number; r: number; pen: number; depth: number } | null;
}
export const BASE: Cond = { name: 'base', W: 4000, H: 3000, tilt: 0, phi: 20, rot: 3, fill: 0.55, wb: [1, 1, 1], bright: 1, noise: 3, blur: 0.0003, motion: 0, q: 85, bg: 'wood', vignette: 0.2, glare: null, shadow: null };

type Mat = any; // eslint-disable-line
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function gaussTable(r: () => number) {
  const t = new Float32Array(65536);
  for (let i = 0; i < t.length; i++) t[i] = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
  return t;
}

let cardImg: HTMLImageElement | null = null;
async function paperCard(piece: HTMLCanvasElement, pl: { dx: number; dy: number; rot: number }, r: () => number, gt: Float32Array) {
  if (!cardImg) cardImg = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cardSvg()));
  await cardImg.decode();
  const c = document.createElement('canvas');
  c.width = CW * PPM; c.height = CH * PPM;
  const x = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  x.filter = 'blur(0.6px)'; // toner/ink spread
  x.drawImage(cardImg, 0, 0, c.width, c.height);
  x.filter = 'none';
  // low-frequency paper blotches
  const lf = document.createElement('canvas'); lf.width = 30; lf.height = 20;
  const lx = lf.getContext('2d') as CanvasRenderingContext2D;
  const li = lx.createImageData(30, 20);
  for (let i = 0; i < 600; i++) { const v = 128 + (r() - 0.5) * 255 * 0.8; li.data[i * 4] = li.data[i * 4 + 1] = li.data[i * 4 + 2] = v; li.data[i * 4 + 3] = 255; }
  lx.putImageData(li, 0, 0);
  const lb = document.createElement('canvas'); lb.width = c.width; lb.height = c.height;
  const lbx = lb.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  lbx.imageSmoothingEnabled = true; lbx.imageSmoothingQuality = 'high';
  lbx.drawImage(lf, 0, 0, c.width, c.height);
  const lfd = lbx.getImageData(0, 0, c.width, c.height).data;
  const d = x.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  const tint = [247, 243, 232]; // off-white paper
  let s = 12345;
  for (let k = 0; k < p.length; k += 4) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    const n = gt[s & 65535] * 2.2 + ((lfd[k] - 128) / 128) * 4;
    for (let ch = 0; ch < 3; ch++) p[k + ch] = clamp(22 + (p[k + ch] * (tint[ch] - 22)) / 255 + n, 0, 255);
  }
  x.putImageData(d, 0, 0);
  const A = { x0: 20, y0: 4, x1: 130, y1: 96 };
  const s2 = Math.min(((A.x1 - A.x0) * PPM * 0.62) / piece.width, ((A.y1 - A.y0) * PPM * 0.62) / piece.height);
  x.save();
  x.translate((75 + pl.dx) * PPM, (50 + pl.dy) * PPM);
  x.rotate((pl.rot * Math.PI) / 180);
  x.shadowColor = 'rgba(0,0,0,0.38)'; x.shadowBlur = 16; x.shadowOffsetX = 5; x.shadowOffsetY = 8;
  x.drawImage(piece, (-piece.width * s2) / 2, (-piece.height * s2) / 2, piece.width * s2, piece.height * s2);
  x.restore();
  return c;
}

function background(kind: Cond['bg'], W: number, H: number, r: () => number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  if (kind === 'wood') {
    x.fillStyle = '#6b4a2c'; x.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 2) {
      x.strokeStyle = `hsla(${22 + r() * 10},${40 + r() * 15}%,${22 + r() * 18}%,0.55)`; x.lineWidth = 1 + r() * (H / 800);
      const ph = r() * 6, amp = r() * H * 0.004;
      x.beginPath();
      for (let xx = 0; xx <= W; xx += W / 8) x.lineTo(xx, y + Math.sin(xx / (W / 3) + ph) * amp);
      x.stroke();
    }
    for (let i = 0; i < 3; i++) { x.strokeStyle = 'rgba(20,10,0,0.5)'; x.lineWidth = H / 300; const yy = r() * H; x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy + (r() - 0.5) * 40); x.stroke(); }
  } else if (kind === 'cloth') {
    x.fillStyle = '#24272c'; x.fillRect(0, 0, W, H);
    const t = document.createElement('canvas'); t.width = t.height = 6;
    const tx = t.getContext('2d') as CanvasRenderingContext2D;
    tx.fillStyle = 'rgba(255,255,255,0.07)'; tx.fillRect(0, 0, 3, 3); tx.fillStyle = 'rgba(0,0,0,0.12)'; tx.fillRect(3, 3, 3, 3);
    x.fillStyle = x.createPattern(t, 'repeat') as CanvasPattern; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) { const g = x.createLinearGradient(r() * W, 0, r() * W, H); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},0.12)`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  } else {
    // cluttered: checked tablecloth, paper with text lines, a phone, keyboard keys, coins, pens, dark squares
    const t = W / 16;
    for (let i = 0; i < 20; i++) for (let j = 0; j < 14; j++) { x.fillStyle = (i + j) % 2 ? '#b3382c' : '#e9dcc3'; x.fillRect(i * t, j * t, t + 1, t + 1); }
    for (let i = 0; i < 4; i++) { const w = W * (0.12 + r() * 0.1), h = w * 1.3, px = r() * W, py = r() * H; x.fillStyle = '#f4f1ea'; x.fillRect(px, py, w, h); x.fillStyle = '#9aa'; for (let l = 0; l < 14; l++) x.fillRect(px + w * 0.08, py + h * 0.08 + l * h * 0.06, w * (0.4 + r() * 0.5), h * 0.015); }
    x.fillStyle = '#101114'; x.fillRect(W * (r() < 0.5 ? 0.02 : 0.8), H * 0.05, W * 0.13, H * 0.38);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { x.fillStyle = '#16181c'; x.fillRect(W * 0.03 + i * W * 0.045, H * 0.78 + j * H * 0.07, W * 0.037, H * 0.055); }
    for (let i = 0; i < 6; i++) { x.fillStyle = `hsl(${40 + r() * 20},60%,${40 + r() * 20}%)`; x.beginPath(); x.arc(r() * W, r() * H, W * 0.012 + r() * W * 0.01, 0, 7); x.fill(); }
    for (let i = 0; i < 4; i++) { x.strokeStyle = ['#1c3d99', '#222', '#c28b00', '#2a7a3a'][i]; x.lineWidth = W / 220; x.beginPath(); const a = r() * W, b = r() * H; x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * W * 0.3, b + (r() - 0.5) * H * 0.3); x.stroke(); }
  }
  return c;
}

function inv3(m: number[]) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det);
}

function camera(co: Cond, r: () => number) {
  const D = 350, t = (co.tilt * Math.PI) / 180, phi = (co.phi * Math.PI) / 180, rz = (co.rot * Math.PI) / 180;
  const ax = [Math.cos(phi), Math.sin(phi), 0];
  const raw = (mx: number, my: number) => {
    // card-mm (0..150,0..100) -> centred, rotated in plane, tilted about axis ax (Rodrigues), perspective
    const cx = mx - CW / 2, cy = my - CH / 2;
    const v = [cx * Math.cos(rz) - cy * Math.sin(rz), cx * Math.sin(rz) + cy * Math.cos(rz), 0];
    const dot = ax[0] * v[0] + ax[1] * v[1];
    const cr = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]];
    const w = [0, 1, 2].map((k) => v[k] * Math.cos(t) + cr[k] * Math.sin(t) + ax[k] * dot * (1 - Math.cos(t)));
    const Z = D + w[2];
    return [(D * w[0]) / Z, (D * w[1]) / Z];
  };
  const q = [[0, 0], [CW, 0], [CW, CH], [0, CH]].map(([a, b]) => raw(a, b));
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
  let area = 0;
  for (let i = 0; i < 4; i++) { const p = q[i], n = q[(i + 1) % 4]; area += p[0] * n[1] - n[0] * p[1]; }
  area = Math.abs(area) / 2;
  let s = Math.sqrt((co.fill * co.W * co.H) / area);
  s = Math.min(s, 0.96 * Math.min(co.W / bw, co.H / bh));
  const slackX = (co.W - bw * s) / 2, slackY = (co.H - bh * s) / 2;
  const ox = co.W / 2 + (r() * 2 - 1) * 0.7 * slackX - ((Math.max(...xs) + Math.min(...xs)) / 2) * s;
  const oy = co.H / 2 + (r() * 2 - 1) * 0.7 * slackY - ((Math.max(...ys) + Math.min(...ys)) / 2) * s;
  const proj = (mx: number, my: number) => { const p = raw(mx, my); return [ox + p[0] * s, oy + p[1] * s]; };
  return { proj, s, fillActual: (area * s * s) / (co.W * co.H) };
}

export interface Shot { jpeg: HTMLImageElement; fillActual: number; trueMarkers: number[][]; pxPerMm: number; bytes: number; thumb?: string; url?: string }

async function photo(piece: HTMLCanvasElement, pl: { dx: number; dy: number; rot: number }, co: Cond, seed: number, thumb: boolean): Promise<Shot> {
  const cv = await loadCv('/vendor/opencv.js');
  const r = rng(seed);
  const gt = gaussTable(r);
  const { W, H } = co;
  const trash: Mat[] = [];
  const keep = <T,>(m: T): T => { trash.push(m); return m; };
  try {
    const card = await paperCard(piece, pl, r, gt);
    const { proj, s, fillActual } = camera(co, r);
    const k = Math.min(1, (1.3 * s) / PPM);
    let src = keep(cv.imread(card));
    if (k < 1) { const sm = keep(new cv.Mat()); cv.resize(src, sm, new cv.Size(Math.round(card.width * k), Math.round(card.height * k)), 0, 0, cv.INTER_AREA); src = sm; }
    const cw = src.cols, ch = src.rows;
    const quad = [[0, 0], [CW, 0], [CW, CH], [0, CH]].map(([a, b]) => proj(a, b));
    const from = keep(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, cw, 0, cw, ch, 0, ch]));
    const to = keep(cv.matFromArray(4, 1, cv.CV_32FC2, quad.flat()));
    const M = keep(cv.getPerspectiveTransform(from, to));
    const Hm = Array.from(M.data64F as Float64Array);
    const Hi = inv3(Hm);
    const warped = keep(new cv.Mat());
    cv.warpPerspective(src, warped, M, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
    const ones = keep(new cv.Mat(ch, cw, cv.CV_8UC1, [255, 0, 0, 0]));
    const mask = keep(new cv.Mat());
    cv.warpPerspective(ones, mask, M, new cv.Size(W, H));
    // card's own shadow on the table
    const sh = keep(new cv.Mat());
    const T = keep(cv.matFromArray(2, 3, cv.CV_64FC1, [1, 0, W * 0.012, 0, 1, W * 0.016]));
    cv.warpAffine(mask, sh, T, new cv.Size(W, H));
    cv.GaussianBlur(sh, sh, new cv.Size(0, 0), W * 0.004);
    const bgc = background(co.bg, W, H, r);
    const scene = keep(cv.imread(bgc));
    bgc.width = 1;
    {
      const sd = scene.data as Uint8Array, wd = warped.data as Uint8Array, md = mask.data as Uint8Array, shd = sh.data as Uint8Array;
      for (let i = 0, p = 0; i < W * H; i++, p += 4) {
        const dk = 1 - 0.5 * (shd[i] / 255), m = md[i] / 255;
        for (let c = 0; c < 3; c++) sd[p + c] = sd[p + c] * dk * (1 - m) + wd[p + c] * m;
        sd[p + 3] = 255;
      }
    }
    // camera blur
    if (co.blur > 0) cv.GaussianBlur(scene, scene, new cv.Size(0, 0), co.blur * W);
    if (co.motion > 0) {
      const L = Math.max(3, Math.round(co.motion * W)) | 1, a = r() * Math.PI, ker = new Float32Array(L * L);
      for (let t = -(L >> 1); t <= L >> 1; t += 0.5) { const xx = Math.round((L >> 1) + t * Math.cos(a)), yy = Math.round((L >> 1) + t * Math.sin(a)); ker[yy * L + xx] = 1; }
      let sum = 0; for (const v of ker) sum += v; for (let i = 0; i < ker.length; i++) ker[i] /= sum;
      const km = keep(cv.matFromArray(L, L, cv.CV_32FC1, Array.from(ker)));
      cv.filter2D(scene, scene, -1, km);
    }
    // light maps at 1/8 resolution, evaluated in card-plane millimetres through the inverse homography
    const lw = Math.round(W / 8), lh = Math.round(H / 8);
    const gainL = new Float32Array(lw * lh), glareL = new Float32Array(lw * lh);
    const sc = PPM * k;
    for (let v = 0; v < lh; v++) for (let u = 0; u < lw; u++) {
      const X = u * 8, Y = v * 8;
      const wq = Hi[6] * X + Hi[7] * Y + Hi[8];
      const mx = ((Hi[0] * X + Hi[1] * Y + Hi[2]) / wq) / sc, my = ((Hi[3] * X + Hi[4] * Y + Hi[5]) / wq) / sc;
      let g = co.bright;
      const rr = Math.hypot((X - W / 2) / (W / 2), (Y - H / 2) / (H / 2)) / Math.SQRT2;
      g *= 1 - co.vignette * rr * rr;
      if (co.shadow) {
        const d = Math.hypot(mx - co.shadow.x, my - co.shadow.y);
        const t = clamp((d - (co.shadow.r - co.shadow.pen)) / (2 * co.shadow.pen), 0, 1);
        g *= 1 - co.shadow.depth * (1 - t * t * (3 - 2 * t));
      }
      gainL[v * lw + u] = g;
      if (co.glare) {
        const inside = mx > -2 && mx < CW + 2 && my > -2 && my < CH + 2 ? 1 : 0;
        const d2 = (mx - co.glare.x) ** 2 + (my - co.glare.y) ** 2;
        glareL[v * lw + u] = inside * co.glare.amp * Math.exp(-d2 / (2 * co.glare.sigma ** 2));
      }
    }
    const up = (arr: Float32Array) => { const a = keep(cv.matFromArray(lh, lw, cv.CV_32FC1, Array.from(arr))); const o = keep(new cv.Mat()); cv.resize(a, o, new cv.Size(W, H), 0, 0, cv.INTER_LINEAR); return (o.data32F as Float32Array).slice(); };
    const gain = up(gainL), glare = up(glareL);
    {
      const sd = new Uint8ClampedArray((scene.data as Uint8Array).buffer, (scene.data as Uint8Array).byteOffset, W * H * 4);
      let st = (seed * 2654435761) >>> 0 || 1;
      const [wr, wg, wb] = co.wb, nz = co.noise;
      for (let i = 0, p = 0; i < W * H; i++, p += 4) {
        st ^= st << 13; st ^= st >>> 17; st ^= st << 5;
        const n = gt[st & 65535] * nz, g = gain[i], ga = glare[i];
        sd[p] = sd[p] * g * wr + ga + n + gt[(st >>> 16) & 65535] * nz * 0.4;
        sd[p + 1] = sd[p + 1] * g * wg + ga + n + gt[(st >>> 8) & 65535] * nz * 0.4;
        sd[p + 2] = sd[p + 2] * g * wb + ga + n + gt[(st >>> 20) & 65535] * nz * 0.4;
      }
    }
    const out = document.createElement('canvas');
    cv.imshow(out, scene);
    const url = out.toDataURL('image/jpeg', co.q / 100);
    let th: string | undefined;
    if (thumb) {
      const t = document.createElement('canvas'); t.width = 900; t.height = Math.round((900 * H) / W);
      (t.getContext('2d') as CanvasRenderingContext2D).drawImage(out, 0, 0, t.width, t.height);
      th = t.toDataURL('image/jpeg', 0.8);
    }
    out.width = 1;
    const img = await loadImage(url);
    return { jpeg: img, fillActual, trueMarkers: MARKERS.map(([a, b]) => proj(a, b)), pxPerMm: s, bytes: Math.round(url.length * 0.75), thumb: th, url: SAVE ? url : undefined };
  } finally {
    for (const m of trash) { try { m.delete(); } catch { /* not a Mat */ } }
  }
}

// ---------------------------------------------------------------- scoring
const pieces = new Map<string, HTMLCanvasElement>();
async function pieceOf(file: string) {
  let p = pieces.get(file);
  if (!p) { p = await keepMain(cutout(await loadImage('/test-data/ext/src/' + file))); pieces.set(file, p); }
  return p;
}
const pledges = new Map<string, HTMLCanvasElement>();
export const PLEDGE_COND: Cond = { ...BASE, name: 'pledge', tilt: 4, rot: 0, fill: 0.6, q: 90 };

const verdict = (inl: number, ch: number | null) => (inl < 40 ? 'replaced' : (ch ?? 0) >= 0.03 ? 'changed' : 'same');

export async function pledgeShot(file: string, cond: Partial<Cond> | null = null, seed = 1) {
  const cv = await loadCv('/vendor/opencv.js');
  const sh = await photo(await pieceOf(file), { dx: 0, dy: 0, rot: 0 }, { ...PLEDGE_COND, ...(cond ?? {}) }, seed, false);
  const rc = rectify(cv, sh.jpeg);
  if (!rc.cardFound) throw new Error('pledge card not found for ' + file);
  pledges.set(file, rc.canvas);
  return sh.url ?? null;
}

export interface Row { cond: string; piece: string; fill: number; cardFound: boolean; w: number; h: number; markerErrMm: number | null; sizeOk: boolean; inSame: number; chSame: number | null; vSame: string; otherPiece: string; inDiff: number; chDiff: number | null; vDiff: string; rectMs: number; mb: number; thumb?: string }

async function score(files: string[], i: number, co: Cond, img: HTMLImageElement, meta: { trueMarkers: number[][]; pxPerMm: number; fillActual: number; bytes: number }): Promise<Row> {
  const cv = await loadCv('/vendor/opencv.js');
  const f = files[i], other = files[(i + 1) % files.length];
  const t0 = performance.now();
  const rc = rectify(cv, img);
  const ms = Math.round(performance.now() - t0);
  let err: number | null = null;
  const m = cv.imread(img);
  const pts = findMarkers(cv, m);
  m.delete();
  if (pts) err = Math.max(...pts.map((p) => Math.min(...meta.trueMarkers.map((t) => Math.hypot(p.x - t[0], p.y - t[1]))))) / meta.pxPerMm;
  const sizeOk = rc.cardFound && rc.canvas.width === 440 && rc.canvas.height === 368 && err !== null && err < 1.5;
  const a = compare(cv, pledges.get(f) as HTMLCanvasElement, rc.canvas, false);
  const b = compare(cv, pledges.get(other) as HTMLCanvasElement, rc.canvas, false);
  return {
    cond: co.name, piece: f, fill: +meta.fillActual.toFixed(2), cardFound: rc.cardFound, w: rc.canvas.width, h: rc.canvas.height,
    markerErrMm: err === null ? null : +err.toFixed(2), sizeOk,
    inSame: a.inliers, chSame: a.changedFraction, vSame: rc.cardFound ? verdict(a.inliers, a.changedFraction) : 'no-card',
    otherPiece: other, inDiff: b.inliers, chDiff: b.changedFraction, vDiff: rc.cardFound ? verdict(b.inliers, b.changedFraction) : 'no-card',
    rectMs: ms, mb: +(meta.bytes / 1e6).toFixed(2),
  };
}

export interface Saved { url: string; meta: { trueMarkers: number[][]; pxPerMm: number; fillActual: number; bytes: number } }

export async function stressCond(files: string[], over: Partial<Cond>, seed: number): Promise<{ rows: Row[]; saved: Saved[]; thumb?: string; pledgeUrls: Record<string, string> }> {
  const co: Cond = { ...BASE, ...over };
  const pledgeUrls: Record<string, string> = {};
  for (const f of files) if (!pledges.has(f)) { const u = await pledgeShot(f, null, 1000 + files.indexOf(f)); if (u) pledgeUrls[f] = u; }
  const rows: Row[] = [], saved: Saved[] = [];
  let thumb: string | undefined;
  for (let i = 0; i < files.length; i++) {
    const r = rng(seed * 31 + i);
    const sh = await photo(await pieceOf(files[i]), { dx: (r() - 0.5) * 12, dy: (r() - 0.5) * 10, rot: (r() - 0.5) * 30 }, co, seed * 7 + i, i === 0);
    if (sh.thumb) thumb = sh.thumb;
    const meta = { trueMarkers: sh.trueMarkers, pxPerMm: sh.pxPerMm, fillActual: sh.fillActual, bytes: sh.bytes };
    if (sh.url) saved.push({ url: sh.url, meta });
    rows.push(await score(files, i, co, sh.jpeg, meta));
  }
  return { rows, saved, thumb, pledgeUrls };
}

/** Re-score photos saved by an earlier run (so a detector change can be tried without regenerating the photos). */
export async function rescore(files: string[], over: Partial<Cond>, idx: number, metas: Saved['meta'][]): Promise<Row[]> {
  const co: Cond = { ...BASE, ...over };
  const cv = await loadCv('/vendor/opencv.js');
  for (const f of files) if (!pledges.has(f)) {
    const rc = rectify(cv, await loadImage(`/test-data/stress/photos/pledge_${f}`));
    if (!rc.cardFound) throw new Error('pledge card not found ' + f);
    pledges.set(f, rc.canvas);
  }
  const rows: Row[] = [];
  for (let i = 0; i < files.length; i++) rows.push(await score(files, i, co, await loadImage(`/test-data/stress/photos/${String(idx).padStart(2, '0')}_${i}.jpg`), metas[i]));
  return rows;
}

export async function rawThumb(file: string, over: Partial<Cond> = {}, seed = 1) {
  const sh = await photo(await pieceOf(file), { dx: 0, dy: 0, rot: 0 }, { ...PLEDGE_COND, ...over }, seed, true);
  return sh.thumb;
}

Object.assign(globalThis, { stress: { stressCond, rescore, setSave, pledgeShot, rawThumb, BASE } });
document.body.dataset.stressReady = '1';
