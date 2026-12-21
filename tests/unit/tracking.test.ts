import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isTrackingKey, stripTracking, trackingIndexes } from '../../src/core/tracking';
import { buildUrl, parseUrl, type UrlModel } from '../../src/core/url-model';

const parse = (url: string): UrlModel => {
  const m = parseUrl(url);
  if (!m) throw new Error(url);
  return m;
};

test('utm_* by prefix and the usual click ids by name, any case', () => {
  for (const k of [
    'utm_source',
    'utm_medium',
    'UTM_Campaign',
    'utm_anything',
    'fbclid',
    'gclid',
    'mc_cid',
    'mc_eid',
    '_ga',
    'msclkid',
  ]) {
    assert.ok(isTrackingKey(k), k);
  }
  for (const k of ['id', 'q', 'utm', 'source', 'page', 'ga', 'clid', '']) {
    assert.ok(!isTrackingKey(k), k);
  }
});

test('stripping deletes every tracking parameter and keeps the rest byte for byte', () => {
  const m = parse('https://example.com/a?utm_source=x&id=a%20b&fbclid=1&q=a,b&utm_medium=email&debug#top');
  assert.deepEqual(trackingIndexes(m), [0, 2, 4]);
  assert.deepEqual(stripTracking(m), { ok: true, removed: 3 });
  assert.equal(buildUrl(m), 'https://example.com/a?id=a%20b&q=a,b&debug#top');
});

test('a query of only tracking parameters loses its ?', () => {
  const m = parse('https://example.com/?utm_source=x&gclid=2');
  assert.equal(stripTracking(m).ok, true);
  assert.equal(buildUrl(m), 'https://example.com/');
});

test('nothing to strip is refused and changes nothing', () => {
  const m = parse('https://example.com/?id=1');
  const result = stripTracking(m);
  assert.equal(result.ok, false);
  assert.equal(buildUrl(m), 'https://example.com/?id=1');
});

test('a percent-encoded key is matched on its decoded form', () => {
  const m = parse('https://example.com/?utm%5Fsource=x&id=1');
  assert.equal(stripTracking(m).ok, true);
  assert.equal(buildUrl(m), 'https://example.com/?id=1');
});
