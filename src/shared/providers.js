// @ts-check
/**
 * CurrencyExt.providers - Single-source provider catalog, MV3-safe request
 * builder, eval-free JSON rate extractor (map/array, nested value, scale,
 * prefix stripping, string coercion, USD rebasing), and custom API validation.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, unknown>} */ (root.CurrencyExt);
  ns.providers = api;
})(
  /** @type {typeof globalThis & { CurrencyExt?: Record<string, unknown> }} */ (
    typeof globalThis !== 'undefined' ? globalThis : this
  ),
  () => {
    const RATE_CODE_RE = /^[A-Z]{2,5}$/;
    const BLOCKED_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

    /**
     * @typedef {'none' | 'query' | 'header_bearer' | 'header_custom'} AuthMode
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
     *
     * @typedef {Object} CustomApiConfig
     * @property {string} name
     * @property {string} url
     * @property {AuthMode} authMode
     * @property {string} authParamOrHeader
     * @property {ResponseFormat} format
     * @property {string} ratesPath
     * @property {string} valueField
     * @property {string} codeField
     * @property {string} arrayRateField
     * @property {string} scaleField
     * @property {string} keyPrefixToStrip
     * @property {string} baseCurrency
     * @property {string} basePath
     * @property {boolean} invertedRates
     *
     * @typedef {Object} ProviderMeta
     * @property {string} id
     * @property {string} label
     * @property {'open' | 'keyed'} tier
     * @property {boolean} defaultChain
     * @property {boolean} requiresKey
     * @property {string} url
     * @property {AuthMode} authMode
     * @property {string} [authParamOrHeader]
     * @property {string} [docsUrl]
     * @property {string} [signupUrl]
     * @property {string} [attributionUrl]
     * @property {string} [attributionLabel]
     * @property {string} coverage
     * @property {string} cadence
     * @property {ExtractorSpec} extractor
     *
     * @typedef {Object} CustomPresetTemplate
     * @property {string} id
     * @property {string} label
     * @property {Partial<CustomApiConfig>} config
     */

    /** @type {ReadonlyArray<string>} */
    const DEFAULT_HOST_PERMISSIONS = Object.freeze([
      'https://cdn.jsdelivr.net/*',
      'https://latest.currency-api.pages.dev/*',
      'https://open.er-api.com/*',
      'https://api.frankfurter.dev/*'
    ]);

    const DEFAULT_HOST_SET = new Set(DEFAULT_HOST_PERMISSIONS);

    /** @type {ReadonlyArray<ProviderMeta>} */
    const CATALOG = Object.freeze([
      Object.freeze({
        id: 'fawazahmed0',
        label: 'fawazahmed0 (jsDelivr CDN)',
        tier: 'open',
        defaultChain: true,
        requiresKey: false,
        url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
        authMode: 'none',
        docsUrl: 'https://github.com/fawazahmed0/exchange-api',
        coverage: '200+',
        cadence: '24h',
        extractor: Object.freeze({
          ratesPath: 'usd',
          format: 'map',
          baseCurrency: 'USD'
        })
      }),
      Object.freeze({
        id: 'fawazahmed0_pages',
        label: 'fawazahmed0 (Cloudflare Pages)',
        tier: 'open',
        defaultChain: true,
        requiresKey: false,
        url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
        authMode: 'none',
        docsUrl: 'https://github.com/fawazahmed0/exchange-api',
        coverage: '200+',
        cadence: '24h',
        extractor: Object.freeze({
          ratesPath: 'usd',
          format: 'map',
          baseCurrency: 'USD'
        })
      }),
      Object.freeze({
        id: 'open_er_api',
        label: 'ExchangeRate-API (Open)',
        tier: 'open',
        defaultChain: true,
        requiresKey: false,
        url: 'https://open.er-api.com/v6/latest/USD',
        authMode: 'none',
        docsUrl: 'https://www.exchangerate-api.com/docs/free',
        attributionUrl: 'https://www.exchangerate-api.com',
        attributionLabel: 'Rates by ExchangeRate-API',
        coverage: '160+',
        cadence: '24h',
        extractor: Object.freeze({
          ratesPath: 'rates',
          format: 'map',
          baseCurrency: 'USD',
          basePath: 'base_code'
        })
      }),
      Object.freeze({
        id: 'frankfurter_v2',
        label: 'Frankfurter v2 (Central Banks)',
        tier: 'open',
        defaultChain: true,
        requiresKey: false,
        url: 'https://api.frankfurter.dev/v2/rates?base=USD',
        authMode: 'none',
        docsUrl: 'https://frankfurter.dev/',
        coverage: '219',
        cadence: '24h',
        extractor: Object.freeze({
          ratesPath: '',
          format: 'array',
          codeField: 'quote',
          arrayRateField: 'rate',
          baseCurrency: 'USD'
        })
      }),
      Object.freeze({
        id: 'cbr_daily',
        label: 'CBR Daily JSON (Bank of Russia)',
        tier: 'open',
        defaultChain: false,
        requiresKey: false,
        url: 'https://www.cbr-xml-daily.ru/latest.js',
        authMode: 'none',
        docsUrl: 'https://www.cbr-xml-daily.ru/',
        coverage: '43',
        cadence: '24h',
        extractor: Object.freeze({
          ratesPath: 'rates',
          format: 'map',
          baseCurrency: 'RUB'
        })
      }),
      Object.freeze({
        id: 'floatrates',
        label: 'FloatRates',
        tier: 'open',
        defaultChain: false,
        requiresKey: false,
        url: 'https://www.floatrates.com/daily/usd.json',
        authMode: 'none',
        docsUrl: 'https://www.floatrates.com/json-feeds.html',
        coverage: '80+',
        cadence: '12h',
        extractor: Object.freeze({
          ratesPath: '',
          format: 'map',
          valueField: 'rate',
          baseCurrency: 'USD'
        })
      }),
      Object.freeze({
        id: 'openexchangerates',
        label: 'OpenExchangeRates',
        tier: 'keyed',
        defaultChain: false,
        requiresKey: true,
        url: 'https://openexchangerates.org/api/latest.json',
        authMode: 'query',
        authParamOrHeader: 'app_id',
        docsUrl: 'https://docs.openexchangerates.org/reference/latest-json',
        signupUrl: 'https://openexchangerates.org/signup',
        coverage: '200+',
        cadence: '1h',
        extractor: Object.freeze({
          ratesPath: 'rates',
          format: 'map',
          baseCurrency: 'USD',
          basePath: 'base'
        })
      }),
      Object.freeze({
        id: 'exchangerate_api_v6',
        label: 'ExchangeRate-API v6',
        tier: 'keyed',
        defaultChain: false,
        requiresKey: true,
        url: 'https://v6.exchangerate-api.com/v6/latest/USD',
        authMode: 'header_bearer',
        docsUrl: 'https://www.exchangerate-api.com/docs/authentication',
        signupUrl: 'https://www.exchangerate-api.com/',
        coverage: '160+',
        cadence: '24h / 5m',
        extractor: Object.freeze({
          ratesPath: 'conversion_rates',
          format: 'map',
          baseCurrency: 'USD',
          basePath: 'base_code'
        })
      }),
      Object.freeze({
        id: 'currencyfreaks',
        label: 'CurrencyFreaks',
        tier: 'keyed',
        defaultChain: false,
        requiresKey: true,
        url: 'https://api.currencyfreaks.com/v2.0/rates/latest',
        authMode: 'query',
        authParamOrHeader: 'apikey',
        docsUrl: 'https://currencyfreaks.com/documentation.html',
        signupUrl: 'https://currencyfreaks.com/',
        coverage: '1000+',
        cadence: '24h / 1m',
        extractor: Object.freeze({
          ratesPath: 'rates',
          format: 'map',
          baseCurrency: 'USD',
          basePath: 'base'
        })
      }),
      Object.freeze({
        id: 'currencyapi',
        label: 'CurrencyAPI.com',
        tier: 'keyed',
        defaultChain: false,
        requiresKey: true,
        url: 'https://api.currencyapi.com/v3/latest',
        authMode: 'header_custom',
        authParamOrHeader: 'apikey',
        docsUrl: 'https://currencyapi.com/docs/latest',
        signupUrl: 'https://currencyapi.com/',
        coverage: '170+',
        cadence: '24h / 1m',
        extractor: Object.freeze({
          ratesPath: 'data',
          format: 'map',
          valueField: 'value',
          baseCurrency: 'USD'
        })
      }),
      Object.freeze({
        id: 'fxratesapi',
        label: 'FXRatesAPI',
        tier: 'keyed',
        defaultChain: false,
        requiresKey: true,
        url: 'https://api.fxratesapi.com/latest',
        authMode: 'query',
        authParamOrHeader: 'api_key',
        docsUrl: 'https://fxratesapi.com/docs',
        signupUrl: 'https://fxratesapi.com/',
        coverage: '185+',
        cadence: '1h / 1m',
        extractor: Object.freeze({
          ratesPath: 'rates',
          format: 'map',
          baseCurrency: 'USD',
          basePath: 'base'
        })
      }),
      Object.freeze({
        id: 'freecurrencyapi',
        label: 'FreeCurrencyAPI.com',
        tier: 'keyed',
        defaultChain: false,
        requiresKey: true,
        url: 'https://api.freecurrencyapi.com/v1/latest',
        authMode: 'header_custom',
        authParamOrHeader: 'apikey',
        docsUrl: 'https://freecurrencyapi.com/docs/latest',
        signupUrl: 'https://freecurrencyapi.com/',
        coverage: '33',
        cadence: '24h',
        extractor: Object.freeze({
          ratesPath: 'data',
          format: 'map',
          baseCurrency: 'USD'
        })
      })
    ]);

    /** @type {Readonly<Record<string, ProviderMeta>>} */
    const CATALOG_BY_ID = Object.freeze(Object.fromEntries(CATALOG.map((item) => [item.id, item])));

    /** @type {ReadonlyArray<string>} */
    const DEFAULT_OPEN_CHAIN_IDS = Object.freeze([
      'fawazahmed0',
      'fawazahmed0_pages',
      'open_er_api',
      'frankfurter_v2'
    ]);

    /** @type {Readonly<CustomApiConfig>} */
    const DEFAULT_CUSTOM_CONFIG = Object.freeze({
      name: '',
      url: '',
      authMode: 'none',
      authParamOrHeader: '',
      format: 'map',
      ratesPath: 'rates',
      valueField: '',
      codeField: 'code',
      arrayRateField: 'rate',
      scaleField: '',
      keyPrefixToStrip: '',
      baseCurrency: 'USD',
      basePath: '',
      invertedRates: false
    });

    /** @type {ReadonlyArray<CustomPresetTemplate>} */
    const CUSTOM_TEMPLATES = Object.freeze([
      Object.freeze({
        id: 'generic_map',
        label: 'Standard { rates }',
        config: Object.freeze({
          format: 'map',
          ratesPath: 'rates',
          valueField: '',
          scaleField: '',
          keyPrefixToStrip: '',
          baseCurrency: 'USD',
          basePath: 'base',
          invertedRates: false
        })
      }),
      Object.freeze({
        id: 'currencylayer',
        label: 'CurrencyLayer { quotes }',
        config: Object.freeze({
          url: 'https://api.currencylayer.com/live',
          authMode: 'query',
          authParamOrHeader: 'access_key',
          format: 'map',
          ratesPath: 'quotes',
          valueField: '',
          scaleField: '',
          keyPrefixToStrip: 'USD',
          baseCurrency: 'USD',
          basePath: 'source',
          invertedRates: false
        })
      }),
      Object.freeze({
        id: 'fixer_eur',
        label: 'Fixer / EUR base',
        config: Object.freeze({
          url: 'https://data.fixer.io/api/latest',
          authMode: 'query',
          authParamOrHeader: 'access_key',
          format: 'map',
          ratesPath: 'rates',
          valueField: '',
          scaleField: '',
          keyPrefixToStrip: '',
          baseCurrency: 'EUR',
          basePath: 'base',
          invertedRates: false
        })
      }),
      Object.freeze({
        id: 'array_rates',
        label: 'Array [{ quote, rate }]',
        config: Object.freeze({
          format: 'array',
          ratesPath: '',
          codeField: 'quote',
          arrayRateField: 'rate',
          scaleField: '',
          keyPrefixToStrip: '',
          baseCurrency: 'USD',
          basePath: '',
          invertedRates: false
        })
      }),
      Object.freeze({
        id: 'cbr_inverted',
        label: 'CBR daily_json (inverted)',
        config: Object.freeze({
          url: 'https://www.cbr-xml-daily.ru/daily_json.js',
          authMode: 'none',
          format: 'map',
          ratesPath: 'Valute',
          valueField: 'Value',
          scaleField: 'Nominal',
          keyPrefixToStrip: '',
          baseCurrency: 'RUB',
          basePath: '',
          invertedRates: true
        })
      })
    ]);

    /**
     * Converts an HTTPS URL into a Chrome host-permission origin match pattern.
     * @param {unknown} rawUrl
     * @returns {string | null}
     */
    function toOriginPattern(rawUrl) {
      if (typeof rawUrl !== 'string') return null;
      const trimmed = rawUrl.trim();
      if (!trimmed) return null;
      try {
        const sanitized = trimmed.replaceAll('{{API_KEY}}', 'placeholder');
        const parsed = new URL(sanitized);
        if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
        return `https://${parsed.hostname}/*`;
      } catch {
        return null;
      }
    }

    /** @param {string | null} origin */
    function isBuiltinHost(origin) {
      return Boolean(origin && DEFAULT_HOST_SET.has(origin));
    }

    /** @param {unknown} id */
    function getProvider(id) {
      if (typeof id !== 'string') return null;
      return CATALOG_BY_ID[id] || null;
    }

    /** @param {unknown} id */
    function isValidProviderId(id) {
      return id === 'auto' || id === 'custom' || Boolean(getProvider(id));
    }

    /**
     * @param {unknown} raw
     * @returns {CustomApiConfig}
     */
    function sanitizeCustomConfig(raw) {
      const src = raw && typeof raw === 'object' ? /** @type {Record<string, any>} */ (raw) : {};
      const authMode = ['none', 'query', 'header_bearer', 'header_custom'].includes(src.authMode)
        ? src.authMode
        : 'none';
      const format = src.format === 'array' ? 'array' : 'map';
      const baseRaw = String(src.baseCurrency ?? 'USD')
        .trim()
        .toUpperCase();
      return {
        name: String(src.name ?? '')
          .trim()
          .slice(0, 64),
        url: String(src.url ?? '').trim(),
        authMode,
        authParamOrHeader: String(src.authParamOrHeader ?? '').trim(),
        format,
        ratesPath: String(src.ratesPath ?? '').trim(),
        valueField: String(src.valueField ?? '').trim(),
        codeField: String(src.codeField ?? 'code').trim(),
        arrayRateField: String(src.arrayRateField ?? 'rate').trim(),
        scaleField: String(src.scaleField ?? '').trim(),
        keyPrefixToStrip: String(src.keyPrefixToStrip ?? '')
          .trim()
          .toUpperCase(),
        baseCurrency: RATE_CODE_RE.test(baseRaw) ? baseRaw : 'USD',
        basePath: String(src.basePath ?? '').trim(),
        invertedRates: Boolean(src.invertedRates)
      };
    }

    /**
     * @param {unknown} raw
     * @returns {{ ok: true, config: CustomApiConfig, origin: string } | { ok: false, error: string }}
     */
    function validateCustomConfig(raw) {
      const config = sanitizeCustomConfig(raw);
      if (!config.url) return { ok: false, error: 'invalid_url' };
      try {
        const parsed = new URL(config.url.replaceAll('{{API_KEY}}', 'placeholder'));
        if (parsed.protocol !== 'https:') return { ok: false, error: 'https_required' };
      } catch {
        return { ok: false, error: 'invalid_url' };
      }
      const origin = toOriginPattern(config.url);
      if (!origin) return { ok: false, error: 'invalid_url' };

      if (!RATE_CODE_RE.test(config.baseCurrency)) {
        return { ok: false, error: 'invalid_base_currency' };
      }
      if (
        (config.authMode === 'query' || config.authMode === 'header_custom') &&
        !config.authParamOrHeader &&
        !config.url.includes('{{API_KEY}}')
      ) {
        return { ok: false, error: 'missing_auth_param' };
      }
      if (config.format === 'array' && (!config.codeField || !config.arrayRateField)) {
        return { ok: false, error: 'missing_array_fields' };
      }
      return { ok: true, config, origin };
    }

    /**
     * Evaluates a safe dot/bracket path against parsed JSON without `eval` or `new Function`.
     * Blocks prototype-pollution segments (`__proto__`, `constructor`, `prototype`).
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
        if (BLOCKED_SEGMENTS.has(key) || !Object.hasOwn(current, key)) {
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
      return RATE_CODE_RE.test(code) ? code : null;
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
      const base = RATE_CODE_RE.test(baseCandidate)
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

    /**
     * Builds a concrete fetch request descriptor (`url`, `headers`, `origin`).
     * @param {{
     *   id: string,
     *   label: string,
     *   url: string,
     *   authMode: AuthMode,
     *   authParamOrHeader?: string,
     *   extractor: ExtractorSpec,
     *   attributionUrl?: string,
     *   attributionLabel?: string
     * }} spec
     * @param {string} [secret='']
     */
    function buildRequest(spec, secret = '') {
      const cleanSecret = typeof secret === 'string' ? secret.trim() : '';
      const rawUrl = spec.url.includes('{{API_KEY}}')
        ? spec.url.replaceAll('{{API_KEY}}', encodeURIComponent(cleanSecret))
        : spec.url;

      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') {
        throw new Error('Provider URL must use HTTPS');
      }

      /** @type {Record<string, string>} */
      const headers = { Accept: 'application/json' };
      const paramName = spec.authParamOrHeader ? spec.authParamOrHeader.trim() : '';

      if (cleanSecret) {
        if (spec.authMode === 'query' && !spec.url.includes('{{API_KEY}}') && paramName) {
          parsed.searchParams.set(paramName, cleanSecret);
        } else if (spec.authMode === 'header_bearer') {
          headers.Authorization = `Bearer ${cleanSecret}`;
        } else if (spec.authMode === 'header_custom' && paramName) {
          headers[paramName] = cleanSecret;
        }
      }

      const origin = `https://${parsed.hostname}/*`;
      return {
        id: spec.id,
        label: spec.label,
        url: parsed.toString(),
        headers,
        origin,
        requiresOptionalPermission: !isBuiltinHost(origin),
        extractor: spec.extractor,
        attributionUrl: spec.attributionUrl || '',
        attributionLabel: spec.attributionLabel || ''
      };
    }

    /**
     * Resolves the ordered provider chain for the current settings and local secrets.
     * Selected keyed/custom/opt-in providers run first; default keyless chain always
     * acts as a safety fallback.
     * @param {{
     *   rateProvider?: string,
     *   customApiConfig?: unknown,
     *   secrets?: Record<string, string>
     * }} params
     */
    function buildProviderChain({ rateProvider = 'auto', customApiConfig = null, secrets = {} }) {
      /** @type {ReturnType<typeof buildRequest>[]} */
      const chain = [];
      const seen = new Set();

      /** @param {string} id */
      const pushCatalog = (id) => {
        if (seen.has(id)) return;
        const meta = getProvider(id);
        if (!meta) return;
        const secret = String(secrets[id] || '').trim();
        if (meta.requiresKey && !secret) return;
        chain.push(buildRequest(meta, secret));
        seen.add(id);
      };

      if (rateProvider === 'custom') {
        const validated = validateCustomConfig(customApiConfig);
        if (validated.ok) {
          const cfg = validated.config;
          const secret = String(secrets.custom || '').trim();
          chain.push(
            buildRequest(
              {
                id: 'custom',
                label: cfg.name || 'Custom API',
                url: cfg.url,
                authMode: cfg.authMode,
                authParamOrHeader: cfg.authParamOrHeader,
                extractor: {
                  ratesPath: cfg.ratesPath,
                  format: cfg.format,
                  valueField: cfg.valueField || undefined,
                  codeField: cfg.codeField || undefined,
                  arrayRateField: cfg.arrayRateField || undefined,
                  scaleField: cfg.scaleField || undefined,
                  keyPrefixToStrip: cfg.keyPrefixToStrip || undefined,
                  baseCurrency: cfg.baseCurrency,
                  basePath: cfg.basePath || undefined,
                  invertedRates: cfg.invertedRates
                }
              },
              secret
            )
          );
          seen.add('custom');
        }
      } else if (rateProvider && rateProvider !== 'auto') {
        pushCatalog(rateProvider);
      }

      for (const openId of DEFAULT_OPEN_CHAIN_IDS) {
        pushCatalog(openId);
      }
      return chain;
    }

    return Object.freeze({
      DEFAULT_HOST_PERMISSIONS,
      DEFAULT_OPEN_CHAIN_IDS,
      DEFAULT_CUSTOM_CONFIG,
      CUSTOM_TEMPLATES,
      CATALOG,
      toOriginPattern,
      isBuiltinHost,
      getProvider,
      isValidProviderId,
      sanitizeCustomConfig,
      validateCustomConfig,
      resolvePath,
      extractRates,
      buildRequest,
      buildProviderChain
    });
  }
);
