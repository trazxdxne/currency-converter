// @ts-check
/**
 * CurrencyExt.storage - Deep storage adapter owning settings defaults, schemaVersion 3
 * migrations, isolated IndexedDB secret vault access, cached rates, and filtered watchers
 * across all MV3 contexts.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const currencies =
    typeof module === 'object' && module.exports ? require('./currencies.js') : ns.currencies;
  const settingsSchema =
    typeof module === 'object' && module.exports
      ? require('./settings_schema.js')
      : ns.settingsSchema;
  const domainRules =
    typeof module === 'object' && module.exports ? require('./domain_rules.js') : ns.domainRules;
  const secretVault =
    typeof module === 'object' && module.exports ? require('./secret_vault.js') : ns.secretVault;
  const providers =
    typeof module === 'object' && module.exports ? require('./providers.js') : ns.providers;
  const api = factory(currencies, settingsSchema, domainRules, secretVault, providers);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.storage = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (
    /** @type {any} */ Currencies,
    /** @type {any} */ SettingsSchema,
    /** @type {any} */ DomainRules,
    /** @type {any} */ SecretVault,
    /** @type {any} */ Providers
  ) => {
    const SCHEMA_VERSION = 3;
    const TARGET_OPTIONS_TAB_KEY = 'targetOptionsTab';
    const APP_ID_LOCAL_KEY = 'appId';
    const PROVIDER_SECRETS_KEY = 'providerSecrets';
    const LAST_RATE_ERROR_KEY = 'lastRateError';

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
     * Sanitizes raw sync storage data into a complete, immutable-safe ExtensionSettings object.
     * @param {Record<string, any>} raw
     * @returns {ExtensionSettings}
     */
    function normalizeSettingsRecord(raw = {}) {
      const collections = SettingsSchema.normalizeSettingsCollections(
        raw,
        DomainRules.normalizeDomain
      );
      const formatting = SettingsSchema.normalizeFormattingSettings(raw, DEFAULT_SETTINGS);
      const minRaw = Number(raw.minimumAmount);
      const feeRaw = Number(raw.conversionFeePercent);
      const throttleRaw = Number(raw.throttleMs);
      const refreshRaw = Number.parseInt(String(raw.refreshInterval ?? ''), 10);
      /** @type {DollarCurrency} */
      const dollarCurrency = SettingsSchema.DOLLAR_CURRENCIES.has(raw.dollarCurrency)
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
     * Resolves default extension storage port across Firefox browser and Chromium chrome.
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
     * Creates a deep storage service over an injected StoragePort or chrome.storage.
     * API keys are kept strictly in an extension-origin secret vault rather than storage.local.
     * @param {StoragePort | null} [injectedPort]
     * @param {SecretStorePort | null} [injectedSecretStore]
     */
    function createStorage(injectedPort, injectedSecretStore) {
      const hasInjected = Boolean(injectedPort || injectedSecretStore);
      const fallbackMemoryVault = SecretVault.createMemorySecretStore();
      const resolvePort = () => injectedPort || getDefaultChromePort();
      const canAccessSecrets = () => hasInjected || SecretVault.isTrustedExtensionContext();
      /** @type {Promise<any>} */
      let secretQueue = Promise.resolve();

      /**
       * Serializes async secret-vault read-modify-write operations per storage instance.
       * @template T
       * @param {() => Promise<T>} fn
       * @returns {Promise<T>}
       */
      function enqueueSecret(fn) {
        const next = secretQueue.then(fn, fn);
        secretQueue = next.catch(() => {});
        return next;
      }

      /** @returns {SecretStorePort} */
      function resolveSecretStore() {
        if (injectedSecretStore) return injectedSecretStore;
        if (injectedPort) return fallbackMemoryVault;
        if (!SecretVault.isTrustedExtensionContext()) return SecretVault.LOCKED_SECRET_STORE;
        const idb = /** @type {any} */ (globalThis).indexedDB;
        return idb && typeof idb.open === 'function'
          ? SecretVault.createIndexedDbSecretStore(idb)
          : fallbackMemoryVault;
      }

      /**
       * Migrates legacy providerSecrets and appId out of storage.local into the
       * isolated secret vault and removes the legacy keys from storage.local.
       * Caller must hold secretQueue.
       * @param {StoragePort} port
       * @param {SecretStorePort} vault
       * @returns {Promise<Record<string, string>>}
       */
      async function readAndMigrateLocalSecrets(port, vault) {
        const [vaultRaw, localData] = await Promise.all([
          vault.getAll(),
          port.local.get([PROVIDER_SECRETS_KEY, APP_ID_LOCAL_KEY])
        ]);
        const vaultMap = SecretVault.sanitizeSecretsMap(vaultRaw);
        const legacyMap = SecretVault.sanitizeSecretsMap(localData[PROVIDER_SECRETS_KEY]);
        if (!legacyMap.openexchangerates && typeof localData.appId === 'string') {
          const trimmed = localData.appId.trim();
          if (trimmed && !SecretVault.SECRET_CONTROL_RE.test(trimmed)) {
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

      /**
       * Reads secrets without acquiring secretQueue; caller must hold secretQueue.
       * @param {StoragePort | null} port
       * @param {SecretStorePort} vault
       * @returns {Promise<Record<string, string>>}
       */
      async function readSecretsUnlocked(port, vault) {
        try {
          if (!port) {
            return hasInjected ? SecretVault.sanitizeSecretsMap(await vault.getAll()) : {};
          }
          return await readAndMigrateLocalSecrets(port, vault);
        } catch (err) {
          warnStorageError('getProviderSecrets', err);
          return {};
        }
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
       * Saves an allowed subset of sync settings without leaking local secrets like appId.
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
       * Runs idempotent storage migration to schemaVersion 3, moving all API keys into the
       * isolated secret vault and purging them from sync and local storage.
       */
      async function runMigrations() {
        const port = resolvePort();
        if (!port) return;

        return enqueueSecret(async () => {
          const vault = resolveSecretStore();
          const [syncRaw, localRaw, existingVaultRaw] = await Promise.all([
            port.sync.get(null),
            port.local.get([APP_ID_LOCAL_KEY, PROVIDER_SECRETS_KEY]),
            canAccessSecrets() ? vault.getAll().catch(() => ({})) : Promise.resolve({})
          ]);

          const prevVersion = Number(syncRaw.schemaVersion) || 1;
          const legacySyncAppId =
            typeof syncRaw.appId === 'string' && !SecretVault.SECRET_CONTROL_RE.test(syncRaw.appId)
              ? syncRaw.appId.trim()
              : '';
          const existingLocalAppId =
            typeof localRaw.appId === 'string' &&
            !SecretVault.SECRET_CONTROL_RE.test(localRaw.appId)
              ? localRaw.appId.trim()
              : '';
          const existingLocalSecrets = SecretVault.sanitizeSecretsMap(
            localRaw[PROVIDER_SECRETS_KEY]
          );
          const existingVaultSecrets = SecretVault.sanitizeSecretsMap(existingVaultRaw);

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
        });
      }

      async function getProviderSecrets() {
        if (!canAccessSecrets()) return {};
        const port = resolvePort();
        const vault = resolveSecretStore();
        return enqueueSecret(() => readSecretsUnlocked(port, vault));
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
        if (
          !id ||
          SettingsSchema.FORBIDDEN_KEYS.has(id) ||
          SecretVault.SECRET_CONTROL_RE.test(id)
        ) {
          return;
        }
        const clean =
          typeof rawSecret === 'string' && !SecretVault.SECRET_CONTROL_RE.test(rawSecret)
            ? rawSecret.trim()
            : '';
        return enqueueSecret(async () => {
          const vault = resolveSecretStore();
          const current = await readSecretsUnlocked(port, vault);
          /** @type {Record<string, string>} */
          const next = { ...current };
          if (clean) next[id] = clean;
          else delete next[id];
          await vault.setAll(next);
        });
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

      /** @param {string} rawAppId */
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
          const validRates = SettingsSchema.sanitizeStoredRates(localData.rates);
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

      /** @param {{ code: string, provider?: string, status?: number } | null} errorInfo */
      async function saveRateError(errorInfo) {
        const port = resolvePort();
        if (!port) return;
        await port.local.set({
          [LAST_RATE_ERROR_KEY]: errorInfo ? { ...errorInfo, at: Date.now() } : null
        });
      }

      /** @param {string} tabName */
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
       * Subscribes only to storage changes that affect webpage or UI currency conversion,
       * ignoring transient navigation keys and local secret edits.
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
        normalizeDomain: DomainRules.normalizeDomain,
        isDomainIgnored: DomainRules.isDomainIgnored,
        toggleIgnoredDomain: DomainRules.toggleIgnoredDomain,
        isSiteActive: DomainRules.isSiteActive,
        toggleSiteForMode: DomainRules.toggleSiteForMode,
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
      createIndexedDbSecretStore: SecretVault.createIndexedDbSecretStore,
      ...defaultInstance
    });
  }
);
