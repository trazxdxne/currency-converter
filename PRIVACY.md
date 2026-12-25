# Privacy Policy

Currency Converter respects user privacy and does not collect personal data.

## No Data Collection

The extension does not collect, store, sell, or transmit personal data, browsing history, analytics, or telemetry. In Firefox, `browser_specific_settings.gecko.data_collection_permissions.required` is declared as `["none"]`.

## On-Page Processing

Price detection and currency conversion run entirely locally inside the browser tab. Page text, selected snippets, and visited URLs are never sent to external servers.

## Browser Storage

- `storage.sync` stores user preferences: target currency, enabled source currencies, display mode, formatting options, theme, language, site pause and allowlist rules, pinned manual rates, and selected provider ID.
- `storage.local` stores cached exchange rates, refresh timestamps, and transient UI state.
- Extension-origin IndexedDB stores optional user-provided API keys isolated from webpages and content scripts. API keys remain local to the device and never sync.

## Network Requests

- By default, the extension sends read-only HTTPS GET requests without cookies or referrer headers for public exchange rates to `cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/*`, `latest.currency-api.pages.dev`, `open.er-api.com`, and `api.frankfurter.dev`.
- Optional rate providers and custom HTTPS JSON API endpoints are contacted only after the user selects them and grants per-origin host permission. Switching away from an optional provider or custom endpoint revokes its optional host permission automatically.

## Contact

Questions or privacy reports can be submitted on [GitHub Issues](https://github.com/trazxdxne/currency-converter/issues).
