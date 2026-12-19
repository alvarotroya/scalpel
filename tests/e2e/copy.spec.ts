import { clearClipboard, clipboard, expect, setTrayStyle, row, test, urlBar } from './fixtures';

test('Copy URL copies the whole URL with its escapes kept', async ({ openPopup, site }) => {
  const url = `${site}/a%20b/c?q=x%2By&debug#top`;
  const { popup } = await openPopup(url);
  await clearClipboard(popup);
  await popup.getByRole('toolbar', { name: 'URL actions' }).getByRole('button', { name: 'Copy URL' }).click();
  await expect.poll(() => clipboard(popup)).toBe(url);
  await expect(popup.getByRole('status')).toHaveText('Copied URL');
});

test('Copy on a row copies that part as it is in the URL', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2?name=a%20b`);
  await clearClipboard(popup);
  await row(popup, 'row-seg', 'v2').getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(() => clipboard(popup)).toBe('v2');
  await row(popup, 'row-param', 'a b').getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(() => clipboard(popup)).toBe('a%20b');
});

test('a single click on a part copies it', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2?id=42`);
  await clearClipboard(popup);
  await urlBar(popup).getByRole('button', { name: 'value of id: 42' }).click();
  await expect.poll(() => clipboard(popup)).toBe('42');
});

test('Copy URL until here copies the URL up to the end of the part', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2/users?id=42&sort=asc#top`);
  await clearClipboard(popup);
  await row(popup, 'row-seg', 'v2').getByRole('button', { name: 'Copy URL until here' }).click();
  await expect.poll(() => clipboard(popup)).toBe(`${site}/api/v2`);
  await expect(popup.getByRole('status')).toHaveText('Copied URL up to /v2');
  await row(popup, 'row-param', '42').getByRole('button', { name: 'Copy URL until here' }).click();
  await expect.poll(() => clipboard(popup)).toBe(`${site}/api/v2/users?id=42`);
});

test('Copy URL until here keeps a long part short in its message', async ({ openPopup, site }) => {
  const long = 'a'.repeat(100);
  const { popup } = await openPopup(`${site}/api/${long}`);
  await clearClipboard(popup);
  await row(popup, 'row-seg', long).getByRole('button', { name: 'Copy URL until here' }).click();
  await expect.poll(() => clipboard(popup)).toBe(`${site}/api/${long}`);
  await expect(popup.getByRole('status')).toHaveText(`Copied URL up to /${'a'.repeat(38)}…`);
});

test('the host row has no Copy URL until here', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api`);
  await expect(row(popup, 'row-host', 'localhost').getByRole('button', { name: 'Copy URL until here' })).toHaveCount(0);
});

test('the tray menu copies the hovered part', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2`);
  await setTrayStyle(popup, 'menu');
  await clearClipboard(popup);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: api' }).hover();
  const tray = popup.getByTestId('part-tray');
  await expect(tray).toHaveAttribute('role', 'menu');
  await tray.getByRole('menuitem', { name: 'Copy URL until here' }).click();
  await expect.poll(() => clipboard(popup)).toBe(`${site}/api`);
});
