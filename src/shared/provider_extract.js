// @ts-check
/**
 * CurrencyExt.providerExtract - Eval-free JSON path resolver and rate map
 * extractor supporting map or array payloads, scaling, prefix stripping, and USD rebasing.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const settingsSchema =
    typeof module === 'object' && module.exports
      ? require('./settings_schema.js')
      : ns.settingsSchema;
  const providerUrl =
    typeof module === 'object' && module.exports ? require('./provider_url.js') : ns.providerUrl;
  const api = factory(settingsSchema, providerUrl);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.providerExtract = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ SettingsSchema, /** @type {any} */ ProviderUrl) => {
    /**
     * @typedef {'map' | 'array'} ResponseFormat
     *
     * @typedef {Object} ExtractorSpec
     * @property {string} ratesPath
     * @property {ResponseFormat} format
     * @property {string} [valueField]
     * @property {string} [codeField]
     * @property {string} [arrayRateField]
     * @property {string} [scaleField]
     * @property {string} [keyPrefixToStrip]
     * @property {string} baseCurrency
     * @property {string} [basePath]
     * @property {boolean} [invertedRates]
     */

    /**
     * Evaluates a safe dot or bracket path against parsed JSON without eval or new Function.
     * Blocks prototype-pollution segments.
     * @param {unknown} data
     * @param {string} [path]
     * @returns {unknown}
     */
    function resolvePath(data, path) {
      if (!path || path.trim() === '' || path.trim() === '$') return data;
      const segments =
        path
          .trim()
          .replace(/^\$\.?/, '')
          .match(/[^.[\]]+|\[(?:[^[\]]+)\]/g) || [];
      let current = data;
      for (const raw of segments) {
        if (current === null || current === undefined || typeof current !== 'object') {
          return undefined;
        }
        const key = raw.startsWith('[') ? raw.slice(1, -1).replace(/^['"]|['"]$/g, '') : raw;
        if (SettingsSchema.FORBIDDEN_KEYS.has(key) || !Object.hasOwn(current, key)) {
          return undefined;
        }
        current = /** @type {Record<string, unknown>} */ (current)[key];
      }
      return current;
    }

    /**
     * Parses a finite positive number from a numeric value or decimal string.
     * @param {unknown} raw
     * @returns {number | null}
     */
    function parsePositiveRate(raw) {
      if (typeof raw === 'number') {
        return Number.isFinite(raw) && raw > 0 ? raw : null;
      }
      if (typeof raw === 'string') {
        const trimmed = raw.trim().replace(',', '.');
        if (!trimmed) return null;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
      }
      return null;
    }

    /**
     * @param {string} rawCode
     * @param {string} [prefixToStrip]
     * @returns {string | null}
     */
    function normalizeExtractedCode(rawCode, prefixToStrip) {
      let code = rawCode.trim().toUpperCase();
      const prefix = prefixToStrip ? prefixToStrip.trim().toUpperCase() : '';
      if (prefix && code.startsWith(prefix) && code.length > prefix.length) {
        code = code.slice(prefix.length);
      }
      return ProviderUrl.RATE_CODE_RE.test(code) ? code : null;
    }

    /**
     * @param {unknown} rawValue
     * @param {unknown} rawScale
     * @param {boolean} inverted
     * @returns {number | null}
     */
    function computeRateValue(rawValue, rawScale, inverted) {
      const value = parsePositiveRate(rawValue);
      if (value === null) return null;
      let effective = value;
      if (rawScale !== undefined && rawScale !== null && rawScale !== '') {
        const scale = parsePositiveRate(rawScale);
        if (scale === null) return null;
        effective = value / scale;
      }
      if (inverted) {
        effective = 1 / effective;
      }
      return Number.isFinite(effective) && effective > 0 ? effective : null;
    }

    /**
     * @param {Record<string, unknown>} mapObj
     * @param {ExtractorSpec} spec
     * @returns {Record<string, number>}
     */
    function readRatesFromMap(mapObj, spec) {
      /** @type {Record<string, number>} */
      const out = {};
      const inverted = Boolean(spec.invertedRates);
      for (const [rawKey, entry] of Object.entries(mapObj)) {
        const code = normalizeExtractedCode(rawKey, spec.keyPrefixToStrip);
        if (!code) continue;

        let rawValue = entry;
        /** @type {unknown} */
        let rawScale;
        if (spec.valueField) {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
          rawValue = resolvePath(entry, spec.valueField);
          if (spec.scaleField) rawScale = resolvePath(entry, spec.scaleField);
        }
        const num = computeRateValue(rawValue, rawScale, inverted);
        if (num !== null) out[code] = num;
      }
      return out;
    }

    /**
     * @param {unknown[]} arr
     * @param {ExtractorSpec} spec
     * @returns {Record<string, number>}
     */
    function readRatesFromArray(arr, spec) {
      /** @type {Record<string, number>} */
      const out = {};
      const codeField = spec.codeField || 'code';
      const rateField = spec.arrayRateField || 'rate';
      const inverted = Boolean(spec.invertedRates);
      for (const item of arr) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const rawCode = resolvePath(item, codeField);
        if (typeof rawCode !== 'string') continue;
        const code = normalizeExtractedCode(rawCode, spec.keyPrefixToStrip);
        if (!code) continue;
        const rawValue = resolvePath(item, rateField);
        const rawScale = spec.scaleField ? resolvePath(item, spec.scaleField) : undefined;
        const num = computeRateValue(rawValue, rawScale, inverted);
        if (num !== null) out[code] = num;
      }
      return out;
    }

    /**
     * Extracts and normalizes any supported JSON payload into a USD-anchored rate map.
     * Requires USD anchor and at least 2 valid currency entries.
     * @param {unknown} payload
     * @param {ExtractorSpec} spec
     * @returns {Record<string, number> | null}
     */
    function extractRates(payload, spec) {
      if (!payload || typeof payload !== 'object' || !spec) return null;
      const target = resolvePath(payload, spec.ratesPath);
      if (!target || typeof target !== 'object') return null;

      const rawMap =
        spec.format === 'array'
          ? Array.isArray(target)
            ? readRatesFromArray(target, spec)
            : {}
          : !Array.isArray(target)
            ? readRatesFromMap(/** @type {Record<string, unknown>} */ (target), spec)
            : {};

      const baseFromPayload = spec.basePath ? resolvePath(payload, spec.basePath) : undefined;
      const baseCandidate =
        typeof baseFromPayload === 'string' ? baseFromPayload.trim().toUpperCase() : '';
      const base = ProviderUrl.RATE_CODE_RE.test(baseCandidate)
        ? baseCandidate
        : (spec.baseCurrency || 'USD').trim().toUpperCase();

      if (!rawMap[base]) {
        rawMap[base] = 1;
      }

      if (base === 'USD') {
        rawMap.USD = 1;
        return Object.keys(rawMap).length >= 2 ? rawMap : null;
      }

      const usdPerBase = rawMap.USD;
      if (!usdPerBase || !Number.isFinite(usdPerBase) || usdPerBase <= 0) return null;

      /** @type {Record<string, number>} */
      const rebased = {};
      for (const [code, value] of Object.entries(rawMap)) {
        const converted = value / usdPerBase;
        if (Number.isFinite(converted) && converted > 0) {
          rebased[code] = converted;
        }
      }
      rebased.USD = 1;
      return Object.keys(rebased).length >= 2 ? rebased : null;
    }

    return Object.freeze({
      resolvePath,
      extractRates
    });
  }
);
