# Store listing

Text and images for the Chrome Web Store and addons.mozilla.org. Not shipped
in the extension. The store-specific fields and answers are in
[chrome-web-store.md](chrome-web-store.md) and [firefox-amo.md](firefox-amo.md).

## Name

Scalpel

## Summary (132 characters max)

Split the current tab's URL into its parts. Copy, edit, insert, reorder or delete one part and navigate to the result.

## Description

Scalpel shows the current tab's URL split into its parts: host, path
segments, query parameters and fragment. Single-page-app routes in the
fragment (`#/users/42?tab=x`) are split too.

Each part has its own row with Copy, Copy URL until here, Edit, Trim URL after
here and Delete. Edits navigate the tab right away. You can add a path segment
or a parameter, insert one between two rows, drag rows to reorder them, or
edit the whole URL at once.

- Untouched parts keep their exact bytes: `%20` stays `%20`.
- Date values get a calendar with quick ranges.
- Copy decoded reads percent-encoding, base64, JSON, JWTs and nested URLs.
- Preview decoded values inline, copy the URL as JSON, and filter long queries.
- Remove common tracking parameters in one action; Undo restores a deletion or trim.
- Export and import settings as JSON.
- Pages the browser does not let extensions change (`chrome://`, `about:`
  and similar) are read-only, but every part can still be copied.
- Works in Chrome, Edge and Firefox (desktop and Android).
- Nine themes plus System, custom CSS, and configurable click actions.
- Keyboard shortcut: Ctrl+Shift+U (Cmd+Shift+U on macOS).

Scalpel collects no data and makes no network requests. It asks for
`activeTab` (to read and change the URL of the tab you open it on) and
`storage` (for your settings).

## Category

Developer Tools (Chrome Web Store), Web Development (AMO).

## Privacy

Privacy policy: <https://alvarotroya.github.io/scalpel/privacy.html>, rendered
from [PRIVACY.md](../PRIVACY.md). The Chrome Web Store's privacy answers are in
[chrome-web-store.md](chrome-web-store.md#privacy-practices-tab).

## Screenshots

`screenshots/`, 1280 × 800, and `promo-tile-440x280.png`, the Chrome Web
Store's small promo tile. `pnpm media` writes both from the demo build.
