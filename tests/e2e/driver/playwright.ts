import type { BrowserContext } from '@playwright/test';
import { launchExtensionContext, type Opened, openOptionsIn, openPopupIn, row, urlBar } from '../fixtures';
import { type RowKind, recordClipboard, type ScalpelDriver } from './driver';

export class PlaywrightDriver implements ScalpelDriver {
  private opened: Opened | undefined;

  private constructor(private readonly context: BrowserContext) {}

  static async launch(): Promise<PlaywrightDriver> {
    return new PlaywrightDriver(await launchExtensionContext());
  }

  private get popup() {
    if (!this.opened) throw new Error('openPopup() first');
    return this.opened.popup;
  }

  async openPopup(url: string) {
    this.opened = await openPopupIn(this.context, url);
    await this.opened.popup.evaluate(recordClipboard);
  }

  async parts() {
    const names = await urlBar(this.popup)
      .getByRole('button')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label') ?? ''));
    return names.filter(Boolean);
  }

  async notice() {
    return (await this.popup.getByRole('note').textContent()) ?? '';
  }

  async clickRowButton(kind: RowKind, text: string, button: string) {
    await row(this.popup, kind, text).getByRole('button', { name: button, exact: true }).click();
  }

  async clickButton(name: string) {
    await this.popup.getByRole('button', { name, exact: true }).click();
  }

  async toast() {
    const toast = this.popup.locator('#toast:not(.hidden)');
    return (await toast.count()) ? ((await toast.textContent()) ?? '') : '';
  }

  async submitEdit(text: string) {
    const input = this.popup.getByRole('textbox', { name: /^Edit / });
    await input.fill(text);
    await input.press('Enter');
  }

  async submitPickerDate(text: string) {
    const field = this.popup.getByTestId('date-popover').getByRole('textbox', { name: 'Date' });
    await field.fill(text);
    await field.press('Enter');
  }

  async copied() {
    return this.popup.evaluate(() => (window as Window & { scalpelCopied?: string }).scalpelCopied ?? '');
  }

  async targetUrl() {
    if (!this.opened) throw new Error('openPopup() first');
    return this.opened.target.url();
  }

  async popupTheme() {
    return this.popup.evaluate(() => document.documentElement.dataset.theme);
  }

  async chooseTheme(id: string) {
    const options = await openOptionsIn(this.context);
    // The radio itself ignores the pointer; the click lands on its card, as a user's would.
    await options.getByTestId(`theme-${id}`).check({ force: true });
    await options.getByText('Saved.').waitFor();
  }

  async screenshot() {
    return this.popup.screenshot();
  }

  async close() {
    await this.context.close();
  }
}
