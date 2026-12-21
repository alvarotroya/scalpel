// What the popup may do with each kind of part, and how it names them.

import { decodeQueryPart, safeDecode } from '../../src/core/url-model';
import { isPunct, ROLE_LABEL, type Role, type Token, type Tokenized } from '../../src/core/url-tokens';
import { plainText } from '../../src/core/value-inspect';

export const EDITABLE: ReadonlySet<Role> = new Set<Role>([
  'seg',
  'key',
  'val',
  'host',
  'hash',
  'hashseg',
  'hashkey',
  'hashval',
]);
export const DELETABLE: ReadonlySet<Role> = new Set<Role>(['seg', 'key', 'val', 'hashseg', 'hashkey', 'hashval']);
// Parts for which "Copy URL until here" is meaningful: parts that have a
// position in the URL beyond the host. The host, port and user info are at the
// origin, so a copy ending there is just the origin, which is nothing new.
export const COPY_UNTIL_HERE: ReadonlySet<Role> = new Set<Role>([
  'seg',
  'key',
  'val',
  'hash',
  'hashseg',
  'hashkey',
  'hashval',
]);
export const CANNOT_EDIT = "Can't edit this page.";

export function tokenById(tok: Tokenized, id: string | null | undefined): Token | null {
  return tok.tokens.find((t) => t.id === id) || null;
}

/** The tokens that are parts, not punctuation. */
export function parts(tok: Tokenized): Token[] {
  return tok.tokens.filter((t) => !isPunct(t.role));
}

export function isEditable(t: Token): boolean {
  return EDITABLE.has(t.role);
}

export function decoderOf(t: Token): (raw: string) => string {
  // The query and the hash-route query read `+` as a space, the way a form
  // would send it; a path segment or the fragment keep it a plus.
  return t.group === 'query' || t.role === 'hashkey' || t.role === 'hashval' ? decodeQueryPart : safeDecode;
}

/** The most readable form of a part, for "Copy decoded". */
export function plainOf(t: Token): string {
  return plainText(t.raw, decoderOf(t));
}

export function keyOf(tok: Tokenized, role: 'key' | 'hashkey', index: number | undefined): Token | undefined {
  return tok.tokens.find((t) => t.role === role && t.index === index);
}

/** How a screen reader names a part, e.g. "value of id". */
export function accessibleName(tok: Tokenized, t: Token): string {
  const n = (t.index ?? 0) + 1;
  if (t.role === 'seg') return `path segment ${n}`;
  if (t.role === 'key') return `name of parameter ${n}`;
  if (t.role === 'val') return `value of ${keyOf(tok, 'key', t.index)?.text || `parameter ${n}`}`;
  if (t.role === 'hashseg') return `fragment path segment ${n}`;
  if (t.role === 'hashkey') return `name of fragment parameter ${n}`;
  if (t.role === 'hashval') return `value of ${keyOf(tok, 'hashkey', t.index)?.text || `fragment parameter ${n}`}`;
  return ROLE_LABEL[t.role];
}
