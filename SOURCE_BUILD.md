# Building Scalpel from source

For add-on reviewers: how to rebuild the Firefox package from the sources zip
(`scalpel-<version>-sources.zip`). The result is byte-identical to the
submitted `scalpel-<version>-firefox.zip`.

## Requirements

- Node.js 24 (any version in `engines` in `package.json` works).
- pnpm, at the version in `packageManager` in `package.json`. With Node's
  corepack: `corepack enable`, and the right pnpm is picked up automatically.
- macOS, Linux or Windows. No other tools are needed.

## Steps

```sh
unzip scalpel-<version>-sources.zip -d scalpel
cd scalpel
pnpm install --frozen-lockfile
pnpm zip:firefox
```

The package is written to `.output/scalpel-<version>-firefox.zip`, and the
unpacked build to `.output/firefox-mv3/`. Compare it with the submitted file,
for example with `sha256sum` on both zips.

## What the build does

[WXT](https://wxt.dev) runs Vite over `entrypoints/` (the popup and options
pages) and `src/`, which are plain TypeScript and CSS with no runtime
dependencies. The manifest is generated from `wxt.config.ts`. The only
third-party code in the package is the Cally date picker (with Atomico,
which its release bundles), vendored unmodified in `vendor/cally/`; see
`vendor/cally/README.md` for its version and checksum, and
`THIRD_PARTY_NOTICES.md`. Vite bundles and minifies the output. The extension
loads no remote code.
