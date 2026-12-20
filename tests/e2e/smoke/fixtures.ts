import { expect, test as base } from '../fixtures';
import type { ScalpelDriver } from '../driver/driver';
import { PlaywrightDriver } from '../driver/playwright';
import { WebDriverDriver } from '../driver/webdriver';

/** Smoke specs get a `driver` for the project's browser instead of Playwright pages. */
export const test = base.extend<{ driver: ScalpelDriver }>({
  extensionErrors: async ({}, use) => use(undefined),
  driver: async ({}, use, testInfo) => {
    const driver =
      testInfo.project.name === 'firefox' ? await WebDriverDriver.launch() : await PlaywrightDriver.launch();
    await use(driver);
    if (testInfo.status !== testInfo.expectedStatus) {
      const body = await driver.screenshot().catch(() => null);
      if (body) await testInfo.attach('screenshot', { body, contentType: 'image/png' });
    }
    await driver.close();
  },
});

export { expect };
