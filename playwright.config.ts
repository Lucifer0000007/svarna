import { defineConfig, devices } from '@playwright/test';

// One worker, Chromium only: this laptop has little free RAM and parallel browsers crash.
export default defineConfig({
  testDir: 'tests',
  // live-ext needs third-party catalogue photos in test-data/ext/ that are not in the repo, so it only runs on purpose:
  //   EXT_DATA=1 BASE_URL=https://svarna-saboot.vercel.app npx playwright test tests/live-ext.spec.ts
  testIgnore: process.env.EXT_DATA === '1' ? [] : ['**/live-ext.spec.ts'],
  workers: 1,
  timeout: 120_000,
  reporter: 'list',
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:4174/index.html', ...devices['Pixel 7'] },
  webServer: process.env.BASE_URL ? undefined : { command: 'npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174/index.html', reuseExistingServer: true, timeout: 60_000 },
});
