import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

// VITE_E2E=1 is the end-to-end build; VITE_E2E=release keeps its key but not `tabs`,
// so the release tier tests the popup as it ships, on activeTab alone.
const e2e = process.env.VITE_E2E === '1';
const release = process.env.VITE_E2E === 'release';

export default defineConfig({
  srcDir: '.',
  // A separate folder, so the test build never ends up in a store zip or a loaded unpacked build.
  outDir: e2e ? '.output-e2e' : release ? '.output-e2e-release' : '.output',
  // Firefox gets the same MV3 manifest as Chrome.
  manifestVersion: 3,
  zip: {
    // Sources zip for AMO review: everything needed to rebuild, nothing generated.
    excludeSources: ['.github/**', 'archive/**', 'coverage/**', 'demo/**', 'docs/**', 'store/**', 'tests/**', 'tools/**'],
  },
  hooks: {
    // Ship the licence and third-party notices inside every zip.
    'build:publicAssets': (_wxt, files) => {
      for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
        files.push({ absoluteSrc: resolve(file), relativeDest: file });
      }
    },
  },
  manifest: ({ browser }) => ({
    name: 'Scalpel',
    description:
      "Split the current tab's URL into its parts. Copy, edit, insert, reorder or delete one part and navigate to the result.",
    // `tabs` only in the end-to-end build: it lets popup.html?tabId=N run in a tab.
    permissions: ['activeTab', 'storage', ...(e2e ? (['tabs'] as const) : [])],
    // A fixed key gives the Chromium end-to-end builds a known extension id (Firefox pins its UUID by pref).
    ...((e2e || release) && browser !== 'firefox' ? { key: readFileSync('tests/e2e/extension-key.txt', 'utf8').trim() } : {}),
    // No remote loads from extension pages: custom CSS cannot fetch a url() and leak
    // the URL text it can select on. Inline styles are needed for themes and custom CSS.
    content_security_policy: {
      extension_pages:
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'",
    },
    commands: {
      _execute_action: {
        suggested_key: { default: 'Ctrl+Shift+U', mac: 'Command+Shift+U' },
        description: 'Open Scalpel',
      },
    },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'scalpel@alvarotroya.github.io',
              // 140 is the first version that reads data_collection_permissions.
              strict_min_version: '140.0',
              data_collection_permissions: { required: ['none'] },
            },
            // Firefox for Android reads data_collection_permissions from 142.
            gecko_android: { strict_min_version: '142.0' },
          },
        }
      : {}),
  }),
});
