import { defineConfig, devices } from '@playwright/test';

// One worker, Chromium only: this laptop has little free RAM and parallel browsers crash (vault note, Nov 2026).
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 120_000,
  reporter: 'list',
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:4174/index.html', ...devices['Pixel 7'] },
  webServer: process.env.BASE_URL ? undefined : { command: 'npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174/index.html', reuseExistingServer: true, timeout: 60_000 },
});
