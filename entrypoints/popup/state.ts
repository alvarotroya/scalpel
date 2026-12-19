// Everything the popup knows, in one object passed to each module instead of
// module-level globals.

import { buildUrl, parseUrl, type UrlModel } from '../../src/core/url-model';
import type { Tokenized } from '../../src/core/url-tokens';
import { type Browser, isRestrictedUrl } from '../../src/core/restricted';
import { DEFAULT_SETTINGS, type Settings } from '../../src/core/settings';
import type { Toast } from './toast';
import type { Tray } from './tray';

/** An entry the Add flow appended as a placeholder; dropped again on cancel. */
export interface Fresh {
  kind: 'seg' | 'key' | 'hashseg' | 'hashkey';
  index: number;
  placeholder: string;
}

/** The edit in progress: `finish(true)` commits, `finish(false)` cancels. */
export interface Editing {
  finish: (go: boolean) => void;
  fresh?: Fresh;
}

export interface PopupState {
  model: UrlModel | null;
  /** The tab read at load; every edit navigates this one. */
  tabId: number | undefined;
  /** The last URL the tab was on or accepted; a refused navigation goes back to it. */
  tabUrl: string;
  settings: Settings;
  tok: Tokenized;
  /** The part that is selected, by token id. */
  activeId: string | null;
  editing: Editing | null;
  /** The tab's scheme cannot be navigated by an extension: copy only. */
  restricted: boolean;
  /** The text in the query filter (shown on a long query); '' shows every row. */
  paramFilter: string;
  /** `role:raw` of the values whose decoded preview is open. */
  expanded: Set<string>;
}

/** The browser the popup runs in, for isRestrictedUrl. */
export const BROWSER: Browser = import.meta.env.FIREFOX ? 'firefox' : 'chrome';

export function createState(): PopupState {
  return {
    model: null,
    tabId: undefined,
    tabUrl: '',
    settings: DEFAULT_SETTINGS,
    tok: { text: '', tokens: [] },
    activeId: null,
    editing: null,
    restricted: false,
    paramFilter: '',
    expanded: new Set(),
  };
}

/** The popup's state and the services every module may call. */
export interface App {
  state: PopupState;
  toast: Toast;
  tray: Tray;
  /** Re-tokenizes the model and redraws the bar and the rows. */
  render: (focusKey?: string) => void;
  /** Navigates the tab to `url`. */
  navigate: (url: string) => void;
}

export function requireModel(state: PopupState): UrlModel {
  if (!state.model) throw new Error('No URL is loaded');
  return state.model;
}

/**
 * Points the model at `tabUrl` when it shows something else (the first load,
 * a redirect), and marks whether that URL is copy only; true when it changed.
 */
export function followTab(state: PopupState): boolean {
  if (state.model && buildUrl(state.model) === state.tabUrl) return false;
  const next = parseUrl(state.tabUrl);
  if (!next) return false;
  state.model = next;
  state.restricted = isRestrictedUrl(state.tabUrl, BROWSER);
  return true;
}
