import { expect, test } from './fixtures';

test('options controls expose the default and keep save status visible while scrolling', async ({ openOptions }) => {
  const options = await openOptions();
  const tray = options.getByRole('radio', { name: /Off — no popover/ });
  await expect(tray).toBeChecked();
  await expect(options.getByRole('button', { name: /Change it in your browser/ })).toBeVisible();
  const spacer = options.getByText('Spacer height and reveal delay');
  await expect(options.getByLabel('Spacer height')).toBeHidden();
  await spacer.click();
  await expect(options.getByLabel('Spacer height')).toBeVisible();
  await options.getByRole('radio', { name: /^Menu/ }).check();
  const status = options.getByTestId('save-status');
  await expect(status).toHaveText('Saved.');
  await expect(status.locator('..')).toHaveCSS('position', 'sticky');
  await expect(status).toBeInViewport();
});
