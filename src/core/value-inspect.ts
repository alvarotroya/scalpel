// What a value really is, peeled one layer at a time: percent-encoding, then
// base64, then JSON, plus a JWT and a nested URL recognised on the way. The
// popup asks for `plainText(raw, decode)` to get the most human form of a
// value for "Copy decoded".
//
// Read-only: an edit re-encodes just the percent layer (see url-model.ts);
// re-packing an edited JSON body back into base64 is not built.

import { decodeQueryPart } from './url-model';

// Long enough that a plain word is unlikely to qualify, and only the base64
// and base64url alphabets.
const B64 = /^[A-Za-z0-9+/_-]{12,}={0,2}$/;

function tryBase64(s: string): string | null {
  if (!B64.test(s)) return null;
  try {
    const binary = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    // Only call it base64 if what comes out is plausible UTF-8 text; fatal throws on anything else.
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    if (decoded.length < 4) return null;
    if (/[^\t\n\r\P{Cc}]/u.test(decoded)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function tryJson(s: string): string | null {
  const t = s.trim();
  if (!/^[[{]/.test(t)) return null;
  try {
    return JSON.stringify(JSON.parse(t), null, 2);
  } catch {
    return null;
  }
}

const NESTED_URL = /^https?:\/\/\S+$/i;

/**
 * The most human form of a value: percent-decoded, then (if it looks like
 * one) read as a nested URL, a JWT's header + payload, base64, or JSON.
 * Decoding never throws; a layer that does not apply is skipped.
 *
 * The percent step decodes the way the part's own section does: a query part
 * reads `+` as a space, a path segment or fragment keeps it a plus. Pass
 * `safeDecode` for those.
 */
export function plainText(raw: string, decode: (raw: string) => string = decodeQueryPart): string {
  let current = decode(raw);

  if (NESTED_URL.test(current.trim())) return current;

  const jwtParts = current.split('.');
  if (jwtParts.length === 3) {
    const head = tryBase64(jwtParts[0]!);
    const body = tryBase64(jwtParts[1]!);
    if (head && body && tryJson(head) && tryJson(body)) {
      return [tryJson(head), tryJson(body)].join('\n---\n');
    }
  }

  const b64 = tryBase64(current);
  if (b64) current = b64;

  const json = tryJson(current);
  if (json) current = json;

  return current;
}

/** A decoded JWT: its header and payload as parsed JSON objects. */
export interface JwtParts {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
}

const asObject = (text: string | null): Record<string, unknown> | null => {
  if (!text) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * The header and claims of a value that is a JWT (three dot-separated parts,
 * the first two base64url JSON objects), or null. The signature is not
 * checked: this is for reading a token, not trusting it.
 */
export function decodeJwt(raw: string, decode: (raw: string) => string = decodeQueryPart): JwtParts | null {
  const parts = decode(raw).trim().split('.');
  if (parts.length !== 3) return null;
  const header = asObject(tryBase64(parts[0]!));
  const payload = asObject(tryBase64(parts[1]!));
  return header && payload ? { header, payload } : null;
}
