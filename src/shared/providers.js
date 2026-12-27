// @ts-check
/**
 * CurrencyExt.providers - Single-source provider catalog, MV3-safe request
 * builder, custom API validation, and fallback chain resolution.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const providerUrl =
    typeof module === 'object' && module.exports ? require('./provider_url.js') : ns.providerUrl;
  const providerExtract =
    typeof module === 'object' && module.exports
      ? require('./provider_extract.js')
      : ns.providerExtract;
  const api = factory(providerUrl, providerExtract);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.providers = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ ProviderUrl, /** @type {any} */ ProviderExtract) => {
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
        url: String(src.url ?? '')
          .trim()
          .slice(0, ProviderUrl.MAX_URL_LENGTH),
        authMode,
        authParamOrHeader: String(src.authParamOrHeader ?? '')
          .trim()
          .slice(0, ProviderUrl.MAX_HEADER_LENGTH),
        format,
        ratesPath: String(src.ratesPath ?? '')
          .trim()
          .slice(0, ProviderUrl.MAX_FIELD_LENGTH),
        valueField: String(src.valueField ?? '')
          .trim()
          .slice(0, ProviderUrl.MAX_FIELD_LENGTH),
        codeField: String(src.codeField ?? 'code')
          .trim()
          .slice(0, ProviderUrl.MAX_FIELD_LENGTH),
        arrayRateField: String(src.arrayRateField ?? 'rate')
          .trim()
          .slice(0, ProviderUrl.MAX_FIELD_LENGTH),
        scaleField: String(src.scaleField ?? '')
          .trim()
          .slice(0, ProviderUrl.MAX_FIELD_LENGTH),
        keyPrefixToStrip: String(src.keyPrefixToStrip ?? '')
          .trim()
          .toUpperCase()
          .slice(0, 12),
        baseCurrency: ProviderUrl.RATE_CODE_RE.test(baseRaw) ? baseRaw : 'USD',
        basePath: String(src.basePath ?? '')
          .trim()
          .slice(0, ProviderUrl.MAX_FIELD_LENGTH),
        invertedRates: Boolean(src.invertedRates)
      };
    }

    /**
     * @param {unknown} raw
     * @returns {{ ok: true, config: CustomApiConfig, origin: string } | { ok: false, error: string }}
     */
    function validateCustomConfig(raw) {
      const config = sanitizeCustomConfig(raw);
      const checkedUrl = ProviderUrl.parseSafeProviderUrl(config.url);
      if (!checkedUrl.ok) return { ok: false, error: checkedUrl.error };

      if (!ProviderUrl.RATE_CODE_RE.test(config.baseCurrency)) {
        return { ok: false, error: 'invalid_base_currency' };
      }
      if (config.authMode === 'header_custom') {
        if (!config.authParamOrHeader && !config.url.includes('{{API_KEY}}')) {
          return { ok: false, error: 'missing_auth_param' };
        }
        if (config.authParamOrHeader && !ProviderUrl.isValidHeaderName(config.authParamOrHeader)) {
          return { ok: false, error: 'invalid_auth_header' };
        }
      } else if (config.authMode === 'query') {
        if (!config.authParamOrHeader && !config.url.includes('{{API_KEY}}')) {
          return { ok: false, error: 'missing_auth_param' };
        }
        if (
          config.authParamOrHeader &&
          ProviderUrl.CONTROL_CHAR_RE.test(config.authParamOrHeader)
        ) {
          return { ok: false, error: 'invalid_auth_header' };
        }
      }
      if (config.format === 'array' && (!config.codeField || !config.arrayRateField)) {
        return { ok: false, error: 'missing_array_fields' };
      }
      return { ok: true, config, origin: checkedUrl.origin };
    }

    /**
     * Builds a concrete fetch request descriptor with url, headers, and origin.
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
      const checkedTemplate = ProviderUrl.parseSafeProviderUrl(spec.url);
      if (!checkedTemplate.ok) {
        throw new Error(`Invalid provider URL: ${checkedTemplate.error}`);
      }
      const cleanSecret = typeof secret === 'string' ? secret.trim() : '';
      if (ProviderUrl.CONTROL_CHAR_RE.test(cleanSecret)) {
        throw new Error('Provider secret contains control characters');
      }

      const rawUrl = spec.url.includes('{{API_KEY}}')
        ? spec.url.replaceAll('{{API_KEY}}', encodeURIComponent(cleanSecret))
        : spec.url;

      const parsed = new URL(rawUrl);
      if (
        parsed.protocol !== 'https:' ||
        parsed.origin !== checkedTemplate.parsed.origin ||
        parsed.username ||
        parsed.password
      ) {
        throw new Error('Provider URL failed safety verification');
      }

      /** @type {Record<string, string>} */
      const headers = Object.assign(Object.create(null), { Accept: 'application/json' });
      const paramName = spec.authParamOrHeader ? spec.authParamOrHeader.trim() : '';

      if (cleanSecret) {
        if (spec.authMode === 'query' && !spec.url.includes('{{API_KEY}}') && paramName) {
          if (ProviderUrl.CONTROL_CHAR_RE.test(paramName)) {
            throw new Error('Invalid query parameter name');
          }
          parsed.searchParams.set(paramName, cleanSecret);
        } else if (spec.authMode === 'header_bearer') {
          headers.Authorization = `Bearer ${cleanSecret}`;
        } else if (spec.authMode === 'header_custom' && paramName) {
          if (!ProviderUrl.isValidHeaderName(paramName)) {
            throw new Error('Invalid custom header name');
          }
          headers[paramName] = cleanSecret;
        }
      }

      const finalUrl = parsed.toString();
      const origin = `https://${parsed.hostname}/*`;
      return {
        id: spec.id,
        label: spec.label,
        url: finalUrl,
        headers,
        origin,
        requiresOptionalPermission: !ProviderUrl.isBuiltinHost(finalUrl),
        extractor: spec.extractor,
        attributionUrl: spec.attributionUrl || '',
        attributionLabel: spec.attributionLabel || ''
      };
    }

    /**
     * Builds a fetch request descriptor for a validated custom API config.
     * @param {CustomApiConfig} cfg
     * @param {string} [secret='']
     */
    function buildCustomRequest(cfg, secret = '') {
      return buildRequest(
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
      );
    }

    /**
     * Resolves the ordered provider chain for the current settings and local secrets.
     * Selected keyed, custom, or opt-in providers run first; default keyless chain always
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
          chain.push(buildCustomRequest(validated.config, String(secrets.custom || '').trim()));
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
      DEFAULT_HOST_PERMISSIONS: ProviderUrl.DEFAULT_HOST_PERMISSIONS,
      DEFAULT_OPEN_CHAIN_IDS,
      DEFAULT_CUSTOM_CONFIG,
      CUSTOM_TEMPLATES,
      CATALOG,
      isValidHeaderName: ProviderUrl.isValidHeaderName,
      toOriginPattern: ProviderUrl.toOriginPattern,
      isBuiltinHost: ProviderUrl.isBuiltinHost,
      getProvider,
      isValidProviderId,
      sanitizeCustomConfig,
      validateCustomConfig,
      resolvePath: ProviderExtract.resolvePath,
      extractRates: ProviderExtract.extractRates,
      buildRequest,
      buildCustomRequest,
      buildProviderChain
    });
  }
);
