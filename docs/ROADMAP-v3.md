# Currency Converter v3.0.0 Roadmap & Architecture Plan

**Status:** Proposed (Research Complete, Ready for Approval)  
**Baseline:** `v2.5.0` (`npm run verify` passing: 75/75 unit tests, 97.58% line coverage, typecheck, Biome lint, Playwright MV3 E2E)  
**Primary Research:** [`docs/research-v3-apis.md`](research-v3-apis.md)

---

## 1. Release Goals (v3.0.0)

1. **Multi-Provider Open (Keyless) Rate Chain:** Replace fragile single-vendor dependency with a resilient, zero-config fallback chain supporting 200+ currencies including RUB/CIS.
2. **First-Class Paid / API-Key Presets:** Support major freemium and paid currency APIs with local-only secret storage and zero quota waste.
3. **Bring Your Own API (BYO Custom Provider):** Allow power users to connect *any* HTTPS JSON currency API using declarative, eval-free mapping rules and on-demand MV3 `optional_host_permissions`.
4. **v3.0.0 Extension Polish:** Fix remaining UX/manifest rough edges found in the v2.5.0 audit (dynamic version badge, neutral extension name, actionable sync errors, provider attribution, settings export/import).

---

## 2. Architecture & Deep Module Design

Following deep-module seam principles (small interface, complex behavior hidden inside, dependencies injected for testability):

### 2.1 New Module: `CurrencyExt.providers` (`src/shared/providers.js`)
Owns the entire provider catalog, request building, and eval-free response normalization behind a minimal interface:
- `CATALOG` — frozen registry of built-in open and API-key providers (metadata, URL templates, auth mode, extractor descriptor, attribution URL).
- `buildRequest(providerConfig, secret)` — builds `{ url, headers, origin }` with URL-encoded query params or auth headers; enforces `https:` (or `http://localhost` / `http://127.0.0.1` for local dev).
- `extractRates(payload, extractorSpec)` — pure-JS, MV3 CSP-compliant (zero `eval`/`new Function`) JSON normalizer:
  - Safe dot/bracket path traversal blocking `__proto__`, `constructor`, `prototype`.
  - Supports both `map` mode (`{ rates: { EUR: 0.92 } }`, nested `{ data: { EUR: { value: 0.92 } } }`, prefixed keys like CurrencyLayer `USDRUB`) and `array` mode (Frankfurter v2 `[{ quote: "EUR", rate: 0.92 }]`).
  - Case-insensitive ISO code normalization (`.toUpperCase()`), string-to-number coercion (CurrencyFreaks), finite positive validation.
  - Base-currency rebasing to USD (`rate_vs_USD = rate_vs_BASE / rate_USD_vs_BASE`) and optional inverted-rate handling.
- `validateCustomConfig(config)` — validates user-supplied custom provider fields before saving or requesting host permission.

### 2.2 Built-in Provider Lineup

| Tier | Provider ID | Type | Auth | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Default Chain** | `fawazahmed0` | Open (CDN) | None | Primary keyless (jsDelivr + Cloudflare Pages mirror), 200+ currencies, zero rate limits |
| **Default Chain** | `open_er_api` | Open | None | Secondary keyless (`open.er-api.com/v6/latest/USD`), 160+ currencies, attribution link |
| **Default Chain** | `frankfurter_v2` | Open | None | Tertiary keyless (`api.frankfurter.dev/v2/rates?base=USD`), 219 currencies incl. RUB, array parser |
| **Optional Open** | `cbr_daily` | Open (RUB) | None | Official Central Bank of Russia JSON mirror (`cbr-xml-daily.ru/latest.js`), rebased from RUB |
| **Optional Open** | `floatrates` | Open | None | `floatrates.com/daily/usd.json`, 12h updates, nested `rate` field |
| **API-Key Preset** | `openexchangerates` | Freemium/Paid | Query `app_id` | Existing preset (1k req/mo free, USD base) |
| **API-Key Preset** | `exchangerate_api_v6` | Freemium/Paid | Bearer Header | `v6.exchangerate-api.com`, 1.5k req/mo free, `conversion_rates` |
| **API-Key Preset** | `currencyfreaks` | Freemium/Paid | Query `apikey` | 1k req/mo free, HTTPS, string rate values |
| **API-Key Preset** | `currencyapi` | Freemium/Paid | Header `apikey` | 300 req/mo free, nested `data.{CODE}.value` |
| **API-Key Preset** | `fxratesapi` | Freemium/Paid | Query `api_key` | 185+ currencies, flat `rates` |
| **API-Key Preset** | `freecurrencyapi` | Freemium/Paid | Header `apikey` | 5k req/mo free, ~33 currencies incl. RUB |
| **Custom** | `custom` | User-defined | None / Query / Header | Any HTTPS JSON endpoint with declarative extractor + Test Connection |

*Deprecated in v3.0.0:* legacy `api.exchangerate-api.com/v4/latest/USD` removed in favor of `fawazahmed0` + `open.er-api.com/v6` + `frankfurter_v2`.

### 2.3 MV3 Permissions Posture (`manifest.json`)
- **`host_permissions` (install-time, minimal):** Only the default keyless fallback chain:
  - `https://cdn.jsdelivr.net/*`
  - `https://latest.currency-api.pages.dev/*`
  - `https://open.er-api.com/*`
  - `https://api.frankfurter.dev/*`
- **`optional_host_permissions`:** `["https://*/*"]`
  - Requested on demand via `chrome.permissions.request({ origins: [origin] })` inside the Options page user-gesture click handler when enabling an opt-in open provider, paid preset, or custom API.
  - Checked via `chrome.permissions.contains()` in `rate_service.js` before fetching optional/custom hosts (fails cleanly with `permission_required` instead of opaque network error).
  - Revoked via `chrome.permissions.remove()` when switching away from or deleting a custom provider.

### 2.4 Storage Schema v3 (`src/shared/storage.js`)
- `schemaVersion: 3` idempotent migration:
  - Sync settings add `rateProvider` (`'auto'` default, or any preset ID / `'custom'`) and non-secret `customApiConfig` (`name`, `urlTemplate`, `authType`, `authParamName`, `responseMode`, `ratesPath`, `codeField`, `valueField`, `baseCurrency`, `invertedRates`, `keyPrefix`).
  - Local-only secrets (`chrome.storage.local`, never synced, never logged): `providerSecrets` map (`{ openexchangerates: '...', custom: '...' }`). Migrates legacy `local.appId` -> `local.providerSecrets.openexchangerates` automatically.

---

## 3. v3.0.0 Polish Audit Findings

Items identified during the v2.5.0 codebase audit to include in v3.0.0:

1. **Dynamic Version Badge (`src/popup/popup.html`, `src/popup/popup.js`):** Replace hardcoded `v2.5.0` text with `chrome.runtime.getManifest().version` so popup UI never drifts from `manifest.json`.
2. **Target-Currency-Neutral Manifest Name (`manifest.json`):** Rename `"Currency to RUB Converter"` to `"Currency Converter"` to match the 16-currency neutral UI introduced in v2.5.0.
3. **Actionable Sync Error Reporting (`src/background/rate_service.js`, `src/popup/popup.js`):** Return structured error reason (`http_401`, `http_429`, `timeout`, `invalid_payload`, `permission_required`, `network`) so Popup displays a clear localized hint instead of a generic failure label.
4. **Clickable Rate Source & Attribution (`src/popup/popup.html`, `src/options/options.html`):** Clicking the rate source in Popup opens Options directly to the API card; display required attribution link when `open_er_api` is active.
5. **Settings Export / Import (`src/options/options.html`, `src/options/options.js`):** Add JSON backup/restore for sync settings (strictly excluding local API keys/secrets) with schema validation.
6. **Consistent i18n Coverage (`src/shared/i18n.js`):** 100% RU/EN dictionary parity for all new providers, custom API form fields, validation messages, and sync errors.

---

## 4. Phased Implementation Plan

### Phase 1 — Provider Catalog & Eval-Free Extractor
- **Scope:** Create `src/shared/providers.js` (`CurrencyExt.providers`) + comprehensive unit tests `tests/providers.test.js` covering every built-in open/paid payload fixture (including fawazahmed0 lowercase, Frankfurter v2 array, CBR RUB-base rebasing, FloatRates nested `rate`, CurrencyFreaks strings, CurrencyAPI nested `value`, CurrencyLayer prefixed keys, prototype-pollution guards, URL validation).
- **Exit Criteria:** `npm run typecheck && npm run lint && npm run test:coverage` green; >=90% line/branch coverage on `providers.js`.

### Phase 2 — Storage v3, Rate Service & MV3 Permissions
- **Scope:**
  - Upgrade `src/shared/storage.js` to `schemaVersion: 3` with `providerSecrets` (local-only) and `rateProvider` / `customApiConfig` (sync).
  - Refactor `src/background/rate_service.js` to execute the selected provider + fallback chain via `CurrencyExt.providers`, check optional host permissions, return structured error codes, and expose `testProvider` message handler.
  - Update `manifest.json` (`version: "3.0.0"`, neutral `name`, trimmed `host_permissions` + `optional_host_permissions: ["https://*/*"]`) and `src/background/service_worker.js` (load `providers.js`, wire `chrome.permissions`).
  - Update `tests/storage.test.js` and `tests/rate_service.test.js`.
- **Exit Criteria:** `npm run typecheck && npm run lint && npm run test:coverage` green.

### Phase 3 — Options API Manager, BYO Custom API UI & Popup Polish
- **Scope:**
  - Redesign Options Tab 3 "Rate Feeds & Schedule" card (`options.html`, `options.css`, `options.js`): grouped provider selector, contextual masked API key input, expandable Custom API builder with **"Test Connection"** live rate preview (`chrome.permissions.request` on click), permission revocation on removal, and Settings Export/Import.
  - Polish Popup (`popup.html`, `popup.js`): dynamic manifest version, structured sync error messages, clickable source shortcut to Options API section.
  - Update RU/EN dictionaries in `src/shared/i18n.js` and unit tests (`tests/options.test.js`, `tests/popup.test.js`, `tests/i18n.test.js`).
- **Exit Criteria:** `npm run typecheck && npm run lint && npm run test:coverage` green.

### Phase 4 — E2E Verification, Docs & Release Prep
- **Scope:**
  - Extend Playwright MV3 E2E (`tests/e2e/extension.spec.js`) to test switching open/paid providers, custom API test/save, local-only secret isolation, and settings export/import.
  - Update `README.md`, `CHANGELOG.md` (`[3.0.0]`), and `package.json` (`3.0.0`).
  - Run full `npm run verify` and independent code review before tagging/releasing.
- **Exit Criteria:** Full `npm run verify` green, clean `git status`, zero regressions.

---

## 5. Open Decisions Before Phase 1

1. **Default Open Chain Order:** Confirm `fawazahmed0 (jsDelivr + Cloudflare Pages)` -> `open.er-api.com` -> `Frankfurter v2` as the zero-config default.
2. **Optional vs Install-Time Permissions for Paid Presets:** Keep paid presets under `optional_host_permissions` (cleaner Chrome install warning, one-click grant when user selects a paid preset) — recommended.
3. **Manifest Name:** Confirm renaming `"Currency to RUB Converter"` -> `"Currency Converter"` for v3.0.0.
