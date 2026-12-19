import { expect, setTrayStyle, test, urlBar } from './fixtures';

test('Edit full URL navigates to the typed URL', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/old?x=1`);
  await popup.getByRole('toolbar', { name: 'URL actions' }).getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await expect(input).toHaveValue(`${site}/old?x=1`);
  await input.fill(`${site}/new/path?y=2#z`);
  await input.press('Enter');
  await expect(target).toHaveURL(`${site}/new/path?y=2#z`);
  await expect(urlBar(popup)).toHaveText(`${site}/new/path?y=2#z`);
});

test('a triple click on a part opens the full-URL input', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/old`);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: old' }).click({ clickCount: 3 });
  await expect(popup.getByRole('textbox', { name: 'Edit full URL' })).toBeFocused();
});

test('an invalid full URL shows an error and keeps the tab', async ({ openPopup, site }) => {
  const url = `${site}/old`;
  const { popup, target } = await openPopup(url);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await input.fill('not a url');
  await input.press('Enter');
  await expect(popup.getByRole('alert')).toHaveText('Not a valid URL.');
  await expect(target).toHaveURL(url);
});

test('Escape leaves the full-URL input without navigating', async ({ openPopup, site }) => {
  const url = `${site}/old`;
  const { popup, target } = await openPopup(url);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await input.fill(`${site}/other`);
  await input.press('Escape');
  await expect(urlBar(popup)).toHaveText(url);
  await expect(target).toHaveURL(url);
});

test('a full URL the extension cannot open is refused and the input stays open', async ({ openPopup, site }) => {
  const url = `${site}/a?x=1`;
  const { popup, target } = await openPopup(url);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await input.fill('javascript:void(0)');
  await input.press('Enter');
  await expect(popup.getByRole('alert')).toHaveText("Extensions can't open javascript: pages.");
  await expect(input).toBeVisible();
  await expect(target).toHaveURL(url);
  await input.press('Escape');
  await expect(urlBar(popup)).toHaveText(url);
});

test('an error toast stays until the next keypress', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a`);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await input.fill('not a url');
  await input.press('Enter');
  const alert = popup.getByRole('alert');
  await popup.waitForTimeout(2500);
  await expect(alert).toBeVisible();
  await input.press('End');
  await expect(alert).toBeHidden();
});

test('after a redirect the bar shows where the tab landed', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/a`);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await input.fill(`${site}/redirect/landed?x=1`);
  await input.press('Enter');
  await expect(target).toHaveURL(`${site}/landed?x=1`);
  await expect(urlBar(popup)).toHaveText(`${site}/landed?x=1`);
});

test('a redirect that lands while an edit is open shows once the edit is cancelled', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/a`);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await target.goto(`${site}/redirect/landed?x=1`);
  await expect(target).toHaveURL(`${site}/landed?x=1`);
  await expect(input).toHaveValue(`${site}/a`);
  await input.press('Escape');
  await expect(urlBar(popup)).toHaveText(`${site}/landed?x=1`);
});

test('after a redirect the tray acts on the part the tab landed on', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/api/v2?x=1`);
  await setTrayStyle(popup, 'menu');
  await urlBar(popup).getByRole('button', { name: 'path segment 2: v2' }).hover();
  await expect(popup.getByTestId('part-tray')).toBeVisible();
  await target.goto(`${site}/redirect/api/v10?x=1`);
  await expect(urlBar(popup)).toHaveText(`${site}/api/v10?x=1`);
  await urlBar(popup).getByRole('button', { name: 'path segment 2: v10' }).hover();
  await popup.getByTestId('part-tray').getByRole('menuitem', { name: 'Trim URL after here' }).click();
  await expect(target).toHaveURL(`${site}/api/v10`);
});
