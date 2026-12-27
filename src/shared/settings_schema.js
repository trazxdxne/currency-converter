// @ts-check
/**
 * CurrencyExt.settingsSchema - Shared validation constants, sanitizers,
 * and collection/formatting normalizers used across storage and conversion.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const currencies =
    typeof module === 'object' && module.exports ? require('./currencies.js') : ns.currencies;
  const api = factory(currencies);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.settingsSchema = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ Currencies) => {
    const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
    const MAX_SITES = 500;
    const MAX_ENABLED_CURRENCIES = 250;
    const MAX_MANUAL_RATES = 200;
    const MAX_CUSTOM_CURRENCIES = 100;
    const MAX_CUSTOM_SYMBOL_LEN = 12;
    const DOLLAR_CURRENCIES = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'none']);
    const ALLOWED_THOUSAND_SEPARATORS = new Set([' ', '.', ',', '']);
    const ALLOWED_ROUNDING_STEPS = new Set(['auto', '1', '10', '100', '1000']);

    /** @param {string} value */
    function hasControlChars(value) {
      for (let i = 0; i < value.length; i++) {
        const c = value.charCodeAt(i);
        if (c < 0x20 || c === 0x7f) return true;
      }
      return false;
    }

    /**
     * Normalizes a thousand-separator setting, healing leaked base-ui IDs to an empty string.
     * @param {unknown} raw
     * @param {string} fallback
     * @returns {string}
     */
    function resolveThousandSeparator(raw, fallback) {
      if (typeof raw !== 'string') return fallback;
      if (ALLOWED_THOUSAND_SEPARATORS.has(raw)) return raw;
      if (raw.startsWith('base-ui-')) return '';
      return fallback;
    }

    /**
     * Resolves legacy separator setting into separated thousand and decimal separators.
     * @param {unknown} legacySep
     * @returns {{ thousandSeparator: string, decimalSeparator: string }}
     */
    function resolveLegacySeparator(legacySep) {
      if (legacySep === '.') {
        return { thousandSeparator: '.', decimalSeparator: ',' };
      }
      if (legacySep === ',') {
        return { thousandSeparator: ',', decimalSeparator: '.' };
      }
      return { thousandSeparator: ' ', decimalSeparator: ',' };
    }

    /**
     * Sanitizes a manual rates map keyed by "FROM->TO", capped at MAX_MANUAL_RATES entries.
     * @param {unknown} raw
     * @returns {Record<string, number>}
     */
    function sanitizeManualRates(raw) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      /** @type {Record<string, number>} */
      const out = {};
      let count = 0;
      for (const [key, value] of Object.entries(raw)) {
        if (count >= MAX_MANUAL_RATES) break;
        if (FORBIDDEN_KEYS.has(key)) continue;
        const parts = key.split('->');
        if (parts.length !== 2) continue;
        const from = Currencies.normalizeCurrencyCode(parts[0]);
        const to = Currencies.normalizeCurrencyCode(parts[1]);
        if (!from || !to || from === to) continue;
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          const pair = `${from}->${to}`;
          if (!Object.hasOwn(out, pair)) count += 1;
          out[pair] = value;
        }
      }
      return out;
    }

    /**
     * @param {unknown} rawList
     * @param {(raw: unknown) => string | null} normalizeDomain
     * @returns {string[]}
     */
    function normalizeDomainArray(rawList, normalizeDomain) {
      if (!Array.isArray(rawList)) return [];
      /** @type {string[]} */
      const out = [];
      const seen = new Set();
      for (const item of rawList) {
        if (out.length >= MAX_SITES) break;
        const domain = normalizeDomain(item);
        if (!domain || seen.has(domain)) continue;
        seen.add(domain);
        out.push(domain);
      }
      return out;
    }

    /**
     * @param {unknown} rawList
     * @returns {Array<{ code: string, symbol: string }>}
     */
    function normalizeCustomCurrencies(rawList) {
      if (!Array.isArray(rawList)) return [];
      /** @type {Array<{ code: string, symbol: string }>} */
      const out = [];
      const seenCodes = new Set();
      for (const item of rawList) {
        if (out.length >= MAX_CUSTOM_CURRENCIES) break;
        const code = item && Currencies.normalizeCurrencyCode(item.code);
        const symbol = item && typeof item.symbol === 'string' ? item.symbol.trim() : '';
        if (
          !code ||
          !symbol ||
          symbol.length > MAX_CUSTOM_SYMBOL_LEN ||
          hasControlChars(symbol) ||
          seenCodes.has(code)
        ) {
          continue;
        }
        seenCodes.add(code);
        out.push({ code, symbol });
      }
      return out;
    }

    /**
     * @param {Record<string, any>} raw
     * @param {(raw: unknown) => string | null} normalizeDomain
     */
    function normalizeSettingsCollections(raw, normalizeDomain) {
      const enabledCurrencies = Array.isArray(raw.enabledCurrencies)
        ? Array.from(
            new Set(
              raw.enabledCurrencies
                .map((c) => Currencies.normalizeCurrencyCode(c))
                .filter(/** @returns {c is string} */ (c) => Boolean(c))
            )
          ).slice(0, MAX_ENABLED_CURRENCIES)
        : [...Currencies.DEFAULT_ENABLED_CURRENCIES];
      const ignoredSites = normalizeDomainArray(raw.ignoredSites, normalizeDomain);
      const allowedSites = normalizeDomainArray(raw.allowedSites, normalizeDomain);
      const manualRates = sanitizeManualRates(raw.manualRates);
      const customCurrencies = normalizeCustomCurrencies(raw.customCurrencies);
      return { enabledCurrencies, ignoredSites, allowedSites, manualRates, customCurrencies };
    }

    /**
     * @param {Record<string, any>} raw
     * @param {{
     *   thousandSeparator: string,
     *   rounding: 'smart' | '0' | '2' | 'none',
     *   roundingDirection: 'round' | 'up' | 'down',
     *   roundingStep: 'auto' | '1' | '10' | '100' | '1000',
     *   smartThreshold: number
     * }} defaults
     */
    function normalizeFormattingSettings(raw, defaults) {
      const legacy =
        raw.thousandSeparator === undefined && raw.separator !== undefined
          ? resolveLegacySeparator(raw.separator)
          : null;
      const thousandSeparator =
        legacy !== null
          ? legacy.thousandSeparator
          : resolveThousandSeparator(raw.thousandSeparator, defaults.thousandSeparator);
      let decimalSeparator =
        legacy !== null ? legacy.decimalSeparator : raw.decimalSeparator === '.' ? '.' : ',';
      if (thousandSeparator !== '' && thousandSeparator === decimalSeparator) {
        decimalSeparator = thousandSeparator === '.' ? ',' : '.';
      }
      const stepStr =
        raw.roundingStep !== undefined && raw.roundingStep !== null ? String(raw.roundingStep) : '';
      return {
        rounding: /** @type {'smart' | '0' | '2' | 'none'} */ (
          ['smart', '0', '2', 'none'].includes(raw.rounding) ? raw.rounding : defaults.rounding
        ),
        roundingDirection: /** @type {'round' | 'up' | 'down'} */ (
          ['round', 'up', 'down'].includes(raw.roundingDirection)
            ? raw.roundingDirection
            : defaults.roundingDirection
        ),
        roundingStep: /** @type {'auto' | '1' | '10' | '100' | '1000'} */ (
          ALLOWED_ROUNDING_STEPS.has(stepStr) ? stepStr : defaults.roundingStep
        ),
        thousandSeparator,
        decimalSeparator,
        smartThreshold:
          Number(raw.smartThreshold) > 0 ? Number(raw.smartThreshold) : defaults.smartThreshold,
        smartStyle: /** @type {'classic' | 'slang'} */ (
          raw.smartStyle === 'slang' ? 'slang' : 'classic'
        )
      };
    }

    /**
     * Filters stored rate entries to valid uppercase ISO keys with finite positive values.
     * @param {unknown} rawRates
     * @returns {Record<string, number> | null}
     */
    function sanitizeStoredRates(rawRates) {
      if (!rawRates || typeof rawRates !== 'object' || Array.isArray(rawRates)) return null;
      /** @type {Record<string, number>} */
      const clean = {};
      let count = 0;
      for (const [code, value] of Object.entries(rawRates)) {
        const normalized = Currencies.normalizeCurrencyCode(code);
        if (
          normalized === code &&
          typeof value === 'number' &&
          Number.isFinite(value) &&
          value > 0
        ) {
          clean[code] = value;
          count += 1;
        }
      }
      return count > 0 ? clean : null;
    }

    return Object.freeze({
      FORBIDDEN_KEYS,
      MAX_SITES,
      MAX_ENABLED_CURRENCIES,
      MAX_MANUAL_RATES,
      MAX_CUSTOM_CURRENCIES,
      MAX_CUSTOM_SYMBOL_LEN,
      DOLLAR_CURRENCIES,
      ALLOWED_THOUSAND_SEPARATORS,
      ALLOWED_ROUNDING_STEPS,
      hasControlChars,
      resolveThousandSeparator,
      resolveLegacySeparator,
      sanitizeManualRates,
      normalizeDomainArray,
      normalizeCustomCurrencies,
      normalizeSettingsCollections,
      normalizeFormattingSettings,
      sanitizeStoredRates
    });
  }
);
