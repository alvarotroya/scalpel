# Architecture

Scalpel is a popup and an options page. There is no background script and no
content script: the popup reads the active tab's URL when it opens, and every
edit navigates that tab with `chrome.tabs.update`.

## Layers

```
entrypoints/popup/   entrypoints/options/      DOM, events, the page's state
        │                    │
        ├────────────┬───────┘
        ▼            ▼
   src/ui/       src/browser/                  shared look; tab and storage adapters
        │            │
        └─────┬──────┘
              ▼
          src/core/                            pure logic, no browser globals
```

Arrows point at what a layer may import. `src/core/` imports only other
`src/core/` modules. Biome's `noRestrictedGlobals` rule fails the lint
when a file in `src/core/` reads `document`, `window`, `chrome`, `navigator`,
`location` or another browser global.

### `src/core/`

| Module | What it does |
| --- | --- |
| `url-model.ts` | Parses a URL into segments, entries, fragment and SPA hash route; every edit; rebuilds the URL. Keeps the raw text of each part, so untouched bytes survive. Edits return `{ ok }` or `{ ok: false, error }`. |
| `url-tokens.ts` | Lays character ranges over `buildUrl(model)`: one token per part and per punctuation mark. |
| `value-inspect.ts` | `plainText`: the decoded form of a value (percent, nested URL, JWT, base64, JSON) for Copy decoded and the row preview; `decodeJwt`: a token's header and claims. |
| `tracking.ts` | `TRACKING_PARAMS` and `stripTracking`: deletes every tracking parameter in one edit. |
| `date-detect.ts` | Recognises ISO dates and datetimes, keeping the timezone suffix. |
| `date-ranges.ts` | The date picker's arithmetic: quick ranges ("5 min ago") and splitting and formatting a date or datetime. |
| `edit-flow.ts` | Decides whether finishing an edit commits, cancels, does nothing or stays open. |
| `settings.ts` | The settings type, defaults, bounds and `normalizeSettings`. |
| `restricted.ts` | Schemes an extension may read but not navigate (`chrome:`, `about:`, ...). |
| `themes.ts` | The theme palettes; adding a theme is one entry in `THEMES`. |

### `src/browser/`

| Module | What it does |
| --- | --- |
| `tabs.ts` | The tab the popup works on, navigating it, and the URLs it moves to while the popup is open. In the end-to-end build only, `?tabId=N` picks the tab. |
| `storage.ts` | Loads and saves settings in `storage.sync` with a `storage.local` fallback; reports changes. Takes the `chrome` object as a parameter so tests pass a fake. |

### `src/ui/`

`themes.ts` (the CSS generated from the palettes in `src/core/themes.ts`), `icons.ts` (inline
SVG), `look.ts` (applies theme and custom CSS to a page) and `styles.css`.

### `entrypoints/popup/`

The popup's state lives in one `PopupState` object (`state.ts`): the parsed
model, its tokens, the settings, the selected part, the edit in progress, the
query filter, the open value previews and whether the page is read-only.
`main.ts` creates it together with the toast and the tray and passes the
resulting `App` to every module; no module keeps popup state in a global.

| Module | What it does |
| --- | --- |
| `main.ts` | Boot: settings, the target tab, event wiring for the bar and the rows (click counts, hover, keyboard). |
| `bar.ts` | The one-line URL bar and the Copy URL / Copy as JSON / Edit full URL buttons. |
| `params.ts` | The rows below the bar, the insert gaps between them, drag to reorder, the decoded preview under a value, and the tracking button and filter above the query. |
| `actions.ts` | Copy, copy until here, copy as JSON, edit a part, edit the full URL, trim, delete, add, insert and strip tracking. |
| `tray.ts` | The floating tray under a hovered or focused part (menu or icon style). |
| `date-popover.ts` | The date and datetime picker, built on the vendored Cally web component. |
| `toast.ts` | The status message (with Undo after a delete or trim) and the notice above the bar; clipboard writes. |
| `parts.ts` | Which roles can be edited, deleted or copied up to, and their accessible names. |
| `dom.ts` | Small DOM helpers. |

### `entrypoints/options/`

One page; each control saves on change through `src/browser/storage.ts`, and
an open popup picks the change up through `onSettingsChanged`.

## Data flow of an edit

1. The user commits an input (Enter, a date pick, a drop).
2. `actions.ts` calls the matching `url-model.ts` function on `state.model`.
3. On `{ ok: false }` the toast shows the error and the input stays open.
4. Otherwise the popup re-renders from the model and calls `navigate`, which
   asks `src/browser/tabs.ts` to update the tab.

Nothing is staged. When the tab lands somewhere else (a redirect that
`tabs.onUpdated` reports), the popup re-parses that URL once no edit is open,
so the next edit starts from where the tab really is.

## Tests

- `tests/unit/` (Vitest) covers `src/core/` and `src/browser/storage.ts`.
- `tests/e2e/` (Playwright, Chromium) loads the built extension and drives
  the popup and options page as a user would. These tests define the
  extension's behaviour; refactors must keep them green.

## Build

WXT builds `entrypoints/` into `.output/<browser>-mv3` and writes the manifest
from `wxt.config.ts`, taking the version from `package.json`. Both Chrome and
Firefox get MV3. `pnpm zip:firefox` also writes the sources zip AMO asks for.
