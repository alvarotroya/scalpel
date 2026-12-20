// A raw-preserving URL model.
//
// The rule this module exists for: an edit must change only the part it
// touches. Every untouched byte of the path and query survives a parse ->
// build round trip exactly as it arrived, so `%20` stays `%20`, `a,b` stays
// `a,b`, a bare `debug` stays bare, and a trailing slash is kept.
//
// To do that the model stores the RAW text of every segment and every
// key/value, and only re-encodes the single part an edit touches. Decoded
// text is carried alongside for display, and decoding never throws: a
// malformed escape like `%zz` falls back to the raw text.

// --- Encoding ---

// Characters that are legal unescaped inside a path segment (RFC 3986 pchar:
// sub-delims plus ":" and "@"). encodeURIComponent escapes them, so we put
// them back, which is what keeps `me@corp.com` readable in a segment.
const SEGMENT_KEEP = /%(2C|3B|3A|40|24|26|2B|3D|21|27|28|29|2A)/gi;

// Same idea for a query part, minus the characters that would end or split
// the part itself: `&`, `=`, `+` and `#` stay escaped.
const QUERY_KEEP = /%(2C|3B|3A|40|24|2F|3F|21|27|28|29|2A)/gi;

function encodeWith(keep: RegExp, text: string): string {
  // A lone surrogate would make encodeURIComponent throw; U+FFFD is what the URL parser writes for it.
  return encodeURIComponent(text.toWellFormed()).replace(keep, (m) => decodeURIComponent(m));
}

export function encodeSegment(text: string): string {
  return encodeWith(SEGMENT_KEEP, text);
}

export function encodeQueryPart(text: string): string {
  // The URL parser escapes `'` in an http(s) query; left bare, the tab would
  // end up at a different URL than the one built.
  return encodeWith(QUERY_KEEP, text).replace(/'/g, '%27');
}

// --- Decoding ---

/** decodeURIComponent that returns the raw text instead of throwing. */
export function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** A query part also decodes `+` as a space, the way a browser form does. */
export function decodeQueryPart(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, '%20'));
  } catch {
    return raw.replace(/\+/g, ' ');
  }
}

// --- Parse ---

export interface Segment {
  /** The segment exactly as it appears in the URL. */
  raw: string;
  /** The decoded segment, for display and editing. */
  text: string;
}

/** One query entry. */
export interface Entry {
  rawKey: string;
  /** Null for a bare flag such as `debug`. */
  rawValue: string | null;
  key: string;
  value: string;
}

export interface HashRoute {
  /** The leading marker; buildUrl re-emits it. */
  prefix: '#/' | '#!/';
  segments: Segment[];
  trailingSlash: boolean;
  entries: Entry[];
  hasQuery: boolean;
}

export interface UrlModel {
  /** The URL the prefix was taken from (setHost moves it). */
  href: string;
  /** Everything before the path (scheme, host, port). */
  prefix: string;
  segments: Segment[];
  trailingSlash: boolean;
  /**
   * The path does not start with `/`: `about:config`, `mailto:a@b.c`,
   * `data:text/html,hi`. It is then one segment, and buildUrl adds no
   * leading `/`.
   */
  opaquePath: boolean;
  entries: Entry[];
  /** Whether the URL carried a `?` at all. */
  hasQuery: boolean;
  /** The raw hash including `#`, or '' when the URL has no fragment or the hash is routed. */
  hash: string;
  /**
   * Set when the hash is a SPA route (`#/...` or `#!/...`): its path and
   * query, parsed the same way the URL's are.
   */
  hashRoute: HashRoute | null;
}

export type EditResult = { ok: true } | { ok: false; error: string };

/** Null when the URL cannot be parsed. */
export function parseUrl(url: string): UrlModel | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }

  // The getters return '' for an empty `?` or `#`, but the URL still has it,
  // and an untouched round trip must keep it.
  const hash = u.hash || (u.href.endsWith('#') ? '#' : '');
  const beforeHash = u.href.slice(0, u.href.length - hash.length);
  const search = u.search || (beforeHash.endsWith('?') ? '?' : '');
  const tail = u.pathname + search + hash;
  const prefix = u.href.endsWith(tail) ? u.href.slice(0, u.href.length - tail.length) : u.origin;

  const hashRoute = parseHashRoute(hash);
  return {
    href: u.href,
    prefix,
    ...parsePath(u.pathname),
    opaquePath: !u.pathname.startsWith('/'),
    entries: parseQuery(search),
    hasQuery: search !== '',
    hash: hashRoute ? '' : hash,
    hashRoute,
  };
}

// SPA routers put everything after the fragment: `#/insights/<uuid>?from=...`.
// The WHATWG parser does not split that further, so we do, with the same
// grammar as the real path and query. `#` alone or `#foo` is not a route.
const HASH_ROUTE_RE = /^#(!?\/)(.*)$/;

function parseHashRoute(hash: string): HashRoute | null {
  const match = HASH_ROUTE_RE.exec(hash || '');
  if (!match) return null;
  // The regex admits only `/` or `!/` here.
  const prefix = ('#' + match[1]) as HashRoute['prefix'];
  const rest = match[2]!;
  const q = rest.indexOf('?');
  const pathText = q === -1 ? rest : rest.slice(0, q);
  const searchText = q === -1 ? '' : rest.slice(q);
  const { segments, trailingSlash } = parsePath('/' + pathText);
  return {
    prefix,
    segments,
    trailingSlash,
    entries: parseQuery(searchText),
    hasQuery: searchText !== '',
  };
}

function parsePath(pathname: string): Pick<UrlModel, 'segments' | 'trailingSlash'> {
  // An empty path segment is real (`/a//b`) and is preserved, so this keeps
  // every `/` the URL had. Only a trailing one is lifted out into a flag.
  if (pathname === '') return { segments: [], trailingSlash: false };
  // An opaque path (`about:config`, `data:text/html,hi`) is not hierarchical:
  // it is one segment, `/` and all.
  if (!pathname.startsWith('/'))
    return { segments: [{ raw: pathname, text: safeDecode(pathname) }], trailingSlash: false };
  const parts = pathname.startsWith('/') ? pathname.slice(1).split('/') : pathname.split('/');
  let trailingSlash = false;
  if (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
    trailingSlash = true;
  }
  return {
    segments: parts.map((raw) => ({ raw, text: safeDecode(raw) })),
    trailingSlash,
  };
}

function parseQuery(search: string): Entry[] {
  const q = search.startsWith('?') ? search.slice(1) : search;
  if (q === '') return [];
  // An empty chunk (`a=1&&b=2`) carries nothing to edit, so it is dropped.
  return q
    .split('&')
    .filter((chunk) => chunk !== '')
    .map(toEntry);
}

function toEntry(chunk: string): Entry {
  const eq = chunk.indexOf('=');
  const rawKey = eq === -1 ? chunk : chunk.slice(0, eq);
  const rawValue = eq === -1 ? null : chunk.slice(eq + 1);
  return {
    rawKey,
    rawValue,
    key: decodeQueryPart(rawKey),
    value: rawValue === null ? '' : decodeQueryPart(rawValue),
  };
}

// --- Origin ---

export type OriginRole = 'scheme' | 'userinfo' | 'host' | 'port';

export interface OriginPart {
  role: OriginRole;
  raw: string;
}

/**
 * The prefix split into its parts for display: scheme, optional user info,
 * host, optional port. Joined back they are exactly `model.prefix`. When the
 * arithmetic does not add up - an exotic URL the WHATWG parser normalises in a
 * way the prefix does not follow - the whole prefix is returned as one host
 * part rather than offsets that lie. Nothing here is rebuilt from the parts.
 */
export function originParts(model: UrlModel): OriginPart[] {
  const whole: OriginPart[] = [{ role: 'host', raw: model.prefix }];
  let u: URL;
  try {
    u = new URL(model.href);
  } catch {
    return whole;
  }
  if (model.prefix === u.protocol) return [{ role: 'scheme', raw: u.protocol }];
  const userinfo = u.username + (u.password ? ':' + u.password : '');
  const parts = (
    [
      { role: 'scheme', raw: u.protocol + '//' },
      userinfo ? { role: 'userinfo', raw: userinfo + '@' } : null,
      { role: 'host', raw: u.hostname },
      u.port ? { role: 'port', raw: ':' + u.port } : null,
    ] satisfies (OriginPart | null)[]
  ).filter((p): p is OriginPart => p !== null);
  return parts.map((p) => p.raw).join('') === model.prefix ? parts : whole;
}

/**
 * The host the way the address bar shows it: `hostname` or `hostname:port`,
 * with no scheme or user info. Empty when the prefix cannot be split.
 */
export function hostOf(model: UrlModel): string {
  const parts = originParts(model);
  if (parts.length === 1 && parts[0]!.raw === model.prefix) return '';
  return parts
    .filter((p) => p.role === 'host' || p.role === 'port')
    .map((p) => p.raw)
    .join('');
}

// --- Hosts ---

export const BLANK_HOST = 'Host cannot be empty.';
export const BAD_HOST =
  'Not a valid host: write it the way the address bar shows it, such as example.com, localhost:3000 or http://localhost:3000.';
export const FIXED_HOST = "The host of this URL can't be changed.";

export type HostCheck = { ok: true; scheme: string; host: string; text: string } | { ok: false; error: string };

/**
 * Check a host as a user would write it: `example.com`, `localhost:3000`,
 * `[::1]:8080`, optionally led by `http://` or `https://`. Anything more - a
 * path, user info, a query, another scheme - is refused. The host comes back
 * lower-cased and IDNA-encoded, the way the URL parser writes it. A port the
 * text gives is kept even when it is a default one, because without a scheme
 * nothing says which default it would be; with a scheme, that scheme's default
 * port is dropped. `text` is the whole entry in that normal form.
 */
export function normalizeHost(text: string): HostCheck {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return { ok: false, error: BLANK_HOST };
  // Always matches: both groups are optional or match the empty string.
  const [, given = '', rest = ''] = /^(?:(https?:)\/\/)?(.*)$/is.exec(trimmed)!;
  const scheme = given.toLowerCase();
  if (rest === '' || /[\s/?#@\\]/.test(rest)) return { ok: false, error: BAD_HOST };
  const probe = (s: string): URL | null => {
    try {
      const u = new URL(`${s}//${rest}/`);
      return u.hostname !== '' && u.pathname === '/' && u.search === '' && u.hash === '' ? u : null;
    } catch {
      return null;
    }
  };
  let host: string;
  if (scheme) {
    const u = probe(scheme);
    if (!u) return { ok: false, error: BAD_HOST };
    host = u.host;
  } else {
    const http = probe('http:');
    const https = probe('https:');
    if (!http || !https) return { ok: false, error: BAD_HOST };
    const port = http.port || https.port;
    host = http.hostname + (port ? ':' + port : '');
  }
  return { ok: true, scheme, host, text: (scheme ? scheme + '//' : '') + host };
}

/**
 * Whether a host as normalizeHost takes it names the model's host: compared
 * under the URL's own scheme, so `example.com:443` is `example.com` on https,
 * and a text that carries a scheme matches only a URL with that scheme.
 */
export function isHostOf(model: UrlModel, text: string): boolean {
  const checked = normalizeHost(text);
  const current = hostOf(model);
  if (!checked.ok || current === '') return false;
  try {
    const protocol = new URL(model.href).protocol;
    if (checked.scheme && checked.scheme !== protocol) return false;
    return new URL(`${protocol}//${checked.host}/`).host === current;
  } catch {
    return false;
  }
}

// --- Build ---

export function buildUrl(model: UrlModel): string {
  return model.prefix + buildPath(model) + buildQuery(model) + buildHash(model);
}

function buildPath({
  segments,
  trailingSlash,
  opaquePath,
}: Pick<UrlModel, 'segments' | 'trailingSlash' | 'opaquePath'>): string {
  const lead = opaquePath ? '' : '/';
  if (segments.length === 0) return lead;
  return lead + segments.map((s) => s.raw).join('/') + (trailingSlash ? '/' : '');
}

function buildQuery({ entries, hasQuery }: Pick<UrlModel, 'entries' | 'hasQuery'>): string {
  // A URL that arrived with a bare `?` keeps it; an edit that empties the
  // query (Clear All, deleting the last entry) clears hasQuery and drops it.
  if (entries.length === 0) return hasQuery ? '?' : '';
  return '?' + entries.map((e) => (e.rawValue === null ? e.rawKey : e.rawKey + '=' + e.rawValue)).join('&');
}

function buildHash(model: UrlModel): string {
  if (!model.hashRoute) return model.hash;
  const hr = model.hashRoute;
  const path = hr.segments.length === 0 ? '' : hr.segments.map((s) => s.raw).join('/') + (hr.trailingSlash ? '/' : '');
  return hr.prefix + path + buildQuery(hr);
}

// --- Edits ---
//
// Every edit returns a result rather than throwing, so the popup can put a
// rejected value back and show a message. Rejected edits leave the model
// untouched.

const OK: EditResult = { ok: true };
function reject(error: string): EditResult {
  return { ok: false, error };
}

export const OUT_OF_RANGE = 'Index out of range.';
function inRange(list: readonly unknown[], index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < list.length;
}

export const BLANK_SEGMENT = 'Segment cannot be empty.';
export const BLANK_KEY = 'Key cannot be empty.';
export const DOT_SEGMENT = "A path segment can't be . or .., which the browser would resolve away.";

// --- Path and query edits ---
//
// Each edit is written once against a section: the URL's own path and query,
// or a hash route's (`#/users/42?tab=x`), which have the same shape. The
// exported names below are one-line wrappers.

type Section = Pick<UrlModel, 'segments' | 'entries' | 'hasQuery'>;

/**
 * A path segment from typed text, or the reason it is refused. `dots`: the
 * URL parser resolves `.` and `..` (escaped or not) in a hierarchical path;
 * an opaque path or a hash route keeps them.
 */
function pathSegment(text: string, dots: boolean): Segment | string {
  const trimmed = text.trim();
  if (trimmed === '') return BLANK_SEGMENT;
  if (dots && /^(\.|%2e){1,2}$/i.test(trimmed)) return DOT_SEGMENT;
  return { raw: encodeSegment(trimmed), text: trimmed };
}

function newEntry(key: string, value: string): Entry | string {
  const trimmedKey = key.trim();
  if (trimmedKey === '') return BLANK_KEY;
  return { rawKey: encodeQueryPart(trimmedKey), rawValue: encodeQueryPart(value), key: trimmedKey, value };
}

function moveItem(list: unknown[], from: number, to: number, error: string): EditResult {
  if (!inRange(list, from)) return reject(error);
  const target = Math.max(0, Math.min(to, list.length - 1));
  if (target === from) return OK;
  const [item] = list.splice(from, 1);
  list.splice(target, 0, item);
  return OK;
}

const edit = {
  setSegment(sec: Section, index: number, text: string, dots: boolean): EditResult {
    if (!inRange(sec.segments, index)) return reject(OUT_OF_RANGE);
    const segment = pathSegment(text, dots);
    if (typeof segment === 'string') return reject(segment);
    sec.segments[index] = segment;
    return OK;
  },
  deleteSegment(sec: Section, index: number): EditResult {
    if (!inRange(sec.segments, index)) return reject(OUT_OF_RANGE);
    sec.segments.splice(index, 1);
    return OK;
  },
  /** `index` is clamped, so the end of the list appends. */
  insertSegment(sec: Section, index: number, text: string, dots: boolean): EditResult {
    const segment = pathSegment(text, dots);
    if (typeof segment === 'string') return reject(segment);
    sec.segments.splice(Math.max(0, Math.min(index, sec.segments.length)), 0, segment);
    return OK;
  },
  moveSegment: (sec: Section, from: number, to: number) =>
    moveItem(sec.segments, from, to, 'Segment index out of range.'),
  setKey(sec: Section, index: number, text: string): EditResult {
    if (!inRange(sec.entries, index)) return reject(OUT_OF_RANGE);
    const trimmed = text.trim();
    if (trimmed === '') return reject(BLANK_KEY);
    const entry = sec.entries[index]!;
    entry.rawKey = encodeQueryPart(trimmed);
    entry.key = trimmed;
    return OK;
  },
  /** Clearing the value of a bare flag leaves it bare, so `debug` does not silently become `debug=`. */
  setValue(sec: Section, index: number, text: string): EditResult {
    if (!inRange(sec.entries, index)) return reject(OUT_OF_RANGE);
    const entry = sec.entries[index]!;
    if (text === '' && entry.rawValue === null) return OK;
    entry.rawValue = encodeQueryPart(text);
    entry.value = text;
    return OK;
  },
  deleteEntry(sec: Section, index: number): EditResult {
    if (!inRange(sec.entries, index)) return reject(OUT_OF_RANGE);
    sec.entries.splice(index, 1);
    sec.hasQuery = sec.entries.length > 0;
    return OK;
  },
  /** `index` is clamped, so the end of the list appends. */
  insertEntry(sec: Section, index: number, key: string, value: string): EditResult {
    const entry = newEntry(key, value);
    if (typeof entry === 'string') return reject(entry);
    sec.entries.splice(Math.max(0, Math.min(index, sec.entries.length)), 0, entry);
    sec.hasQuery = true;
    return OK;
  },
  moveEntry: (sec: Section, from: number, to: number) => moveItem(sec.entries, from, to, 'Entry index out of range.'),
  clearEntries(sec: Section): EditResult {
    sec.entries.length = 0;
    sec.hasQuery = false;
    return OK;
  },
};

/** Replace one path segment. A blank segment is rejected (F6). */
export const setSegment = (m: UrlModel, i: number, text: string) => edit.setSegment(m, i, text, !m.opaquePath);
export const deleteSegment = (m: UrlModel, i: number) => edit.deleteSegment(m, i);
/** Append a new path segment. A blank segment is rejected. */
export const addSegment = (m: UrlModel, text: string) => edit.insertSegment(m, m.segments.length, text, !m.opaquePath);
/** Insert a new path segment at `index`, pushing the rest right. Blank is rejected. */
export const insertSegment = (m: UrlModel, i: number, text: string) => edit.insertSegment(m, i, text, !m.opaquePath);
/** Move a path segment from `from` to `to` (both post-move positions). */
export const moveSegment = (m: UrlModel, from: number, to: number) => edit.moveSegment(m, from, to);
/** Rename one query param. A blank key is rejected (F6). */
export const setKey = (m: UrlModel, i: number, text: string) => edit.setKey(m, i, text);
export const setValue = (m: UrlModel, i: number, text: string) => edit.setValue(m, i, text);
export const deleteEntry = (m: UrlModel, i: number) => edit.deleteEntry(m, i);
/** Append a new query param. A blank key is rejected. */
export const addEntry = (m: UrlModel, key: string, value: string) => edit.insertEntry(m, m.entries.length, key, value);
/** Insert a new query param at `index`, pushing the rest right. Blank key is rejected. */
export const insertEntry = (m: UrlModel, i: number, key: string, value: string) => edit.insertEntry(m, i, key, value);
/** Move a query entry from `from` to `to` (both post-move positions). */
export const moveEntry = (m: UrlModel, from: number, to: number) => edit.moveEntry(m, from, to);
export const clearEntries = (m: UrlModel) => edit.clearEntries(m);

/**
 * Replace the host. The text is `host` or `host:port`, as the address bar
 * shows it: a port in the text replaces the URL's, and no port means none, so
 * switching `localhost:3000` to `example.com` drops the 3000. A text led by
 * `http://` or `https://` sets the scheme too; otherwise the scheme is kept.
 * User info, path, query and fragment are not touched; an invalid host, or a
 * URL whose prefix cannot be split into parts, is refused and the model left
 * alone.
 */
export function setHost(model: UrlModel, text: string): EditResult {
  const checked = normalizeHost(text);
  if (!checked.ok) return reject(checked.error);
  const parts = originParts(model);
  if (parts.length === 1 && parts[0]!.raw === model.prefix) return reject(FIXED_HOST);

  // The host as the target scheme normalises it (`:443` on https is no port
  // at all), which also refuses what the scheme cannot take, such as a port
  // on `file:`. Scheme, hostname and port are then set one by one, because
  // the `host` setter keeps an old port when the text carries none.
  const u = new URL(model.href);
  const scheme = checked.scheme || u.protocol;
  let wanted: URL;
  try {
    wanted = new URL(`${scheme}//${checked.host}/`);
  } catch {
    return reject(BAD_HOST);
  }
  u.protocol = scheme;
  u.hostname = wanted.hostname;
  u.port = wanted.port;
  if (u.protocol !== scheme || u.hostname !== wanted.hostname || u.port !== wanted.port) return reject(BAD_HOST);
  const userinfo = parts
    .filter((p) => p.role === 'userinfo')
    .map((p) => p.raw)
    .join('');
  model.prefix = u.protocol + '//' + userinfo + u.host;
  model.href = u.href;
  return OK;
}

// --- Export ---

/** A query as JSON: a key that repeats carries an array of its values. */
export type JsonQuery = Record<string, string | string[]>;

export interface UrlJson {
  path: string[];
  query: JsonQuery;
  hash?: { path: string[]; query: JsonQuery };
}

/**
 * The model as plain JSON, for Copy All: the decoded path segments in order,
 * and the query as an object where a key that repeats carries an array of its
 * values, so `tag=a&tag=b` is not flattened to the last one (F5). A hash-routed
 * URL carries the fragment's path and query the same way under `hash`.
 */
export function toJson(model: UrlModel): UrlJson {
  const makeQuery = (entries: Entry[]): JsonQuery => {
    // A null prototype so a key such as `__proto__` is an ordinary own property.
    const q: JsonQuery = Object.create(null);
    for (const { key, value } of entries) {
      const prev = q[key];
      if (!Object.hasOwn(q, key)) q[key] = value;
      else if (Array.isArray(prev)) prev.push(value);
      else q[key] = [prev!, value];
    }
    return q;
  };
  const out: UrlJson = {
    path: model.segments.map((s) => s.text),
    query: makeQuery(model.entries),
  };
  if (model.hashRoute) {
    out.hash = {
      path: model.hashRoute.segments.map((s) => s.text),
      query: makeQuery(model.hashRoute.entries),
    };
  }
  return out;
}

// --- Hash-route edits ---
//
// The same four grammar functions as above, but on model.hashRoute. They give
// a hash-routed URL - the SPA pattern where the whole route lives in the
// fragment - the same editability its regular path and query already have.

function noHashRoute(): EditResult {
  return reject('This URL has no hash route.');
}

/** Runs `fn` on the hash route, or refuses when the URL has none. */
const onRoute = (m: UrlModel, fn: (route: HashRoute) => EditResult): EditResult =>
  m.hashRoute ? fn(m.hashRoute) : noHashRoute();

// A hash route is not resolved by the URL parser, so `.` and `..` are kept as typed.
export const setHashSegment = (m: UrlModel, i: number, text: string) =>
  onRoute(m, (r) => edit.setSegment(r, i, text, false));
export const deleteHashSegment = (m: UrlModel, i: number) => onRoute(m, (r) => edit.deleteSegment(r, i));
export const addHashSegment = (m: UrlModel, text: string) =>
  onRoute(m, (r) => edit.insertSegment(r, r.segments.length, text, false));
export const insertHashSegment = (m: UrlModel, i: number, text: string) =>
  onRoute(m, (r) => edit.insertSegment(r, i, text, false));
export const moveHashSegment = (m: UrlModel, from: number, to: number) =>
  onRoute(m, (r) => edit.moveSegment(r, from, to));
export const setHashKey = (m: UrlModel, i: number, text: string) => onRoute(m, (r) => edit.setKey(r, i, text));
export const setHashValue = (m: UrlModel, i: number, text: string) => onRoute(m, (r) => edit.setValue(r, i, text));
export const deleteHashEntry = (m: UrlModel, i: number) => onRoute(m, (r) => edit.deleteEntry(r, i));
export const addHashEntry = (m: UrlModel, key: string, value: string) =>
  onRoute(m, (r) => edit.insertEntry(r, r.entries.length, key, value));
export const insertHashEntry = (m: UrlModel, i: number, key: string, value: string) =>
  onRoute(m, (r) => edit.insertEntry(r, i, key, value));
export const moveHashEntry = (m: UrlModel, from: number, to: number) => onRoute(m, (r) => edit.moveEntry(r, from, to));
export const clearHashEntries = (m: UrlModel) => onRoute(m, (r) => edit.clearEntries(r));

/** Replace the whole fragment with a free-text one; drops any hash-route structure. */
export function setHash(model: UrlModel, text: string): EditResult {
  const s = String(text ?? '');
  if (s === '') {
    model.hash = '';
    model.hashRoute = null;
    return OK;
  }
  // Store the fragment the way the browser will write it (`#a b` -> `#a%20b`).
  const withHash = new URL('http://x/' + (s.startsWith('#') ? s : '#' + s)).hash || '#';
  const route = parseHashRoute(withHash);
  if (route) {
    model.hash = '';
    model.hashRoute = route;
  } else {
    model.hash = withHash;
    model.hashRoute = null;
  }
  return OK;
}
