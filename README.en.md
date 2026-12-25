# Currency Converter

[![GitHub Release](https://img.shields.io/github/v/release/trazxdxne/currency-converter?style=flat-square&color=10b981)](https://github.com/trazxdxne/currency-converter/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-059669?style=flat-square)](manifest.json)
[![Platform](https://img.shields.io/badge/Browser-Chromium%20%7C%20Firefox-lightgrey?style=flat-square)](https://github.com/trazxdxne/currency-converter/releases)

<p align="center">
  <a href="README.md"><kbd>Русский</kbd></a>&nbsp;•&nbsp;<kbd><b>English</b></kbd>
</p>

Manifest V3 extension for Chromium and Firefox that detects foreign currency prices on web pages and converts them into your chosen currency, defaulting to `RUB`.

<p align="center">
  <img src="assets/demo.gif" alt="Currency Converter demo" width="100%">
</p>

> Requires only `storage`, `alarms`, and `activeTab`, with no `tabs` permission. Default network access is limited to four open rate providers, fonts are bundled locally, and API keys stay in `storage.local` without syncing.

## Features

- **Keyless defaults**: Automatic fallback chain across `open.er-api.com`, `Frankfurter v2`, and two `fawazahmed0` mirrors covering 200+ currencies including `RUB`, with local caching and scheduled refresh.
- **Accurate price detection**: Reads table columns with currency headers, prices split across multiple HTML elements, price ranges like `$10–20` and `50 - 100 EUR`, and shorthand amounts like `$1.5k`, `2.5M USD`, and `500k EUR`. When `AMD` is enabled, distinguishes the Armenian dram from hardware names `AMD Ryzen` and `Radeon`. Standalone `$` can be mapped to `USD`, `CAD`, `AUD`, `NZD`, `SGD`, `HKD`, or turned off.
- **Display modes, selection chip, and shortcuts**: Shows converted amounts beside prices or replaces originals, with a hover rate tooltip. Selecting a price opens a floating copy chip even on paused sites. `Alt+Shift+C` and `Alt+Shift+X` toggle site pause and display mode without opening the popup.
- **Site modes, manual rates, and custom APIs**: Supports denylist and allowlist domain modes, pinned manual rates per currency pair, CBR Daily, FloatRates, and six API-key services, plus a custom HTTPS JSON API builder with connection testing.
- **Calculator, settings, and backup**: Quick calculator in the popup, 16 target currencies, and live format preview in settings. Includes settings JSON export and import without API keys, light, dark, and system themes, and RU/EN UI.

## Install

Works in any Chromium browser — Chrome, Edge, Brave, Vivaldi, Opera, Arc, or Yandex Browser — and Firefox 142 or newer.

**Chromium from a release archive:**
1. Download the latest `currency-converter-chromium-*.zip` archive from [Releases](https://github.com/trazxdxne/currency-converter/releases/latest) and extract it.
2. Open `chrome://extensions`, `edge://extensions`, or `brave://extensions`.
3. Enable **Developer mode** and click **Load unpacked**.
4. Select the extracted folder containing `manifest.json`.

**Firefox from a release archive:**
1. Download the latest `currency-converter-firefox-*.xpi` package from [Releases](https://github.com/trazxdxne/currency-converter/releases/latest).
2. For a temporary install in standard Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select the downloaded `.xpi` file or `dist-firefox/manifest.json` after building.
3. The `.xpi` package is unsigned; in Firefox Developer Edition, Nightly, Waterfox, or LibreWolf it can be installed permanently with `xpinstall.signatures.required` disabled.

**From source:**
```bash
git clone https://github.com/trazxdxne/currency-converter.git
cd currency-converter
npm install
npm run build   # builds dist/, dist-firefox/, and archives in dist-packages/
```
Load `dist/` in a Chromium browser, `dist-firefox/manifest.json` in Firefox, or the ready-to-upload `.zip` and `.xpi` archives in `dist-packages/`.

## Rate Providers

The provider catalog and parser live in [src/shared/providers.js](src/shared/providers.js). If the selected provider fails, the extension falls back to the `auto` chain or cached rates.

| ID | Provider | Tier | Auth | Host Access |
| :--- | :--- | :--- | :--- | :--- |
| `fawazahmed0` | fawazahmed0 jsDelivr | open | none | built-in |
| `fawazahmed0_pages` | fawazahmed0 Pages | open | none | built-in |
| `open_er_api` | ExchangeRate-API Open | open | none | built-in |
| `frankfurter_v2` | Frankfurter v2 | open | none | built-in |
| `cbr_daily` | CBR Daily JSON | open | none | on demand |
| `floatrates` | FloatRates | open | none | on demand |
| `openexchangerates` | OpenExchangeRates | API key | query `app_id` | on demand |
| `exchangerate_api_v6` | ExchangeRate-API v6 | API key | header `Bearer` | on demand |
| `currencyfreaks` | CurrencyFreaks | API key | query `apikey` | on demand |
| `currencyapi` | CurrencyAPI.com | API key | header `apikey` | on demand |
| `fxratesapi` | FXRatesAPI | API key | query `api_key` | on demand |
| `freecurrencyapi` | FreeCurrencyAPI.com | API key | header `apikey` | on demand |
| `custom` | Custom HTTPS JSON API | custom | none, query, Bearer, or header | on demand |

Access to optional and custom APIs is requested per origin via `optional_host_permissions` when you click "Test & refresh" or "Save & test". Switching away from a custom API revokes its permission automatically.

## Development and Checks

The popup in `src/popup/` and options page in `src/options/` use React 19, Tailwind CSS v4, Motion, and [SmoothUI](https://smoothui.dev/). The background worker in `src/background/`, content script in `src/content/`, and shared modules in `src/shared/` stay in vanilla JS under `globalThis.CurrencyExt`.

```bash
npm install
npm run build          # build dist/, dist-firefox/, and archives in dist-packages/
npm run lint:firefox   # validate the Firefox .xpi package with addons-linter
npm test               # core unit and DOM tests with node:test and jsdom
npm run test:coverage  # coverage thresholds: 85% lines and functions, 80% branches
npm run test:ui        # UI component tests with Vitest and RTL
npm run typecheck      # TypeScript type checking
npm run lint           # lint and format check with Biome
npm run lint:fix       # auto-fix with Biome
npm run test:e2e       # Chromium MV3 E2E tests with Playwright
npm run verify         # run full verification pipeline
```
