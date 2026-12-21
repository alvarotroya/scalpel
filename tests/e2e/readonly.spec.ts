import { clearClipboard, clipboard, expect, setTrayStyle, test, urlBar } from './fixtures';

test('a chrome:// page is read-only but copyable', async ({ openPopup }) => {
  const { popup } = await openPopup('chrome://version/');
  await expect(popup.getByRole('note')).toHaveText("Extensions can't change chrome: pages. Parts are still copyable.");
  await expect(popup.getByRole('button', { name: 'Edit full URL' })).toHaveCount(0);
  await expect(popup.getByRole('group', { name: 'Parameters' }).getByRole('listitem')).toHaveCount(0);

  await clearClipboard(popup);
  await popup.getByRole('button', { name: 'Copy URL' }).click();
  await expect.poll(() => clipboard(popup)).toBe('chrome://version/');
});

test('editing a part on a read-only page is refused', async ({ openPopup }) => {
  const { popup, target } = await openPopup('chrome://version/');
  await urlBar(popup)
    .getByRole('button', { name: /^host: / })
    .dblclick();
  await expect(popup.getByRole('textbox')).toHaveCount(0);
  await expect(target).toHaveURL('chrome://version/');
});

test('a hovered part on a read-only page offers only Copy', async ({ openPopup }) => {
  const { popup } = await openPopup('chrome://version/');
  await setTrayStyle(popup, 'menu');
  await urlBar(popup)
    .getByRole('button', { name: /^host: / })
    .hover();
  const tray = popup.getByTestId('part-tray');
  await expect(tray).toHaveAttribute('role', 'toolbar');
  await expect(tray.getByRole('button')).toHaveCount(1);
  await expect(tray.getByRole('button', { name: 'Copy', exact: true })).toBeVisible();
});

test('a tab that moves on to a blob: page turns the popup read-only', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/report`);
  await expect(popup.getByRole('button', { name: 'Edit full URL' })).toBeVisible();
  await target.evaluate(() => {
    location.href = URL.createObjectURL(new Blob(['<h1>Report</h1>'], { type: 'text/html' }));
  });
  await expect(target).toHaveURL(/^blob:/);
  await expect(popup.getByRole('note')).toHaveText("Extensions can't change blob: pages. Parts are still copyable.");
  await expect(popup.getByRole('button', { name: 'Edit full URL' })).toHaveCount(0);
});
