// Appearance preferences and the storage fallback from sync to local,
// driven by a fake chrome object.

import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  loadSettings,
  loadSettingsWithArea,
  onSettingsChanged,
  type SettingsChanges,
  type StorageChrome,
  saveSettings,
} from '../../src/browser/storage';
import {
  CLICK_WAIT_MS,
  clickDelay,
  CUSTOM_CSS_MAX,
  DEFAULT_SETTINGS,
  normalizeSettings,
  type Settings,
  STORAGE_KEY,
} from '../../src/core/settings';

// --- storage key ---

test('STORAGE_KEY stays "settings" so saved settings survive the rename', () => {
  assert.equal(STORAGE_KEY, 'settings');
});

// --- normalizeSettings ---

const DEFAULT_CLICKS = { single: 'copy', double: 'edit', triple: 'edit-full-url' };
const DEFAULT_GAP = { size: 8, debounceMs: 280 };

test('normalizeSettings keeps a valid theme, icon style, and custom CSS', () => {
  assert.deepEqual(normalizeSettings({ theme: 'midnight', iconStyle: 'hover', customCss: '/* hi */' }), {
    theme: 'midnight',
    iconStyle: 'hover',
    customCss: '/* hi */',
    clicks: DEFAULT_CLICKS,
    gap: DEFAULT_GAP,
    popupSize: null,
    keepEditing: false,
  });
});

test('normalizeSettings accepts the newer theme ids', () => {
  for (const id of ['tokyonight', 'dracula', 'nord', 'gruvbox', 'catppuccin-latte', 'system']) {
    assert.equal(normalizeSettings({ theme: id }).theme, id);
  }
});

test('normalizeSettings falls back on an unknown theme or icon style', () => {
  assert.deepEqual(normalizeSettings({ theme: 'nope', iconStyle: 'nope' }), DEFAULT_SETTINGS);
});

test('normalizeSettings drops unknown fields such as a legacy groups list', () => {
  const stored = { theme: 'paper', iconStyle: 'hover', groups: [['a.com', 'b.com']], extra: 42 };
  assert.deepEqual(normalizeSettings(stored), {
    theme: 'paper',
    iconStyle: 'hover',
    customCss: '',
    clicks: DEFAULT_CLICKS,
    gap: DEFAULT_GAP,
    popupSize: null,
    keepEditing: false,
  });
});

test('normalizeSettings clamps gap size and debounce to their bounds', () => {
  assert.deepEqual(normalizeSettings({ gap: { size: 0, debounceMs: -50 } }).gap, { size: 4, debounceMs: 0 });
  assert.deepEqual(normalizeSettings({ gap: { size: 999, debounceMs: 99999 } }).gap, { size: 24, debounceMs: 1000 });
  assert.deepEqual(normalizeSettings({ gap: { size: 'nope', debounceMs: 'nope' } }).gap, DEFAULT_GAP);
  assert.deepEqual(normalizeSettings({ gap: { size: null, debounceMs: '' } }).gap, DEFAULT_GAP);
  assert.deepEqual(normalizeSettings({ gap: { size: '12', debounceMs: true } }).gap, {
    size: 12,
    debounceMs: DEFAULT_GAP.debounceMs,
  });
  assert.equal(normalizeSettings({ popupSize: { width: null, height: 400 } }).popupSize, null);
  assert.deepEqual(normalizeSettings({ gap: { size: 12.6, debounceMs: 199.4 } }).gap, { size: 13, debounceMs: 199 });
});

test('normalizeSettings accepts a valid clicks config and falls back on garbage', () => {
  assert.deepEqual(normalizeSettings({ clicks: { single: 'edit', double: 'copy', triple: 'none' } }).clicks, {
    single: 'edit',
    double: 'copy',
    triple: 'none',
  });
  assert.deepEqual(normalizeSettings({ clicks: { single: 'bogus', double: 'edit', triple: 42 } }).clicks, {
    single: 'copy',
    double: 'edit',
    triple: 'edit-full-url',
  });
});

test('normalizeSettings with no input returns the defaults', () => {
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings(undefined), DEFAULT_SETTINGS);
});

test('normalizeSettings drops a non-string customCss and defaults to empty', () => {
  for (const bad of [42, true, null, {}, ['x']]) {
    assert.equal(normalizeSettings({ customCss: bad }).customCss, '');
  }
});

test('normalizeSettings truncates an oversized customCss at the cap', () => {
  const oversized = 'a'.repeat(CUSTOM_CSS_MAX + 1000);
  const clean = normalizeSettings({ customCss: oversized });
  assert.equal(clean.customCss.length, CUSTOM_CSS_MAX);
});

test('normalizeSettings caps customCss by UTF-8 bytes without splitting a character', () => {
  const clean = normalizeSettings({ customCss: '→'.repeat(CUSTOM_CSS_MAX) }); // 3 bytes each
  assert.equal(clean.customCss, '→'.repeat(Math.floor(CUSTOM_CSS_MAX / 3)));
  const emoji = normalizeSettings({ customCss: `a${'🎉'.repeat(CUSTOM_CSS_MAX)}` }).customCss; // 4 bytes each
  assert.equal(new TextEncoder().encode(emoji).length, 1 + 4 * Math.floor((CUSTOM_CSS_MAX - 1) / 4));
  assert.ok(emoji.isWellFormed());
});

test('a popup size is clamped to the popup bounds; anything else is the default', () => {
  assert.deepEqual(normalizeSettings({ popupSize: { width: 640.4, height: 420 } }).popupSize, {
    width: 640,
    height: 420,
  });
  assert.deepEqual(normalizeSettings({ popupSize: { width: 100, height: 9999 } }).popupSize, {
    width: 480,
    height: 600,
  });
  assert.equal(normalizeSettings({ popupSize: { width: 'wide', height: 400 } }).popupSize, null);
  assert.equal(normalizeSettings({ popupSize: 'big' }).popupSize, null);
  assert.equal(normalizeSettings({}).popupSize, null);
});

test('the defaults have no tray and are frozen', () => {
  assert.deepEqual(DEFAULT_SETTINGS, {
    theme: 'system',
    iconStyle: 'off',
    customCss: '',
    clicks: DEFAULT_CLICKS,
    gap: DEFAULT_GAP,
    popupSize: null,
    keepEditing: false,
  });
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS));
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.clicks));
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.gap));
});

// --- Storage ---

// The fakes are loosely typed: they implement only what each test needs and
// are handed to the storage functions through a cast.
type Store = Record<string, unknown>;
type Callback = (result?: unknown) => void;
interface FakeChrome {
  runtime: { lastError?: { message: string } };
  storage: { sync?: unknown; local?: unknown };
}

/** A chrome.storage area that behaves like the real one, or fails on demand. */
function fakeArea(store: Store, { fail = false } = {}) {
  return {
    get(key: string, cb: Callback) {
      if (fail) {
        chromeStub.runtime.lastError = { message: 'sync is unavailable' };
        cb(undefined);
        chromeStub.runtime.lastError = undefined;
        return;
      }
      cb({ [key]: store[key] });
    },
    set(items: Store, cb: Callback) {
      if (fail) {
        chromeStub.runtime.lastError = { message: 'sync is unavailable' };
        cb();
        chromeStub.runtime.lastError = undefined;
        return;
      }
      Object.assign(store, items);
      cb();
    },
  };
}

let chromeStub: FakeChrome;
function fakeChrome({ sync = true, syncFails = false, local = true } = {}) {
  const stores: { sync: Store; local: Store } = { sync: {}, local: {} };
  chromeStub = { runtime: {}, storage: {} };
  if (sync) chromeStub.storage.sync = fakeArea(stores.sync, { fail: syncFails });
  if (local) chromeStub.storage.local = fakeArea(stores.local);
  return { chrome: chromeStub as StorageChrome, stores };
}

const PICKED: Settings = {
  theme: 'tokyonight',
  iconStyle: 'hover',
  customCss: ':root { --mauve: hotpink; }',
  clicks: { single: 'copy', double: 'edit', triple: 'edit-full-url' },
  gap: DEFAULT_GAP,
  popupSize: { width: 640, height: 420 },
  keepEditing: true,
};

test('settings round trip through sync', async () => {
  const { chrome, stores } = fakeChrome();
  assert.equal(await saveSettings(chrome, PICKED), 'sync');
  assert.deepEqual(stores.sync[STORAGE_KEY], PICKED);
  assert.deepEqual(stores.local, {});
  assert.deepEqual(await loadSettings(chrome), PICKED);
});

test('local is used when sync is missing', async () => {
  const { chrome, stores } = fakeChrome({ sync: false });
  assert.equal(await saveSettings(chrome, PICKED), 'local');
  assert.deepEqual(stores.local[STORAGE_KEY], PICKED);
  assert.deepEqual(await loadSettings(chrome), PICKED);
});

test('local is used when sync errors', async () => {
  const { chrome, stores } = fakeChrome({ syncFails: true });
  assert.equal(await saveSettings(chrome, PICKED), 'local');
  assert.deepEqual(stores.sync, {});
  assert.deepEqual(await loadSettings(chrome), PICKED);
});

test('settings saved to local after sync refuses the write are the ones loaded', async () => {
  const stores = {
    sync: {
      [STORAGE_KEY]: {
        theme: 'catppuccin',
        iconStyle: 'hover',
        customCss: '',
        clicks: DEFAULT_CLICKS,
        gap: DEFAULT_GAP,
      },
    },
    local: {},
  };
  const chrome: FakeChrome = { runtime: {}, storage: {} };
  const area = (store: Store) => ({
    get(key: string, cb: Callback) {
      cb(key in store ? { [key]: store[key] } : {});
    },
    set(items: Store, cb: Callback) {
      Object.assign(store, items);
      cb();
    },
    remove(key: string, cb: Callback) {
      delete store[key];
      cb();
    },
  });
  chrome.storage.sync = {
    ...area(stores.sync),
    set(_items: Store, cb: Callback) {
      chrome.runtime.lastError = { message: 'QUOTA_BYTES_PER_ITEM quota exceeded' };
      cb();
      chrome.runtime.lastError = undefined;
    },
  };
  chrome.storage.local = area(stores.local);
  assert.equal(await saveSettings(chrome as StorageChrome, PICKED), 'local');
  assert.deepEqual(stores.sync, {});
  assert.deepEqual(await loadSettings(chrome as StorageChrome), PICKED);
});

test('local is read when sync answers with nothing', async () => {
  const { chrome, stores } = fakeChrome();
  stores.local[STORAGE_KEY] = PICKED;
  assert.deepEqual(await loadSettings(chrome), PICKED);
});

test('loading with nothing stored, or no storage at all, gives the defaults', async () => {
  assert.deepEqual(await loadSettings(fakeChrome().chrome), DEFAULT_SETTINGS);
  assert.deepEqual(await loadSettings({ runtime: {} }), DEFAULT_SETTINGS);
  assert.deepEqual(await loadSettings(undefined), DEFAULT_SETTINGS);
});

test('saving cleans what it is given; legacy keys are dropped', async () => {
  const { chrome, stores } = fakeChrome();
  await saveSettings(chrome, {
    theme: 'midnight',
    iconStyle: 'menu',
    customCss: '',
    groups: [['a', 'b']],
    extra: true,
  } as unknown as Settings);
  assert.deepEqual(stores.sync[STORAGE_KEY], {
    theme: 'midnight',
    iconStyle: 'menu',
    customCss: '',
    clicks: DEFAULT_CLICKS,
    gap: DEFAULT_GAP,
    popupSize: null,
    keepEditing: false,
  });
});

test('saving with no storage rejects', async () => {
  await assert.rejects(saveSettings({ runtime: {} }, PICKED));
});

test('keepEditing is on only for a literal true', () => {
  assert.equal(normalizeSettings({}).keepEditing, false);
  assert.equal(normalizeSettings({ keepEditing: true }).keepEditing, true);
  assert.equal(normalizeSettings({ keepEditing: 'true' }).keepEditing, false);
  assert.equal(normalizeSettings({ keepEditing: 1 }).keepEditing, false);
});

test('the area the settings live in is reported: local after a fallback, local when sync errors', async () => {
  const synced = fakeChrome();
  await saveSettings(synced.chrome, PICKED);
  assert.equal((await loadSettingsWithArea(synced.chrome)).area, 'sync');
  const fellBack = fakeChrome();
  fellBack.stores.local[STORAGE_KEY] = PICKED;
  assert.deepEqual(await loadSettingsWithArea(fellBack.chrome), { settings: PICKED, area: 'local' });
  assert.equal((await loadSettingsWithArea(fakeChrome({ syncFails: true }).chrome)).area, 'local');
  assert.equal((await loadSettingsWithArea(fakeChrome().chrome)).area, 'sync');
  assert.equal((await loadSettingsWithArea(undefined)).area, null);
});

test('a change that removes the settings (the fallback clearing sync) is ignored, not read as defaults', () => {
  let fire: (changes: SettingsChanges, area: string) => void = () => {};
  const chrome: StorageChrome = {
    storage: {
      onChanged: {
        addListener: (cb) => {
          fire = cb;
        },
        removeListener: () => {},
      },
    },
  };
  const seen: Settings[] = [];
  onSettingsChanged(chrome, (next) => seen.push(next));
  fire({ [STORAGE_KEY]: { newValue: PICKED } }, 'local');
  fire({ [STORAGE_KEY]: {} }, 'sync');
  assert.deepEqual(seen, [PICKED]);
});

test('a click waits only when a further click count has an action', () => {
  const clicks = (double: string, triple: string) => ({ single: 'copy', double, triple }) as Settings['clicks'];
  assert.equal(clickDelay(1, clicks('edit', 'edit-full-url')), CLICK_WAIT_MS);
  assert.equal(clickDelay(1, clicks('none', 'none')), 0);
  assert.equal(clickDelay(1, clicks('none', 'edit')), CLICK_WAIT_MS);
  assert.equal(clickDelay(2, clicks('edit', 'none')), 0);
  assert.equal(clickDelay(2, clicks('edit', 'copy')), CLICK_WAIT_MS);
  assert.equal(clickDelay(3, clicks('edit', 'copy')), 0);
});
