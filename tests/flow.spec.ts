import { expect, test } from '@playwright/test';

test('M2: a synthetic photo is cropped and rescaled to the card frame', async ({ page }) => {
  await page.goto('');
  const r = await page.evaluate(async () => {
    const s = (globalThis as any).__svarna;
    const cv = await s.loadCv();
    const img = new Image();
    img.src = './demo/same.jpg';
    await img.decode();
    const out = s.rectify(cv, img);
    return { cardFound: out.cardFound, w: out.canvas.width, h: out.canvas.height };
  });
  // ornament area 110 x 92 mm at 4 px/mm
  expect(r).toEqual({ cardFound: true, w: 440, h: 368 });
});

test('M4 + M6 + M7: demo mode gives Same, Replaced (with weight gap) and Changed, with Hindi text', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: /Try the demo/ }).click();
  await page.getByTestId('demo-same').click();
  const v = page.getByTestId('verdict');
  await expect(v).toHaveAttribute('data-verdict', 'same', { timeout: 60_000 });
  await expect(page.getByTestId('hindi')).toContainText('वही गहना');
  await expect(page.getByTestId('speak-hi')).toBeVisible();

  await page.goto('#/demo');
  await page.getByTestId('demo-swapped').click();
  await expect(v).toHaveAttribute('data-verdict', 'replaced', { timeout: 60_000 });
  await expect(page.getByTestId('weight-gap')).toContainText('4.12 g pledged → 3.87 g now (−0.25 g)');
  await expect(page.getByText('→ Send to the appraiser')).toBeVisible();

  await page.goto('#/demo');
  await page.getByTestId('demo-changed').click();
  await expect(v).toHaveAttribute('data-verdict', 'changed', { timeout: 60_000 });
  await expect(page.getByText('Now: differences in red')).toBeVisible();
});

test('M5: signed record verifies, tamper breaks the signature, QR export exists', async ({ page }) => {
  await page.goto('#/demo');
  await expect(page.getByTestId('demo-same')).toBeVisible({ timeout: 60_000 });
  await page.goto('#/records');
  await page.getByRole('link', { name: /Opal ring/ }).first().click();
  await expect(page.getByText('✓ Signature valid')).toBeVisible();
  await page.getByText('Export as QR').click();
  await expect(page.getByAltText(/QR code of the signed record/)).toBeVisible();
  await page.getByText('Debug panel').click();
  await page.getByTestId('tamper').click();
  await expect(page.getByText('✗ Signature invalid')).toBeVisible();
});

test('real flow: pledge by upload, re-scan same piece (Same) and another piece (Replaced)', async ({ page }) => {
  const syn = 'test-data/synthetic/';
  await page.goto('#/pledge');
  await page.locator('input[type=file]').setInputFiles(syn + 'piece07_pairD_pledge.jpg');
  await expect(page.getByText('✓ Card found')).toBeVisible({ timeout: 60_000 });
  await page.getByLabel('Ornament').fill('Gold band');
  await page.getByLabel(/Weight on the vault scale/).fill('5.40');
  await page.getByRole('button', { name: 'Sign and save record' }).click();
  await expect(page.getByText('✓ Signature valid')).toBeVisible({ timeout: 30_000 });
  const recordUrl = page.url();

  await page.getByRole('link', { name: 'Re-scan this piece' }).click();
  await page.locator('input[type=file]').setInputFiles(syn + 'piece07_pairD_re2.jpg');
  await page.getByLabel('Weight now (g)').fill('5.41');
  await page.getByRole('button', { name: 'Compare with the record' }).click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-verdict', 'same', { timeout: 60_000 });

  await page.goto(recordUrl);
  await page.getByRole('link', { name: 'Re-scan this piece' }).click();
  await page.locator('input[type=file]').setInputFiles(syn + 'piece08_pairD_re1.jpg');
  await page.getByLabel('Weight now (g)').fill('5.40');
  await page.getByRole('button', { name: 'Compare with the record' }).click();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-verdict', 'replaced', { timeout: 60_000 });
});
