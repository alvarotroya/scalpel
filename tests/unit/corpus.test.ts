// The golden corpus: real-world URL shapes in tests/fixtures/*.jsonl, one JSON
// object per line, so a new case is one line. `pnpm test:golden` (UPDATE_GOLDEN=1)
// fills in the `tokens` field of urls.jsonl after a deliberate change; review
// the diff before committing it.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import * as model from '../../src/core/url-model';
import { tokenize } from '../../src/core/url-tokens';

const fixtures = path.resolve(import.meta.dirname, '../fixtures');

function readJsonl<T>(name: string): T[] {
  return readFileSync(path.join(fixtures, name), 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line, i) => {
      try {
        return JSON.parse(line) as T;
      } catch {
        throw new Error(`${name}:${i + 1} is not valid JSON`);
      }
    });
}

interface UrlCase {
  note: string;
  url: string;
  /** What Scalpel shows, when it deliberately differs from the browser's `new URL(url).href`. */
  built?: string;
  /** `role raw` for every token, as tokenize lays them over the URL. */
  tokens?: string[];
}

interface EditCase {
  note: string;
  url: string;
  edit: keyof typeof EDITS;
  args: unknown[];
  expect?: string;
  error?: string;
}

const EDITS = {
  setSegment: model.setSegment,
  deleteSegment: model.deleteSegment,
  insertSegment: model.insertSegment,
  moveSegment: model.moveSegment,
  setKey: model.setKey,
  setValue: model.setValue,
  deleteEntry: model.deleteEntry,
  addEntry: model.addEntry,
  insertEntry: model.insertEntry,
  moveEntry: model.moveEntry,
  clearEntries: model.clearEntries,
  setHost: model.setHost,
  setHashSegment: model.setHashSegment,
  deleteHashSegment: model.deleteHashSegment,
  setHashKey: model.setHashKey,
  setHashValue: model.setHashValue,
  deleteHashEntry: model.deleteHashEntry,
  setHash: model.setHash,
} as const;

const urlCases = readJsonl<UrlCase>('urls.jsonl');

describe('urls.jsonl', () => {
  for (const c of urlCases) {
    test(c.note, () => {
      const want = c.built ?? new URL(c.url).href;
      const result = tokenize(c.url);
      if (!result.ok) throw new Error(result.error);
      expect(result.text).toBe(want);
      expect(result.tokens.map((t) => t.raw).join(''), 'the tokens tile the text').toBe(want);
      const tokens = result.tokens.map((t) => `${t.role} ${t.raw}`);
      if (process.env.UPDATE_GOLDEN === '1') c.tokens = tokens;
      else expect(tokens).toEqual(c.tokens);
    });
  }
});

afterAll(() => {
  if (process.env.UPDATE_GOLDEN !== '1') return;
  writeFileSync(path.join(fixtures, 'urls.jsonl'), `${urlCases.map((c) => JSON.stringify(c)).join('\n')}\n`);
});

describe('edits.jsonl', () => {
  for (const c of readJsonl<EditCase>('edits.jsonl')) {
    test(c.note, () => {
      const m = model.parseUrl(c.url);
      if (!m) throw new Error(`not a URL: ${c.url}`);
      const before = model.buildUrl(m);
      const edit = EDITS[c.edit] as (m: model.UrlModel, ...args: unknown[]) => model.EditResult;
      if (!edit) throw new Error(`unknown edit ${c.edit}`);
      const result = edit(m, ...c.args);
      if (c.error !== undefined) {
        expect(result).toEqual({ ok: false, error: c.error });
        expect(model.buildUrl(m), 'a rejected edit leaves the model alone').toBe(before);
      } else {
        expect(result).toEqual({ ok: true });
        expect(model.buildUrl(m)).toBe(c.expect);
        expect(new URL(model.buildUrl(m)).href, 'the browser keeps the result as it is').toBe(c.expect);
      }
    });
  }
});
