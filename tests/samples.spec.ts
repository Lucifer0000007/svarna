import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The Sample vault (public/samples, built by scripts/make-samples.py). Every `expected` in samples.json was taken from
// a run of this same app (scripts/samples-probe.mjs); this test keeps it true.
interface Rescan { label: string; file: string; weightG: number; expected: string }
interface Ornament { code: string; name: string; weightG: number; pledge: string; credit: string; rescans: Rescan[] }
const list: Ornament[] = JSON.parse(readFileSync('public/samples/samples.json', 'utf8'));

async function loadVault(page: Page) {
  await page.goto('#/samples');
  await page.getByTestId('load-vault').click();
  await expect(page.getByTestId('vault-loaded')).toBeVisible({ timeout: 180_000 });
}

test('sample list: A-01 and at least 9 free-licence ornaments, no catalog photos', () => {
  expect(list[0].code).toBe('A-01');
  expect(list[0].credit).toBe('AI-generated illustrative image (Gemini)');
  expect(list.length).toBeGreaterThanOrEqual(9);
  for (const o of list.slice(1)) expect(o.credit).toMatch(/Wikimedia Commons, CC BY-SA/);
  const files = list.flatMap((o) => [o.pledge, ...o.rescans.map((r) => r.file)]);
  for (const f of files) expect(f).toMatch(/^(gemini|commons)\//);
  expect(list[0].rescans.map((r) => r.expected)).toEqual(['same', 'same', 'replaced', 'replaced', 'replaced', 'changed', 'refused']);
});

test('vault loads once, shows in Records, and reload does not duplicate', async ({ page }) => {
  await loadVault(page);
  await page.goto('#/records');
  await expect(page.locator('ul.records li')).toHaveCount(list.length);
  await expect(page.getByText('A-01 · Carved bangle')).toBeVisible();
  await page.goto('#/samples');
  await expect(page.getByTestId('vault-loaded')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('load-vault')).toHaveCount(0);
  await page.getByTestId('reload-vault').click();
  await expect(page.getByTestId('vault-loaded')).toBeVisible({ timeout: 180_000 });
  await page.goto('#/records');
  await expect(page.locator('ul.records li')).toHaveCount(list.length);
});

test('every sample re-scan gives the verdict written in samples.json (A-01 and all free-licence ornaments)', async ({ page }) => {
  test.setTimeout(600_000);
  await loadVault(page);
  const seen: string[] = [];
  for (const o of list) {
    await page.goto('#/samples/' + o.code);
    await expect(page.getByTestId('rescan-0')).toBeVisible();
    await expect(page.locator('.thumb img')).toHaveCount(o.rescans.length + 1);
    for (let i = 0; i < o.rescans.length; i++) {
      const r = o.rescans[i];
      await page.goto('#/samples/' + o.code);
      await page.getByTestId('rescan-' + i).click();
      const verdict = page.getByTestId('verdict');
      const noCard = page.getByTestId('no-card');
      await verdict.or(noCard).waitFor({ timeout: 60_000 });
      if (r.expected === 'refused') {
        await expect(noCard, `${o.code} ${r.label}`).toBeVisible();
      } else {
        await expect.soft(verdict, `${o.code} ${r.label}`).toHaveAttribute('data-verdict', r.expected);
        await expect(page.getByRole('link', { name: 'Back to ' + o.code })).toBeVisible();
      }
      seen.push(`${o.code} | ${r.label} | ${r.weightG.toFixed(2)} g | ${r.expected}`);
    }
  }
  console.log(seen.join('\n'));
});

test('gallery shows every photo with code and label, all decoded', async ({ page }) => {
  await page.goto('#/samples/gallery');
  const total = list.reduce((n, o) => n + 1 + o.rescans.length, 0);
  const imgs = page.locator('.thumb img');
  await expect(imgs).toHaveCount(total);
  await expect.poll(() => page.evaluate(() => [...document.images].filter((i) => i.closest('.thumb')).every((i) => i.complete && i.naturalWidth > 0)), { timeout: 60_000 }).toBe(true);
  await expect(page.getByText('A-01 · Carved bangle')).toBeVisible();
  await expect(page.getByText('Lookalike bangle')).toBeVisible();
  await expect(page.locator('.thumb a[download]')).toHaveCount(total);
});

test('home and demo link to the sample vault', async ({ page }) => {
  await page.goto('#/');
  await expect(page.getByText('Ready-made pledged ornaments to compare')).toBeVisible();
  await page.getByRole('link', { name: /Sample vault/ }).click();
  await expect(page.getByRole('heading', { name: 'Sample vault' })).toBeVisible();
  await page.goto('#/demo');
  await expect(page.getByRole('link', { name: /Sample vault/ })).toBeVisible();
});
