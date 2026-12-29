# Contributing to Scalpel

Thanks for your interest. Bug reports, feature ideas and pull requests are
welcome. By taking part you agree to follow the
[Code of Conduct](.github/CODE_OF_CONDUCT.md). Report security issues privately as
described in [SECURITY.md](.github/SECURITY.md).

## Setup

You need Node.js (the version in `.nvmrc`), pnpm (the version in
`package.json`'s `packageManager`; `corepack enable` provides it) and Chrome,
Edge or Firefox.

1. Fork and clone the repository.
2. `git config blame.ignoreRevsFile .git-blame-ignore-revs`.
3. `pnpm install`.
4. `pnpm dev` starts Chrome with the extension loaded and reloads it on every
   change (`pnpm dev:firefox` for Firefox). Or build once and load the output
   as described in [Install from source](README.md#install-from-source).

## Checks

```sh
pnpm typecheck   # tsc --noEmit, strict
pnpm lint        # Biome lint and formatting checks
pnpm format      # format files with Biome
pnpm test        # unit, corpus and property tests (Vitest)
pnpm test:coverage   # the same, with a coverage report for src/core and storage
pnpm test:e2e    # end-to-end tests (Playwright, Chromium)
pnpm test:e2e:firefox   # smoke specs in Firefox (WebdriverIO, needs Firefox 138+)
pnpm zip && pnpm zip:firefox
tools/check-sources-zip.sh   # the sources zip rebuilds the Firefox add-on file for file
pnpm dlx web-ext@10 lint --warnings-as-errors --source-dir .output/firefox-mv3
```

Run `pnpm exec playwright install chromium` once before the end-to-end tests.
CI runs all of these on every pull request, each as its own required job.

The end-to-end tests describe what the extension does from the outside. A
change in behaviour needs a change in `tests/e2e/`; a refactor must leave them
green. Select elements by role, label or `data-testid` only.

## Code conventions

- **No runtime dependencies and no UI framework.** WXT builds plain
  TypeScript and DOM code. Do not add a runtime dependency without discussing
  it in an issue first. Third-party code goes in `vendor/<name>/`, unmodified,
  with its version, source and licence recorded in its README and in
  `THIRD_PARTY_NOTICES.md`.
- **`src/core/` is pure.** No `document`, `window`, `chrome` or other browser
  globals; Biome enforces this. Browser APIs go through `src/browser/`, DOM
  code lives in `entrypoints/` and `src/ui/`. See
  [docs/architecture.md](docs/architecture.md).
- **`src/core/url-model.ts` is the only place URLs are parsed and rebuilt.**
  The popup must not re-implement either.
- **Untouched bytes survive a round trip.** The model stores the raw text of
  every path segment and query key and value, and re-encodes only the part an
  edit changes: `%20` stays `%20`, `a,b` stays `a,b`, a bare `debug` stays
  bare, a trailing slash is kept. Decoding never throws; a malformed escape
  such as `%zz` falls back to the raw text. Every change to the URL model
  needs a case in `tests/unit/url-model.test.ts`.
- **Edit functions return a result instead of throwing:** `{ ok: true }` or
  `{ ok: false, error }`, so the popup can restore the input and show the
  message.
- **`setHost` takes `host` or `host:port`** as the address bar shows it. A
  port in the text replaces the URL's port and no port removes it. A leading
  `http://` or `https://` also sets the scheme.
- **Hash routes** (`#/…` and `#!/…`) are parsed into their own segments and
  entries, with their own edit functions (`setHashSegment`, `setHashKey`,
  `setHashValue` and the delete counterparts).
- **`url-tokens.ts` and `value-inspect.ts` only read.** Tokens lay character
  ranges over `buildUrl(model)`; `value-inspect.ts` decodes a value for
  display and Copy decoded. An edit re-encodes only the percent layer.
- **No staging.** Each edit calls `chrome.tabs.update` and the popup re-reads
  the tab's URL afterwards.
- **Permissions stay minimal.** `activeTab` already allows reading the URL
  and calling `tabs.update` on the active tab. Do not add `tabs` or host
  permissions; they add install warnings and are not needed. (Only the
  end-to-end build, `VITE_E2E=1`, adds `tabs`.)
- **Settings** live in `chrome.storage.sync`, with a fallback to
  `chrome.storage.local` when sync is missing or fails (Firefox reports an
  unavailable sync as an error). `normalizeSettings` drops unknown fields.
  The storage object is passed in, so tests can use a fake.
- **Themes** are entries in the `THEMES` array in `src/core/themes.ts`. Adding one
  needs no HTML or CSS file.
- **Icons** (`public/icon/*.png`) are rendered from `tools/icon.svg` and
  `tools/icon-16.svg` by `pnpm icons`. Edit the SVGs, not the PNGs.
- **Popup size.** Chromium caps a popup at 800 × 600 px and the shell is
  800 px wide. Under 800 px (Firefox for Android, the demo on a phone) the
  media queries at the end of `src/ui/styles.css` take over.
- **Comments** explain why, not what, and only where the code does not say
  it already. Use 2-space indentation (see `.editorconfig`).

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): summary`, for example `fix(url-model): keep empty query value`.
Common types are `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci` and
`chore`. Keep each commit to one logical change.

Pull requests are squash-merged, and the pull request title becomes the
commit on `main` and the changelog entry. Give the title the same
`type(scope): summary` form.

## Pull requests

1. Open an issue first for anything larger than a small fix, so the approach
   can be agreed before you write code.
2. Create a branch from `main`.
3. Add or update tests, and run the checks above.
4. For visible changes, check the popup by hand in at least one browser and
   add a screenshot to the pull request.
5. Open the pull request against `main` and fill in the template. CI must
   pass before it is merged.

## Releases

Releases are automated with
[release-please](https://github.com/googleapis/release-please). It keeps a
release pull request open that collects the Conventional Commits merged to
`main`: `feat` bumps the minor version, `fix` the patch version, and a `!` or
`BREAKING CHANGE:` footer the major version. Merging that pull request tags
`vX.Y.Z`, bumps `package.json` (WXT copies the version into the manifest),
updates [CHANGELOG.md](CHANGELOG.md) and creates a GitHub Release. The
release workflow then attaches the Chrome zip, the Firefox zip, the Firefox
sources zip, `SHA256SUMS` and build provenance to it, and, once the
maintainer approves the `store` environment, submits the new version to the
Chrome Web Store and addons.mozilla.org (see
[docs/releasing.md](docs/releasing.md)).
