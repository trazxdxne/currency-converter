// @ts-check
/**
 * CurrencyExt.storage - Deep storage adapter owning settings defaults, schemaVersion 2
 * migrations, local-only appId secret storage, cached rates, domain boundary matching,
 * and filtered storage watchers across all MV3 contexts.
 */
((root, factory) => {
  const currencies =
    typeof module === 'object' && module.exports
      ? require('./currencies.js')
      : /** @type {any} */ (root.CurrencyExt?.currencies);
  const providers =
    typeof module === 'object' && module.exports
      ? require('./providers.js')
      : /** @type {any} */ (root.CurrencyExt?.providers);
  const api = factory(currencies, providers);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, unknown>} */ (root.CurrencyExt);
  ns.storage = api;
})(
  /** @type {typeof globalThis & { CurrencyExt?: Record<string, unknown> }} */ (
    typeof globalThis !== 'undefined' ? globalThis : this
  ),
  (/** @type {any} */ Currencies, /** @type {any} */ Providers) => {
    const SCHEMA_VERSION = 3;
    const TARGET_OPTIONS_TAB_KEY = 'targetOptionsTab';
    const APP_ID_LOCAL_KEY = 'appId';
    const PROVIDER_SECRETS_KEY = 'providerSecrets';
    const LAST_RATE_ERROR_KEY = 'lastRateError';
    const SECRET_DB_NAME = 'currency_converter_secrets';
    const SECRET_STORE_NAME = 'kv';
    const SECRET_RECORD_KEY = 'providerSecrets';
    const TRUSTED_EXTENSION_PROTOCOLS = new Set(['chrome-extension:', 'moz-extension:']);
    const MAX_DOMAIN_INPUT_LEN = 2048;
    const MAX_HOSTNAME_LEN = 253;
    const MAX_SITES = 500;
    const MAX_MANUAL_RATES = 200;
    const MAX_ENABLED_CURRENCIES = 250;
    const MAX_CUSTOM_CURRENCIES = 100;
    const MAX_CUSTOM_SYMBOL_LEN = 12;
    /** @param {string} value */
    function hasControlChars(value) {
      for (let i = 0; i < value.length; i++) {
        const c = value.charCodeAt(i);
        if (c < 0x20 || c === 0x7f) return true;
      }
      return false;
    }
    const SECRET_CONTROL_RE = /[\r\n\0]/;

    /**
     * @typedef {Object} CustomCurrency
     * @property {string} code
     * @property {string} symbol
     */

    /**
     * @typedef {'USD' | 'CAD' | 'AUD' | 'NZD' | 'SGD' | 'HKD' | 'none'} DollarCurrency
     * @typedef {'denylist' | 'allowlist'} SiteListMode
     *
     * @typedef {Object} ExtensionSettings
     * @property {number} schemaVersion
     * @property {boolean} enabled
     * @property {string} targetCurrency
     * @property {'append' | 'replace'} displayMode
     * @property {boolean} selectionChip
     * @property {'smart' | '0' | '2' | 'none'} rounding
     * @property {'round' | 'up' | 'down'} roundingDirection
     * @property {'auto' | '1' | '10' | '100' | '1000'} roundingStep
     * @property {number} conversionFeePercent
     * @property {string} thousandSeparator
     * @property {string} decimalSeparator
     * @property {number} smartThreshold
     * @property {'classic' | 'slang'} smartStyle
     * @property {number} minimumAmount
     * @property {number} throttleMs
     * @property {number} refreshInterval
     * @property {DollarCurrency} dollarCurrency
     * @property {boolean} assumeDollarIsUSD
     * @property {SiteListMode} siteListMode
     * @property {string[]} ignoredSites
     * @property {string[]} allowedSites
     * @property {Record<string, number>} manualRates
     * @property {'system' | 'light' | 'dark'} theme
     * @property {'ru' | 'en'} language
     * @property {string} rateProvider
     * @property {Record<string, any>} customApiConfig
     * @property {CustomCurrency[]} customCurrencies
     * @property {string[]} enabledCurrencies
     */

    /**
     * @typedef {Object} StorageAreaPort
     * @property {(keys?: string | string[] | null) => Promise<Record<string, any>>} get
     * @property {(items: Record<string, any>) => Promise<void>} set
     * @property {(keys: string | string[]) => Promise<void>} remove
     */

    /**
     * @typedef {Object} StoragePort
     * @property {StorageAreaPort} sync
     * @property {StorageAreaPort} local
     * @property {{ addListener: (fn: (changes: Record<string, any>, area: string) => void) => void, removeListener: (fn: (changes: Record<string, any>, area: string) => void) => void }} [onChanged]
     */

    /**
     * @typedef {Object} SecretStorePort
     * @property {() => Promise<Record<string, string>>} getAll
     * @property {(map: Record<string, string>) => Promise<void>} setAll
     */

    /** @type {Readonly<ExtensionSettings>} */
    const DEFAULT_SETTINGS = Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      enabled: true,
      targetCurrency: 'RUB',
      displayMode: 'append',
      selectionChip: true,
      rounding: '0',
      roundingDirection: 'round',
      roundingStep: 'auto',
      conversionFeePercent: 0,
      thousandSeparator: ' ',
      decimalSeparator: ',',
      smartThreshold: 100000,
      smartStyle: 'classic',
      minimumAmount: 0,
      throttleMs: 150,
      refreshInterval: 60,
      dollarCurrency: 'USD',
      assumeDollarIsUSD: true,
      siteListMode: 'denylist',
      ignoredSites: [],
      allowedSites: [],
      manualRates: {},
      theme: 'system',
      language: 'ru',
      rateProvider: 'auto',
      customApiConfig: { ...Providers.DEFAULT_CUSTOM_CONFIG },
      customCurrencies: [],
      enabledCurrencies: [...Currencies.DEFAULT_ENABLED_CURRENCIES]
    });

    const ALLOWED_SYNC_KEYS = new Set(Object.keys(DEFAULT_SETTINGS));
    const NON_CONTENT_SYNC_KEYS = new Set([
      'schemaVersion',
      'theme',
      'refreshInterval',
      'rateProvider',
      'customApiConfig'
    ]);

    /**
     * Resolves legacy `separator` setting into separated thousand and decimal separators.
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
     * Normalizes a raw URL or domain string to a bare lowercase hostname without leading `www.`.
     * Returns `null` for invalid or empty inputs.
     * @param {unknown} rawInput
     * @returns {string | null}
     */
    function normalizeDomain(rawInput) {
      if (typeof rawInput !== 'string' || rawInput.length > MAX_DOMAIN_INPUT_LEN) return null;
      const trimmed = rawInput.trim().toLowerCase();
      if (!trimmed || /\s/.test(trimmed)) return null;

      const withProto = /^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const parsed = new URL(withProto);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return null;
        }
        const host = parsed.hostname.replace(/\.+$/, '').replace(/^www\./, '');
        if (!host || host.length > MAX_HOSTNAME_LEN) return null;
        if (host === 'localhost') return 'localhost';
        if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host) || host.length < 3) {
          return null;
        }
        return host;
      } catch {
        return null;
      }
    }

    const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

    /**
     * Checks whether `hostname` matches or is a subdomain of any entry in `list`.
     * @param {unknown} hostname
     * @param {unknown} list
     * @returns {boolean}
     */
    function matchesDomainList(hostname, list) {
      const host = normalizeDomain(hostname);
      if (!host || !Array.isArray(list)) return false;

      for (const item of list) {
        const domain = normalizeDomain(item);
        if (!domain) continue;
        if (host === domain || host.endsWith(`.${domain}`)) {
          return true;
        }
      }
      return false;
    }

    /**
     * Checks whether `hostname` matches or is a subdomain of any entry in `ignoredSites`.
     * @param {unknown} hostname
     * @param {unknown} ignoredSites
     * @returns {boolean}
     */
    function isDomainIgnored(hostname, ignoredSites) {
      return matchesDomainList(hostname, ignoredSites);
    }

    /**
     * Immutably adds or removes a domain (and any matching parent/child rule) in a domain list.
     * @param {unknown} rawUrlOrHost
     * @param {readonly string[]} [rawList=[]]
     * @returns {{ domain: string | null, inList: boolean, list: string[] }}
     */
    function toggleDomainInList(rawUrlOrHost, rawList = []) {
      const domain = normalizeDomain(rawUrlOrHost);
      const cleanExisting = Array.isArray(rawList)
        ? Array.from(
            new Set(
              rawList
                .map((s) => normalizeDomain(s))
                .filter(/** @returns {d is string} */ (d) => Boolean(d))
            )
          )
        : [];

      if (!domain) {
        return { domain: null, inList: false, list: cleanExisting };
      }

      if (matchesDomainList(domain, cleanExisting)) {
        const filtered = cleanExisting.filter(
          (entry) =>
            domain !== entry && !domain.endsWith(`.${entry}`) && !entry.endsWith(`.${domain}`)
        );
        return { domain, inList: false, list: filtered };
      }

      return {
        domain,
        inList: true,
        list: [...cleanExisting, domain]
      };
    }

    /**
     * Immutably adds or removes a domain (and any matching parent/child rule) in `ignoredSites`.
     * @param {unknown} rawUrlOrHost
     * @param {readonly string[]} [ignoredSites=[]]
     * @returns {{ domain: string | null, isIgnored: boolean, ignoredSites: string[] }}
     */
    function toggleIgnoredDomain(rawUrlOrHost, ignoredSites = []) {
      const res = toggleDomainInList(rawUrlOrHost, ignoredSites);
      return { domain: res.domain, isIgnored: res.inList, ignoredSites: res.list };
    }

    /**
     * Returns whether automatic conversion is active for `hostname` under `settings`.
     * @param {unknown} hostname
     * @param {Partial<ExtensionSettings> | null | undefined} settings
     * @returns {boolean}
     */
    function isSiteActive(hostname, settings) {
      if (!settings?.enabled) return false;
      if (settings.siteListMode === 'allowlist') {
        return matchesDomainList(hostname, settings.allowedSites);
      }
      return !matchesDomainList(hostname, settings.ignoredSites);
    }

    /**
     * Toggles `rawUrlOrHost` in the active list for `settings.siteListMode`.
     * @param {unknown} rawUrlOrHost
     * @param {Partial<ExtensionSettings> | null | undefined} settings
     * @returns {{ domain: string | null, isActive: boolean, patch: Partial<ExtensionSettings> }}
     */
    function toggleSiteForMode(rawUrlOrHost, settings) {
      if (settings?.siteListMode === 'allowlist') {
        const res = toggleDomainInList(rawUrlOrHost, settings.allowedSites);
        return {
          domain: res.domain,
          isActive: res.inList,
          patch: { allowedSites: res.list }
        };
      }
      const res = toggleDomainInList(rawUrlOrHost, settings?.ignoredSites);
      return {
        domain: res.domain,
        isActive: !res.inList,
        patch: { ignoredSites: res.list }
      };
    }

    /**
     * Sanitizes a manual rates map keyed by `"FROM->TO"`.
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

    /** @param {unknown} rawList */
    function normalizeDomainArray(rawList) {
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

    /** @param {unknown} rawList */
    function normalizeCustomCurrencies(rawList) {
      if (!Array.isArray(rawList)) return [];
      /** @type {CustomCurrency[]} */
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

    /** @param {Record<string, any>} raw */
    function normalizeSettingsCollections(raw) {
      const enabledCurrencies = Array.isArray(raw.enabledCurrencies)
        ? Array.from(
            new Set(
              raw.enabledCurrencies
                .map((c) => Currencies.normalizeCurrencyCode(c))
                .filter(/** @returns {c is string} */ (c) => Boolean(c))
            )
          ).slice(0, MAX_ENABLED_CURRENCIES)
        : [...Currencies.DEFAULT_ENABLED_CURRENCIES];
      const ignoredSites = normalizeDomainArray(raw.ignoredSites);
      const allowedSites = normalizeDomainArray(raw.allowedSites);
      const manualRates = sanitizeManualRates(raw.manualRates);
      const customCurrencies = normalizeCustomCurrencies(raw.customCurrencies);
      return { enabledCurrencies, ignoredSites, allowedSites, manualRates, customCurrencies };
    }

    const ALLOWED_THOUSAND_SEPARATORS = new Set([' ', '.', ',', '']);
    const ALLOWED_ROUNDING_STEPS = new Set(['auto', '1', '10', '100', '1000']);

    /**
     * @param {Record<string, any>} raw
     * @returns {{
     *   rounding: ExtensionSettings['rounding'],
     *   roundingDirection: ExtensionSettings['roundingDirection'],
     *   roundingStep: ExtensionSettings['roundingStep'],
     *   thousandSeparator: string,
     *   decimalSeparator: string,
     *   smartThreshold: number,
     *   smartStyle: ExtensionSettings['smartStyle']
     * }}
     */
    function normalizeFormattingSettings(raw) {
      const legacy =
        raw.thousandSeparator === undefined && raw.separator !== undefined
          ? resolveLegacySeparator(raw.separator)
          : null;
      let thousandSeparator = DEFAULT_SETTINGS.thousandSeparator;
      if (legacy !== null) {
        thousandSeparator = legacy.thousandSeparator;
      } else if (typeof raw.thousandSeparator === 'string') {
        if (ALLOWED_THOUSAND_SEPARATORS.has(raw.thousandSeparator)) {
          thousandSeparator = raw.thousandSeparator;
        } else if (raw.thousandSeparator.startsWith('base-ui-')) {
          thousandSeparator = '';
        }
      }
      let decimalSeparator =
        legacy !== null ? legacy.decimalSeparator : raw.decimalSeparator === '.' ? '.' : ',';
      if (thousandSeparator !== '' && thousandSeparator === decimalSeparator) {
        decimalSeparator = thousandSeparator === '.' ? ',' : '.';
      }
      const stepStr =
        raw.roundingStep !== undefined && raw.roundingStep !== null ? String(raw.roundingStep) : '';
      return {
        rounding: ['smart', '0', '2', 'none'].includes(raw.rounding)
          ? raw.rounding
          : DEFAULT_SETTINGS.rounding,
        roundingDirection: ['round', 'up', 'down'].includes(raw.roundingDirection)
          ? raw.roundingDirection
          : DEFAULT_SETTINGS.roundingDirection,
        roundingStep: /** @type {ExtensionSettings['roundingStep']} */ (
          ALLOWED_ROUNDING_STEPS.has(stepStr) ? stepStr : DEFAULT_SETTINGS.roundingStep
        ),
        thousandSeparator,
        decimalSeparator,
        smartThreshold:
          Number(raw.smartThreshold) > 0
            ? Number(raw.smartThreshold)
            : DEFAULT_SETTINGS.smartThreshold,
        smartStyle: raw.smartStyle === 'slang' ? 'slang' : 'classic'
      };
    }

    const DOLLAR_CURRENCIES = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'none']);

    /**
     * Sanitizes raw sync storage data into a complete, immutable-safe `ExtensionSettings` object.
     * @param {Record<string, any>} raw
     * @returns {ExtensionSettings}
     */
    function normalizeSettingsRecord(raw = {}) {
      const collections = normalizeSettingsCollections(raw);
      const formatting = normalizeFormattingSettings(raw);
      const minRaw = Number(raw.minimumAmount);
      const feeRaw = Number(raw.conversionFeePercent);
      const throttleRaw = Number(raw.throttleMs);
      const refreshRaw = Number.parseInt(String(raw.refreshInterval ?? ''), 10);
      /** @type {DollarCurrency} */
      const dollarCurrency = DOLLAR_CURRENCIES.has(raw.dollarCurrency)
        ? raw.dollarCurrency
        : raw.assumeDollarIsUSD === false
          ? 'none'
          : 'USD';

      return {
        schemaVersion: SCHEMA_VERSION,
        enabled: raw.enabled !== false,
        targetCurrency:
          Currencies.normalizeCurrencyCode(raw.targetCurrency) || DEFAULT_SETTINGS.targetCurrency,
        displayMode: raw.displayMode === 'replace' ? 'replace' : 'append',
        selectionChip: raw.selectionChip !== false,
        ...formatting,
        conversionFeePercent:
          Number.isFinite(feeRaw) && feeRaw >= 0 ? Math.min(50, Math.round(feeRaw * 100) / 100) : 0,
        minimumAmount: Number.isFinite(minRaw) && minRaw >= 0 ? minRaw : 0,
        throttleMs:
          Number.isFinite(throttleRaw) && throttleRaw >= 0
            ? Math.min(5000, Math.round(throttleRaw))
            : DEFAULT_SETTINGS.throttleMs,
        refreshInterval:
          Number.isFinite(refreshRaw) && refreshRaw >= 5
            ? refreshRaw
            : DEFAULT_SETTINGS.refreshInterval,
        dollarCurrency,
        assumeDollarIsUSD: dollarCurrency !== 'none',
        siteListMode: raw.siteListMode === 'allowlist' ? 'allowlist' : 'denylist',
        theme: ['system', 'light', 'dark'].includes(raw.theme) ? raw.theme : 'system',
        language: raw.language === 'en' ? 'en' : 'ru',
        rateProvider: Providers.isValidProviderId(raw.rateProvider) ? raw.rateProvider : 'auto',
        customApiConfig: Providers.sanitizeCustomConfig(raw.customApiConfig),
        ...collections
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

    /** @param {unknown} err */
    function isContextInvalidatedError(err) {
      const msg = err instanceof Error ? err.message : String(err);
      return msg.includes('Extension context invalidated') || msg.includes('context unloaded');
    }

    /** @param {string} op @param {unknown} err */
    function warnStorageError(op, err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[CurrencyStorage] ${op} failed:`, msg);
    }

    /**
     * Resolves default extension storage port across Firefox (`browser`) and Chromium (`chrome`).
     * @returns {StoragePort | null}
     */
    function getDefaultChromePort() {
      const api = /** @type {any} */ (globalThis).browser ?? /** @type {any} */ (globalThis).chrome;
      if (api?.storage?.sync && api.storage.local) {
        return api.storage;
      }
      return null;
    }

    /**
     * Returns true only inside extension-origin contexts (background, popup, options),
     * excluding webpage content scripts.
     * @returns {boolean}
     */
    function isTrustedExtensionContext() {
      const proto = /** @type {any} */ (globalThis).location?.protocol;
      return typeof proto === 'string' && TRUSTED_EXTENSION_PROTOCOLS.has(proto);
    }

    /**
     * Sanitizes a provider-secrets map while blocking prototype keys and control characters.
     * @param {unknown} raw
     * @returns {Record<string, string>}
     */
    function sanitizeSecretsMap(raw) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      /** @type {Record<string, string>} */
      const clean = {};
      for (const [k, v] of Object.entries(raw)) {
        const id = k.trim();
        if (!id || FORBIDDEN_KEYS.has(id) || SECRET_CONTROL_RE.test(id)) continue;
        if (typeof v === 'string') {
          const trimmed = v.trim();
          if (trimmed && !SECRET_CONTROL_RE.test(trimmed)) clean[id] = trimmed;
        }
      }
      return clean;
    }

    /**
     * In-memory isolated secret vault for unit/UI tests without IndexedDB.
     * @returns {SecretStorePort}
     */
    function createMemorySecretStore() {
      /** @type {Record<string, string>} */
      let data = {};
      return {
        async getAll() {
          return { ...data };
        },
        async setAll(map) {
          data = sanitizeSecretsMap(map);
        }
      };
    }

    /**
     * Extension-origin IndexedDB secret store isolated from untrusted webpage content scripts.
     * @param {IDBFactory} idb
     * @returns {SecretStorePort}
     */
    function createIndexedDbSecretStore(idb) {
      /** @returns {Promise<IDBDatabase>} */
      function openDb() {
        return new Promise((resolve, reject) => {
          const req = idb.open(SECRET_DB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(SECRET_STORE_NAME)) {
              db.createObjectStore(SECRET_STORE_NAME);
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
        });
      }

      return {
        async getAll() {
          const db = await openDb();
          try {
            return await new Promise((resolve, reject) => {
              const tx = db.transaction(SECRET_STORE_NAME, 'readonly');
              const req = tx.objectStore(SECRET_STORE_NAME).get(SECRET_RECORD_KEY);
              req.onsuccess = () => resolve(sanitizeSecretsMap(req.result));
              req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
              tx.onabort = () => reject(tx.error || new Error('IndexedDB read aborted'));
            });
          } finally {
            db.close();
          }
        },
        async setAll(map) {
          const clean = sanitizeSecretsMap(map);
          const db = await openDb();
          try {
            await new Promise((resolve, reject) => {
              const tx = db.transaction(SECRET_STORE_NAME, 'readwrite');
              tx.objectStore(SECRET_STORE_NAME).put(clean, SECRET_RECORD_KEY);
              tx.oncomplete = () => resolve(undefined);
              tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
              tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
            });
          } finally {
            db.close();
          }
        }
      };
    }

    /** @type {SecretStorePort} */
    const LOCKED_SECRET_STORE = Object.freeze({
      async getAll() {
        return {};
      },
      async setAll() {}
    });

    /**
     * Creates a deep storage service over an injected `StoragePort` (or `chrome.storage`).
     * API keys are kept strictly in an extension-origin secret vault rather than `storage.local`.
     * @param {StoragePort | null} [injectedPort]
     * @param {SecretStorePort | null} [injectedSecretStore]
     */
    function createStorage(injectedPort, injectedSecretStore) {
      const hasInjected = Boolean(injectedPort || injectedSecretStore);
      const fallbackMemoryVault = createMemorySecretStore();
      const resolvePort = () => injectedPort || getDefaultChromePort();
      const canAccessSecrets = () => hasInjected || isTrustedExtensionContext();

      /** @returns {SecretStorePort} */
      function resolveSecretStore() {
        if (injectedSecretStore) return injectedSecretStore;
        if (injectedPort) return fallbackMemoryVault;
        if (!isTrustedExtensionContext()) return LOCKED_SECRET_STORE;
        const idb = /** @type {any} */ (globalThis).indexedDB;
        return idb && typeof idb.open === 'function'
          ? createIndexedDbSecretStore(idb)
          : fallbackMemoryVault;
      }

      /**
       * Migrates any legacy `providerSecrets` / `appId` out of `storage.local` into the
       * isolated secret vault and removes the legacy keys from `storage.local`.
       * @param {StoragePort} port
       * @param {SecretStorePort} vault
       * @returns {Promise<Record<string, string>>}
       */
      async function readAndMigrateLocalSecrets(port, vault) {
        const [vaultRaw, localData] = await Promise.all([
          vault.getAll(),
          port.local.get([PROVIDER_SECRETS_KEY, APP_ID_LOCAL_KEY])
        ]);
        const vaultMap = sanitizeSecretsMap(vaultRaw);
        const legacyMap = sanitizeSecretsMap(localData[PROVIDER_SECRETS_KEY]);
        if (!legacyMap.openexchangerates && typeof localData.appId === 'string') {
          const trimmed = localData.appId.trim();
          if (trimmed && !SECRET_CONTROL_RE.test(trimmed)) {
            legacyMap.openexchangerates = trimmed;
          }
        }

        const hasLegacyLocalKeys =
          Object.hasOwn(localData, PROVIDER_SECRETS_KEY) ||
          Object.hasOwn(localData, APP_ID_LOCAL_KEY);
        const merged = { ...legacyMap, ...vaultMap };

        if (hasLegacyLocalKeys) {
          if (Object.keys(merged).length > 0) {
            await vault.setAll(merged);
          }
          await port.local.remove([PROVIDER_SECRETS_KEY, APP_ID_LOCAL_KEY]);
        }
        return merged;
      }

      async function getSettings() {
        const port = resolvePort();
        if (!port) {
          return normalizeSettingsRecord({});
        }
        try {
          const raw = await port.sync.get(null);
          return normalizeSettingsRecord(raw);
        } catch (err) {
          if (isContextInvalidatedError(err)) throw err;
          warnStorageError('getSettings', err);
          return normalizeSettingsRecord({});
        }
      }

      /**
       * Saves an allowed subset of sync settings without leaking local secrets like `appId`.
       * @param {Partial<ExtensionSettings>} partial
       */
      async function saveSettings(partial) {
        const port = resolvePort();
        if (!port || !partial || typeof partial !== 'object') return;

        /** @type {Record<string, unknown>} */
        const cleanPatch = {};
        for (const [key, value] of Object.entries(partial)) {
          if (ALLOWED_SYNC_KEYS.has(key)) {
            cleanPatch[key] = value;
          }
        }
        if (Object.keys(cleanPatch).length > 0) {
          await port.sync.set(cleanPatch);
        }
      }

      /**
       * Runs idempotent v2.4 -> v2.5 -> v3.0 (`schemaVersion: 3`) storage migration,
       * moving all API keys into the isolated secret vault and purging them from sync/local storage.
       */
      async function runMigrations() {
        const port = resolvePort();
        if (!port) return;

        const vault = resolveSecretStore();
        const [syncRaw, localRaw, existingVaultRaw] = await Promise.all([
          port.sync.get(null),
          port.local.get([APP_ID_LOCAL_KEY, PROVIDER_SECRETS_KEY]),
          canAccessSecrets() ? vault.getAll().catch(() => ({})) : Promise.resolve({})
        ]);

        const prevVersion = Number(syncRaw.schemaVersion) || 1;
        const legacySyncAppId =
          typeof syncRaw.appId === 'string' && !SECRET_CONTROL_RE.test(syncRaw.appId)
            ? syncRaw.appId.trim()
            : '';
        const existingLocalAppId =
          typeof localRaw.appId === 'string' && !SECRET_CONTROL_RE.test(localRaw.appId)
            ? localRaw.appId.trim()
            : '';
        const existingLocalSecrets = sanitizeSecretsMap(localRaw[PROVIDER_SECRETS_KEY]);
        const existingVaultSecrets = sanitizeSecretsMap(existingVaultRaw);

        const oxrSecret =
          existingVaultSecrets.openexchangerates ||
          existingLocalSecrets.openexchangerates ||
          existingLocalAppId ||
          legacySyncAppId ||
          '';
        const mergedSecrets = { ...existingLocalSecrets, ...existingVaultSecrets };
        if (oxrSecret) {
          mergedSecrets.openexchangerates = oxrSecret;
        }

        if (canAccessSecrets() && Object.keys(mergedSecrets).length > 0) {
          await vault.setAll(mergedSecrets);
        }

        const obsoleteLocalKeys = [APP_ID_LOCAL_KEY, PROVIDER_SECRETS_KEY].filter((k) =>
          Object.hasOwn(localRaw, k)
        );
        if (obsoleteLocalKeys.length > 0) {
          await port.local.remove(obsoleteLocalKeys);
        }

        const draft = { ...syncRaw };
        if (prevVersion < 2) {
          if (draft.minimumAmount === 1 || draft.minimumAmount === undefined) {
            draft.minimumAmount = DEFAULT_SETTINGS.minimumAmount;
          }
          if (draft.throttleMs === 500 || draft.throttleMs === undefined) {
            draft.throttleMs = DEFAULT_SETTINGS.throttleMs;
          }
        }
        if (prevVersion < SCHEMA_VERSION && !draft.rateProvider && oxrSecret) {
          draft.rateProvider = 'openexchangerates';
        }

        const normalized = normalizeSettingsRecord(draft);
        await port.sync.set(normalized);

        const obsoleteKeys = ['appId', 'separator'].filter((k) => Object.hasOwn(syncRaw, k));
        if (obsoleteKeys.length > 0) {
          await port.sync.remove(obsoleteKeys);
        }
      }

      async function getProviderSecrets() {
        if (!canAccessSecrets()) return {};
        const port = resolvePort();
        const vault = resolveSecretStore();
        try {
          if (!port) {
            return hasInjected ? sanitizeSecretsMap(await vault.getAll()) : {};
          }
          return await readAndMigrateLocalSecrets(port, vault);
        } catch (err) {
          warnStorageError('getProviderSecrets', err);
          return {};
        }
      }

      /**
       * @param {string} providerId
       * @param {string} rawSecret
       */
      async function saveProviderSecret(providerId, rawSecret) {
        if (!canAccessSecrets()) return;
        const port = resolvePort();
        if (!port && !injectedSecretStore) return;
        if (typeof providerId !== 'string') return;
        const id = providerId.trim();
        if (!id || FORBIDDEN_KEYS.has(id) || SECRET_CONTROL_RE.test(id)) return;
        const clean =
          typeof rawSecret === 'string' && !SECRET_CONTROL_RE.test(rawSecret)
            ? rawSecret.trim()
            : '';
        const current = await getProviderSecrets();
        /** @type {Record<string, string>} */
        const next = { ...current };
        if (clean) next[id] = clean;
        else delete next[id];
        await resolveSecretStore().setAll(next);
      }

      /** @param {string} providerId */
      async function getProviderSecret(providerId) {
        const secrets = await getProviderSecrets();
        return Object.hasOwn(secrets, providerId) ? secrets[providerId] : '';
      }

      async function getAppId() {
        if (!canAccessSecrets()) return '';
        const port = resolvePort();
        if (!port && !injectedSecretStore) return '';
        try {
          const secrets = await getProviderSecrets();
          if (secrets.openexchangerates) return secrets.openexchangerates;
          if (!port) return '';
          const syncFallback = await port.sync.get(['appId']);
          return typeof syncFallback.appId === 'string' ? syncFallback.appId.trim() : '';
        } catch (err) {
          warnStorageError('getAppId', err);
          return '';
        }
      }

      /**
       * @param {string} rawAppId
       */
      async function saveAppId(rawAppId) {
        await saveProviderSecret('openexchangerates', rawAppId);
      }

      async function getRates() {
        const port = resolvePort();
        if (!port) {
          return {
            rates: { ...Currencies.FALLBACK_RATES },
            lastUpdated: 0,
            source: 'default',
            lastError: null
          };
        }
        try {
          const localData = await port.local.get([
            'rates',
            'lastUpdated',
            'rateSource',
            LAST_RATE_ERROR_KEY
          ]);
          const validRates = sanitizeStoredRates(localData.rates);
          return {
            rates: validRates
              ? { ...Currencies.FALLBACK_RATES, ...validRates }
              : { ...Currencies.FALLBACK_RATES },
            lastUpdated: validRates ? Number(localData.lastUpdated) || 0 : 0,
            source: validRates ? String(localData.rateSource || 'api') : 'default',
            lastError: localData[LAST_RATE_ERROR_KEY] || null
          };
        } catch (err) {
          if (isContextInvalidatedError(err)) throw err;
          warnStorageError('getRates', err);
          return {
            rates: { ...Currencies.FALLBACK_RATES },
            lastUpdated: 0,
            source: 'default',
            lastError: null
          };
        }
      }

      /**
       * @param {Record<string, number>} rates
       * @param {string} [source='api']
       */
      async function saveRates(rates, source = 'api') {
        const port = resolvePort();
        if (!port) return;
        await port.local.set({
          rates,
          lastUpdated: Date.now(),
          rateSource: source,
          [LAST_RATE_ERROR_KEY]: null
        });
      }

      /**
       * @param {{ code: string, provider?: string, status?: number } | null} errorInfo
       */
      async function saveRateError(errorInfo) {
        const port = resolvePort();
        if (!port) return;
        await port.local.set({
          [LAST_RATE_ERROR_KEY]: errorInfo ? { ...errorInfo, at: Date.now() } : null
        });
      }

      /**
       * @param {string} tabName
       */
      async function setTargetOptionsTab(tabName) {
        const port = resolvePort();
        if (!port || !tabName) return;
        await port.local.set({ [TARGET_OPTIONS_TAB_KEY]: String(tabName) });
      }

      async function consumeTargetOptionsTab() {
        const port = resolvePort();
        if (!port) return null;
        try {
          const stored = await port.local.get([TARGET_OPTIONS_TAB_KEY]);
          const tab =
            typeof stored[TARGET_OPTIONS_TAB_KEY] === 'string'
              ? stored[TARGET_OPTIONS_TAB_KEY]
              : null;
          if (tab) {
            await port.local.remove([TARGET_OPTIONS_TAB_KEY]);
          }
          return tab;
        } catch (err) {
          warnStorageError('consumeTargetOptionsTab', err);
          return null;
        }
      }

      /**
       * Subscribes only to storage changes that affect webpage/UI currency conversion,
       * ignoring transient navigation keys (`targetOptionsTab`) and local `appId` edits.
       * @param {(event: { area: string, keys: string[] }) => void} listener
       * @returns {() => void}
       */
      function onContentRelevantChange(listener) {
        const port = resolvePort();
        if (!port?.onChanged) {
          return () => {};
        }

        /**
         * @param {Record<string, unknown>} changes
         * @param {string} area
         */
        const handler = (changes, area) => {
          if (!changes) return;
          const keys = Object.keys(changes);
          if (area === 'sync') {
            const relevant = keys.filter(
              (k) => ALLOWED_SYNC_KEYS.has(k) && !NON_CONTENT_SYNC_KEYS.has(k)
            );
            if (relevant.length > 0) {
              listener({ area, keys: relevant });
            }
          } else if (area === 'local') {
            if (keys.includes('rates')) {
              listener({ area, keys: ['rates'] });
            }
          }
        };

        port.onChanged.addListener(handler);
        return () => {
          if (port.onChanged) {
            port.onChanged.removeListener(handler);
          }
        };
      }

      return Object.freeze({
        SCHEMA_VERSION,
        DEFAULT_SETTINGS,
        DEFAULT_ENABLED_CURRENCIES: Currencies.DEFAULT_ENABLED_CURRENCIES,
        FALLBACK_RATES: Currencies.FALLBACK_RATES,
        normalizeDomain,
        isDomainIgnored,
        toggleIgnoredDomain,
        isSiteActive,
        toggleSiteForMode,
        normalizeSettingsRecord,
        getSettings,
        saveSettings,
        runMigrations,
        getAppId,
        saveAppId,
        getProviderSecrets,
        getProviderSecret,
        saveProviderSecret,
        getRates,
        saveRates,
        saveRateError,
        setTargetOptionsTab,
        consumeTargetOptionsTab,
        onContentRelevantChange
      });
    }

    const defaultInstance = createStorage();

    return Object.freeze({
      createStorage,
      createIndexedDbSecretStore,
      ...defaultInstance
    });
  }
);
