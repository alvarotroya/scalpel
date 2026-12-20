import { clearClipboard, clipboard, expect, row, rows, test } from './fixtures';

// From jwt.io's default example token (HS256, "John Doe").
const JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

test('Copy as JSON copies the path array and query map', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/a%20b?tag=x&tag=y&q=1#top`);
  await clearClipboard(popup);
  await popup.getByRole('toolbar', { name: 'URL actions' }).getByRole('button', { name: 'Copy as JSON' }).click();
  await expect
    .poll(async () => JSON.parse((await clipboard(popup)) || 'null'))
    .toEqual({
      path: ['api', 'a b'],
      query: { tag: ['x', 'y'], q: '1' },
    });
});

test('Remove tracking parameters deletes them all in one navigation', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/p?utm_source=news&id=7&fbclid=abc&utm_medium=email`);
  const strip = popup.getByRole('button', { name: 'Remove tracking parameters (3)' });
  await strip.click();
  await expect(target).toHaveURL(/\/p\?id=7$/);
  await expect(rows(popup, 'row-param')).toHaveCount(1);
  await expect(strip).toHaveCount(0);
});

test('no tracking parameters, no strip button', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/p?id=7`);
  await expect(popup.getByTestId('row-param')).toHaveCount(1);
  await expect(popup.getByTestId('strip-tracking')).toHaveCount(0);
});

test('a long query gets a filter that / focuses and that hides other keys', async ({ openPopup, site }) => {
  const query = Array.from({ length: 11 }, (_, i) => `key${i}=v${i}`).join('&');
  const { popup } = await openPopup(`${site}/?${query}&Sort=asc`);
  const filter = popup.getByRole('searchbox', { name: 'Filter parameters' });
  await expect(filter).toBeVisible();
  await popup.locator('body').press('/');
  await expect(filter).toBeFocused();
  await filter.pressSequentially('SOR');
  await expect(rows(popup, 'row-param').filter({ visible: true })).toHaveCount(1);
  await expect(row(popup, 'row-param', 'Sort')).toBeVisible();
  await filter.press('Escape');
  await expect(filter).toHaveValue('');
  await expect(rows(popup, 'row-param').filter({ visible: true })).toHaveCount(12);
});

test('a short query has no filter', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?a=1&b=2`);
  await expect(popup.getByTestId('row-param')).toHaveCount(2);
  await expect(popup.getByRole('searchbox', { name: 'Filter parameters' })).toHaveCount(0);
});

test('a JWT value opens into a claims table', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/cb?id_token=${JWT}&plain=hello`);
  await expect(row(popup, 'row-param', 'hello').getByRole('button', { name: 'Show decoded value' })).toHaveCount(0);
  const tokenRow = rows(popup, 'row-param').filter({ hasText: 'id_token' });
  const toggle = tokenRow.getByRole('button', { name: 'Show decoded value' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const table = tokenRow.getByRole('table', { name: 'JWT claims (HS256)' });
  await expect(table.getByRole('row', { name: /^name John Doe$/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /^iat 1516239022 \(2018-01-18T01:30:22Z\)$/ })).toBeVisible();
  await toggle.click();
  await expect(table).toBeHidden();
});

test('a base64 value shows its decoded text', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?state=${btoa('{"return":"/home"}')}`);
  const stateRow = rows(popup, 'row-param').filter({ hasText: 'state' });
  await stateRow.getByRole('button', { name: 'Show decoded value' }).click();
  await expect(stateRow.getByTestId('value-preview')).toHaveText('{\n  "return": "/home"\n}');
});

test('with Keep editing after Enter, the box stays open on the new value', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByRole('checkbox', { name: /Keep editing after Enter/ }).check();
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');

  const { popup, target } = await openPopup(`${site}/?from=2026-01-01&x=1`);
  await row(popup, 'row-param', '2026-01-01').getByRole('button', { name: 'Edit' }).click();
  const box = popup.getByRole('textbox', { name: 'Edit value of from' });
  await box.fill('2026-02-01');
  await box.press('Enter');
  await expect(target).toHaveURL(/\?from=2026-02-01&x=1$/);
  await expect(box).toBeFocused();
  await box.fill('2026-03-01');
  await box.press('Enter');
  await expect(target).toHaveURL(/\?from=2026-03-01&x=1$/);
  await box.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(row(popup, 'row-param', '2026-03-01')).toBeVisible();
});

test('settings export to JSON and import back, invalid values falling back', async ({ openOptions }) => {
  const options = await openOptions();
  await options.getByTestId('theme-paper').check({ force: true });
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await options.getByRole('button', { name: 'Export' }).click();
  const box = options.getByRole('textbox', { name: 'Settings JSON' });
  await expect.poll(async () => JSON.parse((await box.inputValue()) || '{}').theme).toBe('paper');
  expect(JSON.parse(await clipboard(options)).theme).toBe('paper');

  await box.fill('not json');
  await options.getByRole('button', { name: 'Import' }).click();
  await expect(options.getByTestId('transfer-status')).toHaveText('Not valid JSON.');

  await box.fill(JSON.stringify({ theme: 'dracula', iconStyle: 'sideways', keepEditing: true }));
  await options.getByRole('button', { name: 'Import' }).click();
  await expect(options.getByTestId('transfer-status')).toHaveText('Imported.');
  await expect(options.getByTestId('theme-dracula')).toBeChecked();
  await expect(options.getByRole('radio', { name: /^Off/ })).toBeChecked();
  await expect(options.getByRole('checkbox', { name: /Keep editing after Enter/ })).toBeChecked();
  const stored = await options.evaluate(async () => (await chrome.storage.sync.get('settings')).settings);
  expect(stored).toMatchObject({ theme: 'dracula', iconStyle: 'off', keepEditing: true });
});
