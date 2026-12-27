// @ts-check
/**
 * CurrencyExt.secretVault - Isolated extension-origin secret store adapters
 * keeping API keys out of storage.local and untrusted webpage content scripts.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const settingsSchema =
    typeof module === 'object' && module.exports
      ? require('./settings_schema.js')
      : ns.settingsSchema;
  const api = factory(settingsSchema);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.secretVault = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ SettingsSchema) => {
    const SECRET_DB_NAME = 'currency_converter_secrets';
    const SECRET_STORE_NAME = 'kv';
    const SECRET_RECORD_KEY = 'providerSecrets';
    const TRUSTED_EXTENSION_PROTOCOLS = new Set(['chrome-extension:', 'moz-extension:']);
    const SECRET_CONTROL_RE = /[\r\n\0]/;

    /**
     * @typedef {Object} SecretStorePort
     * @property {() => Promise<Record<string, string>>} getAll
     * @property {(map: Record<string, string>) => Promise<void>} setAll
     */

    /**
     * Returns true only inside extension-origin contexts such as background, popup, or options,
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
        if (!id || SettingsSchema.FORBIDDEN_KEYS.has(id) || SECRET_CONTROL_RE.test(id)) continue;
        if (typeof v === 'string') {
          const trimmed = v.trim();
          if (trimmed && !SECRET_CONTROL_RE.test(trimmed)) clean[id] = trimmed;
        }
      }
      return clean;
    }

    /**
     * In-memory isolated secret vault for unit and UI tests without IndexedDB.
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

    return Object.freeze({
      SECRET_CONTROL_RE,
      isTrustedExtensionContext,
      sanitizeSecretsMap,
      createMemorySecretStore,
      createIndexedDbSecretStore,
      LOCKED_SECRET_STORE
    });
  }
);
