// Every case the assessment report reproduced has a test here: trailing
// slash, %20 vs +, bare flag, duplicate keys, %zz, blank key, blank segment,
// and `@` in a segment.

import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  parseUrl,
  buildUrl,
  setSegment,
  deleteSegment,
  setKey,
  setValue,
  deleteEntry,
  addEntry,
  insertSegment,
  insertEntry,
  moveSegment,
  moveEntry,
  clearEntries,
  toJson,
  safeDecode,
  originParts,
  hostOf,
  normalizeHost,
  isHostOf,
  setHost,
  BLANK_KEY,
  BLANK_SEGMENT,
  DOT_SEGMENT,
  BLANK_HOST,
  BAD_HOST,
  FIXED_HOST,
  OUT_OF_RANGE,
  setHashSegment,
  deleteHashSegment,
  setHashKey,
  setHashValue,
  deleteHashEntry,
  type HostCheck,
  type JsonQuery,
  type UrlModel,
} from '../../src/core/url-model';

// The exact URL the report drove the extension with.
const REPORT_URL =
  'http://127.0.0.1:8765/docs/guide/?q=hello%20world&tags=a,b&redirect=https://x.io/cb&debug&tag=a&tag=b#section-2';

// The URLs handed to parseUrl here are all valid, hence the `!`.
function edit(url: string, fn: (model: UrlModel) => unknown): string {
  const model = parseUrl(url)!;
  fn(model);
  return buildUrl(model);
}

// --- Round trip with no edits ---

test('round trips the report URL byte for byte', () => {
  assert.equal(buildUrl(parseUrl(REPORT_URL)!), REPORT_URL);
});

for (const url of [
  'https://example.com/',
  'https://example.com/docs/guide/?q=hello%20world&tags=a,b&redirect=https://x.io/cb&debug#section-2',
  'https://example.com/search?q=c%2B%2B+tips&empty=&flag',
  'https://example.com/u/me@corp.com',
  'https://example.com/files/report%zz.pdf?download=1&v=2',
  'https://example.com/a//b',
  'https://example.com:8443/p?x=1#frag',
  'https://user:pw@example.com/p?x=1',
  // A bare `?` or `#` survives.
  'https://example.com/?',
  'https://example.com/a#',
  'https://example.com/a?#',
  'https://example.com/#/users?',
  // An opaque path gets no leading `/`.
  'about:blank',
  'about:config',
  'mailto:a@b.example',
  'data:text/html,hi',
  'javascript:void(0)',
  'view-source:https://example.com/a',
  'blob:https://example.com/0b6f',
]) {
  test(`round trips unchanged: ${url}`, () => {
    assert.equal(buildUrl(parseUrl(url)!), url);
  });
}

test('an opaque path splits into the scheme and its segments', () => {
  const model = parseUrl('about:config')!;
  assert.equal(model.opaquePath, true);
  assert.deepEqual(originParts(model), [{ role: 'scheme', raw: 'about:' }]);
  assert.equal(hostOf(model), '');
  assert.deepEqual(parseUrl('data:text/html,hi')!.segments, [{ raw: 'text/html,hi', text: 'text/html,hi' }]);
  assert.equal(
    edit('mailto:a@b.example?subject=hi', (m) => setSegment(m, 0, 'c@d.example')),
    'mailto:c@d.example?subject=hi',
  );
});

test("a ' in a query value is escaped, as the browser would", () => {
  const built = edit('https://example.com/?q=1', (m) => setValue(m, 0, "it's"));
  assert.equal(built, 'https://example.com/?q=it%27s');
  assert.equal(new URL(built).href, built);
});

test('a . or .. path segment is refused, since the browser would resolve it away', () => {
  for (const text of ['.', '..', '%2e', '%2E%2e', ' .. ']) {
    const model = parseUrl('https://example.com/a/b')!;
    assert.deepEqual(setSegment(model, 0, text), { ok: false, error: DOT_SEGMENT });
    assert.deepEqual(insertSegment(model, 0, text), { ok: false, error: DOT_SEGMENT });
    assert.equal(buildUrl(model), 'https://example.com/a/b');
  }
  assert.equal(
    edit('https://example.com/a/b', (m) => setSegment(m, 0, '...')),
    'https://example.com/.../b',
  );
});

test('emptying the query drops a `?` the URL arrived with', () => {
  assert.equal(
    edit('https://example.com/?a=1', (m) => deleteEntry(m, 0)),
    'https://example.com/',
  );
  assert.equal(
    edit('https://example.com/?a=1&b', (m) => clearEntries(m)),
    'https://example.com/',
  );
  assert.equal(
    edit('https://example.com/#/x?a=1', (m) => deleteHashEntry(m, 0)),
    'https://example.com/#/x',
  );
  assert.equal(
    edit('https://example.com/a?', (m) => setSegment(m, 0, 'b')),
    'https://example.com/b?',
  );
});

test('parseUrl returns null for a non-URL', () => {
  assert.equal(parseUrl('not a url'), null);
});

// --- F1: an edit changes only what it touches ---

test('editing one value leaves every other byte alone', () => {
  const after = edit(REPORT_URL, (m) => setValue(m, 0, 'hello there'));
  assert.equal(
    after,
    'http://127.0.0.1:8765/docs/guide/?q=hello%20there&tags=a,b&redirect=https://x.io/cb&debug&tag=a&tag=b#section-2',
  );
});

test('a trailing slash survives an edit', () => {
  const after = edit('https://example.com/docs/guide/?q=1', (m) => setValue(m, 0, '2'));
  assert.equal(after, 'https://example.com/docs/guide/?q=2');
});

test('the absence of a trailing slash also survives', () => {
  const after = edit('https://example.com/docs/guide?q=1', (m) => setValue(m, 0, '2'));
  assert.equal(after, 'https://example.com/docs/guide?q=2');
});

test('a space is written as %20, never as +', () => {
  const after = edit('https://example.com/p?q=x', (m) => setValue(m, 0, 'a b'));
  assert.equal(after, 'https://example.com/p?q=a%20b');
});

test('an untouched + is kept as + but reads as a space', () => {
  const model = parseUrl('https://example.com/p?q=c%2B%2B+tips&other=1')!;
  assert.equal(model.entries[0]!.value, 'c++ tips');
  setValue(model, 1, '2');
  assert.equal(buildUrl(model), 'https://example.com/p?q=c%2B%2B+tips&other=2');
});

test('a comma is not re-encoded in a value the user edits', () => {
  const after = edit('https://example.com/p?tags=a,b', (m) => setValue(m, 0, 'a,b,c'));
  assert.equal(after, 'https://example.com/p?tags=a,b,c');
});

test('a URL inside a value keeps its : and /', () => {
  const after = edit('https://example.com/p?redirect=x', (m) => setValue(m, 0, 'https://x.io/cb'));
  assert.equal(after, 'https://example.com/p?redirect=https://x.io/cb');
});

test('an & or = typed into a value is escaped so it cannot split the query', () => {
  const after = edit('https://example.com/p?a=1&b=2', (m) => setValue(m, 0, 'x&y=z'));
  assert.equal(after, 'https://example.com/p?a=x%26y%3Dz&b=2');
});

test('a # typed into a value is escaped so it cannot start a fragment', () => {
  const after = edit('https://example.com/p?a=1#frag', (m) => setValue(m, 0, 'x#y'));
  assert.equal(after, 'https://example.com/p?a=x%23y#frag');
});

// --- F1: bare flags ---

test('a bare flag stays bare when another param is edited', () => {
  const after = edit('https://example.com/p?debug&a=1', (m) => setValue(m, 1, '2'));
  assert.equal(after, 'https://example.com/p?debug&a=2');
});

test('a bare flag reads as an empty value', () => {
  const model = parseUrl('https://example.com/p?debug')!;
  assert.deepEqual({ key: model.entries[0]!.key, value: model.entries[0]!.value }, { key: 'debug', value: '' });
});

test('clearing a bare flag leaves it bare rather than making it debug=', () => {
  const after = edit('https://example.com/p?debug', (m) => setValue(m, 0, ''));
  assert.equal(after, 'https://example.com/p?debug');
});

test('giving a bare flag a value turns it into a normal param', () => {
  const after = edit('https://example.com/p?debug', (m) => setValue(m, 0, 'on'));
  assert.equal(after, 'https://example.com/p?debug=on');
});

test('renaming a bare flag keeps it bare', () => {
  const after = edit('https://example.com/p?debug', (m) => setKey(m, 0, 'verbose'));
  assert.equal(after, 'https://example.com/p?verbose');
});

test('an empty value keeps its = (empty= is not the same as a bare flag)', () => {
  const after = edit('https://example.com/p?empty=&a=1', (m) => setValue(m, 1, '2'));
  assert.equal(after, 'https://example.com/p?empty=&a=2');
});

// --- F1: duplicate keys ---

test('duplicate keys are kept as separate rows', () => {
  const model = parseUrl('https://example.com/p?tag=a&tag=b')!;
  assert.deepEqual(
    model.entries.map((e) => [e.key, e.value]),
    [
      ['tag', 'a'],
      ['tag', 'b'],
    ],
  );
});

test('editing one of two duplicate keys leaves the other alone', () => {
  const after = edit('https://example.com/p?tag=a&tag=b', (m) => setValue(m, 1, 'c'));
  assert.equal(after, 'https://example.com/p?tag=a&tag=c');
});

test('deleting one of two duplicate keys keeps the other', () => {
  const after = edit('https://example.com/p?tag=a&tag=b', (m) => deleteEntry(m, 0));
  assert.equal(after, 'https://example.com/p?tag=b');
});

// --- F2 territory: %zz must not throw in the model ---

test('a malformed escape in a segment decodes to itself instead of throwing', () => {
  const model = parseUrl('https://example.com/files/report%zz.pdf?download=1&v=2')!;
  assert.deepEqual(
    model.segments.map((s) => s.text),
    ['files', 'report%zz.pdf'],
  );
  assert.deepEqual(
    model.entries.map((e) => [e.key, e.value]),
    [
      ['download', '1'],
      ['v', '2'],
    ],
  );
});

test('a malformed escape survives an edit elsewhere', () => {
  const after = edit('https://example.com/files/report%zz.pdf?v=2', (m) => setValue(m, 0, '3'));
  assert.equal(after, 'https://example.com/files/report%zz.pdf?v=3');
});

test('a malformed escape in a query value decodes to itself', () => {
  const model = parseUrl('https://example.com/p?a=%zz&b=1')!;
  assert.equal(model.entries[0]!.value, '%zz');
  setValue(model, 1, '2');
  assert.equal(buildUrl(model), 'https://example.com/p?a=%zz&b=2');
});

test('safeDecode falls back to the raw text', () => {
  assert.equal(safeDecode('%zz'), '%zz');
  assert.equal(safeDecode('a%20b'), 'a b');
});

// --- F6: blank key ---

test('setKey rejects a blank key and changes nothing', () => {
  const model = parseUrl('https://example.com/p?tags=a,b')!;
  const result = setKey(model, 0, '   ');
  assert.deepEqual(result, { ok: false, error: BLANK_KEY });
  assert.equal(buildUrl(model), 'https://example.com/p?tags=a,b');
});

test('addEntry rejects a blank key, as it already did', () => {
  const model = parseUrl('https://example.com/p')!;
  assert.deepEqual(addEntry(model, '', 'x'), { ok: false, error: BLANK_KEY });
  assert.equal(buildUrl(model), 'https://example.com/p');
});

// --- F6: blank segment ---

test('setSegment rejects a blank segment and changes nothing', () => {
  const model = parseUrl('http://127.0.0.1:8765/docs/guide?x=1')!;
  const result = setSegment(model, 0, '');
  assert.deepEqual(result, { ok: false, error: BLANK_SEGMENT });
  assert.equal(buildUrl(model), 'http://127.0.0.1:8765/docs/guide?x=1');
});

// --- @ in a segment ---

test('an @ in a segment is not re-encoded when that segment is edited', () => {
  const after = edit('https://example.com/u/placeholder', (m) => setSegment(m, 1, 'me@corp.com'));
  assert.equal(after, 'https://example.com/u/me@corp.com');
});

test('an untouched @ segment is left alone', () => {
  const after = edit('https://example.com/u/me@corp.com?a=1', (m) => setValue(m, 0, '2'));
  assert.equal(after, 'https://example.com/u/me@corp.com?a=2');
});

test('a segment editor escapes / so it cannot add a segment', () => {
  const after = edit('https://example.com/a/b', (m) => setSegment(m, 1, 'x/y'));
  assert.equal(after, 'https://example.com/a/x%2Fy');
});

test('a space in a segment becomes %20', () => {
  const after = edit('https://example.com/a/b', (m) => setSegment(m, 1, 'my file'));
  assert.equal(after, 'https://example.com/a/my%20file');
});

// --- Structural edits ---

test('deleting the last segment leaves a root path', () => {
  const after = edit('https://example.com/only?a=1', (m) => deleteSegment(m, 0));
  assert.equal(after, 'https://example.com/?a=1');
});

test('deleting a middle segment keeps the trailing slash', () => {
  const after = edit('https://example.com/a/b/c/', (m) => deleteSegment(m, 1));
  assert.equal(after, 'https://example.com/a/c/');
});

test('adding a param to a URL with no query adds the ?', () => {
  const after = edit('https://example.com/p', (m) => addEntry(m, 'a', 'b c'));
  assert.equal(after, 'https://example.com/p?a=b%20c');
});

test('adding a param appends without touching the existing ones', () => {
  const after = edit(REPORT_URL, (m) => addEntry(m, 'new', 'v'));
  assert.equal(after, REPORT_URL.replace('#section-2', '&new=v#section-2'));
});

test('clearing every param drops the ? and keeps the hash', () => {
  const after = edit('https://example.com/p/?a=1&b=2#frag', (m) => clearEntries(m));
  assert.equal(after, 'https://example.com/p/#frag');
});

// --- Reorder and insert ---

test('moveSegment moves a segment to an earlier position', () => {
  const after = edit('https://example.com/a/b/c', (m) => moveSegment(m, 2, 0));
  assert.equal(after, 'https://example.com/c/a/b');
});

test('moveSegment moves a segment to a later position', () => {
  const after = edit('https://example.com/a/b/c', (m) => moveSegment(m, 0, 2));
  assert.equal(after, 'https://example.com/b/c/a');
});

test('moveSegment to the same index is a noop', () => {
  const after = edit('https://example.com/a/b/c', (m) => moveSegment(m, 1, 1));
  assert.equal(after, 'https://example.com/a/b/c');
});

test('moveSegment clamps an out-of-range target to the end', () => {
  const after = edit('https://example.com/a/b/c', (m) => moveSegment(m, 0, 99));
  assert.equal(after, 'https://example.com/b/c/a');
});

test('moveSegment on an out-of-range source rejects and changes nothing', () => {
  const model = parseUrl('https://example.com/a/b')!;
  const result = moveSegment(model, 5, 0);
  assert.equal(result.ok, false);
  assert.equal(buildUrl(model), 'https://example.com/a/b');
});

test('moveEntry reorders query params', () => {
  const after = edit('https://example.com/p?a=1&b=2&c=3', (m) => moveEntry(m, 0, 2));
  assert.equal(after, 'https://example.com/p?b=2&c=3&a=1');
});

test('moveEntry preserves raw encoding of each entry', () => {
  const after = edit('https://example.com/p?q=hello%20world&x=1', (m) => moveEntry(m, 1, 0));
  assert.equal(after, 'https://example.com/p?x=1&q=hello%20world');
});

test('insertSegment at 0 pushes the rest right', () => {
  const after = edit('https://example.com/b/c', (m) => insertSegment(m, 0, 'a'));
  assert.equal(after, 'https://example.com/a/b/c');
});

test('insertSegment in the middle keeps the trailing slash', () => {
  const after = edit('https://example.com/a/c/', (m) => insertSegment(m, 1, 'b'));
  assert.equal(after, 'https://example.com/a/b/c/');
});

test('insertSegment at a too-large index appends to the end', () => {
  const after = edit('https://example.com/a', (m) => insertSegment(m, 99, 'b'));
  assert.equal(after, 'https://example.com/a/b');
});

test('insertSegment rejects a blank segment', () => {
  const model = parseUrl('https://example.com/a')!;
  assert.deepEqual(insertSegment(model, 0, '   '), { ok: false, error: BLANK_SEGMENT });
  assert.equal(buildUrl(model), 'https://example.com/a');
});

test('insertEntry inserts a query param at a position', () => {
  const after = edit('https://example.com/p?a=1&c=3', (m) => insertEntry(m, 1, 'b', '2'));
  assert.equal(after, 'https://example.com/p?a=1&b=2&c=3');
});

test('insertEntry on a URL with no query adds the ?', () => {
  const after = edit('https://example.com/p', (m) => insertEntry(m, 0, 'a', 'v'));
  assert.equal(after, 'https://example.com/p?a=v');
});

test('insertEntry rejects a blank key', () => {
  const model = parseUrl('https://example.com/p?a=1')!;
  assert.deepEqual(insertEntry(model, 0, '', 'v'), { ok: false, error: BLANK_KEY });
  assert.equal(buildUrl(model), 'https://example.com/p?a=1');
});

test('an empty path segment is preserved rather than collapsed', () => {
  const model = parseUrl('http://127.0.0.1:8765//guide?x=1')!;
  assert.deepEqual(
    model.segments.map((s) => s.raw),
    ['', 'guide'],
  );
  setValue(model, 0, '2');
  assert.equal(buildUrl(model), 'http://127.0.0.1:8765//guide?x=2');
});

// --- F5: Copy All keeps duplicate keys and the path ---

// toJson builds its query with a null prototype, so compare a plain copy.
const plain = (query: JsonQuery) => ({ ...query });

test('toJson keeps a repeated key as an array of its values', () => {
  const json = toJson(parseUrl('https://example.com/p?tag=a&tag=b&q=1')!);
  assert.deepEqual(plain(json.query), { tag: ['a', 'b'], q: '1' });
});

test('toJson collects three values of the same key in order', () => {
  const json = toJson(parseUrl('https://example.com/p?t=a&t=b&t=c')!);
  assert.deepEqual(json.query.t, ['a', 'b', 'c']);
});

test('toJson includes the decoded path segments', () => {
  const json = toJson(parseUrl('https://example.com/files/my%20doc.pdf?a=1')!);
  assert.deepEqual(json.path, ['files', 'my doc.pdf']);
});

test('toJson reports a bare flag as an empty value', () => {
  const json = toJson(parseUrl('https://example.com/p?debug')!);
  assert.deepEqual(plain(json.query), { debug: '' });
});

test('toJson survives a key named __proto__', () => {
  const json = toJson(parseUrl('https://example.com/p?__proto__=1&__proto__=2')!);
  // biome-ignore lint/suspicious/noProto: the test is about a query key named __proto__
  assert.deepEqual(plain(json.query).__proto__, ['1', '2']);
});

test('toJson of a query-less URL is an empty object, and still has the path', () => {
  const json = toJson(parseUrl('https://example.com/a/b')!);
  assert.deepEqual(json.path, ['a', 'b']);
  assert.equal(JSON.stringify(json.query), '{}');
});

test('toJson leaves a malformed escape as its raw text', () => {
  const json = toJson(parseUrl('https://example.com/files/report%zz.pdf?a=%zz')!);
  assert.deepEqual(json.path, ['files', 'report%zz.pdf']);
  assert.deepEqual(plain(json.query), { a: '%zz' });
});

// --- originParts ---

test('originParts splits the prefix and joins back to it exactly', () => {
  for (const url of [
    'https://example.com/p',
    'https://example.com:8443/p?x=1#frag',
    'https://user:pw@example.com/p?x=1',
    'http://[::1]:8080/p',
    'http://127.0.0.1:8765/docs/guide/',
  ]) {
    const model = parseUrl(url)!;
    const parts = originParts(model);
    assert.equal(parts.map((p) => p.raw).join(''), model.prefix, url);
  }
});

test('originParts names scheme, user info, host and port', () => {
  assert.deepEqual(originParts(parseUrl('https://user:pw@example.com:8443/p')!), [
    { role: 'scheme', raw: 'https://' },
    { role: 'userinfo', raw: 'user:pw@' },
    { role: 'host', raw: 'example.com' },
    { role: 'port', raw: ':8443' },
  ]);
  assert.deepEqual(originParts(parseUrl('https://example.com/p')!), [
    { role: 'scheme', raw: 'https://' },
    { role: 'host', raw: 'example.com' },
  ]);
});

test('originParts falls back to one host part when the pieces do not add up', () => {
  const model = parseUrl('https://example.com/p')!;
  model.prefix = 'something://else';
  assert.deepEqual(originParts(model), [{ role: 'host', raw: 'something://else' }]);
  model.href = 'not a url';
  assert.deepEqual(originParts(model), [{ role: 'host', raw: 'something://else' }]);
});

// --- setHost ---

test('setHost changes only the host, byte for byte', () => {
  assert.equal(
    edit(REPORT_URL, (m) => setHost(m, 'example-demo.com')),
    'http://example-demo.com/docs/guide/?q=hello%20world&tags=a,b&redirect=https://x.io/cb&debug&tag=a&tag=b#section-2',
  );
  assert.equal(
    edit('https://shop.example.com:8443/eu/women%27s%20shoes?q=a%20b&debug#reviews', (m) =>
      setHost(m, 'shop-demo.example.com:8443'),
    ),
    'https://shop-demo.example.com:8443/eu/women%27s%20shoes?q=a%20b&debug#reviews',
  );
});

test('setHost keeps the scheme and the user info', () => {
  assert.equal(
    edit('https://user:pw@example.com/p?x=1', (m) => setHost(m, 'localhost')),
    'https://user:pw@localhost/p?x=1',
  );
  assert.equal(
    edit('http://example.com/p', (m) => setHost(m, 'example-demo.com')),
    'http://example-demo.com/p',
  );
});

test('the text carries the port: one in it replaces the port, none drops it', () => {
  assert.equal(
    edit('https://example.com/p', (m) => setHost(m, 'localhost:3000')),
    'https://localhost:3000/p',
  );
  assert.equal(
    edit('https://localhost:3000/p', (m) => setHost(m, 'example.com')),
    'https://example.com/p',
  );
  assert.equal(
    edit('https://localhost:3000/p', (m) => setHost(m, 'localhost:4000')),
    'https://localhost:4000/p',
  );
  assert.equal(
    edit('http://[::1]:8080/p', (m) => setHost(m, '[::1]:9090')),
    'http://[::1]:9090/p',
  );
});

test('setHost normalises the way the address bar does', () => {
  assert.equal(
    edit('https://example.com/p', (m) => setHost(m, ' Example-Demo.COM ')),
    'https://example-demo.com/p',
  );
  const model = parseUrl('https://example.com:8443/p')!;
  assert.deepEqual(setHost(model, 'example.com:443'), { ok: true });
  assert.equal(buildUrl(model), 'https://example.com/p');
});

test('setHost refuses a port on a file URL', () => {
  const model = parseUrl('file:///tmp/notes.txt')!;
  assert.deepEqual(setHost(model, 'nas:2049'), { ok: false, error: BAD_HOST });
  assert.equal(buildUrl(model), 'file:///tmp/notes.txt');
});

test('setHost leaves the parts readable afterwards', () => {
  const model = parseUrl('https://user:pw@example.com:8443/p')!;
  setHost(model, 'localhost:3000');
  assert.deepEqual(originParts(model), [
    { role: 'scheme', raw: 'https://' },
    { role: 'userinfo', raw: 'user:pw@' },
    { role: 'host', raw: 'localhost' },
    { role: 'port', raw: ':3000' },
  ]);
  assert.equal(hostOf(model), 'localhost:3000');
});

test('setHost refuses what is not a host and leaves the model alone', () => {
  const url = 'https://example.com/p?x=1#f';
  for (const [text, error] of [
    ['', BLANK_HOST],
    ['   ', BLANK_HOST],
    ['a/b', BAD_HOST],
    ['ftp://x.io', BAD_HOST],
    ['https://x.io/', BAD_HOST],
    ['https://', BAD_HOST],
    ['user@host', BAD_HOST],
    ['host?x=1', BAD_HOST],
    ['host#frag', BAD_HOST],
    ['two words', BAD_HOST],
    ['host:notaport', BAD_HOST],
    ['host:99999', BAD_HOST],
  ] as const) {
    const model = parseUrl(url)!;
    assert.deepEqual(setHost(model, text), { ok: false, error }, JSON.stringify(text));
    assert.equal(buildUrl(model), url, JSON.stringify(text));
  }
});

test('setHost refuses a URL whose prefix cannot be split', () => {
  const model = parseUrl('mailto:someone@example.com')!;
  assert.deepEqual(setHost(model, 'example.com'), { ok: false, error: FIXED_HOST });
  assert.equal(model.prefix, 'mailto:');
});

test('hostOf is the host with its port and nothing else', () => {
  assert.equal(hostOf(parseUrl('https://user:pw@example.com:8443/p')!), 'example.com:8443');
  assert.equal(hostOf(parseUrl('https://example.com/p')!), 'example.com');
  assert.equal(hostOf(parseUrl('mailto:someone@example.com')!), '');
});

test('normalizeHost accepts a host, with or without a port, and rejects more than that', () => {
  const host = (h: string, scheme = '') => ({ ok: true, scheme, host: h, text: (scheme ? scheme + '//' : '') + h });
  assert.deepEqual(normalizeHost('Example.com'), host('example.com'));
  assert.deepEqual(normalizeHost('localhost:3000'), host('localhost:3000'));
  assert.deepEqual(normalizeHost('[::1]:8080'), host('[::1]:8080'));
  assert.deepEqual(normalizeHost('bücher.de'), host('xn--bcher-kva.de'));
  assert.equal(normalizeHost('').ok, false);
  assert.equal(normalizeHost('ftp://example.com').ok, false);
  assert.equal(normalizeHost('example.com/path').ok, false);
});

// The normal form of a host check; undefined for a refused one.
const textOf = (check: HostCheck) => (check.ok ? check.text : undefined);

test('normalizeHost keeps a written default port unless a scheme makes it the default', () => {
  assert.equal(textOf(normalizeHost('example.com:80')), 'example.com:80');
  assert.equal(textOf(normalizeHost('example.com:443')), 'example.com:443');
  assert.deepEqual(normalizeHost('HTTP://LocalHost:3000'), {
    ok: true,
    scheme: 'http:',
    host: 'localhost:3000',
    text: 'http://localhost:3000',
  });
  assert.equal(textOf(normalizeHost('https://example.com:443')), 'https://example.com');
  assert.equal(textOf(normalizeHost('http://example.com:443')), 'http://example.com:443');
});

test('isHostOf compares under the URL scheme, and a written scheme must agree', () => {
  const https = parseUrl('https://example.com/p')!;
  assert.equal(isHostOf(https, 'example.com'), true);
  assert.equal(isHostOf(https, 'EXAMPLE.com'), true);
  assert.equal(isHostOf(https, 'example.com:443'), true);
  assert.equal(isHostOf(https, 'example.com:80'), false);
  assert.equal(isHostOf(https, 'https://example.com'), true);
  assert.equal(isHostOf(https, 'http://example.com'), false);
  assert.equal(isHostOf(parseUrl('http://example.com/p')!, 'example.com:80'), true);
  assert.equal(isHostOf(parseUrl('http://localhost:3000/')!, 'http://localhost:3000'), true);
  assert.equal(isHostOf(parseUrl('https://example.com:8443/')!, 'example.com'), false);
  assert.equal(isHostOf(parseUrl('mailto:someone@example.com')!, 'example.com'), false);
  assert.equal(isHostOf(https, 'not a host'), false);
});

test('setHost with a scheme sets the scheme too; without one the scheme is kept', () => {
  assert.equal(
    edit('https://example.com/p?x=1#f', (m) => setHost(m, 'http://localhost:3000')),
    'http://localhost:3000/p?x=1#f',
  );
  assert.equal(
    edit('http://localhost:3000/p', (m) => setHost(m, 'https://example.com')),
    'https://example.com/p',
  );
  assert.equal(
    edit('https://user:pw@example.com/p', (m) => setHost(m, 'http://localhost:3000')),
    'http://user:pw@localhost:3000/p',
  );
  assert.equal(
    edit('https://example.com/p', (m) => setHost(m, 'https://example-demo.com:443')),
    'https://example-demo.com/p',
  );
  assert.equal(
    edit('https://example.com/p', (m) => setHost(m, 'localhost:3000')),
    'https://localhost:3000/p',
  );
  const model = parseUrl('https://example.com/p')!;
  setHost(model, 'http://localhost:3000');
  assert.equal(hostOf(model), 'localhost:3000');
  assert.equal(originParts(model)[0]!.raw, 'http://');
});

test('setHost refuses a scheme a file URL cannot switch to', () => {
  const model = parseUrl('file:///tmp/notes.txt')!;
  assert.deepEqual(setHost(model, 'https://example.com'), { ok: false, error: BAD_HOST });
  assert.equal(buildUrl(model), 'file:///tmp/notes.txt');
});

// --- Hash routes ---
//
// SPA URLs that keep the whole route inside the fragment (`#/foo?bar=1`) used
// to be opaque: the extension treated the hash as one blob. The hashRoute
// model splits it the same way the pathname and search are split, with the
// same raw-preserving guarantees.

async function importHash() {
  return await import('../../src/core/url-model');
}

test('a plain fragment is still a free-text hash', async () => {
  const model = parseUrl('https://example.com/p#section-2')!;
  assert.equal(model.hash, '#section-2');
  assert.equal(model.hashRoute, null);
  assert.equal(buildUrl(model), 'https://example.com/p#section-2');
});

test('a hash that starts with #/ parses as a SPA route', async () => {
  const url =
    'https://test-iq.smight-mgt.de/#/insights/0d4aac50-febc-4c88-947e-4a448465f806?from=2026-11-03T23:00:00.000Z&until=2026-12-03T22:59:59.999Z';
  const model = parseUrl(url)!;
  assert.equal(model.hash, '');
  assert.ok(model.hashRoute);
  assert.equal(model.hashRoute!.prefix, '#/');
  assert.deepEqual(
    model.hashRoute!.segments.map((s) => s.text),
    ['insights', '0d4aac50-febc-4c88-947e-4a448465f806'],
  );
  assert.deepEqual(
    model.hashRoute!.entries.map((e) => [e.key, e.value]),
    [
      ['from', '2026-11-03T23:00:00.000Z'],
      ['until', '2026-12-03T22:59:59.999Z'],
    ],
  );
  assert.equal(buildUrl(model), url);
});

test('#!/ is recognised and kept on round-trip', () => {
  const url = 'https://example.com/#!/dashboard?view=week';
  const model = parseUrl(url)!;
  assert.equal(model.hashRoute!.prefix, '#!/');
  assert.deepEqual(
    model.hashRoute!.segments.map((s) => s.text),
    ['dashboard'],
  );
  assert.equal(buildUrl(model), url);
});

test('a bare fragment is not a route', () => {
  const model = parseUrl('https://example.com/p#notaroute')!;
  assert.equal(model.hashRoute, null);
  assert.equal(model.hash, '#notaroute');
});

test('an empty hash-route path round-trips', () => {
  const model = parseUrl('https://example.com/#/')!;
  assert.equal(model.hashRoute!.prefix, '#/');
  assert.deepEqual(model.hashRoute!.segments, []);
  assert.equal(buildUrl(model), 'https://example.com/#/');
});

test('setHashSegment replaces one hash-route segment without touching the rest', async () => {
  const { setHashSegment } = await importHash();
  const model = parseUrl('https://example.com/#/insights/abc?from=x')!;
  assert.deepEqual(setHashSegment(model, 1, 'xyz'), { ok: true });
  assert.equal(buildUrl(model), 'https://example.com/#/insights/xyz?from=x');
});

test('setHashValue preserves the rest of the hash-route query', async () => {
  const { setHashValue } = await importHash();
  const model = parseUrl('https://example.com/#/p?from=A&until=B')!;
  assert.deepEqual(setHashValue(model, 0, 'new'), { ok: true });
  assert.equal(buildUrl(model), 'https://example.com/#/p?from=new&until=B');
});

test('deleteHashSegment and deleteHashEntry re-emit the route without the removed piece', async () => {
  const { deleteHashSegment, deleteHashEntry } = await importHash();
  const model = parseUrl('https://example.com/#/a/b/c?x=1&y=2')!;
  deleteHashSegment(model, 1);
  deleteHashEntry(model, 0);
  assert.equal(buildUrl(model), 'https://example.com/#/a/c?y=2');
});

test('addHashEntry appends to the hash-route query', async () => {
  const { addHashEntry } = await importHash();
  const model = parseUrl('https://example.com/#/p')!;
  assert.deepEqual(addHashEntry(model, 'tab', 'overview'), { ok: true });
  assert.equal(buildUrl(model), 'https://example.com/#/p?tab=overview');
});

test('hash-route edit functions refuse a non-routed URL', async () => {
  const { setHashSegment, setHashValue } = await importHash();
  const model = parseUrl('https://example.com/p#note')!;
  assert.equal(setHashSegment(model, 0, 'x').ok, false);
  assert.equal(setHashValue(model, 0, 'x').ok, false);
  assert.equal(buildUrl(model), 'https://example.com/p#note');
});

test('setHash replaces the whole fragment, recognising a route when the text names one', async () => {
  const { setHash } = await importHash();
  const model = parseUrl('https://example.com/p#old')!;
  setHash(model, '#/new/path');
  assert.ok(model.hashRoute);
  assert.equal(buildUrl(model), 'https://example.com/p#/new/path');
  setHash(model, 'plain-note');
  assert.equal(model.hashRoute, null);
  assert.equal(buildUrl(model), 'https://example.com/p#plain-note');
  setHash(model, '');
  assert.equal(buildUrl(model), 'https://example.com/p');
});

test('setHash stores the fragment as the browser writes it', async () => {
  const { setHash } = await importHash();
  const model = parseUrl('https://example.com/p')!;
  setHash(model, 'my section é');
  const built = buildUrl(model);
  assert.equal(built, 'https://example.com/p#my%20section%20%C3%A9');
  assert.equal(new URL(built).href, built);
  setHash(model, '#');
  assert.equal(buildUrl(model), 'https://example.com/p#');
});

test('an edit with a lone surrogate returns a result instead of throwing', () => {
  const model = parseUrl('https://example.com/a?k=v')!;
  assert.equal(setSegment(model, 0, 'a\uD800b').ok, true);
  assert.equal(setValue(model, 0, 'x\uDC00').ok, true);
  assert.equal(buildUrl(model), 'https://example.com/a%EF%BF%BDb?k=x%EF%BF%BD');
});

test('toJson splits a hash-routed URL into both halves', () => {
  const url = 'https://example.com/a/b?x=1#/u/v?y=2';
  const model = parseUrl(url)!;
  const out = toJson(model);
  // toJson uses null-prototype objects for queries so an edge-case key such
  // as `__proto__` is an ordinary own property.
  assert.deepEqual(out.path, ['a', 'b']);
  assert.deepEqual({ ...out.query }, { x: '1' });
  assert.deepEqual(out.hash!.path, ['u', 'v']);
  assert.deepEqual({ ...out.hash!.query }, { y: '2' });
});

// Out-of-range indices are rejected and leave the model untouched (#24).
test('index-based edits reject an out-of-range index', () => {
  const url = 'https://example.com/a/b?x=1#/r/s?k=v';
  const edits: Array<[string, (m: UrlModel, i: number) => ReturnType<typeof setSegment>]> = [
    ['setSegment', (m, i) => setSegment(m, i, 'z')],
    ['deleteSegment', (m, i) => deleteSegment(m, i)],
    ['setKey', (m, i) => setKey(m, i, 'z')],
    ['setValue', (m, i) => setValue(m, i, 'z')],
    ['deleteEntry', (m, i) => deleteEntry(m, i)],
    ['setHashSegment', (m, i) => setHashSegment(m, i, 'z')],
    ['deleteHashSegment', (m, i) => deleteHashSegment(m, i)],
    ['setHashKey', (m, i) => setHashKey(m, i, 'z')],
    ['setHashValue', (m, i) => setHashValue(m, i, 'z')],
    ['deleteHashEntry', (m, i) => deleteHashEntry(m, i)],
  ];
  for (const [name, edit] of edits) {
    for (const index of [-1, 5, 1.5]) {
      const model = parseUrl(url)!;
      assert.deepEqual(edit(model, index), { ok: false, error: OUT_OF_RANGE }, `${name}(${index})`);
      assert.equal(buildUrl(model), url, `${name}(${index}) changed the URL`);
    }
  }
});
