import { expect, test } from '@playwright/test';

test('M1: home, screens and about load on a phone viewport', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('link', { name: /Try the demo/ })).toBeVisible();
  for (const [hash, heading] of [['#/pledge', 'Pledge'], ['#/rescan', 'Re-scan'], ['#/records', 'Records'], ['#/card', 'Reference card'], ['#/about', 'About']] as const) {
    await page.goto(hash);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  await expect(page.getByText('It does not test purity.')).toBeVisible();
});

test('M1: works offline after the first visit (service worker)', async ({ page, context }) => {
  await page.goto('');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, { timeout: 60_000 });
  // let the worker finish precaching (opencv.js is 13 MB), then take the network away
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length >= 5, null, { timeout: 90_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('link', { name: /Try the demo/ })).toBeVisible();
  await page.goto('#/about');
  await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
  await context.setOffline(false);
});

test('a file that is not a photo gets a message, not a silent failure', async ({ page }) => {
  await page.goto('#/pledge');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await expect(page.getByText('This file could not be opened as a photo.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Use camera/ })).toBeVisible();
});
