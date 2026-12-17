// Matcher settings sweep (dev only): runs the app's compare() under several ORB/CLAHE settings on both test sets
// (M3 Commons synthetic set + test-data/ext real-catalog set) and prints, per setting, how same and different pairs score.
//   node scripts/sweep.mjs '[{"orbFastThreshold":20},{"orbFastThreshold":8,"claheClip":2}]'
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const variants = JSON.parse(process.argv[2] || '[{}]');
const PORT = 5177;
const server = spawn('npx.cmd', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', shell: true });
const stop = () => { try { spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']); } catch {} };
process.on('exit', stop);
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 60000); server.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); res(); } }); });
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${PORT}/tools/harness.html`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });

const pairs = [];
// M3 synthetic set
const manifest = JSON.parse(readFileSync('test-data/source/manifest.json', 'utf8'));
const base = (f) => f.replace(/\.\w+$/, '');
const S = (n) => `/test-data/synthetic/${n}.jpg`;
for (const m of manifest) {
  const b = base(m.file);
  for (const i of [1, 2, 3]) pairs.push({ set: 'm3', a: S(`${b}_pledge`), b: S(`${b}_re${i}`), truth: 'same', kind: 'm3 same' });
  pairs.push({ set: 'm3', a: S(`${b}_pledge`), b: S(`${b}_altered`), truth: 'altered', kind: 'm3 altered' });
  for (const o of manifest) if (o !== m) {
    const look = !!(m.group && m.group === o.group);
    pairs.push({ set: 'm3', a: S(`${b}_pledge`), b: S(`${base(o.file)}_re1`), truth: 'different', kind: look ? 'm3 lookalike' : 'm3 different' });
  }
}
// ext set
const E = (n) => `/test-data/ext/syn/${n}.jpg`;
const kb = readdirSync('test-data/ext/src').filter((f) => f.startsWith('KB')).map(base);
const design = (f) => f.split('_')[0];
const groups = { KB00620: 'perf', KB00625: 'perf', KB00633: 'perf', KB00630: 'plain', KB00631: 'plain' };
for (const x of kb) {
  for (const i of [1, 2]) pairs.push({ set: 'ext', a: E(`${x}_pledge`), b: E(`${x}_re${i}`), truth: 'same', kind: 'ext re-shot' });
  pairs.push({ set: 'ext', a: E(`${x}_pledge`), b: E(`${x}_altered`), truth: 'altered', kind: 'ext altered' });
  for (const y of kb) if (y !== x) {
    if (design(x) === design(y)) pairs.push({ set: 'ext', a: E(`${x}_pledge`), b: E(`${y}_re1`), truth: 'same', kind: 'ext other angle' });
    else pairs.push({ set: 'ext', a: E(`${x}_pledge`), b: E(`${y}_re1`), truth: 'different', kind: groups[design(x)] && groups[design(x)] === groups[design(y)] ? 'ext lookalike' : 'ext different' });
  }
}
for (const i of [1, 2]) {
  pairs.push({ set: 'gem', a: E('GEM_left_pledge'), b: E(`GEM_left_re${i}`), truth: 'same', kind: 'gem re-shot' });
  pairs.push({ set: 'gem', a: E('GEM_left_pledge'), b: E(`GEM_right_re${i}`), truth: 'different', kind: 'gem twin' });
  pairs.push({ set: 'gem', a: E('GEM_right_pledge'), b: E(`GEM_right_re${i}`), truth: 'same', kind: 'gem re-shot' });
  pairs.push({ set: 'gem', a: E('GEM_right_pledge'), b: E(`GEM_rightbrass_re${i}`), truth: 'brass', kind: 'gem brass copy' });
}

const all = [];
for (const v of variants) {
  await page.evaluate((o) => globalThis.harness.setConfig(o), v);
  const t0 = Date.now();
  const res = await page.evaluate((ps) => globalThis.harness.evalPairs(ps), pairs.map((p) => [p.a, p.b]));
  const rows = pairs.map((p, i) => ({ ...p, ...res[i] }));
  all.push({ v, rows });
  const q = (arr, f) => { const s = arr.map(f).filter((x) => x != null).sort((a, b) => a - b); return s.length ? `${s[0]}/${s[s.length >> 1]}/${s[s.length - 1]}` : '-'; };
  console.log(`\n=== ${JSON.stringify(v)}  (${((Date.now() - t0) / 1000).toFixed(0)} s, ${rows.length} pairs)`);
  console.log('kind'.padEnd(18), 'n'.padStart(4), ' inliers min/med/max', '  kp med');
  for (const k of [...new Set(rows.map((r) => r.kind))]) {
    const rs = rows.filter((r) => r.kind === k);
    console.log(k.padEnd(18), String(rs.length).padStart(4), ' ', q(rs, (r) => r.inliers).padEnd(18), q(rs, (r) => r.kpB));
  }
  for (const T of [24, 30, 36, 40, 44]) {
    const parts = [...new Set(rows.map((r) => r.kind))].map((k) => { const rs = rows.filter((r) => r.kind === k); return `${k.replace(/^(m3|ext|gem) /, '$1:')} ${rs.filter((r) => r.inliers >= T).length}/${rs.length}`; });
    console.log(`  T=${T} called same:`, parts.join(' | '));
  }
  writeFileSync('test-data/ext/sweep.json', JSON.stringify(all));
}
await browser.close();
stop();
process.exit(0);
