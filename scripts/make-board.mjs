// Builds the demo boards in demo-pictures/ from the photos and expected-screens/run.json, so the captions cannot drift
// from what the app measured. Run after tests/demo-pictures.spec.ts:  node scripts/make-board.mjs
//   DEMO_BOARD_carved_only.png  steps 1 and 3 (our own AI images; fine for public material)
//   DEMO_BOARD.png              adds step 2 (third-party catalogue photos; needs a local 2_plain_bangle/ folder, git-ignored)
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const D = 'demo-pictures/';
const run = JSON.parse(readFileSync(D + 'expected-screens/run.json', 'utf8'));
const step = (name) => {
  const r = run.find((x) => x.step === name);
  if (!r) return null;
  if (r.got !== r.expected) throw new Error(`${name}: app said ${r.got}, expected ${r.expected}. Fix that before making a board.`);
  const pts = /score\) (\d+)/.exec(r.details)?.[1];
  const area = /differs ([\d.]+) %/.exec(r.details)?.[1];
  return { ...r, pts, area, name: { same: 'Same', changed: 'Changed', replaced: 'Replaced' }[r.got] };
};
const img = (f) => pathToFileURL(resolve(D + f)).href;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cell = (c) => `<article><img src="${img(c.file)}" alt=""><h3>${esc(c.id)} <span>${esc(c.where)}</span></h3>
  <p class="file">${esc(c.file.split('/').pop())}</p><p class="type">${esc(c.type)}</p>
  <p class="verdict v-${c.kind}">${esc(c.says)}</p><p class="why">${esc(c.why)}</p></article>`;

const s1b = step('1b_same'), s1w = step('1b_weight_gap'), s1c = step('1c_twin'), s1d = step('1d_brass_copy'), s1e = step('1e_altered');
const carved = [
  { id: '1a', where: 'Pledge', file: '1_carved_bangle/1a_pledge.jpg', type: 'Label "Carved bangle", type 12.40 g', kind: 'ink', says: 'Signed', why: 'The record is signed and kept on the phone.' },
  { id: '1b', where: 'Re-scan', file: s1b.file, type: `Type ${s1b.weight} g`, kind: s1b.got, says: s1b.name, why: `The same photo subject, re-shot. ${s1b.pts} points matched, ${s1b.area} % differs. 0.01 g is within tolerance.` },
  { id: '1b again', where: 'Re-scan', file: s1w.file, type: `Type ${s1w.weight} g`, kind: s1w.got, says: s1w.name, why: 'The photo matches, but the piece is 0.30 g lighter. The weight alone gives Replaced.' },
  { id: '1c', where: 'Re-scan', file: s1c.file, type: `Type ${s1c.weight} g`, kind: s1c.got, says: s1c.name, why: `A lookalike bangle of the same design. ${s1c.pts} points matched, 40 needed.` },
  { id: '1d', where: 'Re-scan', file: s1d.file, type: `Type ${s1d.weight} g`, kind: s1d.got, says: s1d.name, why: `The lookalike from 1c, tinted brass, 1.20 g lighter. Present it as a weight catch: the photo fails because it is the other bangle (${s1d.pts} points), not because of the tint.` },
  { id: '1e', where: 'Re-scan', file: s1e.file, type: `Type ${s1e.weight} g`, kind: s1e.got, says: s1e.name, why: `The pledged piece with one part painted over. ${s1e.area} % differs, shown in red.` },
];
const s2b = step('2b_same'), s2c = step('2c_lookalike');
const plain = s2b && s2c && existsSync(D + '2_plain_bangle/2a_pledge.jpg') ? [
  { id: '2a', where: 'Pledge', file: '2_plain_bangle/2a_pledge.jpg', type: 'Label "Plain perforated bangle", type 9.80 g', kind: 'ink', says: 'Signed', why: 'The record is signed and kept on the phone.' },
  { id: '2b', where: 'Re-scan', file: s2b.file, type: `Type ${s2b.weight} g`, kind: s2b.got, says: s2b.name, why: `The same catalog photo, re-shot. ${s2b.pts} points matched.` },
  { id: '2c', where: 'Re-scan', file: s2c.file, type: `Type ${s2c.weight} g`, kind: s2c.got, says: s2c.name, why: `A different bangle with a similar pattern. ${s2c.pts} points matched.` },
] : null;
const none = { id: '3a', where: 'Pledge or Re-scan', file: '3_no_card/3a_photo_without_card.jpg', type: 'No weight asked', kind: 'mute', says: 'Refused', why: 'No reference card in the photo. The app asks for a new photo. Nothing is signed or compared.' };

const page = (withPlain) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;padding:56px 46px 64px;background:#f4ecd9;color:#15120c;font:19px/1.4 "Segoe UI",system-ui,sans-serif}
.rule{width:110px;height:7px;background:#f0a81c;margin-bottom:26px}
h1{font-size:58px;line-height:1.05;letter-spacing:-.01em}
.sub{color:#5d574b;font-size:21px;margin-top:12px;max-width:940px}
h2{display:flex;gap:14px;align-items:baseline;font-size:30px;margin:60px 0 4px}
h2 b{font-size:44px}
.note{color:#5d574b;margin:0 0 30px 40px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:40px 32px}
article{border-top:4px solid #15120c;padding-top:10px;min-width:0}
article img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;background:#ddd}
h3{font-size:32px;margin-top:18px}
h3 span{font-weight:400;font-size:21px;color:#5d574b;margin-left:8px}
.file{font-size:14px;color:#5d574b;overflow-wrap:anywhere}
.type{margin-top:6px}
.verdict{font-size:31px;font-weight:700;line-height:1.15}
.v-same{color:#1f8a4c}.v-replaced{color:#c0392f}.v-changed{color:#b07a00}.v-mute{color:#5d574b}
.why{margin-top:2px}
.say{border-top:4px solid #15120c;padding-top:14px;grid-column:span 2}
.say h3{margin:0 0 8px}
.say li{margin:0 0 9px 22px}
.say .dont{margin-top:16px;font-weight:700}
footer{margin-top:56px;border-top:1.5px solid #15120c;padding-top:14px;color:#5d574b;font-size:15px}
</style>
<div class="rule"></div>
<h1>Svarna Saboot: live demo board</h1>
<p class="sub">Upload these in order on the phone. Verdicts and numbers are read from the app's own test run (demo-pictures/expected-screens/run.json).</p>
<h2><b>1</b> Carved bangle</h2>
<p class="note">AI-generated images placed on a drawn card in software. Not phone photos of real gold. Fine to show.</p>
<div class="grid">${carved.map(cell).join('')}</div>
${withPlain ? `<h2><b>2</b> Plain bangle</h2><p class="note">Third-party catalogue photos. Local testing only.</p><div class="grid">${plain.map(cell).join('')}</div>` : ''}
<h2><b>3</b> No reference card</h2>
<p class="note">The photo is refused before anything is signed or compared.</p>
<div class="grid">${cell(none)}
<section class="say"><h3>What to say</h3><ul>
<li>A swap that looks right by eye still fails on the weight (1b again, 1d).</li>
<li>A lookalike of the same design did not match the pledge photo (1c). That is one image pair.</li>
<li>Every flag goes to the appraiser. The app never decides alone.</li>
</ul><p class="dont">What not to say</p><ul>
<li>That it tells identical factory twins apart. We do not claim that.</li>
<li>That the photo caught the brass tint. Only the weight catches a tinted copy of the same shape.</li>
<li>That it recognises a piece from any angle. Lay it flat on the card, the same way up as at pledge.</li>
<li>That it was tested on real gold. These are AI and studio images.</li>
</ul></section></div>
${withPlain ? '<footer>2_plain_bangle photos are third-party catalogue photos. Local testing only; do not publish this board.</footer>' : ''}`;

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
for (const [file, withPlain] of [['DEMO_BOARD_carved_only.png', false], ['DEMO_BOARD.png', true]]) {
  if (withPlain && !plain) { console.log('skipped ' + file + ' (no 2_plain_bangle photos or run rows here)'); continue; }
  // images are local files, so the page has to be a file too: write it next to nothing, load by data URL would block file://
  await p.goto(pathToFileURL(resolve(D + 'README.md')).href).catch(() => {});
  await p.setContent(page(withPlain), { waitUntil: 'load' });
  await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await p.screenshot({ path: D + file, fullPage: true });
  console.log('wrote ' + D + file);
}
await browser.close();
