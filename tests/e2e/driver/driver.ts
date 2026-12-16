/**
 * What a smoke spec may do with the extension, in user terms. One
 * implementation per browser automation stack (Playwright for Chromium,
 * WebDriver for Firefox), so `tests/e2e/smoke/` runs unchanged on both.
 * Keep it small: a method earns its place when a smoke spec needs it.
 */
export interface ScalpelDriver {
  /** Opens `url` in a tab, then the popup pointed at that tab. */
  openPopup(url: string): Promise<void>;
  /** Accessible names of the parts in the URL bar, e.g. `host: localhost`. */
  parts(): Promise<string[]>;
  /** Text of the notice above the bar; empty when there is none. */
  notice(): Promise<string>;
  /** Clicks a row button (`Edit`, `Delete`, ...) on the row of `kind` whose part reads `text`. */
  clickRowButton(kind: RowKind, text: string, button: string): Promise<void>;
  /** Clicks a popup button by its accessible name, e.g. `Copy URL`. */
  clickButton(name: string): Promise<void>;
  /** Text of the toast at the bottom of the popup; empty when hidden. */
  toast(): Promise<string>;
  /** Types into the focused edit box, replacing its text, and presses Enter. */
  submitEdit(text: string): Promise<void>;
  /** The URL of the tab the popup works on. */
  targetUrl(): Promise<string>;
  /** The popup's `data-theme`. */
  popupTheme(): Promise<string | undefined>;
  /** Opens the options page and picks a theme by its id. */
  chooseTheme(id: string): Promise<void>;
  /** A PNG of the page in front, for failure reports. */
  screenshot(): Promise<Buffer>;
  close(): Promise<void>;
}

export type RowKind = 'row-host' | 'row-seg' | 'row-param' | 'row-hashseg' | 'row-hashparam';
