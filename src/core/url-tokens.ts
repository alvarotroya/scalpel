// A map from each part of a URL to the exact character range it occupies in
// the URL string. Selecting a part, highlighting it in place, copying a piece
// out and typing over a piece all need to know where a part starts and ends,
// and url-model.ts does not say.
//
// Nothing here parses or rebuilds a URL: the model does both. A token list is
// laid over `buildUrl(model)`, so its offsets are guaranteed to line up with
// the text the popup shows, and for every URL that survives the model's round
// trip - which is every URL url-model.test.ts covers - that text is byte for
// byte the input.
//
// A token is one part of the URL plus where it lives:
//
//   role    scheme | userinfo | host | port | sep | seg | qmark | key | eq |
//           val | amp | hash
//           - plus, when the fragment is a SPA route (model.hashRoute):
//           hashprefix | hashsep | hashseg | hashqmark | hashkey | hasheq |
//           hashval | hashamp
//   group   origin | path | query | hash
//   raw     the characters as they appear in the URL
//   text    the decoded characters, for display and for editing
//   start   character offset in the text (inclusive)
//   end     character offset in the text (exclusive)
//   index   position among siblings: the segment or entry index in the model
//   id      stable within one tokenisation: `seg-2`, `key-0`, `val-0`, ...
//
// Punctuation (`isPunct`) is a token too, so the tokens cover the text with
// no gaps. Editability is the popup's decision, by role.

import { buildUrl, originParts, parseUrl, safeDecode, type UrlModel } from './url-model';

export type Role =
  | 'scheme'
  | 'userinfo'
  | 'host'
  | 'port'
  | 'sep'
  | 'seg'
  | 'qmark'
  | 'key'
  | 'eq'
  | 'val'
  | 'amp'
  | 'hash'
  | 'hashprefix'
  | 'hashsep'
  | 'hashseg'
  | 'hashqmark'
  | 'hashkey'
  | 'hasheq'
  | 'hashval'
  | 'hashamp';

export type Group = 'origin' | 'path' | 'query' | 'hash';

export interface Token {
  role: Role;
  group: Group;
  raw: string;
  text: string;
  start: number;
  end: number;
  /** The segment or entry index in the model; undefined for punctuation, origin parts and a plain hash. */
  index: number | undefined;
  id: string;
}

export interface Tokenized {
  text: string;
  tokens: Token[];
}

export type TokenizeResult = ({ ok: true; model: UrlModel } & Tokenized) | { ok: false; error: string };

/** What to call a part in a label or tooltip. */
export const ROLE_LABEL: Record<Role, string> = {
  scheme: 'scheme',
  userinfo: 'user info',
  host: 'host',
  port: 'port',
  sep: 'separator',
  seg: 'path segment',
  qmark: 'separator',
  key: 'param name',
  eq: 'separator',
  val: 'param value',
  amp: 'separator',
  hash: 'fragment',
  hashprefix: 'fragment route marker',
  hashsep: 'separator',
  hashseg: 'fragment path segment',
  hashqmark: 'separator',
  hashkey: 'fragment param name',
  hasheq: 'separator',
  hashval: 'fragment param value',
  hashamp: 'separator',
};

const PUNCT = new Set<Role>(['scheme', 'sep', 'qmark', 'eq', 'amp',
  'hashprefix', 'hashsep', 'hashqmark', 'hasheq', 'hashamp']);

/** Punctuation: the characters between parts, never a part themselves. */
export function isPunct(role: Role): boolean {
  return PUNCT.has(role);
}

/** Lay tokens over a model. The model is read, never changed. */
export function tokenizeModel(model: UrlModel): Tokenized {
  const tokens: Token[] = [];
  let pos = 0;

  const push = (role: Role, raw: string, group: Group, extra: { text?: string; index?: number } = {}) => {
    const token: Token = {
      role,
      group,
      raw,
      text: extra.text !== undefined ? extra.text : raw,
      start: pos,
      end: pos + raw.length,
      index: extra.index,
      id: `${role}-${extra.index ?? tokens.length}`,
    };
    tokens.push(token);
    pos = token.end;
  };

  for (const { role, raw } of originParts(model)) push(role, raw, 'origin');

  // Path. An empty path is still a `/`, and an empty segment (`/a//b`) is a
  // real, zero-width token so its index stays right. An opaque path
  // (`about:config`) has no leading `/`.
  if (model.segments.length === 0) {
    if (!model.opaquePath) push('sep', '/', 'path');
  } else {
    model.segments.forEach((seg, index) => {
      if (index > 0 || !model.opaquePath) push('sep', '/', 'path');
      push('seg', seg.raw, 'path', { text: seg.text, index });
    });
    if (model.trailingSlash) push('sep', '/', 'path');
  }

  // Query. A bare flag has a key and nothing else; a bare `?` is only its mark.
  if (model.hasQuery) push('qmark', '?', 'query');
  if (model.entries.length > 0) {
    model.entries.forEach((entry, index) => {
      if (index > 0) push('amp', '&', 'query');
      push('key', entry.rawKey, 'query', { text: entry.key, index });
      if (entry.rawValue !== null) {
        push('eq', '=', 'query');
        push('val', entry.rawValue, 'query', { text: entry.value, index });
      }
    });
  }

  if (model.hashRoute) {
    const hr = model.hashRoute;
    push('hashprefix', hr.prefix, 'hash');
    hr.segments.forEach((seg, index) => {
      if (index > 0) push('hashsep', '/', 'hash');
      push('hashseg', seg.raw, 'hash', { text: seg.text, index });
    });
    if (hr.trailingSlash && hr.segments.length > 0) push('hashsep', '/', 'hash');
    if (hr.hasQuery) push('hashqmark', '?', 'hash');
    if (hr.entries.length > 0) {
      hr.entries.forEach((entry, index) => {
        if (index > 0) push('hashamp', '&', 'hash');
        push('hashkey', entry.rawKey, 'hash', { text: entry.key, index });
        if (entry.rawValue !== null) {
          push('hasheq', '=', 'hash');
          push('hashval', entry.rawValue, 'hash', { text: entry.value, index });
        }
      });
    }
  } else if (model.hash) {
    push('hash', model.hash, 'hash', { text: safeDecode(model.hash.slice(1)) });
  }

  return { text: buildUrl(model), tokens };
}

/** Parse a URL and lay tokens over it. */
export function tokenize(url: string): TokenizeResult {
  const model = parseUrl(url);
  if (!model) return { ok: false, error: 'Not a URL.' };
  return { ok: true, model, ...tokenizeModel(model) };
}

/**
 * The token containing a character offset. A tie at a boundary goes to the
 * token that starts there; the very end of the text belongs to the last one.
 */
export function tokenAt(tokens: readonly Token[], offset: number): Token | null {
  return tokens.find(t => offset >= t.start && offset < t.end)
    || tokens.find(t => offset === t.end)
    || null;
}

/**
 * Every token the range [from, to) touches, in order.
 *
 * A caret - a zero-width range - touches one token. When that one is
 * punctuation but a real part ends exactly there, the part wins: after typing
 * at the end of a value the caret sits on the `&`, and the user is still
 * working on the value.
 */
export function tokensIn(tokens: readonly Token[], from: number, to: number): Token[] {
  if (from === to) {
    const here = tokenAt(tokens, from);
    if (here && isPunct(here.role)) {
      const before = tokens.find(t => t.end === from && !isPunct(t.role));
      if (before) return [before];
    }
    return here ? [here] : [];
  }
  return tokens.filter(t => t.start < to && t.end > from);
}

/** The character range covering a whole group, e.g. the entire query. */
export function groupRange(tokens: readonly Token[], group: Group): { start: number; end: number } | null {
  const inGroup = tokens.filter(t => t.group === group);
  if (inGroup.length === 0) return null;
  return { start: inGroup[0]!.start, end: inGroup[inGroup.length - 1]!.end };
}
