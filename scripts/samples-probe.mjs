// Runs every candidate re-scan in public/samples/samples.json through the real app (vite preview on :4174, so build first)
// and writes the verdicts to .tmp/samples-verdicts.json ({"A-01/0": "same", ...; "refused" = no card found).
// Used by scripts/make-samples.py --final to fill in `expected`. Run on purpose; not part of the test suite.
import { chromium, devices } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:4174/index.html';
const list = JSON.parse(readFileSync('public/samples/samples.json', 'utf8'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: BASE });
const page = await ctx.newPage();
await page.goto('#/samples');
await page.getByTestId('load-vault').click();
await page.getByTestId('vault-loaded').waitFor({ timeout: 180_000 });
const out = {};
const detail = [];
for (const o of list) {
  for (let i = 0; i < o.rescans.length; i++) {
    await page.goto('#/');
    await page.goto(`#/samples/${o.code}/${i}`);
    const v = page.getByTestId('verdict');
    const nc = page.getByTestId('no-card');
    await v.or(nc).waitFor({ timeout: 60_000 });
    let got = 'refused';
    let info = '';
    if (await v.count()) {
      got = await v.getAttribute('data-verdict');
      await page.getByText('Match details').click();
      info = (await page.locator('dl.facts').innerText()).replace(/\s+/g, ' ');
    }
    out[`${o.code}/${i}`] = got;
    detail.push(`${o.code}/${i} ${o.rescans[i].label} @${o.rescans[i].weightG} -> ${got} ${info}`);
    console.log(detail.at(-1));
  }
}
mkdirSync('.tmp', { recursive: true });
writeFileSync('.tmp/samples-verdicts.json', JSON.stringify(out, null, 1));
writeFileSync('.tmp/samples-verdicts.txt', detail.join('\n'));
await browser.close();
