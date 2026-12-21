import { clearClipboard, clipboard, expect, setTrayStyle, rows, test, urlBar } from './fixtures';

const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsIm5hbWUiOiJBZGEifQ.c2lnbmF0dXJl';

const cases: { name: string; value: string; decoded: string }[] = [
  { name: 'percent-encoding', value: 'hello%20world%21', decoded: 'hello world!' },
  { name: 'a plus as a space', value: 'a+b', decoded: 'a b' },
  { name: 'base64', value: 'aGVsbG8gd29ybGQh', decoded: 'hello world!' },
  { name: 'JSON', value: '%7B%22a%22%3A1%7D', decoded: '{\n  "a": 1\n}' },
  { name: 'base64 JSON', value: 'eyJ1c2VyIjoiYWRhIiwiaWQiOjd9', decoded: '{\n  "user": "ada",\n  "id": 7\n}' },
  {
    name: 'a JWT',
    value: JWT,
    decoded: '{\n  "alg": "HS256",\n  "typ": "JWT"\n}\n---\n{\n  "sub": "42",\n  "name": "Ada"\n}',
  },
  {
    name: 'a nested URL',
    value: 'https%3A%2F%2Fexample.com%2Fa%3Fb%3D1',
    decoded: 'https://example.com/a?b=1',
  },
];

for (const c of cases) {
  test(`Copy decoded reads ${c.name}`, async ({ openPopup, site }) => {
    const { popup } = await openPopup(`${site}/?v=${c.value}`);
    await clearClipboard(popup);
    await rows(popup, 'row-param').getByRole('button', { name: 'Copy decoded' }).click();
    await expect.poll(() => clipboard(popup)).toBe(c.decoded);
  });
}

test('the tray menu offers Copy decoded too', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?v=hello%20world`);
  await setTrayStyle(popup, 'menu');
  await clearClipboard(popup);
  // The row, not the bar: a long value scrolls the bar, and a scroll hides the tray.
  await rows(popup, 'row-param')
    .getByRole('button', { name: /^value of v: / })
    .hover();
  await popup.getByTestId('part-tray').getByRole('menuitem', { name: 'Copy decoded' }).click();
  await expect.poll(() => clipboard(popup)).toBe('hello world');
});

test('a plain value offers no Copy decoded', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?v=plain`);
  await expect(rows(popup, 'row-param').getByRole('button', { name: 'Copy decoded' })).toHaveCount(0);
  await setTrayStyle(popup, 'menu');
  await urlBar(popup).getByRole('button', { name: 'value of v: plain' }).hover();
  const tray = popup.getByTestId('part-tray');
  await expect(tray.getByRole('menuitem', { name: 'Copy', exact: true })).toBeVisible();
  await expect(tray.getByRole('menuitem', { name: 'Copy decoded' })).toHaveCount(0);
});
