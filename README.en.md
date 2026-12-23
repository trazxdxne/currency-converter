# Currency Converter

[![GitHub Release](https://img.shields.io/github/v/release/trazxdxne/currency-converter?style=flat-square&color=10b981)](https://github.com/trazxdxne/currency-converter/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-059669?style=flat-square)](manifest.json)
[![Platform](https://img.shields.io/badge/Browser-Chromium-lightgrey?style=flat-square)](https://github.com/trazxdxne/currency-converter/releases)

<p align="center">
  <a href="README.md"><kbd>Русский</kbd></a>&nbsp;•&nbsp;<kbd><b>English</b></kbd>
</p>

Chromium Manifest V3 extension that detects foreign currency prices on web pages and converts them into your chosen currency, defaulting to `RUB`. The Popup and Options UIs are built with React 19, Tailwind CSS v4, Motion, and [SmoothUI](https://smoothui.dev/) components, while the service worker and content scripts stay in lightweight vanilla JS.

> Minimal permissions `storage`, `alarms`, and `activeTab` without `"tabs"` or `"<all_urls>"`. WOFF2 fonts are bundled locally, and all API keys stay in `chrome.storage.local` without syncing.

## Features

- **Keyless defaults**: Uses an automatic fallback chain `fawazahmed0` via jsDelivr CDN and Cloudflare Pages → `open.er-api.com` → `Frankfurter v2` covering 200+ currencies including `RUB`, with local caching and scheduled refresh.
- **Accurate parsing**: Handles multipliers like `$1.5k`, `2 млн €`, `2.5B USD`, `500 тыс. zł`, and `5кк`, adjacent DOM nodes, table headers with currency codes, case-insensitive symbols like `12 br` and `50 kč`, and zero-decimal dashes like `500,- €` while skipping bare `1 200,-`. Filters `AMD` hardware names such as `Ryzen`, `Radeon`, and `EPYC`, and lets you map bare `$` to `USD`, `CAD`, `AUD`, or `Off`.
- **Two modes & per-site pause**: Appends converted amounts beside prices or replaces originals with a hover tooltip. The Popup site card pauses conversion per domain in one click.
- **Paid & custom APIs**: Includes presets `CBR Daily`, `FloatRates`, `OpenExchangeRates`, `ExchangeRate-API v6`, `CurrencyFreaks`, `CurrencyAPI.com`, `FXRatesAPI`, and `FreeCurrencyAPI.com`, plus an eval-free HTTPS JSON builder with connection testing.
- **Popup, themes & backup**: Quick calculator with multipliers, unit-rate hint, and sync error banner; 16 target currencies; live preview sandbox; JSON export and import without API keys; light, dark, and system themes; and RU/EN UI.

## Install

Works in any Chromium browser: Chrome, Edge, Brave, Vivaldi, Opera, Arc, or Yandex Browser.

**From a release archive:**
1. Download the latest `currency-converter-*.zip` archive from [Releases](https://github.com/trazxdxne/currency-converter/releases/latest) and extract it.
2. Open `chrome://extensions`, `edge://extensions`, or `brave://extensions`.
3. Enable **Developer mode** and click **Load unpacked**.
4. Select the extracted folder containing `manifest.json`.

**From source:**
```bash
git clone https://github.com/trazxdxne/currency-converter.git
cd currency-converter
npm install
npm run build   # builds the unpacked MV3 extension into dist/
```
Then load the `dist/` directory as an unpacked extension.

## Rate Providers

Catalog and unified extractor live in [src/shared/providers.js](src/shared/providers.js). Selecting a keyed or custom provider keeps the `auto` chain as a fallback.

| ID | Provider | Tier | Auth | Host Permission |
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
| `custom` | Custom HTTPS JSON API | custom | none / query / Bearer / header | on demand |

Optional and custom origins are requested per host via `optional_host_permissions: ["https://*/*"]` on user click and revoked when switching away. Details: [docs/research-v3-apis.md](docs/research-v3-apis.md) and [docs/ROADMAP-v3.md](docs/ROADMAP-v3.md).

## Development & Checks

Modules sit under `globalThis.CurrencyExt`: `src/shared/` with `currencies`, `providers`, `converter`, `storage`, and `i18n`; `src/background/` with `rate_service` and `service_worker`; `src/content/` with `dom_scanner` and `content`; plus `src/popup/` and `src/options/`.

```bash
npm install
npm run build          # builds Popup and Options with Vite, React, and SmoothUI into dist/
npm test               # core unit and DOM tests with node:test and jsdom
npm run test:coverage  # thresholds: 85% lines/functions, 80% branches
npm run test:ui        # SmoothUI component tests with Vitest and RTL
npm run typecheck      # typecheck via tsc --noEmit for tsconfig.json and tsconfig.ui.json
npm run lint           # biome check src tests manifest.json package.json
npm run lint:fix       # Biome auto-format
npm run test:e2e       # Playwright MV3 E2E in Chromium against dist/
npm run verify         # full verification pipeline
```
