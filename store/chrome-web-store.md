# Chrome Web Store submission

What to enter in the Chrome Web Store Developer Dashboard. The listing text
(name, summary, description) is in [README.md](README.md).

## Package

The release workflow uploads `scalpel-<version>-chrome.zip` and submits it
(see [docs/releasing.md](../docs/releasing.md)). To upload by hand, take it
from the GitHub release (or `pnpm zip`) and check it against the release's
`SHA256SUMS` first.

## Store listing tab

| Field | Value |
| --- | --- |
| Name | from the manifest: Scalpel |
| Summary | URL surgery: a sharper take on the address bar. |
| Description | [README.md](README.md#description) |
| Category | Developer Tools |
| Language | English |
| Store icon | `public/icon/128.png` (128 × 128) |
| Screenshots | `store/screenshots/*.png` (1280 × 800, in file-name order) |
| Small promo tile | `store/promo-tile-440x280.png` (440 × 280) |
| Marquee promo tile | none |
| Homepage URL | <https://github.com/alvarotroya/scalpel> |
| Support URL | <https://github.com/alvarotroya/scalpel/issues> |

`pnpm media` regenerates the screenshots and the promo tile.

## Privacy practices tab

**Single purpose**

> Scalpel shows the URL of the current tab split into its parts (host, path
> segments, query parameters, fragment) and lets the user copy or edit one
> part, then navigates the tab to the edited URL.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `activeTab` | Reads the URL of the tab the user opened the popup on, and navigates that tab to the edited URL after the user changes a part. Access is granted only when the user clicks the toolbar button or presses the shortcut, and only for that tab. |
| `storage` | Saves the user's settings (theme, click actions, tray style, spacer, custom CSS) with `chrome.storage.sync`, falling back to `chrome.storage.local`. No URLs or browsing data are stored. |

Host permissions: none requested.

**Remote code**

> No, I am not using remote code. All JavaScript is bundled in the package;
> the extension makes no network requests and does not use `eval` or load
> scripts from anywhere.

**Data usage**

Leave every data type unchecked: Scalpel collects none of personally
identifiable information, health, financial and payment, authentication,
personal communications, location, web history, user activity or website
content. The tab URL is read in the popup only to display and edit it; it
never leaves the device and is not stored.

Tick all three certifications:

- I do not sell or transfer user data to third parties, outside of the
  approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my
  item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for
  lending purposes.

**Privacy policy URL**

<https://alvarotroya.github.io/scalpel/privacy.html> (rendered from
[PRIVACY.md](../PRIVACY.md) by the Pages workflow on every push to `main`).

## Distribution tab

Free, public, all regions.

## Test instructions (optional field)

> No account or setup is needed. Open any web page with a query string, for
> example https://example.com/search?q=hello&page=2, click the Scalpel toolbar
> button (or press Ctrl+Shift+U), then double-click `2` and type `3` + Enter:
> the tab navigates to page=3. On chrome:// pages the popup is read-only.
