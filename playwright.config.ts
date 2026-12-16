import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  // One persistent browser per test, and the clipboard is shared: run one at a time.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium' },
    // Firefox runs the smoke specs only, through WebDriver (tests/e2e/driver/webdriver.ts).
    { name: 'firefox', testDir: 'tests/e2e/smoke' },
  ],
});
