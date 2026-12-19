import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from './fixtures';

// Custom CSS can select on URL text (aria-labels hold each part), so a remote
// url() would leak it. The extension pages' CSP must block the request.
test('custom CSS cannot load a remote image from the popup', async ({ openOptions, openPopup, site }) => {
  // The blocked request is logged as a console error; that is the point of the test.
  test.info().annotations.push({ type: 'expected-error', description: 'violates the following Content Security Policy directive' });
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.url ?? '');
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    const options = await openOptions();
    const css = `body { outline: 3px solid rgb(255, 0, 0); background: url(http://127.0.0.1:${port}/leak.png); }`;
    await options.getByRole('textbox', { name: 'Custom CSS' }).fill(css);
    await expect(options.getByTestId('save-status')).toHaveText('Saved.');

    const { popup } = await openPopup(`${site}/a?q=secret`);
    await expect
      .poll(() => popup.evaluate(() => getComputedStyle(document.body).outlineColor))
      .toBe('rgb(255, 0, 0)');
    await popup.waitForTimeout(500);
    expect(hits).toEqual([]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
