// URL schemes a web extension may read but not navigate to or from. The popup
// still shows the URL on these pages - copying works - but every write-side
// affordance is hidden.

export type Browser = 'chrome' | 'firefox';

export const RESTRICTED_SCHEMES: ReadonlySet<string> = new Set([
  'chrome',
  'chrome-extension',
  'chrome-untrusted',
  'chrome-search',
  'edge',
  'opera',
  'brave',
  'devtools',
  'view-source',
  'about',
  'moz-extension',
  'resource',
  'data',
  'javascript',
  'blob',
]);

// Firefox's tabs.update also refuses these; Chromium allows file: once the user
// grants file access.
const FIREFOX_ONLY: ReadonlySet<string> = new Set(['file', 'jar']);

export function schemeOf(url: string | null | undefined): string | null {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(String(url || ''));
  return m?.[1] ? m[1].toLowerCase() : null;
}

export function isRestrictedUrl(url: string | null | undefined, browser: Browser = 'chrome'): boolean {
  const s = schemeOf(url);
  if (s === null) return false;
  return RESTRICTED_SCHEMES.has(s) || (browser === 'firefox' && FIREFOX_ONLY.has(s));
}
