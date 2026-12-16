import { describe, expect, it } from 'vitest';
import { isRestrictedUrl, schemeOf } from '../../src/core/restricted';

describe('schemeOf', () => {
  it('lower-cases the scheme', () => expect(schemeOf('HTTPS://x.test/')).toBe('https'));
  it('returns null without a scheme', () => {
    expect(schemeOf('x.test/path')).toBeNull();
    expect(schemeOf('')).toBeNull();
    expect(schemeOf(null)).toBeNull();
  });
});

describe('isRestrictedUrl', () => {
  it.each([
    'chrome://settings',
    'edge://flags',
    'about:blank',
    'about:config',
    'view-source:https://x.test/',
    'moz-extension://abc/popup.html',
    'data:text/plain,hi',
    'javascript:void(0)',
    'blob:https://x.test/0b6f',
  ])('%s is read-only in both browsers', (url) => {
    expect(isRestrictedUrl(url, 'chrome')).toBe(true);
    expect(isRestrictedUrl(url, 'firefox')).toBe(true);
  });

  it.each(['file:///tmp/a.html', 'jar:file:///a.zip!/b.html'])('%s is read-only in Firefox only', (url) => {
    expect(isRestrictedUrl(url, 'firefox')).toBe(true);
    expect(isRestrictedUrl(url, 'chrome')).toBe(false);
  });

  it.each(['https://x.test/', 'http://localhost:3000/a?b=1', 'ftp://x.test/'])('%s is editable', (url) => {
    expect(isRestrictedUrl(url, 'chrome')).toBe(false);
    expect(isRestrictedUrl(url, 'firefox')).toBe(false);
  });

  it('defaults to Chromium rules', () => expect(isRestrictedUrl('file:///a')).toBe(false));
});
