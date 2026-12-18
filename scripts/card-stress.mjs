// Card stress test (dev only): simulated "phone photo of a PRINTED card" under many conditions, scored by the app's own
// rectify() + compare() via tools/stress.ts. SOFTWARE SIMULATION: no paper, printer or phone is involved.
//   node scripts/card-stress.mjs [--out test-data/stress/results.json] [--only name1,name2]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('--out', 'test-data/stress/results.json');
const RESCORE = process.argv.includes('--rescore'); // re-score the photos saved by the last generating run
const ONLY = arg('--only', '').split(',').filter(Boolean);
const PIECES = ['GEM_left.jpg', 'KB00625_4_lar.jpg'];
const PORT = 5178;

const SH_HAND = { x: 75, y: 50, r: 32, pen: 7, depth: 0.55 };           // hand/phone shadow in the ornament area, markers clear
const C = (name, o) => ({ name, ...o });
const conds = [
  C('base: flat, 55% of frame, 4000x3000', {}),
  ...[10, 20, 30, 40, 50].map((t) => C(`tilt ${t} deg`, { tilt: t })),
  C('tilt 30 deg about the other axis', { tilt: 30, phi: 100 }),
  C('rotated 15 deg', { rot: 15 }),
  C('rotated 45 deg', { rot: 45 }),
  C('phone upright: card turned 90 deg in frame', { rot: 90 }),
  C('rotated 180 deg', { rot: 180 }),
  C('portrait frame 3000x4000, card turned 90 deg', { W: 3000, H: 4000, rot: 90, fill: 0.7 }),
  C('portrait frame 3000x4000, card sideways (small)', { W: 3000, H: 4000, rot: 0, fill: 0.45 }),
  C('card 85% of frame', { fill: 0.85 }),
  C('card 40% of frame', { fill: 0.4 }),
  C('card 30% of frame', { fill: 0.3 }),
  C('card 20% of frame', { fill: 0.2 }),
  C('warm white balance', { wb: [1.18, 1.0, 0.78] }),
  C('cool white balance', { wb: [0.8, 0.98, 1.2] }),
  C('dim light 60%', { bright: 0.6, noise: 6 }),
  C('dim light 40%', { bright: 0.4, noise: 8 }),
  C('dim light 25%', { bright: 0.25, noise: 10 }),
  C('harsh light + glare spot on ornament', { bright: 1.15, glare: { x: 70, y: 45, sigma: 13, amp: 220 } }),
  C('glare spot on one marker (BR)', { bright: 1.1, glare: { x: 140, y: 90, sigma: 9, amp: 240 } }),
  C('strong glare on a marker (BR), wide', { bright: 1.1, glare: { x: 138, y: 88, sigma: 16, amp: 255 } }),
  C('hand shadow on the card, markers clear', { shadow: SH_HAND }),
  C('hand shadow OVER one marker (TL)', { shadow: { x: 10, y: 10, r: 16, pen: 5, depth: 0.6 } }),
  C('shadow edge cutting through a marker (TL)', { shadow: { x: 30, y: 10, r: 20, pen: 3, depth: 0.6 } }),
  C('defocus blur light', { blur: 0.0012 }),
  C('defocus blur heavy', { blur: 0.003 }),
  C('motion blur', { motion: 0.004 }),
  C('high sensor noise', { noise: 16, bright: 0.8 }),
  C('dark cloth background', { bg: 'cloth' }),
  C('cluttered patterned background', { bg: 'clutter' }),
  C('JPEG q60', { q: 60 }),
  C('1600x1200 resolution', { W: 1600, H: 1200 }),
  C('1600x1200, card 30% of frame', { W: 1600, H: 1200, fill: 0.3 }),
  C('1600x1200, tilt 30 deg', { W: 1600, H: 1200, tilt: 30 }),
  C('combo typical: tilt 15, rot 20, warm, 80% light, 1600x1200, cloth, q70', { W: 1600, H: 1200, tilt: 15, rot: 20, fill: 0.5, wb: [1.15, 1, 0.82], bright: 0.8, blur: 0.0012, bg: 'cloth', q: 70, noise: 5 }),
  C('combo hard: tilt 25, rot 35, 40%, clutter, dim 60%, hand shadow, blur, q65', { tilt: 25, rot: 35, fill: 0.4, bg: 'clutter', bright: 0.6, noise: 8, shadow: SH_HAND, blur: 0.0012, q: 65 }),
  C('combo worst: tilt 30, rot 60, 30%, clutter, dim 50%, shadow over marker, 1600x1200', { W: 1600, H: 1200, tilt: 30, rot: 60, fill: 0.3, bg: 'clutter', bright: 0.5, noise: 9, shadow: { x: 140, y: 10, r: 16, pen: 5, depth: 0.6 }, blur: 0.0012, q: 65 }),
];

const server = spawn('npx.cmd', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', shell: true });
const stop = () => { try { spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']); } catch {} };
process.on('exit', stop);
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 60000); server.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); res(); } }); });
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${PORT}/tools/harness.html`);
await page.waitForFunction(() => document.body.dataset.ready === '1' && document.body.dataset.stressReady === '1', null, { timeout: 60000 });

mkdirSync('test-data/stress/samples', { recursive: true });
mkdirSync('test-data/stress/photos', { recursive: true });
const META = 'test-data/stress/photos/meta.json';
const meta = RESCORE ? JSON.parse(readFileSync(META, 'utf8')) : {};
if (!RESCORE) await page.evaluate(() => globalThis.stress.setSave(true));
const rows = [];
conds.forEach((c, i) => { c.idx = i; });
for (const c of conds) {
  if (ONLY.length && !ONLY.some((o) => c.name.includes(o))) continue;
  const { name, idx, ...over } = c;
  const t0 = Date.now();
  let rs;
  try {
    if (RESCORE) rs = await page.evaluate(([f, o, i, m]) => globalThis.stress.rescore(f, o, i, m), [PIECES, { ...over, name }, idx, meta[idx]]);
    else {
      const out = await page.evaluate(([f, o, s]) => globalThis.stress.stressCond(f, o, s), [PIECES, { ...over, name }, 12 + idx]);
      rs = out.rows;
      for (const [f, u] of Object.entries(out.pledgeUrls)) writeFileSync(`test-data/stress/photos/pledge_${f}`, Buffer.from(u.split(',')[1], 'base64'));
      out.saved.forEach((sv, k) => writeFileSync(`test-data/stress/photos/${String(idx).padStart(2, '0')}_${k}.jpg`, Buffer.from(sv.url.split(',')[1], 'base64')));
      meta[idx] = out.saved.map((sv) => sv.meta);
      if (out.thumb) writeFileSync(`test-data/stress/samples/${String(idx).padStart(2, '0')}_${name.replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}.jpg`, Buffer.from(out.thumb.split(',')[1], 'base64'));
      writeFileSync(META, JSON.stringify(meta));
    }
  } catch (e) { console.error('FAILED', name, e.message.slice(0, 300)); continue; }
  for (const r of rs) rows.push({ idx, ...r });
  console.log(`${name.slice(0, 60).padEnd(60)} ${rs.map((r) => `${r.cardFound ? 'card' : 'NOCARD'} err=${r.markerErrMm} same=${r.vSame}/${r.inSame} diff=${r.vDiff}/${r.inDiff}`).join(' | ')} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  writeFileSync(OUT, JSON.stringify({ pieces: PIECES, rows }, null, 1));
}
await browser.close();
stop();
