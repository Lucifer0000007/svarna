import { expect, test, Page } from '@playwright/test';
import * as fs from 'fs';

const syn = 'test-data/ext/syn/';
const src = 'test-data/ext/src/';
const shots = 'test-data/ext/live-shots/';
const out = 'test-data/ext/live-results.json';
fs.mkdirSync(shots, { recursive: true });
const results: any[] = fs.existsSync(out) && process.env.KEEP ? JSON.parse(fs.readFileSync(out,'utf8')).results : [];
const consoleErrors: string[] = [];
const save = () => fs.writeFileSync(out, JSON.stringify({ results, consoleErrors }, null, 2));

function hook(page: Page, tag: string) {
  page.on('pageerror', (e) => consoleErrors.push(`[${tag}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${tag}] console: ${m.text()}`); });
}

async function snap(page: Page, id: string) {
  const p = `${shots}${id}.png`;
  await page.screenshot({ path: p, fullPage: true }).catch(() => {});
  return p;
}

async function rescan(page: Page, recordUrl: string, id: string, file: string, weight: string) {
  const r: any = { id, file, weight };
  try {
    await page.goto(recordUrl);
    await page.getByRole('link', { name: 'Re-scan this piece' }).click();
    await page.locator('input[type=file]').setInputFiles(syn + file);
    await page.getByLabel('Weight now (g)').fill(weight);
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Compare with the record' }).click();
    const v = page.getByTestId('verdict');
    await v.waitFor({ timeout: 60_000 });
    r.ms = Date.now() - t0;
    r.verdict = await v.getAttribute('data-verdict');
    r.verdictText = (await v.innerText()).replace(/\s+/g, ' ');
    const wg = page.getByTestId('weight-gap');
    r.weightGap = (await wg.count()) ? (await wg.first().innerText()).replace(/\s+/g, ' ') : null;
    const md = page.getByText('Match details');
    if (await md.count()) { await md.first().click().catch(() => {}); await page.waitForTimeout(300); }
    const dbg = page.getByText('Debug panel');
    if (await dbg.count()) {
      await dbg.first().click().catch(() => {});
      await page.waitForTimeout(300);
    }
    r.pageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 2500);
  } catch (e: any) {
    r.error = String(e.message).slice(0, 400);
    r.pageText = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 2500);
  }
  r.screenshot = await snap(page, id);
  results.push(r); save();
}

async function pledge(page: Page, id: string, file: string, name: string, weight: string) {
  await page.goto('#/pledge');
  await page.locator('input[type=file]').setInputFiles(syn + file);
  await expect(page.getByText('✓ Card found')).toBeVisible({ timeout: 60_000 });
  await page.getByLabel('Ornament').fill(name);
  await page.getByLabel(/Weight on the vault scale/).fill(weight);
  await page.getByRole('button', { name: 'Sign and save record' }).click();
  await expect(page.getByText('✓ Signature valid')).toBeVisible({ timeout: 30_000 });
  const url = page.url();
  results.push({ id, file, verdict: 'pledged', url, screenshot: await snap(page, id) }); save();
  return url;
}

test.afterAll(() => save());

test('A: GEM group', async ({ page }) => {
  test.setTimeout(300_000);
  hook(page, 'A');
  const url = await pledge(page, 'A-pledge', 'GEM_left_pledge.jpg', 'Carved bangle', '12.40');
  await rescan(page, url, 'A1', 'GEM_left_re1.jpg', '12.40');
  await rescan(page, url, 'A2', 'GEM_left_re2.jpg', '12.41');
  await rescan(page, url, 'A3', 'GEM_left_re1.jpg', '12.10');
  await rescan(page, url, 'A4', 'GEM_right_re1.jpg', '12.40');
  await rescan(page, url, 'A5', 'GEM_rightbrass_re1.jpg', '12.40');
  await rescan(page, url, 'A6', 'GEM_rightbrass_re1.jpg', '11.20');
  const r2: any = { id: 'C2', file: 'src/GEM_left.jpg' };
  try {
        await page.goto(url);
    await page.getByRole('link', { name: 'Re-scan this piece' }).click();
    const t0 = Date.now();
    await page.locator('input[type=file]').setInputFiles(src + 'GEM_left.jpg');
    // since 18 Dec a re-scan photo without the card is refused (no compare button)
    await page.getByTestId('no-card').waitFor({ timeout: 60_000 });
    r2.ms = Date.now() - t0;
    r2.verdict = (await page.getByRole('button', { name: 'Compare with the record' }).count()) ? 'compare-offered' : 'refused';
    expect.soft(r2.verdict).toBe('refused');
    r2.pageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 2000);
  } catch (e: any) { r2.error = String(e.message).slice(0, 400); r2.verdict = 'error'; }
  r2.screenshot = await snap(page, 'C2');
  results.push(r2); save();
});

test('B: KB group', async ({ page }) => {
  hook(page, 'B');
  const url = await pledge(page, 'B-pledge', 'KB00625_4_lar_pledge.jpg', 'Perforated bangle', '9.80');
  await rescan(page, url, 'B1', 'KB00625_4_lar_re2.jpg', '9.80');
  await rescan(page, url, 'B2', 'KB00633_4_lar_re1.jpg', '9.80');
  await rescan(page, url, 'B3', 'KB00625_1_lar_re1.jpg', '9.80');
  await rescan(page, url, 'B4', 'KB00625_4_lar_altered.jpg', '9.80');
});

test('C: no card', async ({ page }) => {
  test.setTimeout(300_000);
  hook(page, 'C');
  const r: any = { id: 'C1', file: 'src/KB00625_11.jpg' };
  try {
    await page.goto('#/pledge');
    await page.locator('input[type=file]').setInputFiles(src + 'KB00625_11.jpg');
    await page.waitForTimeout(15_000);
    await page.getByLabel('Ornament').fill('Raw', { timeout: 3000 }).catch(() => {});
    await page.getByLabel(/Weight on the vault scale/).fill('5.00', { timeout: 3000 }).catch(() => {});
    r.cardFoundVisible = await page.getByText('✓ Card found').count();
    const btn = page.getByRole('button', { name: 'Sign and save record' });
    r.signButtonCount = await btn.count();
    r.signButtonDisabled = r.signButtonCount ? await btn.first().isDisabled() : null;
    r.pageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 2000);
    if (r.signButtonCount && !r.signButtonDisabled) {
      await btn.first().click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(3000);
      r.afterClickText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500);
      r.afterClickUrl = page.url();
    }
    r.verdict = r.cardFoundVisible ? 'card-found(unexpected)' : 'no-card';
  } catch (e: any) { r.error = String(e.message).slice(0, 400); r.verdict = 'error'; }
  r.screenshot = await snap(page, 'C1');
  results.push(r); save();

});

test('D: demo + records', async ({ page }) => {
  hook(page, 'D');
  const v = page.getByTestId('verdict');
  for (const [id, tid] of [['D-demo-same', 'demo-same'], ['D-demo-swapped', 'demo-swapped'], ['D-demo-changed', 'demo-changed']]) {
    const r: any = { id };
    try {
      await page.goto('#/demo');
      const t0 = Date.now();
      await page.getByTestId(tid).click({ timeout: 60_000 });
      await v.waitFor({ timeout: 60_000 });
      r.ms = Date.now() - t0;
      r.verdict = await v.getAttribute('data-verdict');
      const wg = page.getByTestId('weight-gap');
      r.weightGap = (await wg.count()) ? (await wg.first().innerText()).replace(/\s+/g, ' ') : null;
    } catch (e: any) { r.error = String(e.message).slice(0, 300); r.verdict = 'error'; }
    r.screenshot = await snap(page, id);
    results.push(r); save();
  }
  const r: any = { id: 'D-records' };
  try {
    await page.goto('#/records');
    await page.getByRole('link', { name: /Opal ring/ }).first().click({ timeout: 30_000 });
    await expect(page.getByText('✓ Signature valid')).toBeVisible({ timeout: 15_000 });
    r.valid = true;
    await snap(page, 'D-record-valid');
    await page.getByText('Debug panel').click();
    await page.getByTestId('tamper').click();
    await expect(page.getByText('✗ Signature invalid')).toBeVisible({ timeout: 15_000 });
    r.tamperInvalid = true;
    r.verdict = 'valid-then-tamper-invalid';
  } catch (e: any) { r.error = String(e.message).slice(0, 300); r.verdict = 'error'; }
  r.screenshot = await snap(page, 'D-record-tampered');
  results.push(r); save();
});
