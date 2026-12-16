#!/usr/bin/env bash
# Rebuilds the Firefox zip from the sources zip, the way an AMO reviewer does,
# and fails unless the result is byte-identical. Run after `pnpm zip:firefox`.
set -euo pipefail

cd "$(dirname "$0")/.."
sources=$(ls .output/*-sources.zip)
built=$(ls .output/*-firefox.zip)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

unzip -q "$sources" -d "$work"
(cd "$work" && pnpm install --frozen-lockfile --silent && pnpm zip:firefox >/dev/null)

if cmp -s "$built" "$work/.output/$(basename "$built")"; then
  echo "OK: $(basename "$built") rebuilds byte-identically from $(basename "$sources")"
else
  echo "FAIL: the zip rebuilt from $(basename "$sources") differs from $(basename "$built")" >&2
  exit 1
fi
