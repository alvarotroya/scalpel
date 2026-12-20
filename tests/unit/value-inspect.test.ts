// One case per kind of value the inspector recognises, and the cases where
// it must keep its hands off: a plain value is returned as-is.

import assert from 'node:assert/strict';
import { test } from 'vitest';

import { safeDecode } from '../../src/core/url-model';
import { decodeJwt, plainText } from '../../src/core/value-inspect';

test('a plain value is returned unchanged', () => {
  assert.equal(plainText('price_desc'), 'price_desc');
});

test('a long plain word is not mistaken for base64', () => {
  for (const word of ['unsubscribed', 'internationals', 'abcdefghijklmnop', '2026-07-01']) {
    assert.equal(plainText(word), word, word);
  }
});

test('percent-encoding is decoded', () => {
  assert.equal(plainText('running%20shoes'), 'running shoes');
});

test('a + reads as a space, as a form would send it', () => {
  assert.equal(plainText('c%2B%2B+tips'), 'c++ tips');
});

test('a malformed escape stays as written', () => {
  assert.equal(plainText('report%zz.pdf'), 'report%zz.pdf');
});

test('an encoded nested URL decodes to the URL', () => {
  const raw = 'https%3A%2F%2Fpartner.io%2Fgo%3Fcid%3D42%26utm%3Demail';
  assert.equal(plainText(raw), 'https://partner.io/go?cid=42&utm=email');
});

test('a nested URL written in the clear is returned as-is', () => {
  assert.equal(plainText('https://x.io/cb'), 'https://x.io/cb');
});

test('base64 text is decoded', () => {
  const raw = btoa('hello from base64');
  assert.equal(plainText(raw), 'hello from base64');
});

test('base64 of JSON is pretty-printed', () => {
  const raw = 'eyJ1c2VyIjoiYWx2YXJvIiwicm9sZSI6ImFkbWluIiwic2NvcGUiOlsicmVhZCIsIndyaXRlIl19';
  const result = plainText(raw);
  assert.equal(JSON.parse(result).user, 'alvaro');
  assert.match(result, /\n {2}"user"/);
});

test('base64url is accepted', () => {
  const raw = btoa('{"a":"?>>?"}').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(plainText(raw), JSON.stringify({ a: '?>>?' }, null, 2));
});

test('base64 that decodes to binary is kept as written', () => {
  assert.equal(plainText('AAAAAAAAAAAAAAAA'), 'AAAAAAAAAAAAAAAA');
});

test('percent-encoded base64 peels through both layers', () => {
  const raw = encodeURIComponent(btoa('{"ok":true}'));
  assert.equal(plainText(raw), JSON.stringify({ ok: true }, null, 2));
});

test('a JWT shows its header and payload', () => {
  const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const jwt = `${b64url('{"alg":"HS256","typ":"JWT"}')}.${b64url('{"sub":"alvaro","admin":true}')}.sig-goes-here`;
  const text = plainText(jwt);
  assert.match(text, /"alg": "HS256"/);
  assert.match(text, /"sub": "alvaro"/);
  assert.match(text, /\n---\n/);
});

const utf8Base64url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

test('base64 of UTF-8 text decodes é and an emoji', () => {
  assert.equal(plainText(utf8Base64url('café au lait 🎉')), 'café au lait 🎉');
});

test('a JWT with non-ASCII claims decodes', () => {
  const jwt = `${utf8Base64url('{"alg":"HS256"}')}.${utf8Base64url('{"name":"José 🚀"}')}.sig-goes-here`;
  assert.match(plainText(jwt), /"name": "José 🚀"/);
});

test('three dotted words are not a JWT', () => {
  assert.equal(plainText('www.example.com'), 'www.example.com');
});

test('inline JSON is pretty-printed', () => {
  assert.equal(plainText('%7B%22a%22%3A1%7D'), '{\n  "a": 1\n}');
});

test('an empty value is empty', () => {
  assert.equal(plainText(''), '');
});

test('a path segment keeps + as a plus', () => {
  assert.equal(plainText('c++', safeDecode), 'c++');
  assert.equal(plainText('c%2B%2B%20intro', safeDecode), 'c++ intro');
});

// From jwt.io's default example token (HS256, "John Doe").
const JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

test('decodeJwt returns the header and claims of a token', () => {
  assert.deepEqual(decodeJwt(JWT), {
    header: { alg: 'HS256', typ: 'JWT' },
    payload: { sub: '1234567890', name: 'John Doe', iat: 1516239022 },
  });
});

test('decodeJwt is null for anything that is not a token', () => {
  assert.equal(decodeJwt('a.b.c'), null);
  assert.equal(decodeJwt('hello'), null);
  assert.equal(decodeJwt(JWT.split('.').slice(0, 2).join('.')), null);
  // Valid base64 JSON, but an array is not a claims object.
  assert.equal(decodeJwt(`${btoa('{"alg":"none"}')}.${btoa('[1,2,3,4]')}.x`), null);
});
