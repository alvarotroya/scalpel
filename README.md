<div align="center">

<img src="public/icon/128.png" width="96" height="96" alt="">

# Scalpel

**Edit one part of a URL without retyping the rest.**

A browser extension for Chrome, Edge and Firefox that splits the current tab's URL into its parts,<br>
so you can copy, edit, insert, reorder or delete one of them.

[![CI](https://github.com/alvarotroya/scalpel/actions/workflows/ci.yml/badge.svg)](https://github.com/alvarotroya/scalpel/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/alvarotroya/scalpel)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/alvarotroya/scalpel)](https://github.com/alvarotroya/scalpel/releases/latest)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/alvarotroya/scalpel/badge)](https://scorecard.dev/viewer/?uri=github.com/alvarotroya/scalpel)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/agpbjpljofccjadigcdhgndlolocohdi)](https://chromewebstore.google.com/detail/scalpel/agpbjpljofccjadigcdhgndlolocohdi)
[![Mozilla Add-on](https://img.shields.io/amo/v/scalpel-url)](https://addons.mozilla.org/firefox/addon/scalpel-url/)

[Try it](https://alvarotroya.github.io/scalpel/) · [Install](#install) · [Usage](#quick-start) · [Contributing](#contributing)

<img src="docs/media/demo.gif" width="880" alt="The Scalpel popup: changing the sort parameter, picking a date in the calendar and deleting a path segment">

[![Try it in your browser](https://img.shields.io/badge/Try_it-in_your_browser-8839ef?style=for-the-badge)](https://alvarotroya.github.io/scalpel/)
[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-install-1e66f5?style=for-the-badge)](https://chromewebstore.google.com/detail/scalpel/agpbjpljofccjadigcdhgndlolocohdi)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_Add--ons-install-ff7139?style=for-the-badge)](https://addons.mozilla.org/firefox/addon/scalpel-url/)

</div>

## What it is

Scalpel is for anyone who edits URLs by hand: developers and QA testers who
change a query parameter, swap an id in a path, step through dates in a
report URL or read the token in a callback. The address bar shows a URL as one
long string; Scalpel shows it as parts, one row each, and every edit navigates
the tab straight away. It has no account, no server and no tracking.

## Contents

- [Features](#features)
- [Install](#install)
- [Quick start](#quick-start)
- [Reference](#reference)
- [FAQ](#faq)
- [Privacy and permissions](#privacy-and-permissions)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)
- [License](#license)

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Every part on its own row</h3>
      <p>Host, path segments, query parameters and fragment, each with Copy,
      Copy URL until here, Edit, Trim URL after here and Delete.</p>
    </td>
    <td width="50%"><img src="store/screenshots/1-parts.png" alt="The popup with a row for the host, each path segment and each query parameter"></td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>A calendar for dates</h3>
      <p>ISO dates and datetimes get a calendar with quick choices such as
      Today, +7 days or 1 hour ago. The value keeps its format and timezone
      suffix.</p>
    </td>
    <td width="50%"><img src="store/screenshots/2-date-picker.png" alt="The date picker open on a from= parameter"></td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Decoded values</h3>
      <p><em>Copy decoded</em> reads percent-encoding, base64, JSON, JWTs and
      nested URLs, so a token or a redirect target is one click away. The
      chevron next to such a value shows it decoded under its row; a JWT
      opens into a table of its claims.</p>
    </td>
    <td width="50%"><img src="store/screenshots/3-copy-decoded.png" alt="The part menu on a JWT value, with Copy decoded highlighted"></td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Single-page-app routes</h3>
      <p>A fragment such as <code>#/projects/42/issues?status=open</code> gets
      its own path and parameter rows, edited like the real ones.</p>
    </td>
    <td width="50%"><img src="store/screenshots/4-spa-route.png" alt="The popup on a URL with a hash route, showing fragment path and fragment parameter rows"></td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Themes and click actions</h3>
      <p>Nine themes plus System, custom CSS, and a choice of what a single,
      double or triple click on a part does.</p>
    </td>
    <td width="50%"><img src="store/screenshots/5-settings.png" alt="The settings page with the theme picker"></td>
  </tr>
</table>

Also:

- **Untouched bytes stay as they are.** `%20` stays `%20`, `a,b` stays `a,b`,
  a bare `debug` stays bare, and a trailing slash is kept.
- **Insert and reorder.** *Add segment* and *Add parameter* append a part;
  clicking the divider between two rows (or its *Insert here* button) inserts
  one there; the grip on the left of a row drags it to a new place.
- **Whole URL.** Copy URL, Copy as JSON (the path as an array, the query as
  an object) and Edit full URL sit next to the bar.
- **Tracking parameters.** *Remove tracking parameters* above the query rows
  deletes every `utm_*`, `fbclid`, `gclid` and similar parameter at once.
- **Long queries.** From ten parameters on, a filter box above the rows hides
  the keys that do not match; `/` jumps to it.
- **Keep editing after Enter.** An option leaves the edit box open after each
  Enter, for trying several values in a row.
- **Export and import settings** as JSON from the settings page.
- **Read-only pages.** On pages extensions may not navigate (`chrome://`,
  `about:`, `view-source:` and similar) every part can still be copied.

## Install

Install Scalpel from the [Chrome Web Store](https://chromewebstore.google.com/detail/scalpel/agpbjpljofccjadigcdhgndlolocohdi) (Chrome and Edge)
or from [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/scalpel-url/).

<details>
<summary><strong>From a GitHub release</strong> (Chrome and Edge)</summary>

1. Download `scalpel-<version>-chrome.zip` from the
   [latest release](https://github.com/alvarotroya/scalpel/releases/latest)
   and unzip it. `SHA256SUMS` lists the checksums, and each zip has a build
   provenance attestation
   (`gh attestation verify <zip> -R alvarotroya/scalpel`).
2. Open `chrome://extensions/` (or `edge://extensions/`) and turn on
   **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.
4. Pin **Scalpel** to the toolbar.

Firefox only keeps signed add-ons, so use the
[AMO listing](https://addons.mozilla.org/firefox/addon/scalpel-url/); the
release's Firefox zip can only be loaded as a temporary add-on (see *From source*).

</details>

<details>
<summary><strong>From source</strong> (Chrome, Edge and Firefox)</summary>

You need Node.js (the version in `.nvmrc`) and pnpm (`corepack enable`
provides the version in `package.json`).

```sh
git clone https://github.com/alvarotroya/scalpel.git
cd scalpel
pnpm install
pnpm build           # Chrome and Edge: .output/chrome-mv3
pnpm build:firefox   # Firefox: .output/firefox-mv3
```

- **Chrome and Edge:** open `chrome://extensions/`, turn on **Developer
  mode**, click **Load unpacked** and select `.output/chrome-mv3`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click **Load
  Temporary Add-on…** and select `.output/firefox-mv3/manifest.json`. Firefox
  removes it when it closes.

</details>

## Quick start

Open any web page and press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>U</kbd>
(<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>U</kbd> on macOS), or click the toolbar
icon. Take this URL as an example:

```
https://travel.example.com/hotels/lisbon?checkin=2027-03-12&adults=2&sort=price&ref=newsletter
```

1. **Change a parameter.** Double-click `price`, type `rating` and press
   <kbd>Enter</kbd>. The tab loads `…&sort=rating&…`. <kbd>Escape</kbd>
   cancels instead.
2. **Pick a date.** Click the calendar button next to `checkin = 2027-03-12`
   and click another day, or choose *+7 days*. The tab loads the new date.
3. **Insert a parameter.** Click the divider between the `adults` and `sort`
   rows, type `children` and press <kbd>Enter</kbd>, then edit its value.
4. **Drop a part.** Click the trash button on the `ref` row. The tab loads
   the same URL without `&ref=newsletter`.

On a value such as a JWT, the *Copy decoded* row button copies its header and
payload as formatted JSON.

A single click on a part copies it. The shortcut and the click actions can be
changed; see [Reference](#reference).

## Reference

<details>
<summary><strong>Actions</strong></summary>

| Action | Where | What it does |
| --- | --- | --- |
| Copy | every part | Copies the part as it is in the URL, escapes kept. |
| Copy decoded | row button and part menu, when the part decodes | Copies the decoded value: percent, base64, JSON, JWT or nested URL. |
| Copy URL until here | path, query and fragment parts | Copies the URL up to the end of this part. |
| Edit | every part except scheme, port and user info | Replaces the part with an input; <kbd>Enter</kbd> navigates, <kbd>Escape</kbd> cancels. |
| Trim URL after here | path, query and fragment parts | Navigates to the URL up to the end of this part; the toast offers Undo for 5 s. |
| Delete | path segments and parameters | Removes the part and navigates; the toast offers Undo for 5 s. |
| Add segment / Add parameter | below the path and query rows | Appends a part and opens it for editing. |
| Insert here | the divider between two rows | Inserts a part at that place. |
| Drag | the grip at the left of a row, or <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>Alt</kbd>+<kbd>↓</kbd> on a row | Moves a path segment or query parameter. |
| Copy URL / Copy as JSON / Edit full URL | next to the bar | The whole URL; Copy as JSON gives the path as an array and the query as an object. |
| Show decoded value | the chevron on a value that decodes past its percent-encoding | Opens the decoded value under its row; a JWT shows its claims (signature not checked). |
| Remove tracking parameters | above the query rows, when the query has any | Deletes every `utm_*`, `fbclid`, `gclid` and similar parameter and navigates once. |

</details>

<details>
<summary><strong>Mouse and keyboard</strong></summary>

| Input | Default |
| --- | --- |
| Single click on a part | Copy |
| Double click | Edit the part |
| Triple click | Edit the full URL |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>Home</kbd> <kbd>End</kbd> | Move between parts in the bar |
| <kbd>↓</kbd> | Move into the focused part's tray, when the hover tray is on |
| <kbd>Enter</kbd> or <kbd>Space</kbd> | Edit the focused part |
| <kbd>Backspace</kbd> or <kbd>Delete</kbd> | Delete the focused part |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>C</kbd> | Copy the focused part |
| <kbd>/</kbd> | Focus the parameter filter (ten or more parameters); <kbd>Escape</kbd> clears it |
| <kbd>Escape</kbd> | Cancel an edit, close the tray |
| <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>Alt</kbd>+<kbd>↓</kbd> | Move the focused path segment or parameter row up or down |

Each click count can be set to Copy, Edit, Edit full URL or Do nothing.

</details>

<details>
<summary><strong>Settings</strong></summary>

Right-click the toolbar icon and choose **Options**, or click the gear button in the popup.
Every control saves when it changes.

| Setting | Values | Default |
| --- | --- | --- |
| Theme | System or one of nine themes | System |
| Hover tray | Off, Menu (labelled list), Icons | Off |
| Click actions | Copy, Edit, Edit full URL or Do nothing, per click count | Copy / Edit / Edit full URL |
| Keep editing after Enter | On: <kbd>Enter</kbd> navigates and the input stays open on the new value | Off |
| Spacer height | 4–24 px | 8 px |
| Reveal delay | 0–1000 ms before *Insert here* appears | 280 ms |
| Custom CSS | up to 6000 bytes, applied to the popup after the theme (not to the settings page) | empty |
| Popup size | drag the grip in the popup's bottom-right corner, 480–800 × 280–600 px; double-click it, or use *Reset popup size* on the settings page, to reset | 800 wide, as tall as the URL needs |

Settings are kept in the browser's synced extension storage, or on the device
when sync is not available. *Export* and *Import* on the settings page copy
them as JSON and read them back.

</details>

<details>
<summary><strong>Themes</strong></summary>

| Dark | Light | Automatic |
| --- | --- | --- |
| Graphite, Midnight, Catppuccin Mocha, Tokyo Night, Dracula, Nord, Gruvbox Dark | Paper, Catppuccin Latte | System: Paper when the OS is light, Graphite when dark |

Custom CSS can override any colour variable, for example
`:root { --mauve: hotpink; }`. The settings page lists the variables.

</details>

## FAQ

<details>
<summary><strong>Why can't I edit a <code>chrome://</code> or <code>about:</code> page?</strong></summary>

Browsers do not let extensions navigate to or from their own pages. Scalpel
still shows those URLs and lets you copy any part.

</details>

<details>
<summary><strong>Does Scalpel change parts I did not edit?</strong></summary>

No. It keeps the original text of every part and re-encodes only the one you
changed, so `%20`, commas and bare flags stay as they were.

</details>

<details>
<summary><strong>The shortcut does nothing.</strong></summary>

Another extension may already use it. Set a different one at
`chrome://extensions/shortcuts` (Chrome and Edge) or in Firefox under
**Add-ons → ⚙ → Manage Extension Shortcuts**. The settings page links there.

</details>

<details>
<summary><strong>Does it work on Firefox for Android?</strong></summary>

The popup has a layout for narrow screens, and the Firefox build sets the
minimum version Android needs. It is not on AMO yet.

</details>

## Privacy and permissions

Scalpel collects nothing and makes no network requests. It asks for two
permissions, neither of which shows an install warning:

| Permission | Why |
| --- | --- |
| `activeTab` | Read the URL of the tab you open the popup on, and navigate that tab after an edit. Granted only when you click the toolbar icon or press the shortcut. |
| `storage` | Keep your settings. |

The full policy is in [PRIVACY.md](PRIVACY.md) and
[on the web](https://alvarotroya.github.io/scalpel/privacy.html).

## Contributing

Bug reports, ideas and pull requests are welcome. Issues labelled
[good first issue](https://github.com/alvarotroya/scalpel/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
are a good place to start.

```sh
pnpm install
pnpm dev             # Chrome with the extension loaded, reloading on change
pnpm typecheck && pnpm lint && pnpm test
pnpm exec playwright install chromium && pnpm test:e2e
```

The extension is built with WXT and strict TypeScript, with no UI framework.
Pure logic (the URL model, tokens, decoding, dates) lives in `src/core/` and
may not touch browser APIs; `src/browser/` wraps the tab and storage APIs;
`entrypoints/popup/` and `entrypoints/options/` are the two pages. Playwright
tests in `tests/e2e/` drive the real extension and define its behaviour.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and
[docs/architecture.md](docs/architecture.md) for the module layout.

<details>
<summary><strong>All scripts</strong></summary>

| Command | What it does |
| --- | --- |
| `pnpm dev` / `pnpm dev:firefox` | Browser with the extension loaded, reloading on change |
| `pnpm build` / `pnpm build:firefox` | Build into `.output/<browser>-mv3` |
| `pnpm zip` / `pnpm zip:firefox` | Store zips; Firefox also gets the sources zip |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome lint and formatting checks |
| `pnpm format` | Format the code with Biome |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | End-to-end tests (Playwright, Chromium) |
| `pnpm dev:demo` | The GitHub Pages demo, served locally |
| `pnpm media` | Store screenshots, README GIF and social preview (needs ffmpeg) |

</details>

<details>
<summary><strong>Project layout</strong></summary>

| Path | Contents |
| --- | --- |
| `wxt.config.ts` | Build config and manifest |
| `entrypoints/popup/` | The popup: URL bar, rows, tray, editing, date picker |
| `entrypoints/options/` | The settings page |
| `src/core/` | Pure logic: URL model, tokens, value decoding, dates, edit decisions, settings |
| `src/browser/` | Tab and storage adapters |
| `src/ui/` | Themes, icons and styles shared by both pages |
| `public/icon/` | Extension icons (rendered from `tools/icon.svg` by `pnpm icons`) |
| `vendor/cally/` | The Cally date picker, unmodified |
| `tests/unit/`, `tests/e2e/` | Vitest and Playwright tests |
| `demo/` | The GitHub Pages demo |
| `store/` | Store listing text and screenshots |
| `docs/` | Architecture notes and media; not shipped |

</details>

## Acknowledgements

- [Cally](https://github.com/WickyNilliams/cally) by Nick Williams, the date
  picker web component (MIT), which bundles
  [Atomico](https://github.com/atomicojs/atomico) (MIT).
- [Lucide](https://lucide.dev) for the icons (ISC).

Their licences are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE).
