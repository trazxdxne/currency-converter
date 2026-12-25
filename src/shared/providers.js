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
    const MAX_URL_LENGTH = 2048;
    const MAX_HEADER_LENGTH = 64;
    const MAX_FIELD_LENGTH = 128;
    const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+\-.^_`|~]{1,64}$/;
    const CONTROL_CHAR_RE = /[\r\n\0]/;
    const BLOCKED_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
    const FORBIDDEN_HEADERS = new Set([
      '__proto__',
      'constructor',
      'prototype',
      'host',
      'cookie',
      'origin',
      'referer',
      'content-length',
      'transfer-encoding',
      'connection',
      'keep-alive',
      'te',
      'trailer',
      'upgrade'
    ]);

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
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/*',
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
     * Validates an HTTP header token name while blocking prototype keys and restricted headers.
     * @param {unknown} rawName
     * @returns {boolean}
     */
    function isValidHeaderName(rawName) {
      if (typeof rawName !== 'string') return false;
      const trimmed = rawName.trim();
      if (!HEADER_NAME_RE.test(trimmed)) return false;
      const lower = trimmed.toLowerCase();
      if (FORBIDDEN_HEADERS.has(lower)) return false;
      return !lower.startsWith('proxy-') && !lower.startsWith('sec-');
    }

    /** @param {number[]} octets */
    function isPrivateIpv4Octets(octets) {
      const [a, b, c] = octets;
      if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
      return a === 198 && (b === 18 || b === 19);
    }

    /** @param {string} host */
    function isPrivateIpv4(host) {
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
      const octets = host.split('.').map((part) => Number.parseInt(part, 10));
      if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
      return isPrivateIpv4Octets(octets);
    }

    /** @param {string} rawHost */
    function isPrivateIpv6(rawHost) {
      const ip = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
      if (!ip.includes(':')) return false;
      if (ip === '::' || ip === '::1') return true;
      if (ip.startsWith('::ffff:')) {
        const tail = ip.slice(7);
        if (tail.includes('.')) return isPrivateIpv4(tail);
        const hexParts = tail.split(':');
        if (hexParts.length !== 2) return true;
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (Number.isNaN(hi) || Number.isNaN(lo)) return true;
        return isPrivateIpv4Octets([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
      }
      const first = ip.split(':')[0];
      if (!first) return true;
      const head = Number.parseInt(first, 16);
      if (Number.isNaN(head)) return true;
      if ((head & 0xfe00) === 0xfc00) return true;
      if ((head & 0xffc0) === 0xfe80 || (head & 0xffc0) === 0xfec0) return true;
      if ((head & 0xff00) === 0xff00 || head === 0x0100) return true;
      return head === 0x2001 && ip.startsWith('2001:db8:');
    }

    /**
     * Rejects localhost, single-label internal hosts, and private/loopback/link-local IPs.
     * @param {string} rawHostname
     * @returns {boolean}
     */
    function isDisallowedHost(rawHostname) {
      const host = rawHostname
        .toLowerCase()
        .replace(/^\[|\]$/g, '')
        .replace(/\.+$/, '');
      if (!host) return true;
      if (
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host.endsWith('.localdomain')
      ) {
        return true;
      }
      if (rawHostname.startsWith('[') || host.includes(':')) {
        return isPrivateIpv6(host);
      }
      if (!host.includes('.')) return true;
      return isPrivateIpv4(host);
    }

    /**
     * Parses and validates a provider HTTPS URL template, preventing userinfo smuggling,
     * authority injection via {{API_KEY}}, and requests to local/private networks.
     * @param {unknown} rawUrl
     * @returns {{ ok: true, parsed: URL, origin: string } | { ok: false, error: 'invalid_url' | 'https_required' | 'disallowed_host' }}
     */
    function parseSafeProviderUrl(rawUrl) {
      if (typeof rawUrl !== 'string') return { ok: false, error: 'invalid_url' };
      const trimmed = rawUrl.trim();
      if (!trimmed || trimmed.length > MAX_URL_LENGTH || CONTROL_CHAR_RE.test(trimmed)) {
        return { ok: false, error: 'invalid_url' };
      }
      try {
        const urlA = new URL(trimmed.replaceAll('{{API_KEY}}', 'placeholder_a'));
        const urlB = new URL(trimmed.replaceAll('{{API_KEY}}', 'placeholder_b'));
        if (urlA.protocol !== 'https:' || urlB.protocol !== 'https:') {
          return { ok: false, error: 'https_required' };
        }
        if (urlA.username || urlA.password || urlB.username || urlB.password) {
          return { ok: false, error: 'invalid_url' };
        }
        if (!urlA.hostname || urlA.origin !== urlB.origin) {
          return { ok: false, error: 'invalid_url' };
        }
        if (isDisallowedHost(urlA.hostname)) {
          return { ok: false, error: 'disallowed_host' };
        }
        return { ok: true, parsed: urlA, origin: `https://${urlA.hostname}/*` };
      } catch {
        return { ok: false, error: 'invalid_url' };
      }
    }

    /**
     * Converts an HTTPS URL into a Chrome host-permission origin match pattern.
     * @param {unknown} rawUrl
     * @returns {string | null}
     */
    function toOriginPattern(rawUrl) {
      const checked = parseSafeProviderUrl(rawUrl);
      return checked.ok ? checked.origin : null;
    }

    /**
     * Returns true only when a URL or exact match pattern is covered by manifest host_permissions.
     * @param {string | null} urlOrPattern
     */
    function isBuiltinHost(urlOrPattern) {
      if (typeof urlOrPattern !== 'string' || !urlOrPattern) return false;
      if (DEFAULT_HOST_SET.has(urlOrPattern)) return true;
      if (urlOrPattern.endsWith('/*')) return false;
      const checked = parseSafeProviderUrl(urlOrPattern);
      if (!checked.ok || checked.parsed.port) return false;
      const normalized = `${checked.parsed.origin}${checked.parsed.pathname}`;
      return DEFAULT_HOST_PERMISSIONS.some((pattern) =>
        normalized.startsWith(pattern.slice(0, -1))
      );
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
        url: String(src.url ?? '')
          .trim()
          .slice(0, MAX_URL_LENGTH),
        authMode,
        authParamOrHeader: String(src.authParamOrHeader ?? '')
          .trim()
          .slice(0, MAX_HEADER_LENGTH),
        format,
        ratesPath: String(src.ratesPath ?? '')
          .trim()
          .slice(0, MAX_FIELD_LENGTH),
        valueField: String(src.valueField ?? '')
          .trim()
          .slice(0, MAX_FIELD_LENGTH),
        codeField: String(src.codeField ?? 'code')
          .trim()
          .slice(0, MAX_FIELD_LENGTH),
        arrayRateField: String(src.arrayRateField ?? 'rate')
          .trim()
          .slice(0, MAX_FIELD_LENGTH),
        scaleField: String(src.scaleField ?? '')
          .trim()
          .slice(0, MAX_FIELD_LENGTH),
        keyPrefixToStrip: String(src.keyPrefixToStrip ?? '')
          .trim()
          .toUpperCase()
          .slice(0, 12),
        baseCurrency: RATE_CODE_RE.test(baseRaw) ? baseRaw : 'USD',
        basePath: String(src.basePath ?? '')
          .trim()
          .slice(0, MAX_FIELD_LENGTH),
        invertedRates: Boolean(src.invertedRates)
      };
    }

    /**
     * @param {unknown} raw
     * @returns {{ ok: true, config: CustomApiConfig, origin: string } | { ok: false, error: string }}
     */
    function validateCustomConfig(raw) {
      const config = sanitizeCustomConfig(raw);
      const checkedUrl = parseSafeProviderUrl(config.url);
      if (!checkedUrl.ok) return { ok: false, error: checkedUrl.error };

      if (!RATE_CODE_RE.test(config.baseCurrency)) {
        return { ok: false, error: 'invalid_base_currency' };
      }
      if (config.authMode === 'header_custom') {
        if (!config.authParamOrHeader && !config.url.includes('{{API_KEY}}')) {
          return { ok: false, error: 'missing_auth_param' };
        }
        if (config.authParamOrHeader && !isValidHeaderName(config.authParamOrHeader)) {
          return { ok: false, error: 'invalid_auth_header' };
        }
      } else if (config.authMode === 'query') {
        if (!config.authParamOrHeader && !config.url.includes('{{API_KEY}}')) {
          return { ok: false, error: 'missing_auth_param' };
        }
        if (config.authParamOrHeader && CONTROL_CHAR_RE.test(config.authParamOrHeader)) {
          return { ok: false, error: 'invalid_auth_header' };
        }
      }
      if (config.format === 'array' && (!config.codeField || !config.arrayRateField)) {
        return { ok: false, error: 'missing_array_fields' };
      }
      return { ok: true, config, origin: checkedUrl.origin };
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
      const checkedTemplate = parseSafeProviderUrl(spec.url);
      if (!checkedTemplate.ok) {
        throw new Error(`Invalid provider URL: ${checkedTemplate.error}`);
      }
      const cleanSecret = typeof secret === 'string' ? secret.trim() : '';
      if (CONTROL_CHAR_RE.test(cleanSecret)) {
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
          if (CONTROL_CHAR_RE.test(paramName)) {
            throw new Error('Invalid query parameter name');
          }
          parsed.searchParams.set(paramName, cleanSecret);
        } else if (spec.authMode === 'header_bearer') {
          headers.Authorization = `Bearer ${cleanSecret}`;
        } else if (spec.authMode === 'header_custom' && paramName) {
          if (!isValidHeaderName(paramName)) {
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
        requiresOptionalPermission: !isBuiltinHost(finalUrl),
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
      isValidHeaderName,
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
