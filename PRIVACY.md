# Privacy policy

Last updated: 2026-12-18

This policy covers the Scalpel browser extension for Chrome, Edge and
Firefox.

## Summary

Scalpel does not collect, transmit, sell or share any data. It has no
server, no analytics and no third-party services.

## What the extension accesses

- **The current tab's URL.** When you click the toolbar icon or press the
  keyboard shortcut, the browser grants the extension access to the active
  tab (the `activeTab` permission). The extension reads that tab's URL to
  display it, and, when you edit a part, navigates that tab to the new URL.
  It cannot access other tabs, your browsing history or page content. The URL
  is processed only in the popup on your device and is not stored.
- **Your settings.** Theme, click actions, tray style, spacer settings and
  custom CSS are saved with the browser's extension storage (the `storage`
  permission). The extension uses `storage.sync` when it is available, so the
  browser may sync these settings across your devices through your browser
  account, under the browser vendor's privacy policy. Otherwise they are kept
  in `storage.local` on your device. URLs are never saved.
- **The clipboard.** When you copy a part, the extension writes that text to
  your clipboard. It does not read the clipboard.

## Network

The extension makes no network requests. All of its code ships inside the
package; nothing is loaded from a remote server. Its pages declare a
Content Security Policy that allows only the extension's own files (plus
inline styles and `data:` images), so custom CSS cannot load anything from
the network either.

## Removing your data

Uninstalling the extension removes its stored settings.

## Changes

Changes to this policy are recorded in this file's history at
<https://github.com/alvarotroya/scalpel/commits/main/PRIVACY.md>.

## Contact

Open an issue at <https://github.com/alvarotroya/scalpel/issues>.
