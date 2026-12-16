import { expect, test, urlBar } from './fixtures';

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
  await expect(popup.getByRole('status')).toHaveText('Not a valid URL.');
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

test('a navigation the browser refuses puts the real URL back', async ({ openPopup, site }) => {
  const url = `${site}/a?x=1`;
  const { popup, target } = await openPopup(url);
  await popup.getByRole('button', { name: 'Edit full URL' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit full URL' });
  await input.fill('javascript:void(0)');
  await input.press('Enter');
  await expect(popup.getByRole('status').filter({ hasText: "Can't" })).toBeVisible();
  await expect(urlBar(popup)).toHaveText(url);
  await expect(target).toHaveURL(url);
});
