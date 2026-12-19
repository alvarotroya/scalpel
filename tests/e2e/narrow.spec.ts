import type { Page } from '@playwright/test';
import { expect, setTrayStyle, test, urlBar } from './fixtures';

/** A phone: 375 px wide, touch input (coarse pointer, no hover). */
async function asPhone(popup: Page): Promise<void> {
  await popup.setViewportSize({ width: 375, height: 740 });
  const cdp = await popup.context().newCDPSession(popup);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
}

test('on a phone the popup fits the screen width', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a/very/long/path/with/many/segments?and=a&long=query&string=that-goes-on`);
  await asPhone(popup);
  await expect(urlBar(popup)).toBeVisible();
  const overflow = await popup.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('on a phone the resize grip is hidden and tray buttons are 44 px tap targets', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2`);
  await asPhone(popup);
  await expect(popup.getByTestId('resize-grip')).toBeHidden();
  await setTrayStyle(popup, 'hover');
  await urlBar(popup).getByRole('button', { name: 'path segment 1: api' }).focus();
  const tray = popup.getByTestId('part-tray');
  const copy = tray.getByRole('button', { name: 'Copy', exact: true });
  // Measure once the tray's slide-in has ended; mid-animation the box is off by a sub-pixel.
  await tray.evaluate((node) => Promise.all(node.getAnimations({ subtree: true }).map((a) => a.finished)));
  const box = await copy.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});
