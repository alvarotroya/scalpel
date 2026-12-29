# Project agent notes

Project knowledge for coding agents working on this repository: build, test,
architecture and the invariants a change must keep. Human contributors should
read [CONTRIBUTING.md](CONTRIBUTING.md) first; this file adds detail on top.

## What this is

An MV3 popup extension for Chrome, Edge and Firefox, built with WXT, strict
TypeScript and pnpm. It has no runtime dependencies besides the vendored Cally
date picker and no UI framework: the popup is plain DOM code. Layout and module
boundaries are in [docs/architecture.md](docs/architecture.md).

The popup renders the current tab's URL as one line split into coloured parts
(host, path segments, query keys and values, fragment; for a SPA route `#/…`
also its own path and query). Below the bar each part gets a row with its own
actions. README.md lists the features.

Icons in `public/icon/` are rendered from `tools/icon.svg` (and `tools/icon-16.svg`
for 16 px) by `pnpm icons`. Do not hand-edit the PNGs.

## Commands

- `pnpm typecheck`, `pnpm lint` (Biome), `pnpm test` (Vitest, `tests/unit/`).
  `pnpm test:coverage` adds a coverage report for `src/core` with minimum
  thresholds (CI's `unit` job runs it). `tests/fixtures/*.jsonl` is the golden
  corpus: one URL or edit per line, checked by `tests/unit/corpus.test.ts`;
  `pnpm test:golden` rewrites the expected tokens after a deliberate change.
  `tests/unit/properties.test.ts` holds fast-check properties for `src/core`;
  `FC_NUM_RUNS=20000 pnpm test` searches harder. A shrunk counterexample
  becomes a corpus line.
- `pnpm test:e2e` builds `.output-e2e/chrome-mv3` with `VITE_E2E=1` and runs
  Playwright over `tests/e2e/`.
- `pnpm build` / `pnpm build:firefox` write `.output/<browser>-mv3`;
  `pnpm zip` / `pnpm zip:firefox` write the store zips (Firefox also gets the
  sources zip). The manifest comes from `wxt.config.ts`; its version from
  `package.json`. `tools/check-sources-zip.sh` rebuilds the Firefox zip from
  the sources zip and fails unless its files are identical (CI's `build` job
  runs it; the zip bytes themselves vary with Node's zlib); `SOURCE_BUILD.md`, inside the sources zip, is the reviewers' guide.
- `pnpm dlx web-ext@10 lint --warnings-as-errors --source-dir .output/firefox-mv3` is the Firefox
  pre-flight. `web-ext` stays a `dlx` call, never a dependency.
- `pnpm test:e2e:firefox` builds `.output-e2e/firefox-mv3` and runs the smoke
  specs in Firefox (needs Firefox 138+ installed; geckodriver is fetched on
  first use unless `GECKODRIVER_PATH` points at one).
- CI (`.github/workflows/ci.yml`) runs `typecheck`, `lint`, `unit`, `build`
  (both zips and `web-ext lint`), `e2e` and `e2e-firefox` as separate jobs;
  `e2e-release` (`pnpm test:e2e:release`, the real toolbar popup) runs only on
  release-please PRs and manual runs. Its build (`VITE_E2E=release`, in
  `.output-e2e-release`) has the fixed `key` but not `tabs`, and the spec runs
  the action through CDP `Extensions.triggerAction`, so it covers activeTab.

## End-to-end tests

The E2E build (`VITE_E2E=1`) adds the `tabs` permission and a fixed `key` from
`tests/e2e/extension-key.txt` to the manifest, so the extension id is known up
front. In that build only, `src/browser/tabs.ts` accepts
`popup.html?tabId=N` and works on tab N instead of the active tab. The fixture
in `tests/e2e/fixtures.ts` opens a page on a local server, then the popup in
another tab pointed at it, and asserts on the real tab URL. Tests select by
role, label or `data-testid` only; they are the behaviour contract for any
refactor.

`tests/e2e/smoke/` holds the core flows written against `ScalpelDriver`
(`tests/e2e/driver/driver.ts`), so they run in both browsers: Playwright drives
Chromium, WebdriverIO drives Firefox through geckodriver. Playwright's own
Firefox cannot load an extension, and Firefox keeps WebDriver out of extension
pages unless geckodriver runs with `--allow-system-access`. The Firefox build
gets no `key`; the extension's UUID is pinned with the
`extensions.webextensions.uuids` pref instead. Add a driver method only when a
smoke spec needs it; everything else stays a Chromium-only Playwright spec.

## The URL model invariant

`src/core/url-model.ts` is the single place URLs are parsed and rebuilt; the
popup must not re-implement either. It stores the RAW text of every path segment and query
key/value and re-encodes only the part an edit touches, so every untouched byte
survives a parse -> build round trip: `%20` stays `%20`, `a,b` stays `a,b`, a
bare `debug` stays bare, a trailing slash is kept. Decoding never throws - a
malformed escape such as `%zz` falls back to the raw text. An edit builds a
URL the browser keeps as it is (`new URL(built).href === built`), so the tab
lands where the popup says: that is why `'` is escaped in a query and `.` /
`..` segments are refused. An opaque path (`about:config`, `data:...`) is one
segment with no leading `/`. Any change here needs a case in
`tests/unit/url-model.test.ts` or `tests/fixtures/`.

Edit functions return `{ ok }` or `{ ok: false, error }` rather than throwing,
so the popup can restore a rejected input and show the message.

`setHost` takes `host` or `host:port` as the address bar shows it: a port in
the text replaces the URL's and no port drops it (`localhost:3000` ->
`example.com` must lose the 3000), so hostname and port are set one by one -
the WHATWG `host` setter keeps an old port when the text has none. A text led
by `http://` or `https://` sets the scheme too; otherwise the host is probed
under the URL's own scheme, which is what turns `example.com:443` on https into
no port and refuses a port on `file:`. `setHost` also moves `model.href`,
because `originParts` splits the prefix by parsing it.

Hash routes (`#/users/42?tab=x`) get the same treatment: `parseUrl` detects
`#/` or `#!/` and parses the fragment into `hashRoute.segments`,
`hashRoute.entries`, etc. Dedicated edit functions (`setHashSegment`,
`setHashKey`, `setHashValue` and their delete counterparts) touch only the
matching part.

`url-tokens.ts` lays character offsets over `buildUrl(model)` so the popup can
show the URL as one line with a button per part; it reads the model and never
rebuilds it. `value-inspect.ts` returns a decoded form of a value (percent,
nested URL, base64, JSON, JWT) through `plainText` for reading only; an edit
re-encodes just the percent layer. `date-detect.ts` recognises ISO dates and
datetimes (not epoch numbers, on purpose) and keeps their timezone suffix.
`edit-flow.ts` holds the pure commit / cancel / keep-open decision for an edit.

Edits flow straight from the input to the URL model and then to
`chrome.tabs.update` (through `src/browser/tabs.ts`). There is no draft or staging layer: each edit navigates
the tab, and the next render reads the fresh URL back.

## Settings

`src/core/settings.ts` normalises theme, icon style (`off`, `hover` or `menu`; `off` is the
default), click actions, gap (spacer) settings, keep-editing and custom CSS;
`src/browser/storage.ts` keeps them in `chrome.storage.sync`, with a
`storage.local` fallback. The storage object is
passed in so tests and the demo can use a fake. Sync is tried first; local is
used when sync is missing, errors (which is how Firefox reports sync as
unavailable), or refuses a write. A fallback save removes sync's copy so it
cannot hide the local one. `normalizeSettings` drops unknown fields.
Custom CSS is capped at `CUSTOM_CSS_MAX` to fit sync's per-item limit.
`onSettingsChanged` lets the popup react to a write from the options page. The
options page opens in its own tab and saves each control on change; there is
no Save button.

## Themes

`src/core/themes.ts` is the single source of truth: an array of palette objects.
`themeCss()` in `src/ui/themes.ts` emits CSS for every theme wrapped in `:where()`, so a user's
`:root { --mauve: ... }` in Custom CSS wins by specificity. Each theme sets
`color-scheme` so native widgets match. Adding a theme is one entry in
`THEMES`. The `system` pseudo-theme follows `prefers-color-scheme`: paper when
light, graphite when dark.

## Permissions

`activeTab` alone covers the tab: it grants `tab.url` and `chrome.tabs.update`
for the active tab from the moment the toolbar action is clicked. Do not add
`tabs` - it buys nothing here and adds the "Read your browsing history" install
warning. `storage` is the only other permission.

`wxt.config.ts` sets a Content Security Policy for the extension pages in both
browsers: only the extension's own files, inline styles (themes and custom
CSS) and `data:` images. Custom CSS can select on URL text through the parts'
aria-labels, so a remote `url()` would leak it; `tests/e2e/csp.spec.ts` checks
that no request goes out. Keep remote origins out of the policy. The `commands` key defines
`_execute_action` on Ctrl+Shift+U (Cmd+Shift+U on macOS).

Because `activeTab` is granted only through the toolbar action or shortcut,
the popup cannot be tested by opening `popup.html` as an ordinary tab. The E2E
build gets around that with `tabs` and `?tabId=` (see above).

## Restricted schemes

Browser pages (`chrome:`, `about:`, `edge:`, `moz-extension:`, ...) and
`data:`, `javascript:` and `blob:` URLs can be read but not navigated by an
extension; Firefox also refuses `file:` and `jar:`. `src/core/restricted.ts`
holds the list, and `isRestrictedUrl` takes the browser (the popup passes
`import.meta.env.FIREFOX`). On those pages the popup only offers Copy and shows
a notice above the bar.

## Cross-browser manifest

`wxt.config.ts` builds both browsers as MV3 (`manifestVersion: 3`).
`browser_specific_settings.gecko` (add-on id and `strict_min_version`) is what
Firefox needs, together with `data_collection_permissions: { required: ['none'] }`
(hence `strict_min_version` 140, and 142 on Android); the `manifest` function in
`wxt.config.ts` adds them to the Firefox build only. Put any other browser-specific key there the same way.

## Popup size and narrow viewports

Chromium gives an installed popup at most 800 x 600. The shell is 800 wide;
`#app` has `min-height: 280px` so the tray and toast do not resize the popup.
`html` and `body` carry `width: 800px` and `body` `min-width: 800px`, because
on a tab with no readable URL Chromium would otherwise size the popup to the
longest word. Narrower viewports (Firefox for Android, the demo on a phone) are
handled by the media queries at the end of `src/ui/styles.css`.

Browsers do not let the user drag an action popup's edge, so the grip in the
bottom-right corner (`entrypoints/popup/resize.ts`) sets `--popup-w` /
`--popup-h` on `<html>` and the browser sizes the popup to the document. The
size is saved as `settings.popupSize` (clamped to 480-800 x 280-600; null is
the default) and a double-click resets it. A resized popup carries
`html.sized`, which the narrow-viewport rules skip, so a 480px desktop popup
keeps the desktop layout; the grip is hidden on coarse pointers.

## Live demo

`demo/` is the GitHub Pages site (`.github/workflows/pages.yml`, on every push
to `main`). `demo/vite.config.ts` builds the real `entrypoints/popup` and
`entrypoints/options` pages and puts `demo/stub.ts` before their scripts; the
stub replaces `chrome` with the fake browser in `demo/demo.ts` (one tab,
in-memory storage, a call log). `tools/build-pages.sh` adds a root redirect
and renders `PRIVACY.md` to `privacy.html`. `pnpm dev:demo` serves it locally;
CI's `build` job runs `pnpm build:demo` so a popup change cannot break it
unnoticed. A new `chrome.*` call in the popup or options page needs a matching
fake in `demo/demo.ts`.

## Media

`pnpm media` (`tools/media.ts`) builds the demo, serves it with `vite
preview` and uses Playwright to write `store/screenshots/*.png` (1280 × 800),
`store/promo-tile-440x280.png` (the Chrome Web Store promo tile),
`docs/media/social-preview.png` (1280 × 640) and `docs/media/demo.gif`
(about 17 s, under 3 MB; needs ffmpeg). The demo's `?media=store|social`,
`?sample=N` and `?theme=<id>` parameters set up those layouts; everything is
recorded in Gruvbox Dark (`MEDIA_THEME`), except the settings shot, which
switches to Paper for contrast. Run it by hand after a visible
change and commit the outputs; CI does not run it.

## Releases

`.github/workflows/release.yml` runs release-please (`release-please-config.json`,
`.release-please-manifest.json`, release type `node`). Merging its release PR
tags `vX.Y.Z`, bumps `package.json` and writes `CHANGELOG.md`; the `build` job
then builds both zips, the sources zip, `SHA256SUMS` and a provenance
attestation with a read-only token, and the `upload` job attaches them to the
release. Do not edit the version or the generated
changelog sections by hand: commit types decide them.

The release PR is opened with the `RELEASE_PLEASE_TOKEN` secret when it is set,
and starts CI. Without it, `GITHUB_TOKEN` opens the PR, which starts no CI, and
the required checks never report: close and reopen it, wait for green, then
squash-merge it. A docs-only or chore-only change opens no release PR; it ships with
the next `feat` or `fix`. After the release, check that the Chrome, Firefox and
sources zips match `SHA256SUMS` and that both manifests show the new version,
only `activeTab` and `storage`, no `key`, and the CSP.

## Store submission

Scalpel is listed on the Chrome Web Store and on AMO (slug `scalpel-url`). The listing text is in `store/README.md`; the
dashboard fields, permission justifications, privacy answers and reviewer
notes are in `store/chrome-web-store.md` and `store/firefox-amo.md`.
Screenshots and the promo tile are in `store/`. The privacy policy is served
from GitHub Pages (`privacy.html`). The `publish` job in `release.yml` uploads
the release zips to both stores after an approval on the `store` environment;
[docs/releasing.md](docs/releasing.md) has the secrets it needs. The Firefox add-on id `scalpel@alvarotroya.github.io` must never change
once the add-on is on AMO.

## How the project is run

- Every change goes through a pull request. Pull requests are squash-merged and
  the PR title becomes the commit on `main`, so it must be a Conventional
  Commit (`type(scope): summary`); release-please builds the version and
  changelog from those titles.
- A pull request may be merged once CI is green; no approval is required.
- Commits use the owner's personal identity (`alvaro.troya.ec@googlemail.com`)
  and are signed, never a work email. Commits, PR text and issues carry no AI
  attribution.
- Do not add a permission without the owner's agreement (see Permissions).
- Outside contributors: GitHub holds a new contributor's first CI run until a
  maintainer approves it (`gh api -X POST
  repos/alvarotroya/scalpel/actions/runs/<id>/approve`). Review, run the suite
  locally, then approve the run. Maintainers may push to a contributor's branch
  to resolve a small conflict; say so in a comment.
- Dependabot opens weekly grouped updates with a 7-day cooldown;
  `dependabot-automerge.yml` squash-merges minor and patch updates on green CI,
  majors stay open for review.

## Repository settings (not in the code)

- Merging: squash only, title from the PR title, empty body, auto-merge
  allowed, head branches deleted after merge.
- Ruleset on `main`: no deletion, no force-push, changes through a pull request
  with resolved review threads (0 approvals), required checks `typecheck`,
  `lint`, `unit`, `build`, `e2e`. Repository admins may bypass through a pull
  request only. `e2e-firefox` runs but is not required.
- Actions: read-only default token; workflows may approve PRs.
- Security: Dependabot alerts and security updates, secret scanning with push
  protection, private vulnerability reporting, CodeQL default setup, OpenSSF
  Scorecard.
- Pages: the demo and privacy page, built from `main` by `pages.yml`.
- Social preview: `docs/media/social-preview.png`, uploaded by hand under
  Settings → General.

## Where things stand

The changelog has the released state. Open work is in the issues, each with
files and a proposed fix. #77 (side panel) needs the owner's decision because of the new
permission. #70 is the manual test
record.

## Maintaining this file

Keep this file for knowledge useful to almost every agent session in this
project. Do not repeat what the code already shows; point to the file instead.
Prefer rewriting or pruning entries over appending new ones.
