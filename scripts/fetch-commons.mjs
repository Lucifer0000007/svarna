// Download Wikimedia Commons thumbnails for the test set.
// Usage: node scripts/fetch-commons.mjs <list.json>
// list.json: [{ "url": "<thumburl>", "out": "<path to write>" }, ...]
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const UA = 'svarna-saboot-test-fetch/0.1 (hackathon test set)';
const list = JSON.parse(readFileSync(process.argv[2], 'utf8'));

// The bundled headless shell may not match this Playwright version; fall back to system Edge.
const ctx = await chromium.launch().catch(() => chromium.launch({ channel: 'msedge' }));
const page = await ctx.newPage({ userAgent: UA });
let failed = 0;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
for (const { url, out } of list) {
  if (existsSync(out)) { console.log(`skip ${out}`); continue; }
  let r;
  for (let attempt = 0; attempt < 5; attempt++) {
    r = await page.request.get(url, { headers: { 'User-Agent': UA } });
    if (r.status() !== 429) break;
    const wait = (Number(r.headers()['retry-after']) || 15 * (attempt + 1)) * 1000;
    console.log(`429, waiting ${wait / 1000}s`);
    await sleep(wait);
  }
  const type = r.headers()['content-type'] || '';
  if (!r.ok() || !type.startsWith('image/')) {
    console.log(`FAIL ${r.status()} ${type} ${url}`);
    failed++;
  } else {
    mkdirSync(dirname(out), { recursive: true });
    const body = await r.body();
    writeFileSync(out, body);
    console.log(`ok ${body.length}B ${out}`);
  }
  await sleep(4000); // be polite to Commons
}
await ctx.close();
process.exit(failed ? 1 : 0);
