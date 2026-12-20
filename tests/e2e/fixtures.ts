import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import path from 'node:path';
import { type BrowserContext, chromium, type Locator, type Page, test as base } from '@playwright/test';

const extensionPath = path.resolve(import.meta.dirname, '../../.output-e2e/chrome-mv3');

/** The id Chromium derives from the manifest key: sha256 of the key, first 32 hex digits mapped to a-p. */
function extensionIdFromKey(key: string): string {
  const hex = createHash('sha256').update(Buffer.from(key.trim(), 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + Number.parseInt(c, 16))).join('');
}

export const extensionId = extensionIdFromKey(
  readFileSync(path.join(import.meta.dirname, 'extension-key.txt'), 'utf8'),
);

export interface Opened {
  /** The popup, running as an ordinary tab and pointed at `target`. */
  popup: Page;
  /** The tab the popup works on. */
  target: Page;
}

interface Fixtures {
  context: BrowserContext;
  extensionId: string;
  /** Origin of the local test server, e.g. `http://localhost:1234`. */
  site: string;
  /** Opens `url` in a tab, then the popup pointed at that tab. */
  openPopup: (url: string) => Promise<Opened>;
  /** Opens the options page in a tab. */
  openOptions: () => Promise<Page>;
  /**
   * Fails the test on a console error or an uncaught exception in an extension
   * page, except those named in an `expected-error` annotation.
   */
  extensionErrors: undefined;
}

export const test = base.extend<Fixtures, { serverPort: number }>({
  serverPort: [
    async ({}, use) => {
      const server: Server = createServer((req, res) => {
        // `/redirect/<path>` answers with a redirect to `/<path>`.
        if (req.url?.startsWith('/redirect/')) {
          res.writeHead(302, { location: req.url.slice('/redirect'.length) });
          res.end();
          return;
        }
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><title>Test page</title><h1>Test page</h1>');
      });
      // No host: listen on both IPv4 and IPv6, so `localhost` and `127.0.0.1` both reach it.
      await new Promise<void>((resolve) => server.listen(0, resolve));
      await use((server.address() as { port: number }).port);
      server.close();
    },
    { scope: 'worker' },
  ],
  site: async ({ serverPort }, use) => use(`http://localhost:${serverPort}`),
  context: async ({}, use) => {
    const context = await launchExtensionContext();
    await use(context);
    await context.close();
  },
  extensionId: async ({}, use) => use(extensionId),
  openPopup: async ({ context }, use) => use((url) => openPopupIn(context, url)),
  openOptions: async ({ context }, use) => use(() => openOptionsIn(context)),
  extensionErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      const watch = (page: Page) => {
        const ours = () => page.url().startsWith('chrome-extension://');
        page.on('console', (m) => {
          if (m.type() === 'error' && ours()) errors.push(`console: ${m.text()}`);
        });
        page.on('pageerror', (e) => {
          if (ours()) errors.push(`uncaught: ${e.message}`);
        });
      };
      context.pages().forEach(watch);
      context.on('page', watch);
      await use(undefined);
      // A test that provokes an error on purpose names it in an `expected-error` annotation.
      const expected = test
        .info()
        .annotations.filter((a) => a.type === 'expected-error')
        .map((a) => a.description ?? '');
      expect(
        errors.filter((e) => !expected.some((x) => e.includes(x))),
        'errors in extension pages',
      ).toEqual([]);
    },
    { auto: true },
  ],
});

/** Chromium with the end-to-end build loaded, clipboard access granted. */
export async function launchExtensionContext(): Promise<BrowserContext> {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: process.env.HEADED !== '1',
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  return context;
}

export async function openPopupIn(context: BrowserContext, url: string): Promise<Opened> {
  const target = await context.newPage();
  await target.goto(url);
  const popup = await context.newPage();
  // Load an extension page first to look up the target's tab id.
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const tabId = await popup.evaluate(async (want) => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((t) => t.url === want)?.id;
  }, target.url());
  if (!tabId) throw new Error(`No tab found for ${target.url()}`);
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await popup.bringToFront();
  await urlBar(popup).getByRole('button').first().waitFor();
  return { popup, target };
}

export async function openOptionsIn(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio').first().waitFor();
  return page;
}

export const expect = test.expect;

/** The one-line URL bar at the top of the popup. */
export function urlBar(popup: Page): Locator {
  return popup.getByRole('group', { name: 'URL of this tab' });
}

/** A row in the list below the bar: row-host, row-seg, row-param, row-hashseg or row-hashparam. */
export function rows(popup: Page, kind: string): Locator {
  return popup.getByRole('group', { name: 'Parameters' }).getByTestId(kind);
}

/** The row of the given kind whose part has exactly this text. */
export function row(popup: Page, kind: string, text: string): Locator {
  return rows(popup, kind).filter({ has: popup.getByRole('button', { name: new RegExp(`: ${escapeRe(text)}$`) }) });
}

/** Sets the tray style the way the options page would; an open popup picks it up. */
export async function setTrayStyle(page: Page, iconStyle: 'off' | 'hover' | 'menu'): Promise<void> {
  await page.evaluate(async (style) => {
    const { settings } = await chrome.storage.sync.get('settings');
    await chrome.storage.sync.set({ settings: { ...(settings as object | undefined), iconStyle: style } });
  }, iconStyle);
}

export async function clipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

/** Empties the clipboard, so a later read proves a copy happened. */
export async function clearClipboard(page: Page): Promise<void> {
  await page.evaluate(() => navigator.clipboard.writeText(''));
}

export function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
