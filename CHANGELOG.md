# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

[2.4.0]: https://github.com/trazxdxne/currency-converter/releases/tag/v2.4.0
