# addons.mozilla.org submission

What to enter on addons.mozilla.org (AMO) when submitting a new version. The
listing text is in [README.md](README.md).

## Package

The release workflow submits each new version with the files below (see
[docs/releasing.md](../docs/releasing.md)). By hand:

- Add-on file: `scalpel-<version>-firefox.zip` from the GitHub release (or
  `pnpm zip:firefox`). Check it against the release's `SHA256SUMS`.
- Distribution: On this site (listed).
- Compatibility: Firefox and Firefox for Android. The manifest declares
  `strict_min_version` 140 (desktop) and 142 (Android), the first versions
  that read `data_collection_permissions`.
- Source code: **Yes**, the package is bundled and minified. Upload
  `scalpel-<version>-sources.zip` from the same release. It contains
  [SOURCE_BUILD.md](../SOURCE_BUILD.md) with the build steps, and it rebuilds
  the add-on with identical files (CI checks this with
  `tools/check-sources-zip.sh`).

Before uploading, `pnpm dlx web-ext@10 lint --warnings-as-errors
--source-dir .output/firefox-mv3` must report no errors or warnings (CI runs
it on every pull request).

## Listing

| Field | Value |
| --- | --- |
| Name | Scalpel |
| Add-on URL slug | `scalpel-url` if `scalpel` is taken |
| Summary (250 characters max) | URL surgery: a sharper take on the address bar. |
| Description | [README.md](README.md#description) (AMO accepts limited Markdown) |
| Categories | Web Development; Tabs |
| Tags | url, developer tools, query string, utm, web development |
| Homepage | <https://github.com/alvarotroya/scalpel> |
| Support site | <https://github.com/alvarotroya/scalpel/issues> |
| License | MIT |
| Privacy policy | Paste the text of [PRIVACY.md](../PRIVACY.md) (AMO stores the policy text itself) |
| Icon | from the manifest (`icon/128.png`) |
| Screenshots | `store/screenshots/*.png` (1280 × 800) |

## Data collection

The manifest declares `browser_specific_settings.gecko.data_collection_permissions:
{ required: ["none"] }`, so Firefox shows "no data collected" at install time.
Do not tick any data category on AMO.

## Notes to reviewer

> Scalpel is a popup that shows the current tab's URL split into parts and
> lets the user copy or edit one part; an edit navigates the tab with
> tabs.update. Permissions: activeTab (the tab the popup was opened on) and
> storage (settings only). No network requests, no remote code, no content
> scripts, no background script.
>
> Build: see SOURCE_BUILD.md in the sources zip (Node 24, pnpm via corepack,
> `pnpm install --frozen-lockfile && pnpm zip:firefox`). The only third-party
> code is the Cally date picker, vendored unmodified in vendor/cally/ with its
> version and SHA-256 in vendor/cally/README.md.
>
> To test: open https://example.com/search?q=hello&page=2, click the toolbar
> button, double-click "2", type 3 and press Enter. On about: pages the popup
> is read-only.

## Listings

The add-on is live at https://addons.mozilla.org/firefox/addon/scalpel-url/
(slug `scalpel-url`) and on the Chrome Web Store at
https://chromewebstore.google.com/detail/scalpel/agpbjpljofccjadigcdhgndlolocohdi;
the README badges link both.
