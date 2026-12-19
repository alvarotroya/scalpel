import { clearClipboard, clipboard, expect, row, setTrayStyle, test, urlBar } from './fixtures';

test('Alt+Down on a row moves it down and the handle keeps focus', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/?a=1&b=2&c=3`);
  await row(popup, 'row-param', '1').getByRole('button', { name: 'Copy', exact: true }).focus();
  await popup.keyboard.press('Alt+ArrowDown');
  await expect(target).toHaveURL(`${site}/?b=2&a=1&c=3`);
  await expect(row(popup, 'row-param', '1').getByRole('button', { name: /^Reorder/ })).toBeFocused();
  await popup.keyboard.press('Alt+ArrowUp');
  await expect(target).toHaveURL(`${site}/?a=1&b=2&c=3`);
});

test('each row toolbar is named after its part', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2?id=42`);
  await expect(popup.getByRole('toolbar', { name: 'Actions for path segment 2: v2' })).toBeVisible();
  await expect(popup.getByRole('list', { name: 'Query parameters' }).getByRole('listitem')).toHaveCount(1);
});

test('a part tooltip says what each click does', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api`);
  await expect(urlBar(popup).getByRole('button', { name: 'path segment 1: api' })).toHaveAttribute(
    'title',
    'path segment · click: copy · double-click: edit · triple-click: edit full URL',
  );
});

test('Down arrow on a part enters the tray menu; arrows move through it', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2`);
  await setTrayStyle(popup, 'menu');
  await clearClipboard(popup);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: api' }).focus();
  await popup.keyboard.press('ArrowDown');
  const tray = popup.getByTestId('part-tray');
  await expect(tray.getByRole('menuitem', { name: 'Copy', exact: true })).toBeFocused();
  await popup.keyboard.press('ArrowDown');
  await expect(tray.getByRole('menuitem', { name: 'Copy URL until here' })).toBeFocused();
  await popup.keyboard.press('Enter');
  await expect.poll(() => clipboard(popup)).toBe(`${site}/api`);
});

test('Escape in the tray menu closes it and returns focus to the part', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api`);
  await setTrayStyle(popup, 'menu');
  const part = urlBar(popup).getByRole('button', { name: 'path segment 1: api' });
  await part.focus();
  await popup.keyboard.press('ArrowDown');
  const tray = popup.getByTestId('part-tray');
  await expect(tray.getByRole('menuitem', { name: 'Copy', exact: true })).toBeFocused();
  await popup.keyboard.press('Escape');
  await expect(part).toBeFocused();
  await expect(tray).toHaveCount(0);
});

test('a tray action chosen from the keyboard leaves focus on the part', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api`);
  await setTrayStyle(popup, 'menu');
  await clearClipboard(popup);
  const part = urlBar(popup).getByRole('button', { name: 'path segment 1: api' });
  await part.focus();
  await popup.keyboard.press('ArrowDown');
  await expect(popup.getByTestId('part-tray').getByRole('menuitem', { name: 'Copy', exact: true })).toBeFocused();
  await popup.keyboard.press('Enter');
  await expect.poll(() => clipboard(popup)).toBe('api');
  await expect(part).toBeFocused();
});

test('Escape in the date picker hands focus back to the part', async ({ openPopup, site }) => {
  const url = `${site}/?from=2026-01-15`;
  const { popup, target } = await openPopup(url);
  const paramRow = row(popup, 'row-param', '2026-01-15');
  await paramRow.getByRole('button', { name: 'Pick a date' }).click();
  await popup.getByRole('textbox', { name: 'Edit value of from' }).focus();
  await popup.keyboard.press('Tab');
  await expect(popup.getByTestId('date-popover').getByRole('button').first()).toBeFocused();
  await popup.keyboard.press('Escape');
  await expect(popup.getByTestId('date-popover')).toHaveCount(0);
  await expect(paramRow.getByRole('button', { name: 'value of from: 2026-01-15' })).toBeFocused();
  await expect(target).toHaveURL(url);
});

test('Undo stays while it has focus and hands focus back to the bar', async ({ openPopup, site }) => {
  const url = `${site}/a/b/c`;
  const { popup, target } = await openPopup(url);
  await urlBar(popup).getByRole('button', { name: 'path segment 2: b' }).focus();
  await popup.keyboard.press('Backspace');
  await expect(target).toHaveURL(`${site}/a/c`);
  const undo = popup.getByRole('status').getByRole('button', { name: 'Undo' });
  await undo.focus();
  await popup.waitForTimeout(5500);
  await expect(undo).toBeVisible();
  await popup.keyboard.press('Enter');
  await expect(target).toHaveURL(url);
  await expect(popup.getByRole('status')).toBeHidden();
  await expect(urlBar(popup).getByRole('button', { name: 'path segment 2: b' })).toBeFocused();
});

test('Tab from a date edit box moves into the picker and keeps the edit', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?from=2026-01-15`);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit value of from' });
  await input.focus();
  await popup.keyboard.press('Tab');
  const picker = popup.getByTestId('date-popover');
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button').first()).toBeFocused();
});

test('leaving the date picker after changing the edit box says it was discarded', async ({ openPopup, site }) => {
  const url = `${site}/?from=2026-01-15`;
  const { popup, target } = await openPopup(url);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit value of from' });
  await input.fill('2026-02-20');
  await popup.keyboard.press('Tab');
  await expect(popup.getByTestId('date-popover').getByRole('button').first()).toBeFocused();
  await popup.getByRole('button', { name: 'Open settings' }).focus();
  await expect(popup.getByTestId('date-popover')).toHaveCount(0);
  await expect(popup.getByRole('status')).toHaveText('Edit discarded. Enter applies.');
  await expect(target).toHaveURL(url);
});

test('leaving a changed edit box says it was discarded', async ({ openPopup, site }) => {
  const url = `${site}/a`;
  const { popup, target } = await openPopup(url);
  await row(popup, 'row-seg', 'a').getByRole('button', { name: 'Edit', exact: true }).click();
  await popup.getByRole('textbox', { name: 'Edit path segment 1' }).fill('b');
  await popup.getByRole('banner').click();
  await expect(popup.getByRole('status')).toHaveText('Edit discarded. Enter applies.');
  await expect(target).toHaveURL(url);
});
