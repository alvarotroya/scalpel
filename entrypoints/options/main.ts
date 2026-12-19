// A single-column settings page served in its own tab. Every control saves
// itself: a theme card on click, a tray radio on change, the custom CSS with
// a 400 ms debounce. No Save button anywhere.

import '../../src/ui/styles.css';
import { loadSettings, loadSettingsWithArea, onSettingsChanged, saveSettings } from '../../src/browser/storage';
import {
  CLICK_ACTIONS,
  type ClickAction,
  type Clicks,
  CUSTOM_CSS_MAX,
  clipCustomCss,
  type Gap,
  ICON_STYLES,
  type IconStyle,
  normalizeSettings,
  type Settings,
} from '../../src/core/settings';
import { applyLook } from '../../src/ui/look';
import { SYSTEM_THEME, THEMES, type Theme } from '../../src/ui/themes';

const CLICK_LABELS: Record<ClickAction, string> = {
  copy: 'Copy the part',
  edit: 'Edit the part',
  'edit-full-url': 'Edit full URL in the bar',
  none: 'Do nothing',
};

// Variables worth advertising in the "Variables you can override" table.
// Kept short on purpose: an exhaustive list would be noise.
const VARS: [string, string][] = [
  ['--base', 'Page background'],
  ['--mantle', 'URL bar and row background'],
  ['--text', 'Primary text'],
  ['--muted', 'Secondary text (labels, hints)'],
  ['--mauve', 'Accent (focus, header)'],
  ['--blue', 'Query parameter names, hash prefix'],
  ['--green', 'Query parameter values, success toast'],
  ['--peach', 'Path segments'],
  ['--red', 'Destructive actions, errors'],
];

const GAP_SLIDERS: { key: keyof Gap; fmt: (n: number) => string }[] = [
  { key: 'size', fmt: (n) => `${n} px` },
  { key: 'debounceMs', fmt: (n) => `${n} ms` },
];

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from the page`);
  return node as T;
}

let summaryTimer: ReturnType<typeof setTimeout> | undefined;
let cssTimer: ReturnType<typeof setTimeout> | undefined;

// --- Theme grid ---

function themeCard(id: string, label: string, kind: string, current: string, palette: string[]): HTMLLabelElement {
  const card = document.createElement('label');
  card.className = 'theme-card';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'theme';
  input.value = id;
  input.dataset.testid = `theme-${id}`;
  input.checked = id === current;
  input.addEventListener('change', () => {
    document.documentElement.dataset.theme = id;
    save({ theme: id });
  });
  const swatch = document.createElement('span');
  swatch.className = 'theme-swatch';
  for (const color of palette) {
    const chip = document.createElement('i');
    chip.style.background = color;
    swatch.append(chip);
  }
  const text = document.createElement('span');
  text.className = 'theme-label';
  text.append(label);
  const kindTag = document.createElement('span');
  kindTag.className = 'theme-kind';
  kindTag.textContent = kind;
  text.append(kindTag);
  card.append(input, swatch, text);
  return card;
}

function paletteOf(id: string): Theme['palette'] {
  const theme = THEMES.find((t) => t.id === id);
  if (!theme) throw new Error(`Unknown theme ${id}`);
  return theme.palette;
}

function renderThemes(current: string): void {
  const panel = byId('themes');
  panel.replaceChildren();
  const addSection = (title: string, cards: HTMLElement[]) => {
    const h = document.createElement('h3');
    h.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'theme-grid';
    grid.append(...cards);
    panel.append(h, grid);
  };
  const paper = paletteOf('paper');
  const graphite = paletteOf('graphite');
  addSection('Automatic', [
    themeCard(SYSTEM_THEME.id, SYSTEM_THEME.label, 'auto', current, [paper.base, graphite.base, paper.mauve, graphite.mauve]),
  ]);
  const swatches = (t: Theme) => [t.palette.base, t.palette.text, t.palette.mauve, t.palette.green];
  addSection(
    'Dark',
    THEMES.filter((t) => t.kind === 'dark').map((t) => themeCard(t.id, t.label, 'dark', current, swatches(t))),
  );
  addSection(
    'Light',
    THEMES.filter((t) => t.kind === 'light').map((t) => themeCard(t.id, t.label, 'light', current, swatches(t))),
  );
}

// --- Status line ---

function showSummary(text: string, kind?: 'saved' | 'failed'): void {
  const node = byId('summary');
  node.className = `summary${kind ? ` ${kind}` : ''}`;
  node.textContent = text;
  clearTimeout(summaryTimer);
  if (kind === 'saved') {
    summaryTimer = setTimeout(() => {
      node.textContent = '';
    }, 1500);
  }
}

function showWhere(area: 'sync' | 'local'): void {
  byId('where').textContent =
    area === 'sync'
      ? "Settings are kept in your browser profile's synced extension storage, so they follow you to other devices signed in to the same profile."
      : 'Settings are kept on this device only: synced extension storage is not available here.';
}

// --- Save ---

let saving: Promise<void> = Promise.resolve();

/** Saves are queued, so two quick ones cannot read the same old settings and lose a change. */
function save(patch: Partial<Settings>): Promise<void> {
  saving = saving.then(() => saveNow(patch));
  return saving;
}

async function saveNow(patch: Partial<Settings>): Promise<void> {
  try {
    const current = await loadSettings(chrome);
    const area = await saveSettings(chrome, { ...current, ...patch });
    showSummary('Saved.', 'saved');
    showWhere(area);
  } catch (e) {
    showSummary(`Could not save: ${(e as Error)?.message || e}`, 'failed');
  }
}

// --- Export and import ---

function showTransfer(text: string, kind: 'saved' | 'failed'): void {
  const node = byId('transfer-status');
  node.className = `summary ${kind}`;
  node.textContent = text;
}

async function exportSettings(box: HTMLTextAreaElement): Promise<void> {
  const json = JSON.stringify(await loadSettings(chrome), null, 2);
  box.value = json;
  try {
    await navigator.clipboard.writeText(json);
    showTransfer('Copied to the clipboard.', 'saved');
  } catch {
    box.select();
    showTransfer('Shown below; copy it from there.', 'saved');
  }
}

/** Parses the box, keeps only valid values (normalizeSettings) and saves them. */
async function importSettings(box: HTMLTextAreaElement, apply: (next: Settings) => void): Promise<void> {
  let raw: unknown;
  try {
    raw = JSON.parse(box.value);
  } catch {
    showTransfer('Not valid JSON.', 'failed');
    return;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    showTransfer('Expected a JSON object of settings.', 'failed');
    return;
  }
  const next = normalizeSettings(raw);
  try {
    showWhere(await saveSettings(chrome, next));
  } catch (e) {
    showTransfer(`Could not save: ${(e as Error)?.message || e}`, 'failed');
    return;
  }
  apply(next);
  showTransfer('Imported.', 'saved');
}

// --- Shortcut panel ---

async function paintShortcut(): Promise<void> {
  const kbd = byId('shortcut');
  if (!chrome.commands?.getAll) {
    kbd.textContent = 'not available in this browser';
    return;
  }
  try {
    const cmds = await new Promise<chrome.commands.Command[]>((resolve) => chrome.commands.getAll(resolve));
    const action = cmds.find((c) => c.name === '_execute_action');
    kbd.textContent = action?.shortcut ? action.shortcut : 'not set';
  } catch {
    kbd.textContent = 'not set';
  }
}

// --- Variables reference ---

function paintVars(): void {
  const table = byId<HTMLTableElement>('vars-table');
  for (const [name, what] of VARS) {
    const row = table.insertRow();
    const code = document.createElement('code');
    code.textContent = name;
    row.insertCell().append(code);
    row.insertCell().textContent = what;
  }
}

// --- Boot ---

function iconStyleInputs(): NodeListOf<HTMLInputElement> {
  return document.querySelectorAll<HTMLInputElement>('input[name="iconStyle"]');
}

function clickSelect(key: keyof Clicks): HTMLSelectElement | null {
  return document.querySelector<HTMLSelectElement>(`select[name="clicks.${key}"]`);
}

function gapControls(key: keyof Gap) {
  return {
    input: document.querySelector<HTMLInputElement>(`input[name="gap.${key}"]`),
    out: document.querySelector<HTMLOutputElement>(`output[name="gap.${key}-out"]`),
  };
}

const CLICK_KEYS: (keyof Clicks)[] = ['single', 'double', 'triple'];

async function main(): Promise<void> {
  const { settings, area } = await loadSettingsWithArea(chrome);
  // Custom CSS styles the popup only: a broken rule must not hide the page that removes it.
  applyLook({ theme: settings.theme, customCss: '' });
  renderThemes(settings.theme);

  for (const input of iconStyleInputs()) {
    input.checked = input.value === settings.iconStyle;
    input.addEventListener('change', () => {
      if ((ICON_STYLES as readonly string[]).includes(input.value)) save({ iconStyle: input.value as IconStyle });
    });
  }

  for (const key of CLICK_KEYS) {
    const sel = clickSelect(key);
    if (!sel) continue;
    for (const action of CLICK_ACTIONS) {
      const opt = document.createElement('option');
      opt.value = action;
      opt.textContent = CLICK_LABELS[action];
      sel.append(opt);
    }
    sel.value = settings.clicks[key];
    sel.addEventListener('change', () => {
      if ((CLICK_ACTIONS as readonly string[]).includes(sel.value)) {
        const clicks = { ...settings.clicks, [key]: sel.value as ClickAction };
        save({ clicks });
        settings.clicks = clicks;
      }
    });
  }

  for (const { key, fmt } of GAP_SLIDERS) {
    const { input, out } = gapControls(key);
    if (!input || !out) continue;
    const paint = (v: string) => {
      out.textContent = fmt(Number(v));
    };
    input.value = String(settings.gap[key]);
    paint(input.value);
    input.addEventListener('input', () => paint(input.value));
    input.addEventListener('change', () => {
      const gap = { ...settings.gap, [key]: Number(input.value) };
      save({ gap });
      settings.gap = gap;
    });
  }

  const keepEditing = byId<HTMLInputElement>('keepEditing');
  keepEditing.checked = settings.keepEditing;
  keepEditing.addEventListener('change', () => save({ keepEditing: keepEditing.checked }));

  const css = byId<HTMLTextAreaElement>('customCss');
  css.value = settings.customCss;
  byId('css-limit').textContent = CUSTOM_CSS_MAX.toLocaleString();
  let acceptedCss = css.value;
  css.addEventListener('input', () => {
    if (clipCustomCss(css.value) !== css.value) {
      const caret = Math.max(0, css.selectionStart - (css.value.length - acceptedCss.length));
      css.value = acceptedCss;
      css.setSelectionRange(caret, caret);
      showSummary(`Custom CSS is limited to ${CUSTOM_CSS_MAX.toLocaleString()} bytes.`, 'failed');
      return;
    }
    acceptedCss = css.value;
    clearTimeout(cssTimer);
    cssTimer = setTimeout(() => save({ customCss: css.value }), 400);
  });
  byId('clear-css').addEventListener('click', () => {
    css.value = '';
    acceptedCss = '';
    save({ customCss: '' });
  });

  byId('reset-size').addEventListener('click', () => save({ popupSize: null }));

  byId('open-shortcuts').addEventListener('click', () => {
    // Firefox has an API for its shortcut page; Chrome and Edge have a URL.
    const commands = chrome.commands as typeof chrome.commands & { openShortcutSettings?: () => Promise<void> };
    if (commands?.openShortcutSettings) commands.openShortcutSettings();
    else if (chrome.tabs?.create) chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });

  await paintShortcut();
  paintVars();
  showWhere(area ?? 'local');

  // Show settings written elsewhere: by the popup, another device or an import.
  const paint = (next: Settings) => {
    applyLook({ theme: next.theme, customCss: '' });
    // Theme cards are static. Keep their DOM nodes so an update never drops keyboard focus.
    for (const input of byId('themes').querySelectorAll<HTMLInputElement>('input[name="theme"]')) {
      input.checked = input.value === next.theme;
    }
    for (const input of iconStyleInputs()) input.checked = input.value === next.iconStyle;
    for (const key of CLICK_KEYS) {
      const sel = clickSelect(key);
      if (sel) sel.value = next.clicks[key];
    }
    settings.clicks = next.clicks;
    for (const { key, fmt } of GAP_SLIDERS) {
      const { input, out } = gapControls(key);
      if (input) input.value = String(next.gap[key]);
      if (out) out.textContent = fmt(Number(next.gap[key]));
    }
    settings.gap = next.gap;
    keepEditing.checked = next.keepEditing;
    // While the user types, the textarea is ahead of the save that comes back here.
    if (document.activeElement !== css && css.value !== next.customCss) {
      css.value = next.customCss;
      acceptedCss = next.customCss;
    }
  };
  onSettingsChanged(chrome, paint);

  const transfer = byId<HTMLTextAreaElement>('settings-json');
  byId('export-settings').addEventListener('click', () => exportSettings(transfer));
  byId('import-settings').addEventListener('click', () => importSettings(transfer, paint));
}

main();
