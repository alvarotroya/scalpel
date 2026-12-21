import type { Page } from '@playwright/test';
import { expect, test, urlBar } from './fixtures';

const themeOf = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const bodyOutline = (page: Page) => page.evaluate(() => getComputedStyle(document.body).outlineColor);

test('a theme choice is saved and applied to the popup', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  // The radio itself ignores the pointer; the click lands on its card, as a user's would.
  await options.getByTestId('theme-paper').check({ force: true });
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await expect.poll(() => themeOf(options)).toBe('paper');

  await options.reload();
  await expect(options.getByTestId('theme-paper')).toBeChecked();

  const { popup } = await openPopup(`${site}/a`);
  await expect.poll(() => themeOf(popup)).toBe('paper');
});

test('a theme change reaches a popup that is already open', async ({ openOptions, openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a`);
  await expect.poll(() => themeOf(popup)).toBe('system');
  const options = await openOptions();
  await options.getByTestId('theme-dracula').check({ force: true });
  await expect.poll(() => themeOf(popup)).toBe('dracula');
});

test('arrowing through themes keeps focus after each storage write', async ({ openOptions }) => {
  const options = await openOptions();
  const graphite = options.getByTestId('theme-graphite');
  await graphite.check({ force: true });
  await graphite.focus();

  for (const id of ['midnight', 'catppuccin']) {
    const change = await options.evaluateHandle((theme) => {
      const observed = new Promise<void>((resolve) => {
        const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
          const value = changes.settings?.newValue as { theme?: string } | undefined;
          if (value?.theme !== theme) return;
          chrome.storage.onChanged.removeListener(listener);
          queueMicrotask(resolve);
        };
        chrome.storage.onChanged.addListener(listener);
      });
      return { observed };
    }, id);
    await options.keyboard.press('ArrowRight');
    await change.evaluate(({ observed }) => observed);
    await change.dispose();

    const selected = options.getByTestId(`theme-${id}`);
    await expect(selected).toBeChecked();
    await expect(selected).toBeFocused();
  }
});

test('a theme change in another Options page updates the checked radio without moving focus', async ({
  openOptions,
}) => {
  const options = await openOptions();
  const graphite = options.getByTestId('theme-graphite');
  await graphite.focus();

  const other = await openOptions();
  await other.getByTestId('theme-paper').check({ force: true });

  await expect(options.getByTestId('theme-paper')).toBeChecked();
  await expect(graphite).toBeFocused();
});

test('the Icons tray style shows a toolbar instead of a menu', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByRole('radio', { name: /^Icons/ }).check();
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');

  const { popup } = await openPopup(`${site}/a/b`);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: a' }).hover();
  const tray = popup.getByTestId('part-tray');
  await expect(tray).toHaveAttribute('role', 'toolbar');
  await expect(tray.getByRole('button', { name: 'Delete' })).toBeVisible();
});

test('by default hovering a part shows no tray', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a/b`);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: a' }).hover();
  await popup.waitForTimeout(300);
  await expect(popup.getByTestId('part-tray')).toHaveCount(0);
});

test('the Menu tray style shows a labelled menu', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByRole('radio', { name: /^Menu/ }).check();
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');

  const { popup } = await openPopup(`${site}/a/b`);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: a' }).hover();
  const tray = popup.getByTestId('part-tray');
  await expect(tray).toHaveAttribute('role', 'menu');
  await expect(tray.getByRole('menuitem', { name: 'Edit' })).toHaveText('Edit');
});

test('switching the tray back to Off hides it', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByRole('radio', { name: /^Menu/ }).check();
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await options.getByRole('radio', { name: /^Off/ }).check();
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');

  const { popup } = await openPopup(`${site}/a/b`);
  await urlBar(popup).getByRole('button', { name: 'path segment 1: a' }).hover();
  await popup.waitForTimeout(300);
  await expect(popup.getByTestId('part-tray')).toHaveCount(0);
});

test('click mapping: a single click can edit the part', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByLabel('Single click').selectOption('edit');
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await options.reload();
  await expect(options.getByLabel('Single click')).toHaveValue('edit');

  const { popup, target } = await openPopup(`${site}/a/b`);
  await urlBar(popup).getByRole('button', { name: 'path segment 2: b' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit path segment 2' });
  await input.fill('c');
  await input.press('Enter');
  await expect(target).toHaveURL(`${site}/a/c`);
});

test('click mapping: a double click can do nothing', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByLabel('Double click').selectOption('none');
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');

  const { popup } = await openPopup(`${site}/a/b`);
  await urlBar(popup).getByRole('button', { name: 'path segment 2: b' }).dblclick();
  await popup.waitForTimeout(400);
  await expect(popup.getByRole('textbox')).toHaveCount(0);
});

test('the spacer height is saved and sets the gap between rows', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  await options.getByText('Spacer height and reveal delay').click();
  const height = options.getByLabel('Spacer height');
  await height.fill('20');
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await expect(options.getByText('20 px')).toBeVisible();
  await options.reload();
  await options.getByText('Spacer height and reveal delay').click();
  await expect(height).toHaveValue('20');

  const { popup } = await openPopup(`${site}/a/b`);
  await expect(popup.getByTestId('insert-gap')).toHaveCSS('height', '20px');
});

test('the reveal delay is saved', async ({ openOptions }) => {
  const options = await openOptions();
  await options.getByText('Spacer height and reveal delay').click();
  const delay = options.getByLabel('Reveal delay');
  await delay.fill('600');
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await options.reload();
  await options.getByText('Spacer height and reveal delay').click();
  await expect(delay).toHaveValue('600');
  await expect(options.getByText('600 ms')).toBeVisible();
});

test('custom CSS is saved and applied to the popup', async ({ openOptions, openPopup, site }) => {
  const options = await openOptions();
  const css = options.getByRole('textbox', { name: 'Custom CSS' });
  await css.fill('body { outline: 3px solid rgb(255, 0, 0); }');
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await options.reload();
  await expect(css).toHaveValue('body { outline: 3px solid rgb(255, 0, 0); }');

  const { popup } = await openPopup(`${site}/a`);
  await expect.poll(() => bodyOutline(popup)).toBe('rgb(255, 0, 0)');

  await options.getByRole('button', { name: 'Clear' }).click();
  await expect(css).toHaveValue('');
  await expect.poll(() => bodyOutline(popup)).not.toBe('rgb(255, 0, 0)');
});

test('typing past the custom CSS byte limit is refused and keeps the existing text', async ({ openOptions }) => {
  const options = await openOptions();
  const css = options.getByRole('textbox', { name: 'Custom CSS' });
  // U+2192 takes three bytes in UTF-8: 1,999 of them plus `a{}` make exactly 6,000 bytes.
  const full = `${'→'.repeat(1999)}a{}`;
  await css.fill(full);
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await css.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(10, 10));
  await options.keyboard.type('x');
  await expect(css).toHaveValue(full);
  await expect(options.getByTestId('save-status')).toHaveText('Custom CSS is limited to 6,000 bytes.');
  await css.fill('→'.repeat(2001));
  await expect(css).toHaveValue(full);
  await options.reload();
  await expect(css).toHaveValue(full);
});

test('custom CSS does not style the options page, so a broken rule can still be cleared', async ({ openOptions }) => {
  const options = await openOptions();
  const css = options.getByRole('textbox', { name: 'Custom CSS' });
  await css.fill('* { display: none !important; }');
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  await options.reload();
  await expect(css).toBeVisible();
  await options.getByRole('button', { name: 'Clear' }).click();
  await expect(css).toHaveValue('');
});

test('the settings button in the popup opens the options page', async ({ context, openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a`);
  const opened = context.waitForEvent('page', (p) => p.url().endsWith('/options.html'));
  await popup.getByRole('button', { name: 'Open settings' }).click();
  await opened;
});

test('a settings change keeps an edit in progress', async ({ openOptions, openPopup, site }) => {
  const { popup, target } = await openPopup(`${site}/a?x=1`);
  await popup.getByRole('button', { name: 'Add parameter' }).click();
  const input = popup.getByRole('textbox', { name: 'Edit name of parameter 2' });
  await expect(input).toBeVisible();
  const options = await openOptions();
  await options.getByTestId('theme-paper').check({ force: true });
  await expect.poll(() => themeOf(popup)).toBe('paper');
  await expect(input).toBeVisible();
  await input.fill('y');
  await input.press('Enter');
  await expect(target).toHaveURL(`${site}/a?x=1&y=`);
});

test('Reset popup size clears a saved size', async ({ openOptions }) => {
  const options = await openOptions();
  await options.evaluate(async () => {
    const { settings } = await chrome.storage.sync.get('settings');
    await chrome.storage.sync.set({
      settings: { ...(settings as object | undefined), popupSize: { width: 600, height: 400 } },
    });
  });
  await options.getByRole('button', { name: 'Reset popup size' }).click();
  await expect(options.getByTestId('save-status')).toHaveText('Saved.');
  const size = await options.evaluate(
    async () => ((await chrome.storage.sync.get('settings')).settings as { popupSize: unknown }).popupSize,
  );
  expect(size).toBeNull();
});
