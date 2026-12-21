import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const bodySize = (popup: Page) =>
  popup.evaluate(() => ({ width: document.body.offsetWidth, height: document.body.offsetHeight }));
const storedSize = (popup: Page) =>
  popup.evaluate(
    async () => ((await chrome.storage.sync.get('settings')).settings as { popupSize?: unknown })?.popupSize,
  );

async function drag(popup: Page, dx: number, dy: number) {
  const box = await popup.getByTestId('resize-grip').boundingBox();
  if (!box) throw new Error('no resize grip');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await popup.mouse.move(x, y);
  await popup.mouse.down();
  await popup.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await popup.mouse.move(x + dx, y + dy, { steps: 4 });
  await popup.mouse.up();
}

test('the grip resizes the popup, the size is kept, and a double-click resets it', async ({ openPopup, site }) => {
  const query = Array.from({ length: 12 }, (_, i) => `p${i}=${i}`).join('&');
  let { popup } = await openPopup(`${site}/a/b?${query}`);
  // As the browser would show it: the popup's viewport is the document.
  await popup.setViewportSize({ width: 800, height: 600 });
  expect((await bodySize(popup)).width).toBe(800);

  await drag(popup, -200, -1000);
  await expect.poll(() => bodySize(popup)).toEqual({ width: 600, height: 280 });
  await expect.poll(() => storedSize(popup)).toEqual({ width: 600, height: 280 });

  ({ popup } = await openPopup(`${site}/a/b`));
  await expect.poll(() => bodySize(popup)).toEqual({ width: 600, height: 280 });

  await popup.getByTestId('resize-grip').dblclick();
  await expect.poll(() => storedSize(popup)).toBeNull();
  expect((await bodySize(popup)).width).toBe(800);
});

test('a size below 600px wide keeps the desktop layout', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a?b=1`);
  await popup.setViewportSize({ width: 800, height: 600 });
  await drag(popup, -400, 0);
  await expect.poll(async () => (await bodySize(popup)).width).toBe(480);
  // The narrow-screen rules (larger padding, 17px bar text) are for touch screens, not a resized popup.
  await popup.setViewportSize({ width: 480, height: 600 });
  const fontSize = await popup.evaluate(() => getComputedStyle(document.getElementById('url-line')!).fontSize);
  expect(fontSize).not.toBe('17px');
});
