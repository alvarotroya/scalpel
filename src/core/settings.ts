// Appearance preferences: which palette the popup wears, how the per-part
// actions are reached, and an optional custom-CSS block that applies after
// the theme. This module is the pure part: the shape of the settings and how
// a stored value is made trustworthy. Reading and writing them lives in
// src/browser/storage.ts.

import { themeIds } from './themes';

export type IconStyle = 'off' | 'hover' | 'menu';
export type ClickAction = 'copy' | 'edit' | 'edit-full-url' | 'none';

export interface Clicks {
  single: ClickAction;
  double: ClickAction;
  triple: ClickAction;
}

export interface Gap {
  size: number;
  debounceMs: number;
}

/** A popup size the user dragged to, in CSS pixels. */
export interface PopupSize {
  width: number;
  height: number;
}

export interface Settings {
  theme: string;
  iconStyle: IconStyle;
  customCss: string;
  clicks: Clicks;
  gap: Gap;
  /** Null: the default (800 wide, as tall as the content). */
  popupSize: PopupSize | null;
  /** Enter applies an edit and leaves the input open on the new value. */
  keepEditing: boolean;
}

/** The ways copy and edit are reached in the bar: off (row buttons only),
 *  hover (icon tray under the part), menu (labelled list). */
export const ICON_STYLES: readonly IconStyle[] = Object.freeze(['off', 'hover', 'menu']);

/** Actions a click on a part can trigger. `edit-full-url` swaps the URL bar
 *  for a text input of the whole URL; defaulting it to the triple-click
 *  keeps a familiar single/double rhythm for the common two actions. */
export const CLICK_ACTIONS: readonly ClickAction[] = Object.freeze(['copy', 'edit', 'edit-full-url', 'none']);

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'system',
  iconStyle: 'off',
  customCss: '',
  clicks: Object.freeze({ single: 'copy', double: 'edit', triple: 'edit-full-url' }),
  gap: Object.freeze({ size: 8, debounceMs: 280 }),
  popupSize: null,
  keepEditing: false,
});

/** Bounds for a resized popup. Chromium caps an action popup at 800 x 600. */
export const POPUP_WIDTH_MIN = 480;
export const POPUP_WIDTH_MAX = 800;
export const POPUP_HEIGHT_MIN = 280;
export const POPUP_HEIGHT_MAX = 600;

/** Bounds for the hover-plus spacer between rows. `size` is the idle height
 *  in pixels - the taller it is, the easier to hit on the way past a row.
 *  `debounceMs` is how long the pointer must dwell before the + reveals. */
export const GAP_SIZE_MIN = 4;
export const GAP_SIZE_MAX = 24;
export const GAP_DEBOUNCE_MIN = 0;
export const GAP_DEBOUNCE_MAX = 1000;

/** Hard cap on the custom-CSS blob in UTF-8 bytes, to keep writes under
 *  sync's per-item limit (8 KB, counted in bytes). Enough for a theme tweak
 *  and a few rule overrides. */
export const CUSTOM_CSS_MAX = 6000;

/** The longest prefix of `css` within CUSTOM_CSS_MAX UTF-8 bytes. */
export function clipCustomCss(css: string): string {
  // encodeInto writes whole characters only, so the cut never splits one.
  return css.slice(0, new TextEncoder().encodeInto(css, new Uint8Array(CUSTOM_CSS_MAX)).read);
}

/** Where the settings sit in a storage area. */
export const STORAGE_KEY = 'settings';

/** An object's fields, or null for anything else (null, a string, a number). */
function fieldsOf(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null;
}

const isIconStyle = (v: unknown): v is IconStyle => (ICON_STYLES as readonly unknown[]).includes(v);
const isClickAction = (v: unknown): v is ClickAction => (CLICK_ACTIONS as readonly unknown[]).includes(v);

/**
 * Whatever came out of storage, made into a Settings value the code can
 * trust: unknown theme or icon style falls back to the default, oversized
 * custom CSS is truncated, non-string custom CSS is dropped. Extra keys
 * (such as a legacy `groups` field from an older build) are dropped.
 */
export function normalizeSettings(raw: unknown): Settings {
  const fields: Record<string, unknown> = fieldsOf(raw) ?? {};
  const ids = themeIds();
  const theme = typeof fields.theme === 'string' && ids.includes(fields.theme) ? fields.theme : DEFAULT_SETTINGS.theme;
  const iconStyle = isIconStyle(fields.iconStyle) ? fields.iconStyle : DEFAULT_SETTINGS.iconStyle;
  const customCss = clipCustomCss(typeof fields.customCss === 'string' ? fields.customCss : '');
  const defClicks = DEFAULT_SETTINGS.clicks;
  const pickClick = (v: unknown, def: ClickAction): ClickAction => (isClickAction(v) ? v : def);
  const rawClicks: Record<string, unknown> = fieldsOf(fields.clicks) ?? {};
  const clicks: Clicks = {
    single: pickClick(rawClicks.single, defClicks.single),
    double: pickClick(rawClicks.double, defClicks.double),
    triple: pickClick(rawClicks.triple, defClicks.triple),
  };
  const defGap = DEFAULT_SETTINGS.gap;
  const rawGap: Record<string, unknown> = fieldsOf(fields.gap) ?? {};
  const clamp = (v: unknown, lo: number, hi: number, def: number): number => clampInt(v, lo, hi) ?? def;
  const gap: Gap = {
    size: clamp(rawGap.size, GAP_SIZE_MIN, GAP_SIZE_MAX, defGap.size),
    debounceMs: clamp(rawGap.debounceMs, GAP_DEBOUNCE_MIN, GAP_DEBOUNCE_MAX, defGap.debounceMs),
  };
  return {
    theme,
    iconStyle,
    customCss,
    clicks,
    gap,
    popupSize: normalizePopupSize(fields.popupSize),
    keepEditing: fields.keepEditing === true,
  };
}

/** A number or numeric text, clamped and rounded; null for anything else (`Number(null)` would be 0). */
function clampInt(v: unknown, lo: number, hi: number): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : null;
}

/** A size within the popup bounds, or null when the value is not a size. */
export function normalizePopupSize(raw: unknown): PopupSize | null {
  const fields = fieldsOf(raw);
  if (!fields) return null;
  const width = clampInt(fields.width, POPUP_WIDTH_MIN, POPUP_WIDTH_MAX);
  const height = clampInt(fields.height, POPUP_HEIGHT_MIN, POPUP_HEIGHT_MAX);
  return width === null || height === null ? null : { width, height };
}

/** How long a click waits for a double or triple click that would replace it. */
export const CLICK_WAIT_MS = 220;

/**
 * The wait before the action for click count `detail` runs: none when no
 * further click count has an action, so a lone single click is instant when
 * double and triple click do nothing.
 */
export function clickDelay(detail: number, clicks: Clicks): number {
  const later = detail >= 3 ? [] : detail === 2 ? [clicks.triple] : [clicks.double, clicks.triple];
  return later.some((action) => action !== 'none') ? CLICK_WAIT_MS : 0;
}
