// Test GUI end-to-end di OmniClone (versione web) con Playwright.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/gui',
  outputDir: './test-results/gui',
  timeout: 30_000,
  expect: { timeout: 3_000 },
  fullyParallel: true,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'test-results/gui-html', open: 'never' }],
    ['./tests/gui/support/esito-reporter.mjs', { output: 'test-results/gui-esiti.md' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:4317',
    viewport: { width: 1440, height: 880 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx http-server . -p 4317 -c-1 -s',
    url: 'http://127.0.0.1:4317/index.html',
    reuseExistingServer: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 880 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 880 } } },
  ],
});
