// M3: build the synthetic test set and print the measured table.
//   node scripts/run-eval.mjs            generate test-data/synthetic/ (if missing) and evaluate
//   node scripts/run-eval.mjs --regen    rebuild the synthetic photos first
// Runs the app's own matcher (src/card.ts, src/match.ts) in Playwright Chromium via tools/harness.html on a Vite dev server.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = 5175;
const ROOT = `http://localhost:${PORT}`;
const SYN = 'test-data/synthetic';
const regen = process.argv.includes('--regen');
const manifest = JSON.parse(readFileSync('test-data/source/manifest.json', 'utf8'));

const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', shell: process.platform === 'win32' });
const stop = () => { try { process.platform === 'win32' ? spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']) : server.kill(); } catch {} };
process.on('exit', stop);
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('vite did not start')), 60000);
  server.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); res(); } });
});

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`${ROOT}/tools/harness.html`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });

if (regen || !existsSync(SYN) || readdirSync(SYN).length === 0) {
  mkdirSync(SYN, { recursive: true });
  let seed = 1;
  for (const m of manifest) {
    const items = await page.evaluate(([f, s]) => globalThis.harness.genPiece(f, s, 3), [m.file, seed++ * 7919]);
    for (const it of items) writeFileSync(`${SYN}/${it.name}`, Buffer.from(it.jpeg.split(',')[1], 'base64'));
    console.log('generated', m.file, items.length, 'photos');
  }
}

const base = (f) => f.replace(/\.\w+$/, '');
const P = (n) => `/${SYN}/${n}.jpg`;
const pairs = [];
for (const m of manifest) {
  const b = base(m.file);
  for (const i of [1, 2, 3]) pairs.push({ a: P(`${b}_pledge`), b: P(`${b}_re${i}`), truth: 'same', look: false });
  pairs.push({ a: P(`${b}_pledge`), b: P(`${b}_altered`), truth: 'altered', look: false });
  for (const o of manifest) if (o !== m) {
    const look = !!(m.group && m.group === o.group);
    pairs.push({ a: P(`${b}_pledge`), b: P(`${base(o.file)}_re1`), truth: 'different', look });
    if (look) for (const i of [2, 3]) pairs.push({ a: P(`${b}_pledge`), b: P(`${base(o.file)}_re${i}`), truth: 'different', look });
  }
}
const res = await page.evaluate((ps) => globalThis.harness.evalPairs(ps), pairs.map((p) => [p.a, p.b]));
await browser.close();
stop();

const rows = pairs.map((p, i) => ({ ...p, ...res[i] }));
const same = rows.filter((r) => r.truth === 'same');
const diff = rows.filter((r) => r.truth === 'different');
const alt = rows.filter((r) => r.truth === 'altered');
// threshold: best balanced accuracy on same vs different; ties go to the middle of the gap
let best = { T: 0, bal: -1 };
const cands = [...new Set(rows.map((r) => r.inliers))].sort((a, b) => a - b).map((v) => v + 1);
for (const T of [1, ...cands]) {
  const tpr = same.filter((r) => r.inliers >= T).length / same.length;
  const tnr = diff.filter((r) => r.inliers < T).length / diff.length;
  const bal = (tpr + tnr) / 2;
  if (bal > best.bal + 1e-9) best = { T, bal, lo: T };
  else if (Math.abs(bal - best.bal) < 1e-9) best.hi = T;
}
const T = best.hi ? Math.round((best.lo + best.hi) / 2) : best.T;
const cnt = (arr, f) => arr.filter(f).length;
const tp = cnt(same, (r) => r.inliers >= T), fn = same.length - tp;
const fp = cnt(diff, (r) => r.inliers >= T), tn = diff.length - fp;
const look = diff.filter((r) => r.look);
const lookFp = cnt(look, (r) => r.inliers >= T);
// changed threshold: same pairs vs altered pairs, on the changed fraction (only pairs that aligned)
const fr = (r) => (r.changed == null ? 0 : r.changed);
let bestD = { D: 0.1, bal: -1 };
for (let D = 0.02; D <= 0.6; D += 0.01) {
  const a = cnt(alt, (r) => r.inliers >= T && fr(r) >= D) / alt.length;
  const s = cnt(same, (r) => fr(r) < D) / same.length;
  const bal = (a + s) / 2;
  if (bal > bestD.bal + 1e-9) bestD = { D, bal, lo: D, hi: D };
  else if (Math.abs(bal - bestD.bal) < 1e-9) bestD.hi = D;
}
// ties: take the middle of the best range, not its edge
const D = Math.round(((bestD.lo + bestD.hi) / 2) * 100) / 100;
const altCaught = cnt(alt, (r) => r.inliers >= T && fr(r) >= D);
const altAsReplaced = cnt(alt, (r) => r.inliers < T);
const sameAsChanged = cnt(same, (r) => r.inliers >= T && fr(r) >= D);
const cardMiss = new Set(rows.flatMap((r) => [...(r.cardA ? [] : [r.a]), ...(r.cardB ? [] : [r.b])]));
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
const stats = (arr) => { const v = arr.map((r) => r.inliers).sort((a, b) => a - b); return `min ${v[0]}, median ${v[v.length >> 1]}, max ${v[v.length - 1]}`; };

const md = `## Measured: synthetic test set (run ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)

Data: ${manifest.length} free-licence Commons photos (test-data/CREDITS.md), each placed on the printed card and
"photographed" by scripts/run-eval.mjs with random perspective, rotation, scale, lighting, blur and noise
(**synthetic, not real vault photos**). Pieces: ${manifest.length}; photos: ${manifest.length * 5}; pairs: ${rows.length}.
Card found in ${new Set(rows.flatMap((r) => [r.a, r.b])).size - cardMiss.size} of ${new Set(rows.flatMap((r) => [r.a, r.b])).size} photos.

Same piece vs different piece (score = RANSAC inliers, threshold **${T}**):

| truth \\ predicted | same | different | N |
|---|---|---|---|
| same piece (re-shot) | ${tp} | ${fn} | ${same.length} |
| different piece | ${fp} | ${tn} | ${diff.length} |
| of which look-alike pairs | ${lookFp} | ${look.length - lookFp} | ${look.length} |

Inliers, same pairs: ${stats(same)}. Different pairs: ${stats(diff)}.${look.length ? ` Look-alike pairs: ${stats(look)}.` : ''}

Altered piece (a fifth painted over), threshold on the changed area **${D}**: flagged Changed ${altCaught} of ${alt.length}, flagged
Replaced ${altAsReplaced} of ${alt.length}; unaltered re-shots wrongly flagged Changed: ${sameAsChanged} of ${same.length}.

Matching time per pair in desktop Chromium: median ${ms[ms.length >> 1]} ms (a phone will be slower; not measured).

Caveat: re-shots of the same source photo are an easy case (same lighting and pose of the piece itself). The look-alike
rows are the meaningful ones. None of this is evidence about real vault photos.
`;
writeFileSync('test-data/results.json', JSON.stringify({ T, D, rows }, null, 1));
writeFileSync('test-data/RESULTS.md', md);
console.log(md);
console.log(`chosen: sameMinInliers=${T} changedMinFraction=${D}`);
