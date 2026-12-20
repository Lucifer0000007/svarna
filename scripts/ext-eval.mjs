// Real-image check (18 Dec): catalogue photos + Gemini lookalikes, placed on the card by the app's own generator
// (tools/harness.ts genPiece) and scored by the app's own rectify() + compare().
// NEEDS a local test-data/ext/ folder (third-party catalogue photos and AI images; NOT in this repo). Without it the
// script cannot run. Output: test-data/ext/results.json.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = 5176, ROOT = `http://localhost:${PORT}`, SRC = 'test-data/ext/src', SYN = 'test-data/ext/syn';
const T = 40, D = 0.03; // thresholds in src/config.ts (sameMinInliers, changedMinFraction)
const server = spawn('npx.cmd', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', shell: true });
const stop = () => { try { spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']); } catch {} };
process.on('exit', stop);
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 60000); server.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); res(); } }); });
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`${ROOT}/tools/harness.html`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });

mkdirSync(SYN, { recursive: true });
const files = readdirSync(SRC).filter((f) => f.endsWith('.jpg'));
let seed = 101;
for (const f of files) {
  const items = await page.evaluate(([f, s]) => globalThis.harness.genPiece('../ext/src/' + f, s, 2), [f, seed++ * 7919]);
  for (const it of items) writeFileSync(`${SYN}/${it.name.split('/').pop()}`, Buffer.from(it.jpeg.split(',')[1], 'base64'));
}
console.log('generated', files.length, 'sources');

const b = (f) => f.replace(/\.jpg$/, '');
const design = (f) => f.split('_')[0];
const groups = { KB00620: 'perforated', KB00625: 'perforated', KB00633: 'perforated', KB00630: 'plain', KB00631: 'plain' };
const P = (n) => `/${SYN}/${n}.jpg`;
const pairs = [];
const add = (a, bb, truth, kind) => pairs.push({ a: P(a), b: P(bb), truth, kind });
const kb = files.filter((f) => f.startsWith('KB')).map(b);
for (const x of kb) {
  add(`${x}_pledge`, `${x}_re1`, 'same', 'control: re-shot of the same photo');
  add(`${x}_pledge`, `${x}_re2`, 'same', 'control: re-shot of the same photo');
  add(`${x}_pledge`, `${x}_altered`, 'altered', 'altered: a fifth painted grey');
  for (const y of kb) if (y !== x) {
    if (design(x) === design(y)) add(`${x}_pledge`, `${y}_re1`, 'same', 'same bangle, different real photo');
    else if (groups[design(x)] && groups[design(x)] === groups[design(y)]) add(`${x}_pledge`, `${y}_re1`, 'different', 'lookalike design');
    else if (y.endsWith('_11') || y.endsWith('_1_lar')) add(`${x}_pledge`, `${y}_re1`, 'different', 'unrelated design');
  }
}
add('GEM_left_pledge', 'GEM_left_re1', 'same', 'Gemini: same bangle re-shot');
add('GEM_left_pledge', 'GEM_left_re2', 'same', 'Gemini: same bangle re-shot');
add('GEM_left_pledge', 'GEM_right_re1', 'different', 'Gemini: twin bangle (second piece)');
add('GEM_left_pledge', 'GEM_right_re2', 'different', 'Gemini: twin bangle (second piece)');
add('GEM_right_pledge', 'GEM_rightbrass_re1', 'different', 'Gemini: same shape recoloured brass');
add('GEM_right_pledge', 'GEM_rightbrass_re2', 'different', 'Gemini: same shape recoloured brass');

const res = await page.evaluate((ps) => globalThis.harness.evalPairs(ps), pairs.map((p) => [p.a, p.b]));
// photos without the card: raw catalog / Gemini images straight into rectify()
const noCard = [];
for (const f of ['KB00625_11.jpg', 'KB00620_1_lar.jpg', 'GEM_left.jpg']) noCard.push({ f, ...(await page.evaluate((p) => globalThis.harness.rectifyOne(p), `/${SRC}/${f}`)) , jpeg: undefined });
await browser.close();
stop();

const verdict = (r) => (r.inliers < T ? 'replaced' : (r.changed ?? 0) >= D ? 'changed' : 'same');
const rows = pairs.map((p, i) => ({ ...p, ...res[i], verdict: verdict(res[i]) }));
const ok = (r) => (r.truth === 'same' ? r.verdict === 'same' : r.truth === 'altered' ? r.verdict !== 'same' : r.verdict === 'replaced');
const kinds = [...new Set(rows.map((r) => r.kind))];
let md = `## Real-image check (run ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC), thresholds T=${T} inliers, D=${D}\n\n| case | truth | pairs | correct | verdicts (same/changed/replaced) | inliers min/median/max |\n|---|---|---|---|---|---|\n`;
for (const k of kinds) {
  const rs = rows.filter((r) => r.kind === k);
  const v = rs.map((r) => r.inliers).sort((a, b) => a - b);
  const c = (x) => rs.filter((r) => r.verdict === x).length;
  md += `| ${k} | ${rs[0].truth} | ${rs.length} | ${rs.filter(ok).length} | ${c('same')}/${c('changed')}/${c('replaced')} | ${v[0]}/${v[v.length >> 1]}/${v[v.length - 1]} |\n`;
}
md += `\nCard found in generated photos: ${rows.every((r) => r.cardA && r.cardB) ? 'all' : 'NOT all'}.\nNo-card photos: ${noCard.map((n) => `${n.f} cardFound=${n.cardFound}`).join('; ')}\n`;
writeFileSync('test-data/ext/results.json', JSON.stringify({ T, D, rows, noCard }, null, 1));
writeFileSync('test-data/ext/RESULTS.md', md);
console.log(md);
