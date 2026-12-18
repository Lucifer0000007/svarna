// Builds demo-pictures/0_print_this_reference_card_A4.pdf: A4 landscape, the reference card at exactly 150 x 100 mm
// (100 % scale, no margins), crop marks to cut along, and a 10 cm ruler to check the printer did not scale the page.
//   node scripts/make-card-pdf.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('demo-pictures/0_print_this_reference_card.svg', 'utf8').replace(/^<\?xml[^>]*>\s*/, '');
if (!svg.includes('width="150mm"') || !svg.includes('height="100mm"')) throw new Error('card svg is not 150 x 100 mm');
const CX = 73.5, CY = 28; // card top-left on the 297 x 210 mm page (centred horizontally)
const crop = [[CX, CY], [CX + 150, CY], [CX + 150, CY + 100], [CX, CY + 100]].map(([x, y], i) => {
  const sx = i === 0 || i === 3 ? -1 : 1, sy = i < 2 ? -1 : 1;
  return `<line x1="${x}" y1="${y + sy * 2}" x2="${x}" y2="${y + sy * 7}"/><line x1="${x + sx * 2}" y1="${y}" x2="${x + sx * 7}" y2="${y}"/>`;
}).join('');
const RX = 98.5, RY = 150; // 10 cm ruler: 100 mm long
let ticks = '';
for (let mm = 0; mm <= 100; mm++) {
  const len = mm % 10 === 0 ? 6 : mm % 5 === 0 ? 4 : 2.5;
  ticks += `<line x1="${RX + mm}" y1="${RY}" x2="${RX + mm}" y2="${RY + len}"/>`;
  if (mm % 10 === 0) ticks += `<text x="${RX + mm}" y="${RY + 10.5}" text-anchor="middle" stroke="none" fill="#000" font-size="3.4">${mm / 10}</text>`;
}
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: A4 landscape; margin: 0 }
html, body { margin: 0; padding: 0 }
.page { position: relative; width: 297mm; height: 210mm; overflow: hidden; background: #fff; font-family: Arial, Helvetica, sans-serif }
.page > svg.card { position: absolute; left: ${CX}mm; top: ${CY}mm; width: 150mm; height: 100mm; display: block }
.page > svg.over { position: absolute; left: 0; top: 0; width: 297mm; height: 210mm }
h1 { position: absolute; margin: 0; left: 0; width: 297mm; top: 10mm; text-align: center; font-size: 6mm }
</style></head><body><div class="page">
<h1>Svarna Saboot reference card</h1>
${svg.replace('<svg ', '<svg class="card" ')}
<svg class="over" viewBox="0 0 297 210" xmlns="http://www.w3.org/2000/svg">
  <g stroke="#000" stroke-width="0.25" fill="none">${crop}</g>
  <g stroke="#000" stroke-width="0.25" fill="none"><line x1="${RX}" y1="${RY}" x2="${RX + 100}" y2="${RY}"/>${ticks}</g>
  <text x="148.5" y="145" text-anchor="middle" font-size="3.6" fill="#000" font-family="Arial, Helvetica, sans-serif">10 cm ruler</text>
  <text x="148.5" y="172" text-anchor="middle" font-size="5" font-weight="bold" fill="#000" font-family="Arial, Helvetica, sans-serif">Print at 100% / Actual size. The ruler must measure 10 cm.</text>
  <text x="148.5" y="180" text-anchor="middle" font-size="3.4" fill="#333" font-family="Arial, Helvetica, sans-serif">Do not choose "Fit to page". Cut along the corner marks; use plain white matt paper. Keep all four black corner squares clear when you photograph.</text>
</svg>
</div></body></html>`;
writeFileSync('test-data/stress/card_pdf_source.html', html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1123, height: 794 } });
await page.setContent(html);
await page.screenshot({ path: 'test-data/stress/card_pdf_preview.png' });
await page.pdf({ path: 'demo-pictures/0_print_this_reference_card_A4.pdf', format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
await browser.close();
const pdf = readFileSync('demo-pictures/0_print_this_reference_card_A4.pdf').toString('latin1');
const mb = [...pdf.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim().split(/\s+/).map(Number));
const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log('MediaBox pt:', JSON.stringify(mb), '=> mm:', mb.map((b) => [((b[2] - b[0]) * 25.4 / 72).toFixed(1), ((b[3] - b[1]) * 25.4 / 72).toFixed(1)].join(' x ')).join('; '), 'pages:', pages);
