import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

// Runs the live-demo script with the photos in demo-pictures/ and saves what each step should look like to
// demo-pictures/expected-screens/. Every verdict asserted here is what the README tells the presenter to expect.
const D = 'demo-pictures/';
const OUT = D + 'expected-screens/';
mkdirSync(OUT, { recursive: true });
const log: Record<string, unknown>[] = [];

async function pledge(page: Page, file: string, label: string, weight: string, shot: string) {
  await page.goto('#/');
  await page.goto('#/pledge');
  await page.locator('input[type=file]').setInputFiles(D + file);
  await expect(page.getByText('✓ Card found')).toBeVisible({ timeout: 60_000 });
  await page.getByLabel('Ornament').fill(label);
  await page.getByLabel(/Weight on the vault scale/).fill(weight);
  await page.getByRole('button', { name: 'Sign and save record' }).click();
  await expect(page.getByText('✓ Signature valid')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: OUT + shot, fullPage: true });
  return page.url();
}

async function rescan(page: Page, recordUrl: string, file: string, weight: string, expected: string, shot: string) {
  await page.goto(recordUrl);
  await page.getByRole('link', { name: 'Re-scan this piece' }).click();
  await page.locator('input[type=file]').setInputFiles(D + file);
  await page.getByLabel('Weight now (g)').fill(weight);
  const t = Date.now();
  await page.getByRole('button', { name: 'Compare with the record' }).click();
  const v = page.getByTestId('verdict');
  await expect(v).toHaveAttribute('data-verdict', /same|changed|replaced/, { timeout: 60_000 });
  const ms = Date.now() - t;
  await page.getByText('Match details').click();
  const details = (await page.locator('dl.facts').innerText()).replace(/\s+/g, ' ');
  const got = await v.getAttribute('data-verdict');
  await page.screenshot({ path: OUT + shot, fullPage: true });
  log.push({ step: shot.replace('.png', ''), file, weight, expected, got, ms, details });
  expect.soft(got, `${file} at ${weight} g`).toBe(expected);
}

test.afterAll(() => writeFileSync(OUT + 'run.json', JSON.stringify(log, null, 1)));

test('demo 1: carved bangle (pledge, same, weight swap, twin, brass copy, altered)', async ({ page }) => {
  const rec = await pledge(page, '1_carved_bangle/1a_pledge.jpg', 'Carved bangle', '12.40', '1a_pledged_record.png');
  await rescan(page, rec, '1_carved_bangle/1b_rescan_same_piece.jpg', '12.41', 'same', '1b_same.png');
  await rescan(page, rec, '1_carved_bangle/1b_rescan_same_piece.jpg', '12.10', 'replaced', '1b_weight_gap.png');
  await rescan(page, rec, '1_carved_bangle/1c_rescan_twin_bangle.jpg', '12.40', 'replaced', '1c_twin.png');
  await rescan(page, rec, '1_carved_bangle/1d_rescan_brass_copy.jpg', '11.20', 'replaced', '1d_brass_copy.png');
  await rescan(page, rec, '1_carved_bangle/1e_rescan_altered.jpg', '12.40', 'changed', '1e_altered.png');
});

test('demo 2: plain bangle (pledge, same, lookalike)', async ({ page }) => {
  test.skip(!existsSync(D + '2_plain_bangle/2a_pledge.jpg'), 'needs the local 2_plain_bangle/ catalogue photos (not in the repo)');
  const rec = await pledge(page, '2_plain_bangle/2a_pledge.jpg', 'Plain perforated bangle', '9.80', '2a_pledged_record.png');
  await rescan(page, rec, '2_plain_bangle/2b_rescan_same_piece.jpg', '9.80', 'same', '2b_same.png');
  await rescan(page, rec, '2_plain_bangle/2c_rescan_lookalike.jpg', '9.80', 'replaced', '2c_lookalike.png');
});

test('demo 3: a photo without the card is refused at pledge and at re-scan', async ({ page }) => {
  await page.goto('#/pledge');
  await page.locator('input[type=file]').setInputFiles(D + '3_no_card/3a_photo_without_card.jpg');
  await expect(page.getByTestId('no-card')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Sign and save record' })).toHaveCount(0);
  await page.screenshot({ path: OUT + '3a_no_card_pledge.png', fullPage: true });
  const rec = await pledge(page, '1_carved_bangle/1a_pledge.jpg', 'Carved bangle', '12.40', '3_pledge_for_nocard.png');
  await page.goto(rec);
  await page.getByRole('link', { name: 'Re-scan this piece' }).click();
  await page.locator('input[type=file]').setInputFiles(D + '3_no_card/3a_photo_without_card.jpg');
  await expect(page.getByTestId('no-card')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Compare with the record' })).toHaveCount(0);
  await page.screenshot({ path: OUT + '3b_no_card_rescan.png', fullPage: true });
  await page.getByRole('button', { name: 'Take the photo again' }).click();
  await expect(page.locator('input[type=file]')).toHaveCount(1);
});

test('reference card: download the printable SVG into demo-pictures/', async ({ page }) => {
  await page.goto('#/card');
  const dl = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download card (SVG)' }).click();
  await (await dl).saveAs(D + '0_print_this_reference_card.svg');
});
