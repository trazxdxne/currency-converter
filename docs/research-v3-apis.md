# Currency Converter v3.0.0 Research: Exchange Rate APIs & MV3 Custom Provider Architecture

**Scope:** Primary-source technical evaluation of keyless (open) exchange rate APIs, API-keyed (freemium/paid) exchange rate APIs, and Chromium Manifest V3 (MV3) architecture for a "Bring Your Own API" (BYO) custom provider in `Currency to RUB Converter` (currently `v2.5.0`, targeting `v3.0.0`).

**Current v2.5.0 Baseline (`manifest.json`):**
- Built-in `host_permissions`: `https://openexchangerates.org/*`, `https://open.er-api.com/*`, `https://api.exchangerate-api.com/*`.
- Internal normalized storage format: USD-based exchange rate map (`rates[ISO_CODE] = units per 1 USD`).

---

## 1. Executive Summary & v3.0.0 Recommendations

1. **Keyless Default Fallback Chain (Built-in, Zero Config):**
   - **Primary:** `fawazahmed0/exchange-api` via jsDelivr CDN (`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`) with its official Cloudflare Pages mirror (`https://latest.currency-api.pages.dev/v1/currencies/usd.json`). Zero rate limits, 200+ currencies (fiat + crypto + metals), full RUB/CIS coverage, daily updates, static CDN reliability.
   - **Secondary:** ExchangeRate-API Open Access (`https://open.er-api.com/v6/latest/USD`). Already in v2.5.0; 160+ currencies including RUB, 24h cadence, requires visible attribution.
   - **Tertiary (Official Central Bank / RUB-focused):**
     - **Frankfurter API v2** (`https://api.frankfurter.dev/v2/rates?base=USD`) — unlike legacy v1 (ECB-only, no RUB since March 2022), **v2 aggregates 130+ central banks, covers 219 currencies, and restores RUB**. Note: v2 returns a JSON array (`[{ date, base, quote, rate }]`), not a flat map.
     - **CBR JSON Mirror** (`https://www.cbr-xml-daily.ru/latest.js`) — optional dedicated "CBR Official Rates" preset for users wanting Central Bank of Russia official rates (base `RUB`, requires rebasing to `USD`).
   - **Deprecate:** `https://api.exchangerate-api.com/v4/latest/USD` (legacy v4; keep only as a last-resort fallback or remove in v3.0.0 in favor of `open.er-api.com/v6` + `fawazahmed0`).
2. **Built-in API-Key Presets (Opt-in):**
   - **OpenExchangeRates** (existing), **ExchangeRate-API v6** (1,500 req/mo free, Bearer header or path auth), **CurrencyFreaks** (1,000 req/mo free, HTTPS, string rate values), **CurrencyAPI.com** (300 req/mo free, nested `data.{CODE}.value`), **FXRatesAPI** (185+ currencies, `api_key` param).
   - **Lower-priority / Caveat Presets:** **FreeCurrencyAPI.com** (only 33 currencies, though includes RUB) and **APILayer family** (Fixer.io / ExchangeRatesAPI.io / CurrencyLayer — restrictive 100–1,000 req/mo free tiers, EUR or USD base locks, CurrencyLayer uses prefixed `USDRUB` keys).
3. **MV3 Custom Provider ("Bring Your Own API"):**
   - Declare `"optional_host_permissions": ["https://*/*"]` in `manifest.json` so built-in install warnings stay minimal while users can add any HTTPS API dynamically.
   - Request exact origin permission (`https://<host>/*`) inside the Options page "Test & Save" click handler (mandatory user gesture for `chrome.permissions.request()`).
   - Revoke unused custom origins via `chrome.permissions.remove()` when the user changes or deletes a custom provider (no user gesture required).
   - Parse arbitrary JSON responses with a pure-JS, eval-free extraction pipeline (MV3 CSP forbids `unsafe-eval` in extension pages and service workers).

---

## 2. Part A: Open (Keyless, Free) Currency Exchange Rate APIs

### Comparison Matrix

| Provider | Primary HTTPS Endpoint | Auth | Base Currency | RUB Support | Coverage | Update Cadence | Rate Limit | Response Shape |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ExchangeRate-API Open Access** (current) | `https://open.er-api.com/v6/latest/USD` | None | Any supported ISO | Yes | ~160+ fiat | Every 24h | Abuse throttle (HTTP 429, 20m cooldown); attribution required | `{ result, time_last_update_unix, base_code, rates: { RUB: ... } }` |
| **ExchangeRate-API Legacy v4** (current) | `https://api.exchangerate-api.com/v4/latest/USD` | None | Any supported ISO | Yes | ~160+ fiat | Every 24h | Legacy / unmaintained | `{ base, date, time_last_updated, rates: { RUB: ... } }` |
| **fawazahmed0/exchange-api** | `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json` (+ `https://latest.currency-api.pages.dev/v1/currencies/usd.json`) | None | Any supported code (in path) | Yes | 200+ (fiat, crypto, metals) | Daily | **None** (static CDN) | `{ date, usd: { rub: ..., eur: ... } }` (lowercase keys) |
| **Frankfurter API v2** | `https://api.frankfurter.dev/v2/rates?base=USD` | None | Any supported ISO | **Yes** (v2 only) | 219 currencies (130+ central banks) | Daily (business days) | Fair-use abuse throttling | Array: `[{ date, base, quote, rate }, ...]` |
| **Frankfurter API v1** (legacy) | `https://api.frankfurter.dev/v1/latest?base=USD` | None | Any ECB ISO | **No** (ECB suspended RUB Mar 2022) | ~31 ECB fiat | Daily ~16:00 CET | Fair-use abuse throttling | `{ amount, base, date, rates: { EUR: ... } }` |
| **CBR JSON Mirror (`cbr-xml-daily.ru`)** | `https://www.cbr-xml-daily.ru/latest.js` | None | `RUB` (fixed) | Yes (base) | ~43 CBR currencies | Daily (CBR schedule) | Anti-DDoS / abuse only | `{ date, timestamp, base: "RUB", rates: { USD: ... } }` |
| **CBR Official XML (`cbr.ru`)** | `https://www.cbr.ru/scripts/XML_daily.asp` | None | `RUB` (fixed) | Yes (base) | ~43 CBR currencies | Daily (CBR schedule) | Unofficial / aggressive bot filtering | XML (`Windows-1251`), `<Valute><CharCode>`, `<Nominal>`, `<Value>` (comma decimal) |
| **FloatRates** | `https://www.floatrates.com/daily/usd.json` | None | Any supported ISO (in path) | Yes | 80+ fiat | Every 12h (00:00 / 12:00 GMT) | Fair-use | `{ rub: { code: "RUB", rate: ..., inverseRate: ... } }` |
| **NBRB (Belarus)** | `https://api.nbrb.by/exrates/rates?periodicity=0` | None | `BYN` (fixed) | Yes (`Cur_Scale: 100`) | ~30–40 currencies | Daily | Fair-use | Array: `[{ Cur_Abbreviation, Cur_Scale, Cur_OfficialRate }]` |
| **NBK (Kazakhstan)** | `https://nationalbank.kz/rss/rates_all.xml` | None | `KZT` (fixed) | Yes | ~39 currencies | Daily | Fair-use | XML/RSS (`<title>`, `<quant>`, `<description>`) |
| **VATcomply** | `https://api.vatcomply.com/rates?base=USD` | None | Any ECB ISO | **No** (ECB source) | ~31 ECB fiat | Daily (ECB) | Fair-use | `{ date, base, rates: { EUR: ... } }` |
| **MoneyConvert CDN** | `https://cdn.moneyconvert.net/api/latest.json` | None | `USD` | Yes | ~150+ currencies | Periodic | Static CDN (opaque SLA) | `{ base, rates: { RUB: ... } }` |

### Detailed Open Provider Notes

#### A.1 ExchangeRate-API Open Access & Legacy v4
- **Endpoints:**
  - Open Access v6: `https://open.er-api.com/v6/latest/USD`
  - Legacy v4: `https://api.exchangerate-api.com/v4/latest/USD`
- **Details:** Open Access requires no key, updates every 24 hours, encourages local caching, and returns HTTP `429 Too Many Requests` (20-minute cooldown) if polled excessively. It explicitly requires visible attribution (`Rates By Exchange Rate API` linking to `https://www.exchangerate-api.com`). Legacy v4 is deprecated/frozen in favor of Open Access v6 and keyed v6.
- **Sample JSON (`open.er-api.com/v6/latest/USD`):**
  ```json
  {
    "result": "success",
    "time_last_update_unix": 1766188801,
    "base_code": "USD",
    "rates": {
      "USD": 1,
      "EUR": 0.92,
      "RUB": 83.45
    }
  }
  ```
- **MV3 Permission:** `https://open.er-api.com/*` (already in `manifest.json`).
- **Primary Sources:**
  - https://www.exchangerate-api.com/docs/free
  - https://www.exchangerate-api.com/docs/standard-requests

#### A.2 fawazahmed0/exchange-api
- **Endpoints:**
  - Primary (jsDelivr CDN): `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json` (minified: `usd.min.json`)
  - Fallback (Cloudflare Pages): `https://latest.currency-api.pages.dev/v1/currencies/usd.json`
- **Details:** Open-source repository publishing static JSON snapshots daily to npm/jsDelivr and Cloudflare Pages. Supports 200+ currencies including global fiat, CIS currencies (RUB, BYN, KZT, UAH, UZS, GEL, AMD, AZN), precious metals, and major cryptocurrencies. **No rate limits** because files are served as static CDN assets.
- **Parsing Gotcha:** All currency codes (both the root base property and nested rate keys) are **lowercase** (`data.usd.rub`). The extension must normalize keys via `.toUpperCase()`.
- **Sample JSON:**
  ```json
  {
    "date": "2026-12-20",
    "usd": {
      "eur": 0.9214,
      "rub": 83.125,
      "btc": 0.0000105
    }
  }
  ```
- **MV3 Permissions:** `https://cdn.jsdelivr.net/*` and `https://latest.currency-api.pages.dev/*`.
- **Primary Source:** https://github.com/fawazahmed0/exchange-api

#### A.3 Frankfurter API (`v2` vs `v1`)
- **Critical Finding:** Legacy **v1** (`https://api.frankfurter.dev/v1/latest`) relied solely on the European Central Bank (ECB), which suspended EUR/RUB reference rates on March 2, 2022. However, **Frankfurter v2** (`https://api.frankfurter.dev/v2/rates`) is now the current version and aggregates data from **130+ central banks**, supporting **219 currencies including RUB** (with historical coverage back to 1998).
- **Endpoints (v2):**
  - Latest rates: `https://api.frankfurter.dev/v2/rates?base=USD`
  - Single pair: `https://api.frankfurter.dev/v2/rate/USD/RUB`
  - Currency catalog: `https://api.frankfurter.dev/v2/currencies?scope=all`
- **Cadence & Limits:** Official reference rates updated daily as central banks publish (no weekend/holiday ticks; inspect `date`). No API key or monthly quota, but fair-use abuse throttling applies; client-side caching is recommended.
- **Parsing Gotcha:** Unlike v1's flat `rates` object, **v2 returns a JSON array** of objects:
  ```json
  [
    { "date": "2026-12-16", "base": "USD", "quote": "EUR", "rate": 0.9211 },
    { "date": "2026-12-16", "base": "USD", "quote": "RUB", "rate": 83.12 }
  ]
  ```
- **MV3 Permission:** `https://api.frankfurter.dev/*`.
- **Primary Sources:**
  - https://frankfurter.dev/
  - https://github.com/lineofflight/frankfurter
  - https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html

#### A.4 Central Bank of Russia (CBR): `cbr-xml-daily.ru` vs Official `cbr.ru`
- **Unofficial JSON Mirror (`cbr-xml-daily.ru`):**
  - Compact `money.js`-compatible endpoint: `https://www.cbr-xml-daily.ru/latest.js`
  - Full metadata endpoint: `https://www.cbr-xml-daily.ru/daily_json.js`
  - **Details:** Re-publishes official CBR daily rates in UTF-8 JSON over HTTPS with CORS support. `latest.js` uses `base: "RUB"` where `rates[CODE]` is units of foreign currency per 1 RUB (e.g., `USD: 0.01198`). To rebase to USD: `rate_vs_USD = rates[CODE] / rates.USD` and `RUB_vs_USD = 1 / rates.USD`.
  - **Sample JSON (`latest.js`):**
    ```json
    {
      "disclaimer": "https://www.cbr-xml-daily.ru/#terms",
      "date": "2026-12-20",
      "timestamp": 1766188800,
      "base": "RUB",
      "rates": {
        "USD": 0.01198,
        "EUR": 0.01118
      }
    }
    ```
  - **Sample JSON (`daily_json.js`):**
    ```json
    {
      "Date": "2026-12-20T11:30:00+03:00",
      "Valute": {
        "USD": { "CharCode": "USD", "Nominal": 1, "Value": 83.4458, "Previous": 83.12 }
      }
    }
    ```
    Note: In `daily_json.js`, `Value / Nominal` is RUB per 1 unit of foreign currency (inverted relative to `latest.js`).
- **Official CBR XML (`https://www.cbr.ru/scripts/XML_daily.asp`):**
  - Returns `Windows-1251` encoded XML with comma decimal separators (`83,4458`). Requires XML parsing (note: MV3 Service Workers do **not** have `DOMParser`) and Windows-1251 decoding via `TextDecoder('windows-1251')`. `cbr-xml-daily.ru/latest.js` is vastly cleaner and safer for MV3.
- **Primary Sources:**
  - https://www.cbr-xml-daily.ru/
  - https://www.cbr.ru/development/sxml/

#### A.5 FloatRates
- **Endpoint:** `https://www.floatrates.com/daily/usd.json`
- **Details:** Supports HTTPS and includes RUB among 80+ global fiat currencies. Updates every 12 hours (00:00 and 12:00 GMT).
- **Sample JSON:**
  ```json
  {
    "rub": {
      "code": "RUB",
      "alphaCode": "RUB",
      "numericCode": "643",
      "name": "Russian Rouble",
      "rate": 82.936706,
      "date": "Sun, 20 Dec 2026 12:00:00 GMT",
      "inverseRate": 0.012057
    }
  }
  ```
- **Parsing Gotcha:** Lowercase outer keys (`rub`), nested numeric `rate` property, and does **not** include the base currency (`usd`) itself in the object (must inject `USD: 1`).
- **Primary Source:** https://www.floatrates.com/json-feeds.html

#### A.6 Other Regional / Open Alternatives
- **NBRB (National Bank of Belarus):** `https://api.nbrb.by/exrates/rates?periodicity=0`. HTTPS, keyless JSON array, includes `RUB` (with `Cur_Scale: 100`, so `BYN per 1 unit = Cur_OfficialRate / Cur_Scale`). Useful only as a Belarus/BYN-focused custom preset; limited to ~35 currencies. Primary source: https://www.nbrb.by/apihelp/exrates
- **NBK (National Bank of Kazakhstan):** `https://nationalbank.kz/rss/rates_all.xml`. XML/RSS only (unsuitable for MV3 Service Workers without an XML parser). Primary source: https://nationalbank.kz/en/page/informacionnye-servisy
- **VATcomply (`https://api.vatcomply.com/rates`):** Keyless HTTPS JSON, but sources directly from ECB — therefore **no RUB**. Primary source: https://www.vatcomply.com/documentation
- **MoneyConvert (`https://cdn.moneyconvert.net/api/latest.json`):** Keyless HTTPS JSON with USD base and RUB, but lacks formal public documentation/SLA compared to `fawazahmed0/exchange-api` and `open.er-api.com`. Not recommended as a primary built-in.

---

## 3. Part B: Paid / API-Key Currency Exchange Rate APIs

### Comparison Matrix

| Provider | HTTPS Endpoint | Auth Method | Free Tier Quota | Free Tier HTTPS | Free Base Lock | RUB Support | Coverage | Update Cadence (Free) | Response Schema |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **OpenExchangeRates** (current) | `https://openexchangerates.org/api/latest.json` | Query `app_id=...` or Header `Authorization: Token ...` | 1,000 req/mo | Yes | **USD only** | Yes | 200+ | Hourly | `{ timestamp, base, rates: { RUB: ... } }` |
| **ExchangeRate-API v6** | `https://v6.exchangerate-api.com/v6/{KEY}/latest/USD` (or Bearer header without key in path) | Path segment OR `Authorization: Bearer {KEY}` | 1,500 req/mo | Yes | Any ISO | Yes | 160+ | Daily (24h) | `{ result, time_last_update_unix, base_code, conversion_rates: { RUB: ... } }` |
| **CurrencyFreaks** | `https://api.currencyfreaks.com/v2.0/rates/latest?apikey={KEY}` | Query `apikey=...` | 1,000 req/mo | Yes | **USD only** | Yes | 1,000+ (fiat/crypto/metals) | Daily | `{ date, base, rates: { RUB: "83.12" } }` (**string values!**) |
| **CurrencyAPI.com** | `https://api.currencyapi.com/v3/latest` | Header `apikey: {KEY}` (recommended) or Query `apikey=...` | 300 req/mo (10 req/min) | Yes | Any ISO (`base_currency`) | Yes | 170+ | Daily | `{ meta: { last_updated_at }, data: { RUB: { code, value } } }` |
| **FreeCurrencyAPI.com** | `https://api.freecurrencyapi.com/v1/latest` | Header `apikey: {KEY}` or Query `apikey=...` | 1,000–5,000 req/mo (10 req/min) | Yes | Any ISO (`base_currency`) | Yes | **33 fiat only** | Daily (EOD) | `{ data: { RUB: 92.54 } }` |
| **FXRatesAPI** | `https://api.fxratesapi.com/latest?api_key={KEY}` | Query `api_key=...` (limited anonymous tier exists) | Generous free tier | Yes | Any ISO (`base`) | Yes | 185+ | Minute/Hourly | `{ success, timestamp, base, date, rates: { RUB: ... } }` |
| **Fixer.io** (APILayer) | `https://data.fixer.io/api/latest?access_key={KEY}` | Query `access_key=...` | 100 req/mo (non-commercial) | Yes (256-bit SSL) | **EUR only** | Yes | 170+ | Hourly | `{ success, timestamp, base: "EUR", rates: { USD, RUB } }` |
| **ExchangeRatesAPI.io** (APILayer) | `https://api.exchangeratesapi.io/v1/latest?access_key={KEY}` | Query `access_key=...` | 100 req/mo (non-commercial) | Paid plans explicitly guarantee HTTPS (free docs note standard web) | **EUR only** | Yes | 170+ | Daily/Hourly | `{ success, timestamp, base: "EUR", rates: { USD, RUB } }` |
| **CurrencyLayer** (APILayer) | `https://api.currencylayer.com/live?access_key={KEY}` | Query `access_key=...` | 100–1,000 req/mo | Yes | **USD only** | Yes | 168+ | Daily | `{ success, timestamp, source: "USD", quotes: { USDRUB: ... } }` |

### Detailed Paid / API-Key Provider Notes

#### B.1 OpenExchangeRates (Current Built-in)
- **Endpoint:** `https://openexchangerates.org/api/latest.json?app_id=YOUR_APP_ID`
- **Free Tier:** 1,000 req/month, hourly updates, 200+ currencies (including RUB), base currency **locked to USD** (custom base requires paid Developer+ plan). Matches v2.5.0's internal USD map directly.
- **Primary Sources:**
  - https://docs.openexchangerates.org/reference/latest-json
  - https://openexchangerates.org/signup

#### B.2 ExchangeRate-API v6
- **Endpoints:**
  - Path auth: `https://v6.exchangerate-api.com/v6/{API_KEY}/latest/USD`
  - Header auth (preferred to keep key out of URLs/logs): `GET https://v6.exchangerate-api.com/v6/latest/USD` with `Authorization: Bearer {API_KEY}` (key must be omitted from path when using Bearer header).
- **Free Tier:** 1,500 req/month, daily updates, no credit card required, supports RUB and 160+ currencies. Paid tiers unlock hourly/5-minute updates and higher quotas.
- **Schema Difference vs Open Access:** Keyed v6 uses **`conversion_rates`** (whereas `open.er-api.com/v6` uses `rates`).
  ```json
  {
    "result": "success",
    "time_last_update_unix": 1766188800,
    "base_code": "USD",
    "conversion_rates": { "USD": 1, "EUR": 0.92, "RUB": 83.45 }
  }
  ```
- **Primary Sources:**
  - https://www.exchangerate-api.com/docs/authentication
  - https://www.exchangerate-api.com/docs/standard-requests

#### B.3 CurrencyFreaks
- **Endpoint:** `https://api.currencyfreaks.com/v2.0/rates/latest?apikey={API_KEY}`
- **Free Tier:** 1,000 req/month over HTTPS, USD default base, includes RUB and broad fiat/crypto coverage.
- **Parsing Gotcha:** All rate values in `rates` are **JSON strings**, not numbers (`"EUR": "0.914495"`). Must coerce with `Number(val)` and validate `Number.isFinite(n) && n > 0`.
  ```json
  {
    "date": "2026-11-28",
    "base": "USD",
    "rates": { "EUR": "0.914495", "RUB": "83.4500" }
  }
  ```
- **Primary Source:** https://currencyfreaks.com/documentation.html

#### B.4 CurrencyAPI.com
- **Endpoint:** `https://api.currencyapi.com/v3/latest`
- **Auth:** `apikey` HTTP header (recommended) or `?apikey=...` query param. Supports `base_currency` and `currencies` query params.
- **Free Tier:** 300 req/month (10 req/min limit), daily updates, HTTPS, includes RUB. Returns `x-ratelimit-remaining-quota-month` header.
- **Schema:** Nested objects under `data.{CODE}.value`:
  ```json
  {
    "meta": { "last_updated_at": "2026-12-20T00:00:00Z" },
    "data": {
      "EUR": { "code": "EUR", "value": 0.921 },
      "RUB": { "code": "RUB", "value": 83.45 }
    }
  }
  ```
- **Primary Source:** https://currencyapi.com/docs/latest

#### B.5 FreeCurrencyAPI.com
- **Endpoint:** `https://api.freecurrencyapi.com/v1/latest`
- **Auth:** `apikey` HTTP header or query param.
- **Free Tier:** 1,000+ req/month (10 req/min), daily end-of-day updates, HTTPS, supports `base_currency`.
- **Major Limitation:** Only **33 major fiat currencies** (includes `RUB`, `USD`, `EUR`, `GBP`, `CNY`, `JPY`, `TRY`, etc., but lacks many CIS/regional currencies like `BYN`, `KZT`, `UAH`, `GEL`, `AMD`).
- **Schema:** `{ "data": { "RUB": 92.541234, "EUR": 0.92 } }`.
- **Primary Source:** https://freecurrencyapi.com/docs/latest

#### B.6 APILayer Family (Fixer.io, ExchangeRatesAPI.io, CurrencyLayer)
- **Fixer.io** (`https://data.fixer.io/api/latest?access_key={KEY}`) & **ExchangeRatesAPI.io** (`https://api.exchangeratesapi.io/v1/latest?access_key={KEY}`):
  - Free tier is severely restricted: **100 req/month**, non-commercial use, base currency **locked to EUR** (requires rebasing to USD: `rate_vs_USD = rates[CODE] / rates.USD`, `EUR_vs_USD = 1 / rates.USD`).
  - Fixer.io documents 256-bit HTTPS across plans; ExchangeRatesAPI.io explicitly ties guaranteed HTTPS to paid tiers (historically HTTP-only on free tier, which violates MV3 HTTPS-only best practices).
- **CurrencyLayer** (`https://api.currencylayer.com/live?access_key={KEY}`):
  - HTTPS supported, source locked to `USD` on free tier.
  - **Parsing Gotcha:** Response uses `quotes` with concatenated 6-letter pair keys (`"USDRUB": 92.504102`). Requires stripping the 3-letter `source` prefix (`key.startsWith(source) ? key.slice(source.length) : key`).
- **Primary Sources:**
  - https://fixer.io/documentation
  - https://exchangeratesapi.io/documentation/
  - https://currencylayer.com/documentation

#### B.7 FXRatesAPI
- **Endpoint:** `https://api.fxratesapi.com/latest?api_key={API_KEY}`
- **Details:** 185+ currencies including RUB, USD default base, standard flat `rates` object (`{ success, timestamp, base, date, rates: { ... } }`). Anonymous/testing calls may work on `/latest`, but an API key is recommended for reliable free-tier quotas.
- **Primary Source:** https://fxratesapi.com/docs

---

## 4. Part C: Chromium MV3 "Bring Your Own API" (Custom Provider) Architecture

### C.1 Permissions Model (`optional_host_permissions`)

In Manifest V3, an extension service worker can only `fetch()` external origins without CORS failures if the origin is covered by `host_permissions` or a granted `optional_host_permissions` entry.

1. **Manifest Declaration:**
   Keep only the minimal default built-in providers in `host_permissions`, and declare wildcard HTTPS in `optional_host_permissions` for opt-in built-in providers and arbitrary BYO endpoints:
   ```json
   {
     "host_permissions": [
       "https://cdn.jsdelivr.net/*",
       "https://latest.currency-api.pages.dev/*",
       "https://open.er-api.com/*"
     ],
     "optional_host_permissions": [
       "https://*/*"
     ]
   }
   ```
   *Why `"https://*/*"` in `optional_host_permissions` rather than `host_permissions`?*
   - Putting `"https://*/*"` in `host_permissions` triggers broad install-time permission warnings ("Read and change all your data on all websites") and heavier Chrome Web Store review scrutiny.
   - Placing `"https://*/*"` in `optional_host_permissions` grants **zero** access at install time and allows `chrome.permissions.request()` to ask the user for **only the single specific origin** they enter (e.g., `https://my-fx.internal/*`).

2. **Origin Match Pattern Normalization:**
   Chrome match patterns follow `<scheme>://<host>/<path>` (path is ignored for host permissions; `/*` is standard). Derive the exact origin pattern from the user-entered URL:
   ```javascript
   function toOriginPattern(rawUrl) {
     const url = new URL(rawUrl);
     if (url.protocol !== 'https:') {
       throw new Error('Custom provider URL must use HTTPS.');
     }
     // Match patterns omit port in Chrome host permissions (port is ignored/disallowed in host)
     return `https://${url.hostname}/*`;
   }
   ```
   *Note:* Chrome match patterns strictly match scheme + host; `http://` is not covered by `https://*/*`. Reject non-HTTPS URLs by default (optionally allow `http://localhost/*` only if local self-hosted testing is desired and declared).

3. **Requesting Permission (User Gesture Mandatory):**
   - `chrome.permissions.request({ origins: [originPattern] })` **MUST** be called directly inside a user gesture handler (e.g., clicking "Test & Save" in `src/options/options.html`).
   - Do **not** `await` unrelated async work before calling `chrome.permissions.request()`, or Chrome may lose the user-gesture token and reject the call.
   - Check first with `chrome.permissions.contains({ origins: [originPattern] })` or call `request()` directly (Chrome resolves `true` immediately without prompting if already granted).

4. **Service Worker `fetch()` Behavior:**
   - Once granted from the Options page, the permission is persisted across browser restarts and immediately available to the background service worker (`src/background/service_worker.js`).
   - The service worker should check `await chrome.permissions.contains({ origins: [originPattern] })` before fetching a custom provider; if the user manually revoked site access in `chrome://extensions`, surface a clear "Permission revoked — re-authorize in Options" status instead of a cryptic network error.

5. **Cleanup on Provider Change (`chrome.permissions.remove()`):**
   - Unlike `request()`, `chrome.permissions.remove({ origins: [oldOriginPattern] })` **does not require a user gesture** and can run automatically when the user switches away from or deletes a custom provider.
   - Guard against removing an origin that is still declared in required `host_permissions` (Chrome ignores/returns `false` for required permissions, but skipping built-in origins keeps logic clean).

- **Primary Sources:**
  - https://developer.chrome.com/docs/extensions/reference/api/permissions
  - https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns
  - https://developer.chrome.com/docs/extensions/develop/concepts/network-requests

---

### C.2 Eval-Free JSON Extraction & Normalization Engine (MV3 CSP Compliant)

Manifest V3 strictly forbids `'unsafe-eval'` in `content_security_policy.extension_pages` (and service workers). Any attempt to use `eval()`, `new Function()`, or dynamic JS expression evaluators for custom API parsing will fail under MV3 CSP. (Using a `sandbox` page is unnecessary overhead for JSON extraction and cannot access extension APIs.)

Instead, implement a **declarative, pure-JS extraction pipeline** (~60–80 lines) configured by a small JSON profile:

```typescript
interface CustomProviderConfig {
  url: string;                  // Supports optional {{API_KEY}} placeholder
  authMode: 'none' | 'query' | 'header_bearer' | 'header_custom';
  authParamOrHeader?: string;   // e.g. "apikey", "X-API-Key"
  apiKey?: string;
  ratesPath: string;            // Dot/bracket path to rates object or array, e.g. "rates", "usd", "data", "" (root)
  format: 'map' | 'array';      // 'map' = { USD: 1, RUB: 83 }, 'array' = [{ quote: 'RUB', rate: 83 }]
  valueField?: string;          // For nested map objects: e.g. "value" (CurrencyAPI), "rate" (FloatRates)
  codeField?: string;           // For 'array' mode: e.g. "quote" (Frankfurter v2), "Cur_Abbreviation" (NBRB)
  arrayRateField?: string;      // For 'array' mode: e.g. "rate", "Cur_OfficialRate"
  scaleField?: string;          // Optional divisor field: e.g. "Nominal" (CBR daily_json), "Cur_Scale" (NBRB)
  keyPrefixToStrip?: string;    // e.g. "USD" for CurrencyLayer's "USDRUB" keys
  baseCurrency: string;         // Fixed code (e.g. "USD", "EUR", "RUB") or path via basePath
  basePath?: string;            // Optional dot-path to read base currency from JSON, e.g. "base_code"
  invertedRates?: boolean;      // true if values mean "base units per 1 foreign unit" (e.g. CBR daily_json, NBRB)
}
```

#### Step-by-Step Safe Processing Rules

1. **Safe Path Resolution (No `eval`):**
   Split path segments on `.` and `[...]` brackets (supporting quoted keys), rejecting prototype-pollution segments (`__proto__`, `constructor`, `prototype`):
   ```javascript
   function resolvePath(root, path) {
     if (!path || path.trim() === '' || path === '$') return root;
     const segments = path
       .replace(/^\$\.?/, '')
       .match(/[^.[\]]+|\[(?:[^[\]]+)\]/g) || [];
     let current = root;
     for (const raw of segments) {
       if (current == null || typeof current !== 'object') return undefined;
       const key = raw.startsWith('[') ? raw.slice(1, -1).replace(/^['"]|['"]$/g, '') : raw;
       if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
       current = current[key];
     }
     return current;
   }
   ```
2. **Code Normalization & Prefix Stripping:**
   - Uppercase all currency codes (`code.trim().toUpperCase()` — handles `fawazahmed0` and `FloatRates`).
   - If `keyPrefixToStrip` is set and `code.startsWith(prefix)` and `code.length === prefix.length + 3`, strip the prefix (handles CurrencyLayer's `USDRUB` -> `RUB`).
   - Validate 3–5 char alphanumeric currency code pattern (`/^[A-Z0-9]{2,10}$/`).
3. **String-to-Number Coercion & Scale/Inversion Handling:**
   - Accept numbers or numeric strings (handles CurrencyFreaks `"83.45"` and comma decimals if normalized). Reject `NaN`, `Infinity`, and `<= 0`.
   - If `scaleField` is present (e.g., `Nominal` or `Cur_Scale`), compute `effective = rawValue / scale`.
   - If `invertedRates` is `true` (value = units of `BASE` per 1 unit of `CODE`, as in CBR `daily_json.js` and NBRB), convert to standard direction (units of `CODE` per 1 unit of `BASE`): `rateVsBase = 1 / effective`.
4. **Base-Currency Rebasing to Internal USD Map:**
   All built-in converter math in `src/shared/converter.js` assumes `rates[CODE]` = units of `CODE` per `1 USD` (`rates.USD === 1`).
   - Ensure `rawRates[BASE] = 1` (FloatRates and some APIs omit the base itself).
   - If `BASE === 'USD'`: use `rawRates` directly.
   - If `BASE !== 'USD'` (e.g., Fixer/ExchangeRatesAPI `EUR`, CBR `RUB`, NBRB `BYN`):
     - Require `usdPerBase = rawRates['USD']` to exist and be `> 0`.
     - For every currency `C`:
       $$\text{rate\_vs\_USD}[C] = \frac{\text{rate\_vs\_BASE}[C]}{\text{rate\_vs\_BASE}[\text{USD}]}$$
     - This automatically yields `rate_vs_USD[USD] = 1` and `rate_vs_USD[BASE] = 1 / usdPerBase`.

#### Verification Against Real-World APIs Using This Single Engine

| API | `ratesPath` | `format` | Extra Fields |
| :--- | :--- | :--- | :--- |
| ExchangeRate-API Open | `rates` | `map` | `basePath: "base_code"` |
| ExchangeRate-API v6 | `conversion_rates` | `map` | `basePath: "base_code"` |
| fawazahmed0 | `usd` | `map` | `baseCurrency: "USD"` (auto-uppercases keys) |
| Frankfurter v2 | `""` (root) | `array` | `codeField: "quote"`, `arrayRateField: "rate"`, `baseCurrency: "USD"` |
| CBR `latest.js` | `rates` | `map` | `baseCurrency: "RUB"` (auto-rebases to USD) |
| CBR `daily_json.js` | `Valute` | `map` | `valueField: "Value"`, `scaleField: "Nominal"`, `baseCurrency: "RUB"`, `invertedRates: true` |
| FloatRates | `""` (root) | `map` | `valueField: "rate"`, `baseCurrency: "USD"` |
| CurrencyFreaks | `rates` | `map` | `baseCurrency: "USD"` (auto string-to-number coercion) |
| CurrencyAPI.com | `data` | `map` | `valueField: "value"`, `baseCurrency: "USD"` |
| FreeCurrencyAPI.com | `data` | `map` | `baseCurrency: "USD"` |
| Fixer / ExchangeRatesAPI.io | `rates` | `map` | `basePath: "base"` (auto-rebases `EUR` -> `USD`) |
| CurrencyLayer | `quotes` | `map` | `keyPrefixToStrip: "USD"`, `baseCurrency: "USD"` |
| NBRB | `""` (root) | `array` | `codeField: "Cur_Abbreviation"`, `arrayRateField: "Cur_OfficialRate"`, `scaleField: "Cur_Scale"`, `baseCurrency: "BYN"`, `invertedRates: true` |

Every single open and paid API researched in Parts A and B can be represented by this one unified, CSP-safe declarative adapter — meaning built-in presets and user-defined BYO providers can share the exact same tested parser!

---

## 5. Primary Source Citations

### Open APIs
- **ExchangeRate-API Open Access & v6 Docs:** https://www.exchangerate-api.com/docs/free | https://www.exchangerate-api.com/docs/standard-requests | https://www.exchangerate-api.com/docs/authentication
- **fawazahmed0/exchange-api (GitHub):** https://github.com/fawazahmed0/exchange-api
- **Frankfurter API (v2 & v1) & GitHub:** https://frankfurter.dev/ | https://github.com/lineofflight/frankfurter
- **ECB Reference Rates (RUB suspension context):** https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
- **CBR JSON Mirror (`cbr-xml-daily.ru`):** https://www.cbr-xml-daily.ru/
- **CBR Official XML Docs:** https://www.cbr.ru/development/sxml/
- **FloatRates JSON Feeds:** https://www.floatrates.com/json-feeds.html
- **NBRB Official API Docs:** https://www.nbrb.by/apihelp/exrates
- **NBK Official Feeds:** https://nationalbank.kz/en/page/informacionnye-servisy
- **VATcomply Docs:** https://www.vatcomply.com/documentation

### Paid / API-Key APIs
- **OpenExchangeRates Docs:** https://docs.openexchangerates.org/reference/latest-json
- **CurrencyFreaks Docs:** https://currencyfreaks.com/documentation.html
- **CurrencyAPI.com Docs:** https://currencyapi.com/docs/latest
- **FreeCurrencyAPI.com Docs:** https://freecurrencyapi.com/docs/latest
- **FXRatesAPI Docs:** https://fxratesapi.com/docs
- **Fixer.io Docs:** https://fixer.io/documentation
- **ExchangeRatesAPI.io Docs:** https://exchangeratesapi.io/documentation/
- **CurrencyLayer Docs:** https://currencylayer.com/documentation

### Chromium Manifest V3
- **`chrome.permissions` API Reference:** https://developer.chrome.com/docs/extensions/reference/api/permissions
- **Match Patterns:** https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns
- **Cross-Origin Network Requests in Extensions:** https://developer.chrome.com/docs/extensions/develop/concepts/network-requests
- **MV3 Content Security Policy (`extension_pages` & `sandbox`):** https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy
