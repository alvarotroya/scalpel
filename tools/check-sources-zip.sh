#!/usr/bin/env bash
# Rebuilds the Firefox add-on from the sources zip, the way an AMO reviewer
# does, and fails unless every file in it is identical to the one in
# .output/*-firefox.zip. Files, not zip bytes: the zip container depends on the
# Node.js version's zlib, the files inside do not. Run after `pnpm zip:firefox`.
set -euo pipefail

cd "$(dirname "$0")/.."
version=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json)
sources=.output/scalpel-$version-sources.zip
built=.output/scalpel-$version-firefox.zip
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

unzip -q "$sources" -d "$work/src"
(cd "$work/src" && pnpm install --frozen-lockfile --silent && pnpm zip:firefox >/dev/null)

unzip -q "$built" -d "$work/a"
unzip -q "$work/src/.output/$(basename "$built")" -d "$work/b"
if diff -r "$work/a" "$work/b"; then
  echo "OK: the add-on rebuilt from $(basename "$sources") has the same files as $(basename "$built")"
else
  echo "FAIL: the add-on rebuilt from $(basename "$sources") differs from $(basename "$built")" >&2
  exit 1
fi
