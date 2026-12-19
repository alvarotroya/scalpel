import { expect, test } from './fixtures';

// The core flows, run in every browser through the driver interface.

test('splits the URL into its parts', async ({ driver, site }) => {
  await driver.openPopup(`${site}/api/v2?id=42#top`);
  await expect
    .poll(() => driver.parts())
    .toEqual(
      expect.arrayContaining([
        'host: localhost',
        'path segment 1: api',
        'path segment 2: v2',
        'name of parameter 1: id',
        'value of id: 42',
        'fragment: top',
      ]),
    );
});

test('editing a parameter value navigates the tab', async ({ driver, site }) => {
  await driver.openPopup(`${site}/?id=42&sort=asc`);
  await driver.clickRowButton('row-param', '42', 'Edit');
  await driver.submitEdit('43');
  await expect.poll(() => driver.targetUrl()).toBe(`${site}/?id=43&sort=asc`);
});

test('editing a hash-route segment navigates the tab', async ({ driver, site }) => {
  await driver.openPopup(`${site}/app#/users/42?tab=profile`);
  await driver.clickRowButton('row-hashseg', '42', 'Edit');
  await driver.submitEdit('7');
  await expect.poll(() => driver.targetUrl()).toBe(`${site}/app#/users/7?tab=profile`);
});

test('deleting a path segment navigates the tab', async ({ driver, site }) => {
  await driver.openPopup(`${site}/a/b/c`);
  await driver.clickRowButton('row-seg', 'b', 'Delete');
  await expect.poll(() => driver.targetUrl()).toBe(`${site}/a/c`);
});

test('a data: page is read-only', async ({ driver }) => {
  await driver.openPopup('data:text/html,<title>x</title>hi');
  await expect.poll(() => driver.notice()).toContain("Extensions can't change data: pages.");
});

test('a theme picked in the options reaches the popup', async ({ driver, site }) => {
  await driver.openPopup(`${site}/a`);
  await driver.chooseTheme('paper');
  await expect.poll(() => driver.popupTheme()).toBe('paper');
});

test('Copy URL reports a successful copy', async ({ driver, site }) => {
  await driver.openPopup(`${site}/a?b=1`);
  await driver.clickButton('Copy URL');
  await expect.poll(() => driver.toast()).toBe('Copied URL');
});
