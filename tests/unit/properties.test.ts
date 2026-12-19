// Property tests for src/core: invariants that must hold for any input, not
// just the examples in the other files. fast-check shrinks a failure to a
// minimal counterexample; add that as a case in tests/fixtures/*.jsonl.

import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { normalizeSettings } from '../../src/core/settings';
import {
  buildUrl,
  decodeQueryPart,
  deleteEntry,
  encodeQueryPart,
  encodeSegment,
  moveEntry,
  normalizeHost,
  parseUrl,
  safeDecode,
  setKey,
  setSegment,
  setValue,
  type UrlModel,
} from '../../src/core/url-model';
import { tokenizeModel } from '../../src/core/url-tokens';

// FC_NUM_RUNS=5000 pnpm test digs deeper than the default.
fc.configureGlobal({ numRuns: Number(process.env.FC_NUM_RUNS) || 100 });

// --- Arbitraries ---

const pick = (chars: string) => fc.constantFrom(...chars.split(''));
const percent = fc.constantFrom('%20', '%2F', '%25', '%C3%A9', '%zz', '%', '%2');
const unicode = fc.constantFrom('é', 'ü', '✓', '日本', '😀');

/** Text built from the characters a real URL part carries, some escaped, some broken. */
const partText = (chars: string, minLength = 0) =>
  fc.array(fc.oneof(pick(chars), percent, unicode), { minLength, maxLength: 8 }).map((xs) => xs.join(''));

const SEGMENT_CHARS = "abcXYZ019-._~!$&'()*+,;=:@ ";
const QUERY_CHARS = "abcXYZ019-._~!$'()*+,;:@/? =";

const host = fc.oneof(
  fc.domain(),
  fc.constantFrom('localhost', '127.0.0.1', '[::1]', 'bücher.example'),
);
const port = fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined });
const segments = fc.array(partText(SEGMENT_CHARS), { maxLength: 5 });
const entry = fc.tuple(partText(QUERY_CHARS, 1), fc.option(partText(`${QUERY_CHARS}=`), { nil: null }));
const query = fc.option(fc.array(entry, { maxLength: 4 }), { nil: null });
const hashRoute = fc
  .record({ bang: fc.boolean(), segments, query })
  .map(({ bang, segments: s, query: q }) => `#${bang ? '!' : ''}/${s.join('/')}${queryText(q)}`);
const fragment = fc.oneof(
  fc.constant(''),
  fc.constant('#'),
  partText(`${SEGMENT_CHARS}#`).map((t) => `#${t}`),
  hashRoute,
);

function queryText(q: [string, string | null][] | null): string {
  if (q === null) return '';
  return `?${q.map(([k, v]) => (v === null ? k : `${k}=${v}`)).join('&')}`;
}

/** A URL as a user might find it in the address bar, normalised the way the browser does. */
const url = fc
  .record({ scheme: fc.constantFrom('http', 'https'), host, port, segments, trailing: fc.boolean(), query, fragment })
  .map(({ scheme, host: h, port: p, segments: s, trailing, query: q, fragment: f }) => {
    const path = s.length ? `/${s.join('/')}${trailing ? '/' : ''}` : '/';
    return `${scheme}://${h}${p ? `:${p}` : ''}${path}${queryText(q)}${f}`;
  })
  // Empty query chunks (`a=1&&b`, a trailing `&`) are dropped by design; see urls.jsonl.
  .filter((u) => URL.canParse(u) && !/[?&]&|&$|&#/.test(new URL(u).href))
  .map((u) => new URL(u).href);

/** Text a user might type into an edit box. */
const typed = fc.string({ unit: 'grapheme', maxLength: 12 });

function model(u: string): UrlModel {
  const m = parseUrl(u);
  if (!m) throw new Error(`not a URL: ${u}`);
  return m;
}

/** The URL the browser ends up at after navigating to `u`. */
const navigated = (u: string) => new URL(u).href;

// --- Round trip ---

describe('round trip', () => {
  test('buildUrl(parseUrl(u)) is u, byte for byte', () => {
    fc.assert(
      fc.property(url, (u) => {
        expect(buildUrl(model(u))).toBe(u);
      }),
    );
  });

  test('the tokens tile the built URL', () => {
    fc.assert(
      fc.property(url, (u) => {
        const { text, tokens } = tokenizeModel(model(u));
        expect(text).toBe(u);
        let pos = 0;
        for (const t of tokens) {
          expect(t.start).toBe(pos);
          expect(text.slice(t.start, t.end)).toBe(t.raw);
          pos = t.end;
        }
        expect(pos).toBe(text.length);
      }),
    );
  });

  test('parseUrl never throws and returns null only for what URL refuses', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(parseUrl(s) === null).toBe(!URL.canParse(s));
      }),
    );
  });
});

// --- Encoding ---

describe('encoding', () => {
  test('a query part decodes back to the text that was encoded', () => {
    fc.assert(
      fc.property(typed, (t) => {
        expect(decodeQueryPart(encodeQueryPart(t))).toBe(t);
      }),
    );
  });

  test('a segment decodes back to the text that was encoded', () => {
    fc.assert(
      fc.property(typed, (t) => {
        expect(safeDecode(encodeSegment(t))).toBe(t);
      }),
    );
  });

  test('an edit never throws, even on a lone surrogate, and the browser keeps what it builds', () => {
    fc.assert(
      fc.property(withEntries, fc.string({ unit: 'binary', maxLength: 12 }), (u, text) => {
        for (const edit of [
          (m: UrlModel) => setSegment(m, 0, text),
          (m: UrlModel) => setKey(m, 0, text),
          (m: UrlModel) => setValue(m, 0, text),
        ]) {
          const m = model(u);
          if (m.segments.length === 0) m.segments.push({ raw: 'a', text: 'a' });
          if (!edit(m).ok) continue;
          const built = buildUrl(m);
          expect(navigated(built)).toBe(built);
        }
      }),
    );
  });

  test('decoding never throws', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        safeDecode(s);
        decodeQueryPart(s);
      }),
    );
  });
});

// --- Edits change only what they touch ---

const withEntries = url.filter((u) => model(u).entries.length > 0);
const withSegments = url.filter((u) => model(u).segments.length > 0);

describe('edits', () => {
  test('setValue changes one value; the browser keeps the result and reads the text back', () => {
    fc.assert(
      fc.property(withEntries, fc.nat(), typed, (u, n, text) => {
        const m = model(u);
        const i = n % m.entries.length;
        const before = structuredClone(m);
        expect(setValue(m, i, text).ok).toBe(true);
        const built = buildUrl(m);
        expect(navigated(built)).toBe(built);
        const after = model(built);
        expect(after.entries).toHaveLength(before.entries.length);
        after.entries.forEach((e, j) => {
          if (j === i) {
            if (!(text === '' && before.entries[i]?.rawValue === null)) expect(e.value).toBe(text);
          } else expect(e).toEqual(before.entries[j]);
        });
        expect(after.prefix).toBe(before.prefix);
        expect(after.segments).toEqual(before.segments);
        expect(after.hash).toBe(before.hash);
        expect(after.hashRoute).toEqual(before.hashRoute);
      }),
    );
  });

  test('setKey changes one key and nothing else', () => {
    fc.assert(
      fc.property(withEntries, fc.nat(), typed, (u, n, text) => {
        const m = model(u);
        const i = n % m.entries.length;
        const before = structuredClone(m);
        const result = setKey(m, i, text);
        expect(result.ok).toBe(text.trim() !== '');
        if (!result.ok) {
          expect(buildUrl(m)).toBe(u);
          return;
        }
        const built = buildUrl(m);
        expect(navigated(built)).toBe(built);
        const after = model(built);
        expect(after.entries[i]?.key).toBe(text.trim());
        expect(after.entries[i]?.rawValue).toBe(before.entries[i]?.rawValue);
        after.entries.forEach((e, j) => {
          if (j !== i) expect(e).toEqual(before.entries[j]);
        });
      }),
    );
  });

  test('setSegment changes one segment; the browser keeps the result', () => {
    fc.assert(
      fc.property(withSegments, fc.nat(), typed, (u, n, text) => {
        const m = model(u);
        const i = n % m.segments.length;
        const before = structuredClone(m);
        const result = setSegment(m, i, text);
        if (!result.ok) {
          expect(buildUrl(m)).toBe(u);
          return;
        }
        const built = buildUrl(m);
        expect(navigated(built)).toBe(built);
        const after = model(built);
        expect(after.segments[i]?.text).toBe(text.trim());
        after.segments.forEach((s, j) => {
          if (j !== i) expect(s).toEqual(before.segments[j]);
        });
        expect(after.entries).toEqual(before.entries);
      }),
    );
  });

  test('moveEntry permutes the entries and deleteEntry removes exactly one', () => {
    fc.assert(
      fc.property(withEntries, fc.nat(), fc.nat(), (u, a, b) => {
        const m = model(u);
        const raws = (x: UrlModel) => x.entries.map((e) => `${e.rawKey}=${e.rawValue}`);
        const before = raws(m);
        moveEntry(m, a % before.length, b % before.length);
        expect([...raws(m)].sort()).toEqual([...before].sort());
        deleteEntry(m, 0);
        expect(raws(m)).toHaveLength(before.length - 1);
        expect(navigated(buildUrl(m))).toBe(buildUrl(m));
      }),
    );
  });
});

// --- Hosts and settings ---

describe('normalizeHost', () => {
  test('is idempotent', () => {
    fc.assert(
      fc.property(fc.oneof(fc.domain(), fc.string()), port, (h, p) => {
        const first = normalizeHost(p ? `${h}:${p}` : h);
        if (!first.ok) return;
        expect(normalizeHost(first.text)).toEqual(first);
      }),
    );
  });
});

describe('normalizeSettings', () => {
  test('never throws and is idempotent', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const once = normalizeSettings(raw);
        expect(normalizeSettings(once)).toEqual(once);
      }),
    );
  });
});
