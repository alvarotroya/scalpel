# Building Scalpel from source

For add-on reviewers: how to rebuild the Firefox package from the sources zip
(`scalpel-<version>-sources.zip`). Every file in the result is identical to
the one in the submitted `scalpel-<version>-firefox.zip`. The zip files
themselves can differ by a few bytes, because the compression depends on the
Node.js version.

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
unpacked build to `.output/firefox-mv3/`. To compare it with the submitted
file:

```sh
mkdir submitted && unzip -q scalpel-<version>-firefox.zip -d submitted
diff -r submitted .output/firefox-mv3
```

The release's CI log ("List the Firefox build's files with their SHA-256")
also lists every file with its checksum.

## What the build does

[WXT](https://wxt.dev) runs Vite over `entrypoints/` (the popup and options
pages) and `src/`, which are plain TypeScript and CSS with no runtime
dependencies. The manifest is generated from `wxt.config.ts`. The only
third-party code in the package is the Cally date picker (with Atomico,
which its release bundles), vendored unmodified in `vendor/cally/`; see
`vendor/cally/README.md` for its version and checksum, and
`THIRD_PARTY_NOTICES.md`. Vite bundles and minifies the output. The extension
loads no remote code.
