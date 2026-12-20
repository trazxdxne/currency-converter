# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.0] - 2026-12-20

### Added
- Restored **Current Website** Pause/Resume card in Popup synced two-way with `ignoredSites` using strict domain and subdomain boundary matching.
- Added **Page Scanner & Filtering** card on Options Tab 3 exposing `minimumAmount` (default `0`) and `throttleMs` (`50` / `150` / `300` / `500` / `1000` ms, default `150`).
- Enabled Armenian Dram (`AMD`) conversions with lookahead filtering that excludes `AMD Ryzen`, `Radeon`, `EPYC`, `Threadripper`, `Athlon`, and `Instinct` hardware labels.
- Separated **Default (15)** (`Reset`) and **Clear** (`[]`, converts nothing) presets in Options source currencies.
- Added masked password input with show/hide toggle for OpenExchangeRates App ID, stored exclusively in `chrome.storage.local` with automatic one-time migration from `chrome.storage.sync` (`schemaVersion: 2`).
- Bundled local variable WOFF2 subsets for `Plus Jakarta Sans` and `JetBrains Mono` under `src/assets/fonts/`.
- Added WAI-ARIA keyboard tab navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`) on the Options tablist.
- Added full verification toolchain: `tsc --noEmit` (`checkJs` + `strict`), Biome JS/CSS linting, `node:test` + `linkedom` coverage gates, and Playwright unpacked MV3 Chromium E2E tests.

### Changed
- Refactored extension into 6 deep UMD modules under `globalThis.CurrencyExt` (`currencies`, `converter`, `storage`, `i18n`, `domScanner`, `rateService`) with thin MV3 entry points.
- Trimmed `manifest.json` permissions by removing `"tabs"` from `permissions` and `"<all_urls>"` from `host_permissions`.
- Unified Quick Calculator and Options Live Sandbox on `CurrencyExt.converter.evaluate()` with full multiplier (`$1.5k`, `2 млн €`) and `minimumAmount` support.
- Updated `.cur-conv-rub` in-page badge styles for adaptive contrast across light and dark website surfaces and deduplicated UI theme tokens via CSS `light-dark()`.
- Defaulted `roundingDirection` consistently to `"round"` across all contexts and made header/rounding copy target-currency-neutral.

### Fixed
- Treated `,-` and `.--` strictly as zero-decimal price punctuation rather than implicit Czech Koruna (`CZK`).
- Fixed case-insensitive currency symbol matching (e.g., `12 br`, `50 kč`) while rejecting prefix substring false positives (`250 kcal`).
- Fixed empty `enabledCurrencies: []` converting every currency instead of none.
- Fixed substring false positives in `ignoredSites` (e.g., `x.com` matching `netflix.com`).
- Fixed rate-provider quota drain where Options autosave triggered `refreshRates` on unrelated setting edits whenever an App ID was present; added 8s fetch timeouts, URL-encoded `appId`, payload schema validation, and concurrent refresh deduplication.
- Replaced global `click`/`input`/`change` full-body DOM timers with one coalesced `throttleMs` scheduler, reset processed-node tracking cleanly on config updates, and fixed text-node sibling restoration normalization.
- Removed all `innerHTML` / `data-i18n-html` sinks, fixed invalid comma-joined `@media` CSS rules, removed duplicate `@import` loads, and awaited clipboard writes before showing `"Copied!"`.

## [2.4.0] - 2026-09-18

### Added
- Configurable source currencies manager in Settings to filter which currencies are converted on web pages.
- Interactive currency chips with one-click removal and live sandbox synchronization.
- Dynamic dropdown in Settings that only shows unadded currencies.
- Presets to quickly toggle between main currencies, all currencies, or reset.
- Manual currency code input field for any ISO currency code.

### Fixed
- Prevented false positive conversions where word-embedded characters were mistaken for currency symbols (e.g. "12 Broken" no longer converts "12 Br" to RUB).
- Enforced strict word-boundary checks on Latin, Cyrillic, and extended Latin characters for prefix and suffix currency matching.
- Eliminated settings page label flickering on page refresh (F5).
- Prevented thousands multiplier ("K") from misidentifying Czech Koruna ("Kč").
- Aligned versioning across `package.json`, `manifest.json`, and options UI to 2.4.0.

### Changed
- Refined Settings UI typography and layout: removed shouting all-caps, redundant parentheses, and shortened labels.

[2.5.0]: https://github.com/trazxdxne/currency-converter/compare/v2.4.0...v2.5.0
[2.4.0]: https://github.com/trazxdxne/currency-converter/releases/tag/v2.4.0
