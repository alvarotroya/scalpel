# Changelog

All notable changes to this project are recorded here. The project uses
[Semantic Versioning](https://semver.org/). From 1.1.0 on, release-please
writes each entry from the Conventional Commits merged to `main`; do not edit
the generated sections by hand.

## [1.5.0](https://github.com/alvarotroya/scalpel/compare/v1.4.0...v1.5.0) (2026-12-21)


### Features

* **options:** default to system theme and enable formatting ([#122](https://github.com/alvarotroya/scalpel/issues/122)) ([34b6543](https://github.com/alvarotroya/scalpel/commit/34b6543dcd6cb9c69940ed19681ff76e70615672))


### Bug Fixes

* **ci:** restore release asset uploads ([#120](https://github.com/alvarotroya/scalpel/issues/120)) ([95240ee](https://github.com/alvarotroya/scalpel/commit/95240ee4c4c61e715fd7df83279b241f9458212d))

## [1.4.0](https://github.com/alvarotroya/scalpel/compare/v1.3.2...v1.4.0) (2026-12-19)


### Features

* **popup:** add copy as JSON, strip tracking, query filter, decoded preview, keep editing and settings export ([#114](https://github.com/alvarotroya/scalpel/issues/114)) ([6ae4120](https://github.com/alvarotroya/scalpel/commit/6ae412015c654675588f725e79b7df7447320408))
* **popup:** add Undo and keyboard reordering, improve accessibility in popup and settings ([#116](https://github.com/alvarotroya/scalpel/issues/116)) ([d1ae6ad](https://github.com/alvarotroya/scalpel/commit/d1ae6adbdb8bf7ad2f26419986e7c682faac0386))
* **popup:** insert hash-route parts and keep edits on the loaded tab ([#118](https://github.com/alvarotroya/scalpel/issues/118)) ([299a7ce](https://github.com/alvarotroya/scalpel/commit/299a7ceaf561fd75d4f3ac9c1d8176df754707f2))


### Bug Fixes

* harden URL edits, follow tab redirects, byte-cap custom CSS and clarify toasts ([#117](https://github.com/alvarotroya/scalpel/issues/117)) ([58e4f49](https://github.com/alvarotroya/scalpel/commit/58e4f490987476b7a07a7d074027786d422656d8))
* **popup:** show the Insert here pill when it has keyboard focus ([#111](https://github.com/alvarotroya/scalpel/issues/111)) ([89a7941](https://github.com/alvarotroya/scalpel/commit/89a7941df9309499e048d53ebb061baaccee45f4))

## [1.3.2](https://github.com/alvarotroya/scalpel/compare/v1.3.1...v1.3.2) (2026-12-18)


### Bug Fixes

* **options:** keep focus when theme settings change ([#81](https://github.com/alvarotroya/scalpel/issues/81)) ([fe45823](https://github.com/alvarotroya/scalpel/commit/fe45823fa3dfdcb8e4c4b9669e7b842f2bd49c0f))

## [1.3.1](https://github.com/alvarotroya/scalpel/compare/v1.3.0...v1.3.1) (2026-12-18)


### Bug Fixes

* **options:** keep custom CSS off the settings page ([#105](https://github.com/alvarotroya/scalpel/issues/105)) ([2abfdd3](https://github.com/alvarotroya/scalpel/commit/2abfdd3c42bc0bf6658079eab38c66f7276daac8))
* **popup:** let the mouse focus the date picker's Date and Time fields ([#82](https://github.com/alvarotroya/scalpel/issues/82)) ([551a794](https://github.com/alvarotroya/scalpel/commit/551a794ce686e3f5ed18e0f53f86ecacb41e66a2))
* **popup:** show no insert gaps between a fragment route's rows ([#107](https://github.com/alvarotroya/scalpel/issues/107)) ([abd242f](https://github.com/alvarotroya/scalpel/commit/abd242fcf11d5897aa49df07b96ec45800eef14d))
* **security:** add a content security policy for the extension pages ([#106](https://github.com/alvarotroya/scalpel/issues/106)) ([a9f4c00](https://github.com/alvarotroya/scalpel/commit/a9f4c00afed4eb73772614aed6052866f716fa53))

## [1.3.0](https://github.com/alvarotroya/scalpel/compare/v1.2.0...v1.3.0) (2026-12-16)


### Features

* **popup:** click the divider between two rows to insert there ([#74](https://github.com/alvarotroya/scalpel/issues/74)) ([6ba6b52](https://github.com/alvarotroya/scalpel/commit/6ba6b52feba882ecde336bd5c63935c60028d451))
* **popup:** open without the hover tray by default, and add Copy decoded to the rows ([#73](https://github.com/alvarotroya/scalpel/issues/73)) ([a66f97f](https://github.com/alvarotroya/scalpel/commit/a66f97f2ec61c1eee7122daf316c661b889748ef))
* **popup:** resize the popup with a grip in its corner ([#76](https://github.com/alvarotroya/scalpel/issues/76)) ([80f687f](https://github.com/alvarotroya/scalpel/commit/80f687f91e357fb3d7b6c66ff729ba33e202a9f5))


### Bug Fixes

* **popup:** keep a parameter's name readable next to a long value ([#78](https://github.com/alvarotroya/scalpel/issues/78)) ([fdfbe17](https://github.com/alvarotroya/scalpel/commit/fdfbe1792a065eebe305564460d11a95bcf20496))
* **popup:** style the settings button like the other icon buttons ([#72](https://github.com/alvarotroya/scalpel/issues/72)) ([2b7bfef](https://github.com/alvarotroya/scalpel/commit/2b7bfefa1fb54da5f919ee8bc3a30c731f707e4d))

## [1.2.0](https://github.com/alvarotroya/scalpel/compare/v1.1.0...v1.2.0) (2026-12-16)


### Bug Fixes

* **firefox:** read-only schemes and no innerHTML in the date popover ([#39](https://github.com/alvarotroya/scalpel/issues/39)) ([69ecf63](https://github.com/alvarotroya/scalpel/commit/69ecf63f37a3e2c3d5d915d49e31cf41cfe8f42b))
* **popup:** a refused navigation puts the tab's real URL back in the popup ([#61](https://github.com/alvarotroya/scalpel/issues/61)) ([09c3784](https://github.com/alvarotroya/scalpel/commit/09c3784a2111c971c7bd7cfe825ab7755235a4d7))
* **popup:** a settings change no longer drops an edit in progress ([#69](https://github.com/alvarotroya/scalpel/issues/69)) ([2372aa5](https://github.com/alvarotroya/scalpel/commit/2372aa5b463a17634ac1729f730c286025250fff)), refs [#66](https://github.com/alvarotroya/scalpel/issues/66)
* **popup:** date picker ranges use local time, and Escape closes it from any field ([#59](https://github.com/alvarotroya/scalpel/issues/59)) ([48e2659](https://github.com/alvarotroya/scalpel/commit/48e265905b8a7ec4865da559eacf02f2614b5227))
* **popup:** draw the settings button as an SVG icon instead of the ⚙ character ([#68](https://github.com/alvarotroya/scalpel/issues/68)) ([4db7104](https://github.com/alvarotroya/scalpel/commit/4db7104418f76408247925900c4aff5d86033a79))
* **popup:** Enter on an unchanged fragment no longer navigates ([#57](https://github.com/alvarotroya/scalpel/issues/57)) ([47960ba](https://github.com/alvarotroya/scalpel/commit/47960bad79b79527387f4d1c5e809541cd259475))
* **popup:** keys act on the focused part, not on the last selected one ([#53](https://github.com/alvarotroya/scalpel/issues/53)) ([f58f35f](https://github.com/alvarotroya/scalpel/commit/f58f35f255145f142d4b70b7378ec7d13952a56a))
* **popup:** scroll the rows of a long URL instead of cutting them off ([#55](https://github.com/alvarotroya/scalpel/issues/55)) ([98037e9](https://github.com/alvarotroya/scalpel/commit/98037e96d11e494e9b8cd45b3ddb4d3b9b806106))
* **url:** keep about: and data: URLs intact and build edits the browser keeps as they are ([#44](https://github.com/alvarotroya/scalpel/issues/44)) ([1a3001f](https://github.com/alvarotroya/scalpel/commit/1a3001f2ad69cc605ac54804c8972adac8dba159))

## [1.1.0](https://github.com/alvarotroya/scalpel/compare/v1.0.0...v1.1.0) (2026-12-16)


### Features

* add a live demo on GitHub Pages ([92e62a6](https://github.com/alvarotroya/scalpel/commit/92e62a6d171357dd8de479cbb1bdd9fa53b447e1))
* generate store screenshots, demo GIF and social preview with Playwright ([650c59e](https://github.com/alvarotroya/scalpel/commit/650c59e6526617c7d3ae7af418beca52d9eeb1db))
* **ui:** new extension icon ([7d9da77](https://github.com/alvarotroya/scalpel/commit/7d9da779a7cb087b6ece9965eae89f74b4b64c1b))


### Bug Fixes

* **core:** reject out-of-range indices in URL model edits ([5ae0e41](https://github.com/alvarotroya/scalpel/commit/5ae0e41042958d707fb2cd1edbdf15b5a282fae8)), refs [#24](https://github.com/alvarotroya/scalpel/issues/24)
* **popup:** keep the button role on Add segment and Add parameter ([116f66c](https://github.com/alvarotroya/scalpel/commit/116f66c525efd21e8b985ca013f007bb8590df95)), refs [#22](https://github.com/alvarotroya/scalpel/issues/22)

## 1.0.0

First version, loaded unpacked from source.

- URL shown as one line split into coloured parts, with a row per host, path
  segment and query or fragment parameter.
- Copy, copy URL until here, edit, trim URL after here, delete, insert and
  drag-and-drop reorder for each part.
- Hash-route fragments (`#/…`, `#!/…`) parsed into their own path and
  parameters.
- Date and datetime picker for ISO date values.
- Copy decoded for percent-encoded, base64, JSON, JWT and nested URL values.
- Read-only mode on restricted pages.
- Nine themes plus System, custom CSS, configurable click actions and hover
  tray style.
- Ctrl+Shift+U (Cmd+Shift+U on macOS) keyboard shortcut.
