// The real toolbar popup, opened with chrome.action.openPopup(), on the
// active tab: the activeTab path, which the other specs replace with
// `popup.html?tabId=N`. Playwright does not expose an action popup as a
// page, so the popup is read over the DevTools protocol. Runs in the release
// tier only (`pnpm test:e2e:release`).

import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import { extensionId } from '../fixtures';

const extensionPath = path.resolve(import.meta.dirname, '../../../.output-e2e/chrome-mv3');

/** Evaluates `expression` in the open action popup and returns its value. */
async function inPopup<T>(port: string, expression: string): Promise<T> {
  const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { url: string; webSocketDebuggerUrl: string }[];
  const popup = targets.find((t) => t.url === `chrome-extension://${extensionId}/popup.html`);
  if (!popup) throw new Error('The action popup is not open');
  const ws = new WebSocket(popup.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
  const reply = new Promise<string>((resolve) => ws.addEventListener('message', (m) => resolve(String(m.data)), { once: true }));
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
  const { result } = JSON.parse(await reply) as { result: { result: { value: T } } };
  ws.close();
  return result.result.value;
}

test('the toolbar popup reads the active tab through activeTab', async () => {
  const server = createServer((_req, res) => res.end('<!doctype html><title>t</title>hi'));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const userDataDir = mkdtempSync(path.join(tmpdir(), 'scalpel-release-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: process.env.HEADED !== '1',
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, '--remote-debugging-port=0'],
  });
  try {
    const port = readFileSync(path.join(userDataDir, 'DevToolsActivePort'), 'utf8').split('\n')[0]!;
    const tab = await context.newPage();
    await tab.goto(`${site}/reports/q3?id=42`);
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await tab.bringToFront();
    await options.evaluate(() => chrome.action.openPopup());
    // The bar names each part; read them as a screen reader would.
    await expect
      .poll(() =>
        inPopup<string[]>(port, `[...document.querySelectorAll('[aria-label="URL of this tab"] [role="button"]')].map((n) => n.getAttribute('aria-label'))`).catch(() => []),
      )
      .toEqual(['host: 127.0.0.1', `port: :${new URL(site).port}`, 'path segment 1: reports', 'path segment 2: q3', 'name of parameter 1: id', 'value of id: 42']);
  } finally {
    await context.close();
    server.close();
  }
});
