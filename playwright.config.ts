import { defineConfig, devices } from '@playwright/test';

// Smoke + accessibility checks against the built site (npm run build first).
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4321', trace: 'retain-on-failure' },
  webServer: { command: 'npm run preview -- --port 4321', url: 'http://localhost:4321', reuseExistingServer: true },
  // Locally: the installed Chrome. In CI: Playwright's Chromium (PLAYWRIGHT_CHANNEL=chromium).
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'chrome' } },
  ],
});
