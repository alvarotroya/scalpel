import type { Page } from '@playwright/test';
import { expect, row, rows, test } from './fixtures';

async function typeOver(popup: Page, label: string | RegExp, text: string) {
  const input = popup.getByRole('textbox', { name: label });
  await expect(input).toBeFocused();
  await input.fill(text);
  await input.press('Enter');
}

test.describe('insert', () => {
  test('Add segment appends a path segment', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/api?x=1`);
    await popup.getByRole('button', { name: 'Add segment' }).click();
    await typeOver(popup, 'Edit path segment 2', 'v2');
    await expect(target).toHaveURL(`${site}/api/v2?x=1`);
  });

  test('Add parameter appends a query parameter', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/api?x=1`);
    await popup.getByRole('button', { name: 'Add parameter' }).click();
    await typeOver(popup, 'Edit name of parameter 2', 'y');
    await expect(target).toHaveURL(`${site}/api?x=1&y=`);
  });

  test('an Add left as its placeholder changes nothing', async ({ openPopup, site }) => {
    const url = `${site}/api?x=1`;
    const { popup, target } = await openPopup(url);
    await popup.getByRole('button', { name: 'Add segment' }).click();
    await popup.getByRole('textbox', { name: 'Edit path segment 2' }).press('Enter');
    await expect(rows(popup, 'row-seg')).toHaveCount(1);
    await expect(target).toHaveURL(url);
  });

  test('Insert here between two segments inserts at that place', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/c`);
    const gap = popup.getByRole('group', { name: 'Parameters' }).getByTestId('insert-gap').first();
    await gap.hover();
    await gap.getByRole('button', { name: 'Insert here' }).click();
    await typeOver(popup, 'Edit path segment 2', 'b');
    await expect(target).toHaveURL(`${site}/a/b/c`);
  });

  test('each Insert here gap is an item of its list', async ({ openPopup, site }) => {
    const { popup } = await openPopup(`${site}/?a=1&c=3`);
    const list = popup.getByRole('list', { name: 'Query parameters' });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(list.getByRole('listitem').nth(1).getByRole('button', { name: 'Insert here' })).toHaveCount(1);
  });

  test('Insert here between two parameters inserts at that place', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?a=1&c=3`);
    // The path is empty, so the only gap is the one between the two parameters.
    const gap = popup.getByTestId('insert-gap');
    await gap.hover();
    await gap.getByRole('button', { name: 'Insert here' }).click();
    await typeOver(popup, 'Edit name of parameter 2', 'b');
    await expect(target).toHaveURL(`${site}/?a=1&b=&c=3`);
  });
});

test.describe('insert from the keyboard', () => {
  // The pill is hidden until its gap is hovered; keyboard focus must show it, or the focus ring is invisible.
  test('Tab to Insert here shows the pill, and Enter inserts there', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/c`);
    const gap = popup.getByRole('group', { name: 'Parameters' }).getByTestId('insert-gap').first();
    const pill = gap.getByRole('button', { name: 'Insert here' });
    await expect(pill).toHaveCSS('opacity', '0');
    for (let i = 0; i < 50 && !(await pill.evaluate((b) => b === document.activeElement)); i++) {
      await popup.keyboard.press('Tab');
    }
    await expect(pill).toBeFocused();
    await expect(pill).toHaveCSS('opacity', '1');
    await popup.keyboard.press('Enter');
    await typeOver(popup, 'Edit path segment 2', 'b');
    await expect(target).toHaveURL(`${site}/a/b/c`);
  });
});

test.describe('insert by clicking the divider', () => {
  // Near the left end of the spacer: the line, not the pill in its middle.
  const onTheLine = { position: { x: 30, y: 4 } };

  test('between two segments', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/c`);
    const gap = popup.getByRole('group', { name: 'Parameters' }).getByTestId('insert-gap').first();
    await gap.click(onTheLine);
    await typeOver(popup, 'Edit path segment 2', 'b');
    await expect(target).toHaveURL(`${site}/a/b/c`);
  });

  test('between two parameters', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?a=1&c=3`);
    await popup.getByTestId('insert-gap').click(onTheLine);
    await typeOver(popup, 'Edit name of parameter 2', 'b');
    await expect(target).toHaveURL(`${site}/?a=1&b=&c=3`);
  });
});

test.describe('reorder by drag', () => {
  test('path segments', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/a/b/c`);
    await row(popup, 'row-seg', 'c').hover();
    await row(popup, 'row-seg', 'c')
      .getByRole('button', { name: /^Reorder/ })
      .dragTo(row(popup, 'row-seg', 'a'), { targetPosition: { x: 40, y: 2 } });
    await expect(target).toHaveURL(`${site}/c/a/b`);
  });

  test('query parameters', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?a=1&b=2&c=3`);
    await row(popup, 'row-param', '1').hover();
    const lastRow = row(popup, 'row-param', '3');
    const box = await lastRow.boundingBox();
    await row(popup, 'row-param', '1')
      .getByRole('button', { name: /^Reorder/ })
      .dragTo(lastRow, { targetPosition: { x: 40, y: (box?.height ?? 20) - 2 } });
    await expect(target).toHaveURL(`${site}/?b=2&c=3&a=1`);
  });
});

test('the rows of a long URL scroll in a popup at its maximum height', async ({ openPopup, site }) => {
  const query = Array.from({ length: 14 }, (_, i) => `p${i}=${i}`).join('&');
  const { popup } = await openPopup(`${site}/a/b/c?${query}`);
  // Chromium's largest popup.
  await popup.setViewportSize({ width: 800, height: 600 });
  const last = row(popup, 'row-param', '13');
  await expect(last).not.toBeInViewport();
  await popup.mouse.move(400, 300);
  await popup.mouse.wheel(0, 3000);
  await expect(last).toBeInViewport();
});

test('a fragment route gets insert gaps between its rows too', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/a/b?x=1&y=2#/users/42?tab=profile&sort=new`);
  // One gap in each of the four sections.
  await expect(popup.getByTestId('insert-gap')).toHaveCount(4);
  // A click on the divider line inserts, as on the path and query.
  await popup
    .getByTestId('insert-gap')
    .nth(2)
    .click({ position: { x: 30, y: 4 } });
  await typeOver(popup, 'Edit fragment path segment 2', 'team');
  await expect(target).toHaveURL(`${site}/a/b?x=1&y=2#/users/team/42?tab=profile&sort=new`);
  // The fragment path now has three segments, so the parameters' gap is the last one.
  await popup
    .getByTestId('insert-gap')
    .last()
    .click({ position: { x: 30, y: 4 } });
  await typeOver(popup, 'Edit name of fragment parameter 2', 'q');
  await expect(target).toHaveURL(`${site}/a/b?x=1&y=2#/users/team/42?tab=profile&q=&sort=new`);
});
