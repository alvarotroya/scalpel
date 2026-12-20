import type { Page } from '@playwright/test';
import { expect, row, setTrayStyle, test, urlBar } from './fixtures';

async function editRow(popup: Page, kind: string, text: string, next: string) {
  await row(popup, kind, text).getByRole('button', { name: 'Edit', exact: true }).click();
  const input = popup.getByRole('textbox', { name: /^Edit / });
  await expect(input).toBeFocused();
  await input.fill(next);
  await input.press('Enter');
}

test.describe('edit navigates the tab', () => {
  test('host', async ({ openPopup, site, serverPort }) => {
    const { popup, target } = await openPopup(`${site}/a?x=1`);
    await editRow(popup, 'row-host', 'localhost', `127.0.0.1:${serverPort}`);
    await expect(target).toHaveURL(`http://127.0.0.1:${serverPort}/a?x=1`);
  });

  test('path segment', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/api/v2/users`);
    await editRow(popup, 'row-seg', 'v2', 'v3');
    await expect(target).toHaveURL(`${site}/api/v3/users`);
    await expect(urlBar(popup)).toHaveText(`${site}/api/v3/users`);
  });

  test('path segment with a space is percent-encoded', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/b`);
    await editRow(popup, 'row-seg', 'b', 'c d');
    await expect(target).toHaveURL(`${site}/a/c%20d`);
  });

  test('parameter value', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?id=42&sort=asc`);
    await editRow(popup, 'row-param', '42', '43');
    await expect(target).toHaveURL(`${site}/?id=43&sort=asc`);
  });

  test('parameter name', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?id=42`);
    await urlBar(popup).getByRole('button', { name: 'name of parameter 1: id' }).dblclick();
    const input = popup.getByRole('textbox', { name: 'Edit name of parameter 1' });
    await input.fill('user');
    await input.press('Enter');
    await expect(target).toHaveURL(`${site}/?user=42`);
  });

  test('fragment', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/page#top`);
    await urlBar(popup).getByRole('button', { name: 'fragment: top' }).dblclick();
    const input = popup.getByRole('textbox', { name: 'Edit fragment' });
    await expect(input).toHaveValue('#top');
    await input.fill('#bottom');
    await input.press('Enter');
    await expect(target).toHaveURL(`${site}/page#bottom`);
  });

  test('Enter on an unchanged fragment leaves the tab alone', async ({ openPopup, site }) => {
    const url = `${site}/page#100%25`;
    const { popup, target } = await openPopup(url);
    await urlBar(popup)
      .getByRole('button', { name: /^fragment: / })
      .dblclick();
    const input = popup.getByRole('textbox', { name: 'Edit fragment' });
    await expect(input).toHaveValue('#100%');
    await input.press('Enter');
    await expect(input).toHaveCount(0);
    await expect(target).toHaveURL(url);
  });

  test('fragment route segment and parameter', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/app#/users/42?tab=profile`);
    await editRow(popup, 'row-hashseg', '42', '7');
    await expect(target).toHaveURL(`${site}/app#/users/7?tab=profile`);
    await editRow(popup, 'row-hashparam', 'profile', 'posts');
    await expect(target).toHaveURL(`${site}/app#/users/7?tab=posts`);
  });

  test('Escape cancels the edit and leaves the tab alone', async ({ openPopup, site }) => {
    const url = `${site}/api/v2`;
    const { popup, target } = await openPopup(url);
    await row(popup, 'row-seg', 'v2').getByRole('button', { name: 'Edit', exact: true }).click();
    const input = popup.getByRole('textbox', { name: 'Edit path segment 2' });
    await input.fill('nope');
    await input.press('Escape');
    await expect(input).toHaveCount(0);
    await expect(urlBar(popup)).toHaveText(url);
    await expect(target).toHaveURL(url);
  });

  test('an invalid host shows an error and keeps the input open', async ({ openPopup, site }) => {
    const url = `${site}/a`;
    const { popup, target } = await openPopup(url);
    await row(popup, 'row-host', 'localhost').getByRole('button', { name: 'Edit', exact: true }).click();
    const input = popup.getByRole('textbox', { name: 'Edit host' });
    await input.fill('bad host');
    await input.press('Enter');
    await expect(popup.getByRole('alert')).toBeVisible();
    await expect(input).toBeVisible();
    await expect(target).toHaveURL(url);
  });
});

test.describe('delete navigates the tab', () => {
  test('path segment', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/api/v2/users`);
    await row(popup, 'row-seg', 'v2').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/api/users`);
    await expect(urlBar(popup)).toHaveText(`${site}/api/users`);
  });

  test('parameter', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?id=42&sort=asc`);
    await row(popup, 'row-param', '42').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/?sort=asc`);
  });

  test('Undo after a delete takes the tab back', async ({ openPopup, site }) => {
    const url = `${site}/?id=42&sort=asc`;
    const { popup, target } = await openPopup(url);
    await row(popup, 'row-param', '42').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/?sort=asc`);
    await expect(popup.getByRole('status')).toContainText('Deleted id');
    await popup.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(target).toHaveURL(url);
    await expect(urlBar(popup)).toHaveText(url);
  });

  test('Undo clicked with the mouse leaves focus and the tray alone', async ({ openPopup, site }) => {
    const url = `${site}/?id=42&sort=asc`;
    const { popup, target } = await openPopup(url);
    await setTrayStyle(popup, 'menu');
    await row(popup, 'row-param', '42').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/?sort=asc`);
    await popup.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(target).toHaveURL(url);
    await expect(urlBar(popup).getByRole('button', { name: /^host: / })).not.toBeFocused();
    await expect(popup.getByTestId('part-tray')).toHaveCount(0);
  });

  test('Undo does nothing once a later edit has moved the tab on', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?id=42&sort=asc`);
    await row(popup, 'row-param', '42').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/?sort=asc`);
    const undo = popup.getByRole('status').getByRole('button', { name: 'Undo' });
    await expect(undo).toBeVisible();
    await editRow(popup, 'row-param', 'asc', 'desc');
    await expect(target).toHaveURL(`${site}/?sort=desc`);
    await undo.click();
    await expect(popup.getByRole('status')).toBeHidden();
    await expect(target).toHaveURL(`${site}/?sort=desc`);
    await expect(urlBar(popup)).toHaveText(`${site}/?sort=desc`);
  });

  test('Undo after Trim URL after here takes the tab back', async ({ openPopup, site }) => {
    const url = `${site}/a/b/c?x=1`;
    const { popup, target } = await openPopup(url);
    await row(popup, 'row-seg', 'b').getByRole('button', { name: 'Trim URL after here' }).click();
    await expect(target).toHaveURL(`${site}/a/b`);
    await popup.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(target).toHaveURL(url);
  });

  test('fragment route segment and parameter', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/app#/users/42?tab=profile`);
    await row(popup, 'row-hashparam', 'profile').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/app#/users/42`);
    await row(popup, 'row-hashseg', '42').getByRole('button', { name: 'Delete' }).click();
    await expect(target).toHaveURL(`${site}/app#/users`);
  });

  test('fragment, by editing it to empty', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/page#top`);
    await urlBar(popup).getByRole('button', { name: 'fragment: top' }).dblclick();
    const input = popup.getByRole('textbox', { name: 'Edit fragment' });
    await input.fill('');
    await input.press('Enter');
    await expect(target).toHaveURL(`${site}/page`);
  });

  test('Backspace on a focused part deletes it', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/b/c`);
    await urlBar(popup).getByRole('button', { name: 'path segment 2: b' }).focus();
    await popup.keyboard.press('Backspace');
    await expect(target).toHaveURL(`${site}/a/c`);
  });

  test('Backspace on the last part keeps focus in the bar', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/b`);
    await urlBar(popup).getByRole('button', { name: 'path segment 2: b' }).focus();
    await popup.keyboard.press('Backspace');
    await expect(target).toHaveURL(`${site}/a`);
    await expect(urlBar(popup).getByRole('button', { name: 'path segment 1: a' })).toBeFocused();
  });

  test('Trim URL after here drops everything after the part', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/api/v2/users?id=42#top`);
    await row(popup, 'row-seg', 'v2').getByRole('button', { name: 'Trim URL after here' }).click();
    await expect(target).toHaveURL(`${site}/api/v2`);
  });
});

test('arrow keys move between parts and Enter edits the focused one', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/a/b`);
  const bar = urlBar(popup);
  await bar.getByRole('button', { name: 'path segment 1: a' }).focus();
  await popup.keyboard.press('ArrowRight');
  await expect(bar.getByRole('button', { name: 'path segment 2: b' })).toBeFocused();
  await popup.keyboard.press('Enter');
  const input = popup.getByRole('textbox', { name: 'Edit path segment 2' });
  await input.fill('c');
  await input.press('Enter');
  await expect(target).toHaveURL(`${site}/a/c`);
});

test.describe('keys on a row button act on that button, not on the selected part', () => {
  test('Delete on a Copy button deletes nothing', async ({ openPopup, site }) => {
    const url = `${site}/a/b?x=1`;
    const { popup, target } = await openPopup(url);
    await urlBar(popup).getByRole('button', { name: 'path segment 1: a' }).focus();
    await row(popup, 'row-param', '1').getByRole('button', { name: 'Copy', exact: true }).focus();
    await popup.keyboard.press('Delete');
    await popup.keyboard.press('Backspace');
    await expect(urlBar(popup)).toHaveText(url);
    await expect(target).toHaveURL(url);
  });

  test('Enter on Add parameter adds a parameter', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a?x=1`);
    await urlBar(popup).getByRole('button', { name: 'path segment 1: a' }).focus();
    await popup.getByRole('button', { name: 'Add parameter' }).focus();
    await popup.keyboard.press('Enter');
    const input = popup.getByRole('textbox', { name: 'Edit name of parameter 2' });
    await expect(input).toBeFocused();
    await input.fill('y');
    await input.press('Enter');
    await expect(target).toHaveURL(`${site}/a?x=1&y=`);
  });
});
