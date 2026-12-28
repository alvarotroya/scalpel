import path from 'node:path';
import { remote } from 'webdriverio';
import { type RowKind, recordClipboard, type ScalpelDriver } from './driver';

const extensionDir = path.resolve(import.meta.dirname, '../../../.output-e2e/firefox-mv3');
const addonId = 'scalpel@alvarotroya.github.io';
// Pinned through a pref, so the extension's pages have a known address.
const uuid = '5ca1be15-0000-4000-8000-00000000e2e0';
const origin = `moz-extension://${uuid}`;
const PART = '[aria-label="URL of this tab"] [role="button"]';

/**
 * Firefox through geckodriver (WebDriver classic). Playwright's Firefox cannot
 * load an extension, and Firefox keeps WebDriver out of extension pages unless
 * geckodriver runs with --allow-system-access.
 */
export class WebDriverDriver implements ScalpelDriver {
  private tabId = 0;
  private popupHandle = '';

  private constructor(private readonly b: WebdriverIO.Browser) {}

  static async launch(): Promise<WebDriverDriver> {
    const b = await remote({
      logLevel: 'warn',
      capabilities: {
        browserName: 'firefox',
        'wdio:enforceWebDriverClassic': true,
        // Passed through as geckodriver's --allow-system-access; not in the wdio types yet.
        'wdio:geckodriverOptions': { allowSystemAccess: true } as object,
        'moz:firefoxOptions': {
          ...(process.env.FIREFOX_BIN ? { binary: process.env.FIREFOX_BIN } : {}),
          args: process.env.HEADED === '1' ? [] : ['-headless'],
          prefs: { 'extensions.webextensions.uuids': JSON.stringify({ [addonId]: uuid }) },
        },
      },
    });
    await installTemporaryAddon(b, extensionDir);
    return new WebDriverDriver(b);
  }

  async openPopup(url: string) {
    const { b } = this;
    await this.openTab(url);
    this.popupHandle = await this.openTab(`${origin}/popup.html`);
    const tabId = await b.execute(async (u: string) => {
      const tabs = await browser.tabs.query({});
      return tabs.find((t) => t.url === u)?.id;
    }, url);
    if (!tabId) throw new Error(`No tab found for ${url}`);
    this.tabId = tabId;
    await b.url(`${origin}/popup.html?tabId=${tabId}`);
    // The bar has a part per URL piece; wdio's $ is strict, so wait on the list.
    await b.waitUntil(async () => (await b.$$(PART).length) > 0);
    await b.execute(recordClipboard);
  }

  async parts() {
    return this.b.execute(
      (sel: string) =>
        [...document.querySelectorAll(sel)].map((n) => n.getAttribute('aria-label') ?? '').filter(Boolean),
      PART,
    );
  }

  async notice() {
    return this.b.execute(() => document.getElementById('notice')?.textContent ?? '');
  }

  async clickRowButton(kind: RowKind, text: string, button: string) {
    for (const row of await this.b.$$(`[data-testid="${kind}"]`)) {
      const labels = await row.$$('[role="button"]').map((part) => part.getAttribute('aria-label'));
      if (labels.some((l) => l?.endsWith(`: ${text}`))) {
        await row.$(`button[aria-label="${button}"]`).click();
        return;
      }
    }
    throw new Error(`No ${kind} row reads ${text}`);
  }

  async clickButton(name: string) {
    await this.b.$(`button[aria-label="${name}"]`).click();
  }

  async toast() {
    return this.b.execute(() => document.querySelector('#toast:not(.hidden)')?.textContent ?? '');
  }

  async submitEdit(text: string) {
    const sel = 'input[aria-label^="Edit "]';
    // The popup re-renders once as the edit opens; wait for the box that has focus.
    await this.b.waitUntil(() => this.b.execute((s: string) => document.activeElement?.matches(s) ?? false, sel));
    // Type over the selection: WebDriver's element clear would blur the box, and a blur cancels the edit.
    await this.b.execute(() => (document.activeElement as HTMLInputElement).select());
    await this.b.keys(text);
    await this.b.keys('Enter');
  }

  async submitPickerDate(text: string) {
    // The field is labelled by its <label>, as getByRole('textbox', { name: 'Date' }) finds it.
    const field = this.b.$('//*[@data-testid="date-popover"]//label[span[normalize-space()="Date"]]//input');
    await field.waitForExist();
    await field.click();
    await this.b.execute(() => (document.activeElement as HTMLInputElement).select());
    await this.b.keys(text);
    await this.b.keys('Enter');
  }

  async copied() {
    return this.b.execute(() => (window as Window & { scalpelCopied?: string }).scalpelCopied ?? '');
  }

  async targetUrl() {
    return this.b.execute(async (id: number) => (await browser.tabs.get(id)).url ?? '', this.tabId);
  }

  async popupTheme() {
    return this.b.execute(() => document.documentElement.dataset.theme);
  }

  async chooseTheme(id: string) {
    const { b } = this;
    await this.openTab(`${origin}/options.html`);
    // The radio itself ignores the pointer; click its card, as a user would.
    const radio = b.$(`[data-testid="theme-${id}"]`);
    await radio.waitForExist();
    await radio.parentElement().click();
    await b.waitUntil(async () => (await b.$('[data-testid="save-status"]').getText()) === 'Saved.');
    await b.closeWindow();
    if (this.popupHandle) await b.switchToWindow(this.popupHandle);
  }

  /** A new tab at `url`, switched to. WebDriver's own command: wdio's newWindow uses window.open, which web pages may not aim at moz-extension:. */
  private async openTab(url: string): Promise<string> {
    const { handle } = await this.b.createWindow('tab');
    await this.b.switchToWindow(handle);
    await this.b.url(url);
    return handle;
  }

  async screenshot() {
    return Buffer.from(await this.b.takeScreenshot(), 'base64');
  }

  async close() {
    await this.b.deleteSession();
  }
}

/** geckodriver's own endpoint, which takes an unpacked directory for a temporary add-on. */
async function installTemporaryAddon(b: WebdriverIO.Browser, dir: string): Promise<void> {
  const { protocol = 'http', hostname, port } = b.options;
  const res = await fetch(`${protocol}://${hostname}:${port}/session/${b.sessionId}/moz/addon/install`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: dir, temporary: true }),
  });
  if (!res.ok) throw new Error(`Add-on install failed: ${res.status} ${await res.text()}`);
}
