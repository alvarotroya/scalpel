import type { Page } from '@playwright/test';
import { expect, row, test } from './fixtures';

/** Tomorrow's local date in the popup, as YYYY-MM-DD. */
const localTomorrow = (popup: Page) =>
  popup.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

test('a date value gets a calendar button that opens the picker', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?from=2026-01-15`);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  const picker = popup.getByTestId('date-popover');
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('textbox', { name: 'Date' })).toHaveValue('2026-01-15');
  await expect(picker).toContainText('Thu, 15 Jan 2026');
});

test('a value that is not a date has no calendar button', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?id=42`);
  await expect(row(popup, 'row-param', '42').getByRole('button', { name: /^Pick a date/ })).toHaveCount(0);
});

test('typing a date in the picker and pressing Enter navigates', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/?from=2026-01-15&x=1`);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  const field = popup.getByTestId('date-popover').getByRole('textbox', { name: 'Date' });
  await field.fill('2026-02-20');
  await field.press('Enter');
  await expect(target).toHaveURL(`${site}/?from=2026-02-20&x=1`);
});

test('clicking a day in the calendar navigates', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/?from=2026-01-15`);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  await popup.getByTestId('date-popover').getByRole('button', { name: 'January 20', exact: true }).click();
  await expect(target).toHaveURL(`${site}/?from=2026-01-20`);
});

test('a quick range sets the date relative to today', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/?from=2026-01-15`);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  const tomorrow = await localTomorrow(popup);
  await popup.getByTestId('date-popover').getByRole('button', { name: 'Tomorrow' }).click();
  await expect(target).toHaveURL(`${site}/?from=${tomorrow}`);
});

test('a datetime keeps its timezone suffix when the time changes', async ({ openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/?at=2026-01-15T10:30:00Z`);
  await row(popup, 'row-param', '2026-01-15T10:30:00Z').getByRole('button', { name: 'Pick a date & time' }).click();
  const picker = popup.getByTestId('date-popover');
  const time = picker.getByRole('textbox', { name: /^Time/ });
  await expect(time).toHaveValue('10:30:00');
  await time.fill('18:05:00');
  await time.press('Enter');
  await expect(target).toHaveURL(`${site}/?at=2026-01-15T18:05:00Z`);
});

test('Escape closes the picker without navigating', async ({ openPopup, site }) => {
  const url = `${site}/?from=2026-01-15`;
  const { popup, target } = await openPopup(url);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  await popup.getByRole('textbox', { name: 'Edit value of from' }).press('Escape');
  await expect(popup.getByTestId('date-popover')).toHaveCount(0);
  await expect(target).toHaveURL(url);
});

test('Escape in a picker field closes the picker without navigating', async ({ openPopup, site }) => {
  const url = `${site}/?from=2026-01-15`;
  const { popup, target } = await openPopup(url);
  await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
  const field = popup.getByTestId('date-popover').getByRole('textbox', { name: 'Date' });
  await field.click();
  await field.press('Escape');
  await expect(popup.getByTestId('date-popover')).toHaveCount(0);
  await expect(popup.getByRole('textbox', { name: /^Edit / })).toHaveCount(0);
  await expect(target).toHaveURL(url);
});

test.describe('mouse focus in the picker', () => {
  /** Clicks the centre of a locator with the real mouse, as a user would. */
  async function mouseClick(popup: Page, locator: ReturnType<Page['locator']>) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('no box');
    await popup.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }

  test('clicking the Time field focuses it and typing there navigates', async ({ openPopup, site }) => {
    const { popup, target } = await openPopup(`${site}/?at=2026-01-15T10:30:00Z`);
    await row(popup, 'row-param', '2026-01-15T10:30:00Z').getByRole('button', { name: 'Pick a date & time' }).click();
    const time = popup.getByTestId('date-popover').getByRole('textbox', { name: /^Time/ });
    await mouseClick(popup, time);
    // toBeFocused reads document.activeElement.
    await expect(time).toBeFocused();
    await popup.keyboard.press('ControlOrMeta+a');
    await popup.keyboard.type('18:05:00');
    await popup.keyboard.press('Enter');
    await expect(target).toHaveURL(`${site}/?at=2026-01-15T18:05:00Z`);
  });

  test('clicking the Date field focuses it', async ({ openPopup, site }) => {
    const { popup } = await openPopup(`${site}/?from=2026-01-15`);
    await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
    const date = popup.getByTestId('date-popover').getByRole('textbox', { name: 'Date' });
    await mouseClick(popup, date);
    await expect(date).toBeFocused();
  });

  test('clicking elsewhere in the picker keeps the edit open', async ({ openPopup, site }) => {
    const { popup } = await openPopup(`${site}/?from=2026-01-15`);
    await row(popup, 'row-param', '2026-01-15').getByRole('button', { name: 'Pick a date' }).click();
    const picker = popup.getByTestId('date-popover');
    await mouseClick(popup, picker.getByText('Thu, 15 Jan 2026'));
    await expect(picker).toBeVisible();
    await expect(popup.getByRole('textbox', { name: 'Edit value of from' })).toBeFocused();
  });
});
