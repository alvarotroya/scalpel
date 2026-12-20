// Reading and writing the settings. They live in `chrome.storage.sync` so
// they follow the browser profile, and fall back to `chrome.storage.local`
// where sync is not available (Firefox without an add-on id, or a browser
// that refuses sync). The `chrome` object is passed in rather than read from
// the global, so the tests can hand in a fake one.

import { normalizeSettings, type Settings, STORAGE_KEY } from '../core/settings';

/** The callback form of a storage area, which Firefox and the fakes both offer. */
export interface StorageAreaLike {
  get(keys: string, callback: (items: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, callback: () => void): void;
  remove(keys: string, callback: () => void): void;
}

export type SettingsChanges = Record<string, { newValue?: unknown }>;
type ChangeListener = (changes: SettingsChanges, areaName: string) => void;

/** The part of the `chrome` object this module uses. The real one satisfies it. */
export interface StorageChrome {
  runtime?: { lastError?: { message?: string } };
  storage?: {
    sync?: StorageAreaLike;
    local?: StorageAreaLike;
    onChanged?: {
      addListener(callback: ChangeListener): void;
      removeListener(callback: ChangeListener): void;
    };
  };
}

/**
 * The storage area to use: sync where the browser offers it, local
 * otherwise. Null when there is no storage API at all (a stub, or a popup
 * opened as a plain page), in which case settings are the defaults.
 */
function areaOf(chrome: StorageChrome | null | undefined): StorageAreaLike | null {
  const storage = chrome?.storage;
  if (!storage) return null;
  return storage.sync || storage.local || null;
}

/** A callback-style storage call as a promise; a lastError rejects. */
function call<T>(chrome: StorageChrome, invoke: (done: (result: T) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    try {
      invoke((result) => {
        const err = chrome.runtime?.lastError;
        if (err) reject(new Error(err.message || String(err)));
        else resolve(result);
      });
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Read the settings. Sync is tried first; when it errors - Firefox reports
 * sync as unavailable this way rather than by leaving it undefined - or holds
 * none, local is read instead. Never rejects: unreadable settings are the defaults.
 */
export async function loadSettings(chrome: StorageChrome | null | undefined): Promise<Settings> {
  return (await loadSettingsWithArea(chrome)).settings;
}

/**
 * loadSettings, plus the area the settings live in: the one they were read
 * from, else the first one that answered (where a save would go). Null when
 * there is no storage at all.
 */
export async function loadSettingsWithArea(
  chrome: StorageChrome | null | undefined,
): Promise<{ settings: Settings; area: 'sync' | 'local' | null }> {
  const area = areaOf(chrome);
  if (!chrome || !area) return { settings: normalizeSettings(null), area: null };
  const local = chrome.storage?.local;
  const areas: ['sync' | 'local', StorageAreaLike][] = [[area === chrome.storage?.sync ? 'sync' : 'local', area]];
  if (local && area !== local) areas.push(['local', local]);
  let answered: 'sync' | 'local' | null = null;
  for (const [name, a] of areas) {
    try {
      const result = await call<Record<string, unknown> | undefined>(chrome, (done) => a.get(STORAGE_KEY, done));
      answered ??= name;
      if (result && result[STORAGE_KEY] !== undefined)
        return { settings: normalizeSettings(result[STORAGE_KEY]), area: name };
    } catch {
      // Try the next area.
    }
  }
  return { settings: normalizeSettings(null), area: answered };
}

/**
 * Write the settings, to sync when it takes them and to local otherwise - a
 * sync that refuses the write (its quota, say) counts as not taking them, and
 * then sync's older copy is removed so it cannot hide the local one. Resolves
 * to the name of the area that kept them; rejects only when neither would.
 */
export async function saveSettings(
  chrome: StorageChrome | null | undefined,
  settings: Settings,
): Promise<'sync' | 'local'> {
  const clean = normalizeSettings(settings);
  const area = areaOf(chrome);
  if (!chrome || !area) throw new Error('No storage available.');
  const local = chrome.storage?.local;
  const candidates: ['sync' | 'local', StorageAreaLike][] = [[area === chrome.storage?.sync ? 'sync' : 'local', area]];
  if (local && area !== local) candidates.push(['local', local]);
  let lastError: unknown = null;
  for (const [name, a] of candidates) {
    try {
      await call<void>(chrome, (done) => a.set({ [STORAGE_KEY]: clean }, done));
      if (a !== area) await call<void>(chrome, (done) => area.remove(STORAGE_KEY, done)).catch(() => {});
      return name;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/**
 * Subscribe to storage-side changes to the settings, from any surface (the
 * options page writing while the popup is open, or sync pushing an update
 * from another device). The listener fires with the new settings.
 */
export function onSettingsChanged(
  chrome: StorageChrome | null | undefined,
  listener: (settings: Settings) => void,
): () => void {
  const onChanged = chrome?.storage?.onChanged;
  if (!onChanged) return () => {};
  const handler: ChangeListener = (changes, _area) => {
    if (!(STORAGE_KEY in changes)) return;
    const next = changes[STORAGE_KEY]!.newValue;
    // A removal is the fallback save clearing sync's copy, not a reset; the settings live on in local.
    if (next === undefined) return;
    listener(normalizeSettings(next));
  };
  onChanged.addListener(handler);
  return () => onChanged.removeListener(handler);
}
