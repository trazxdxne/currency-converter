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
  const api = factory(currencies);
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
  (/** @type {any} */ Currencies) => {
    const SCHEMA_VERSION = 2;
    const TARGET_OPTIONS_TAB_KEY = 'targetOptionsTab';
    const APP_ID_LOCAL_KEY = 'appId';

    /**
     * @typedef {Object} CustomCurrency
     * @property {string} code
     * @property {string} symbol
     */

    /**
     * @typedef {Object} ExtensionSettings
     * @property {number} schemaVersion
     * @property {boolean} enabled
     * @property {string} targetCurrency
     * @property {'append' | 'replace'} displayMode
     * @property {'smart' | '0' | '2' | 'none'} rounding
     * @property {'round' | 'up' | 'down'} roundingDirection
     * @property {string} thousandSeparator
     * @property {string} decimalSeparator
     * @property {number} smartThreshold
     * @property {'classic' | 'slang'} smartStyle
     * @property {number} minimumAmount
     * @property {number} throttleMs
     * @property {number} refreshInterval
     * @property {boolean} assumeDollarIsUSD
     * @property {string[]} ignoredSites
     * @property {'system' | 'light' | 'dark'} theme
     * @property {'ru' | 'en'} language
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

    /** @type {Readonly<ExtensionSettings>} */
    const DEFAULT_SETTINGS = Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      enabled: true,
      targetCurrency: 'RUB',
      displayMode: 'append',
      rounding: '0',
      roundingDirection: 'round',
      thousandSeparator: ' ',
      decimalSeparator: ',',
      smartThreshold: 100000,
      smartStyle: 'classic',
      minimumAmount: 0,
      throttleMs: 150,
      refreshInterval: 60,
      assumeDollarIsUSD: true,
      ignoredSites: [],
      theme: 'system',
      language: 'ru',
      customCurrencies: [],
      enabledCurrencies: [...Currencies.DEFAULT_ENABLED_CURRENCIES]
    });

    const ALLOWED_SYNC_KEYS = new Set(Object.keys(DEFAULT_SETTINGS));
    const NON_CONTENT_SYNC_KEYS = new Set(['schemaVersion', 'theme', 'refreshInterval']);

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
      if (typeof rawInput !== 'string') return null;
      const trimmed = rawInput.trim().toLowerCase();
      if (!trimmed || /\s/.test(trimmed)) return null;

      const withProto = /^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const parsed = new URL(withProto);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return null;
        }
        const host = parsed.hostname.replace(/\.+$/, '').replace(/^www\./, '');
        if (!host) return null;
        if (host === 'localhost') return 'localhost';
        if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host) || host.length < 3) {
          return null;
        }
        return host;
      } catch {
        return null;
      }
    }

    /**
     * Checks whether `hostname` matches or is a subdomain of any entry in `ignoredSites`.
     * @param {unknown} hostname
     * @param {unknown} ignoredSites
     * @returns {boolean}
     */
    function isDomainIgnored(hostname, ignoredSites) {
      const host = normalizeDomain(hostname);
      if (!host || !Array.isArray(ignoredSites)) return false;

      for (const item of ignoredSites) {
        const domain = normalizeDomain(item);
        if (!domain) continue;
        if (host === domain || host.endsWith(`.${domain}`)) {
          return true;
        }
      }
      return false;
    }

    /**
     * Immutably adds or removes a domain (and any matching parent/child rule) in `ignoredSites`.
     * @param {unknown} rawUrlOrHost
     * @param {readonly string[]} [ignoredSites=[]]
     * @returns {{ domain: string | null, isIgnored: boolean, ignoredSites: string[] }}
     */
    function toggleIgnoredDomain(rawUrlOrHost, ignoredSites = []) {
      const domain = normalizeDomain(rawUrlOrHost);
      const cleanExisting = Array.isArray(ignoredSites)
        ? Array.from(
            new Set(
              ignoredSites
                .map((s) => normalizeDomain(s))
                .filter(/** @returns {d is string} */ (d) => Boolean(d))
            )
          )
        : [];

      if (!domain) {
        return { domain: null, isIgnored: false, ignoredSites: cleanExisting };
      }

      const currentlyIgnored = isDomainIgnored(domain, cleanExisting);
      if (currentlyIgnored) {
        const filtered = cleanExisting.filter(
          (entry) =>
            domain !== entry && !domain.endsWith(`.${entry}`) && !entry.endsWith(`.${domain}`)
        );
        return { domain, isIgnored: false, ignoredSites: filtered };
      }

      return {
        domain,
        isIgnored: true,
        ignoredSites: [...cleanExisting, domain]
      };
    }

    /** @param {Record<string, any>} raw */
    function normalizeSettingsCollections(raw) {
      const enabledCurrencies = Array.isArray(raw.enabledCurrencies)
        ? raw.enabledCurrencies
            .map((c) => Currencies.normalizeCurrencyCode(c))
            .filter(/** @returns {c is string} */ (c) => Boolean(c))
        : [...Currencies.DEFAULT_ENABLED_CURRENCIES];
      const ignoredSites = Array.isArray(raw.ignoredSites)
        ? Array.from(
            new Set(
              raw.ignoredSites
                .map((s) => normalizeDomain(s))
                .filter(/** @returns {d is string} */ (d) => Boolean(d))
            )
          )
        : [];
      const customCurrencies = Array.isArray(raw.customCurrencies)
        ? raw.customCurrencies
            .map((item) => {
              const code = item && Currencies.normalizeCurrencyCode(item.code);
              const symbol = item && typeof item.symbol === 'string' ? item.symbol.trim() : '';
              return code && symbol ? { code, symbol } : null;
            })
            .filter(/** @returns {x is CustomCurrency} */ (x) => Boolean(x))
        : [];
      return { enabledCurrencies, ignoredSites, customCurrencies };
    }

    /**
     * @param {Record<string, any>} raw
     * @returns {{
     *   rounding: ExtensionSettings['rounding'],
     *   roundingDirection: ExtensionSettings['roundingDirection'],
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
      return {
        rounding: ['smart', '0', '2', 'none'].includes(raw.rounding)
          ? raw.rounding
          : DEFAULT_SETTINGS.rounding,
        roundingDirection: ['round', 'up', 'down'].includes(raw.roundingDirection)
          ? raw.roundingDirection
          : DEFAULT_SETTINGS.roundingDirection,
        thousandSeparator:
          legacy !== null
            ? legacy.thousandSeparator
            : typeof raw.thousandSeparator === 'string'
              ? raw.thousandSeparator
              : DEFAULT_SETTINGS.thousandSeparator,
        decimalSeparator:
          legacy !== null ? legacy.decimalSeparator : raw.decimalSeparator === '.' ? '.' : ',',
        smartThreshold:
          Number(raw.smartThreshold) > 0
            ? Number(raw.smartThreshold)
            : DEFAULT_SETTINGS.smartThreshold,
        smartStyle: raw.smartStyle === 'slang' ? 'slang' : 'classic'
      };
    }

    /**
     * Sanitizes raw sync storage data into a complete, immutable-safe `ExtensionSettings` object.
     * @param {Record<string, any>} raw
     * @returns {ExtensionSettings}
     */
    function normalizeSettingsRecord(raw = {}) {
      const collections = normalizeSettingsCollections(raw);
      const formatting = normalizeFormattingSettings(raw);
      const minRaw = Number(raw.minimumAmount);
      const throttleRaw = Number(raw.throttleMs);
      const refreshRaw = Number.parseInt(String(raw.refreshInterval ?? ''), 10);

      return {
        schemaVersion: SCHEMA_VERSION,
        enabled: raw.enabled !== false,
        targetCurrency:
          Currencies.normalizeCurrencyCode(raw.targetCurrency) || DEFAULT_SETTINGS.targetCurrency,
        displayMode: raw.displayMode === 'replace' ? 'replace' : 'append',
        ...formatting,
        minimumAmount: Number.isFinite(minRaw) && minRaw >= 0 ? minRaw : 0,
        throttleMs:
          Number.isFinite(throttleRaw) && throttleRaw >= 0
            ? Math.min(5000, Math.round(throttleRaw))
            : DEFAULT_SETTINGS.throttleMs,
        refreshInterval:
          Number.isFinite(refreshRaw) && refreshRaw >= 5
            ? refreshRaw
            : DEFAULT_SETTINGS.refreshInterval,
        assumeDollarIsUSD: raw.assumeDollarIsUSD !== false,
        theme: ['system', 'light', 'dark'].includes(raw.theme) ? raw.theme : 'system',
        language: raw.language === 'en' ? 'en' : 'ru',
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
      return msg.includes('Extension context invalidated');
    }

    /** @param {string} op @param {unknown} err */
    function warnStorageError(op, err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[CurrencyStorage] ${op} failed:`, msg);
    }

    /**
     * Resolves default Chrome MV3 storage port if running in an active extension context.
     * @returns {StoragePort | null}
     */
    function getDefaultChromePort() {
      if (
        typeof chrome !== 'undefined' &&
        chrome.storage &&
        chrome.storage.sync &&
        chrome.storage.local
      ) {
        return chrome.storage;
      }
      return null;
    }

    /**
     * Creates a deep storage service over an injected `StoragePort` (or `chrome.storage`).
     * @param {StoragePort | null} [injectedPort]
     */
    function createStorage(injectedPort) {
      const resolvePort = () => injectedPort || getDefaultChromePort();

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
       * Runs idempotent v2.4 -> v2.5 (`schemaVersion: 2`) storage migration.
       */
      async function runMigrations() {
        const port = resolvePort();
        if (!port) return;

        const [syncRaw, localRaw] = await Promise.all([
          port.sync.get(null),
          port.local.get([APP_ID_LOCAL_KEY])
        ]);

        const prevVersion = Number(syncRaw.schemaVersion) || 1;
        const legacySyncAppId = typeof syncRaw.appId === 'string' ? syncRaw.appId.trim() : '';
        const existingLocalAppId = typeof localRaw.appId === 'string' ? localRaw.appId.trim() : '';

        if (legacySyncAppId && !existingLocalAppId) {
          await port.local.set({ [APP_ID_LOCAL_KEY]: legacySyncAppId });
        }

        const draft = { ...syncRaw };
        if (prevVersion < SCHEMA_VERSION) {
          if (draft.minimumAmount === 1 || draft.minimumAmount === undefined) {
            draft.minimumAmount = DEFAULT_SETTINGS.minimumAmount;
          }
          if (draft.throttleMs === 500 || draft.throttleMs === undefined) {
            draft.throttleMs = DEFAULT_SETTINGS.throttleMs;
          }
        }

        const normalized = normalizeSettingsRecord(draft);
        await port.sync.set(normalized);

        const obsoleteKeys = ['appId', 'separator'].filter((k) => Object.hasOwn(syncRaw, k));
        if (obsoleteKeys.length > 0) {
          await port.sync.remove(obsoleteKeys);
        }
      }

      async function getAppId() {
        const port = resolvePort();
        if (!port) return '';
        try {
          const localData = await port.local.get([APP_ID_LOCAL_KEY]);
          if (typeof localData.appId === 'string') {
            return localData.appId.trim();
          }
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
        const port = resolvePort();
        if (!port) return;
        const clean = typeof rawAppId === 'string' ? rawAppId.trim() : '';
        await port.local.set({ [APP_ID_LOCAL_KEY]: clean });
      }

      async function getRates() {
        const port = resolvePort();
        if (!port) {
          return {
            rates: { ...Currencies.FALLBACK_RATES },
            lastUpdated: 0,
            source: 'default'
          };
        }
        try {
          const localData = await port.local.get(['rates', 'lastUpdated', 'rateSource']);
          const validRates = sanitizeStoredRates(localData.rates);
          return {
            rates: validRates
              ? { ...Currencies.FALLBACK_RATES, ...validRates }
              : { ...Currencies.FALLBACK_RATES },
            lastUpdated: validRates ? Number(localData.lastUpdated) || 0 : 0,
            source: validRates ? String(localData.rateSource || 'api') : 'default'
          };
        } catch (err) {
          if (isContextInvalidatedError(err)) throw err;
          warnStorageError('getRates', err);
          return {
            rates: { ...Currencies.FALLBACK_RATES },
            lastUpdated: 0,
            source: 'default'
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
          rateSource: source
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
        if (!port || !port.onChanged) {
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
        normalizeSettingsRecord,
        getSettings,
        saveSettings,
        runMigrations,
        getAppId,
        saveAppId,
        getRates,
        saveRates,
        setTargetOptionsTab,
        consumeTargetOptionsTab,
        onContentRelevantChange
      });
    }

    const defaultInstance = createStorage();

    return Object.freeze({
      createStorage,
      ...defaultInstance
    });
  }
);
