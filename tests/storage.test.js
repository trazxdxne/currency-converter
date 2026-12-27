const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const StorageModule = require('../src/shared/storage.js');

/**
 * In-memory fake chrome.storage port for deterministic adapter testing.
 * @param {Record<string, any>} [initialSync]
 * @param {Record<string, any>} [initialLocal]
 */
function createFakeStoragePort(initialSync = {}, initialLocal = {}) {
  /** @type {{ sync: Record<string, any>, local: Record<string, any> }} */
  const state = {
    sync: structuredClone(initialSync),
    local: structuredClone(initialLocal)
  };
  /** @type {Array<(changes: Record<string, {oldValue?: unknown, newValue?: unknown}>, area: string) => void>} */
  const listeners = [];

  /** @param {'sync' | 'local'} areaName */
  function makeArea(areaName) {
    return {
      /** @param {string | string[] | null} [keys] */
      async get(keys) {
        const store = state[areaName];
        if (keys === null || keys === undefined) {
          return structuredClone(store);
        }
        const keyList = Array.isArray(keys) ? keys : [keys];
        /** @type {Record<string, unknown>} */
        const out = {};
        for (const k of keyList) {
          if (Object.hasOwn(store, k)) {
            out[k] = structuredClone(store[k]);
          }
        }
        return out;
      },
      /** @param {Record<string, any>} items */
      async set(items) {
        const store = state[areaName];
        /** @type {Record<string, {oldValue?: unknown, newValue?: unknown}>} */
        const changes = {};
        for (const [k, v] of Object.entries(items)) {
          const oldValue = store[k];
          store[k] = structuredClone(v);
          changes[k] = { oldValue, newValue: structuredClone(v) };
        }
        for (const fn of listeners) {
          fn(changes, areaName);
        }
      },
      /** @param {string | string[]} keys */
      async remove(keys) {
        const store = state[areaName];
        const keyList = Array.isArray(keys) ? keys : [keys];
        /** @type {Record<string, {oldValue?: unknown, newValue?: unknown}>} */
        const changes = {};
        for (const k of keyList) {
          if (Object.hasOwn(store, k)) {
            const oldValue = store[k];
            delete store[k];
            changes[k] = { oldValue, newValue: undefined };
          }
        }
        if (Object.keys(changes).length > 0) {
          for (const fn of listeners) {
            fn(changes, areaName);
          }
        }
      }
    };
  }

  return {
    state,
    port: {
      sync: makeArea('sync'),
      local: makeArea('local'),
      onChanged: {
        /** @param {any} fn */
        addListener(fn) {
          listeners.push(fn);
        },
        /** @param {any} fn */
        removeListener(fn) {
          const idx = listeners.indexOf(fn);
          if (idx !== -1) listeners.splice(idx, 1);
        }
      }
    }
  };
}

describe('CurrencyExt.storage - Defaults & Schema v2 Migration', () => {
  it('returns v2.5 defaults on empty storage (roundingDirection="round", roundingStep="auto", conversionFeePercent=0, minimumAmount=0, throttleMs=150)', async () => {
    const { port } = createFakeStoragePort();
    const store = StorageModule.createStorage(port);

    const settings = await store.getSettings();
    assert.equal(settings.roundingDirection, 'round');
    assert.equal(settings.roundingStep, 'auto');
    assert.equal(settings.conversionFeePercent, 0);
    assert.equal(settings.minimumAmount, 0);
    assert.equal(settings.throttleMs, 150);
    assert.equal(settings.targetCurrency, 'RUB');
    assert.equal(settings.enabledCurrencies.length, 15);
    assert.equal(Object.hasOwn(settings, 'appId'), false);
  });

  it('preserves explicitly empty enabledCurrencies: [] instead of resetting to 15 defaults', async () => {
    const { port } = createFakeStoragePort({
      schemaVersion: 2,
      enabledCurrencies: []
    });
    const store = StorageModule.createStorage(port);

    const settings = await store.getSettings();
    assert.deepEqual(settings.enabledCurrencies, []);
  });

  it('migrates v2.4 sync storage to schemaVersion 2: moves appId to local, resets unexposed minimumAmount=1 & throttleMs=500, migrates legacy separator', async () => {
    const { port, state } = createFakeStoragePort(
      {
        appId: '  secret-oxr-key-123  ',
        separator: '.',
        minimumAmount: 1,
        throttleMs: 500,
        roundingDirection: 'up',
        enabled: true
      },
      {}
    );
    const store = StorageModule.createStorage(port);

    await store.runMigrations();

    assert.equal(state.sync.schemaVersion, 3);
    assert.equal(state.sync.appId, undefined);
    assert.equal(state.sync.separator, undefined);
    assert.equal(state.sync.thousandSeparator, '.');
    assert.equal(state.sync.decimalSeparator, ',');
    assert.equal(state.sync.minimumAmount, 0);
    assert.equal(state.sync.throttleMs, 150);
    assert.equal(state.sync.rateProvider, 'openexchangerates');
    assert.equal(state.local.appId, undefined);
    assert.equal(state.local.providerSecrets, undefined);

    const appId = await store.getAppId();
    assert.equal(appId, 'secret-oxr-key-123');
    assert.equal(await store.getProviderSecret('openexchangerates'), 'secret-oxr-key-123');
  });

  it('does not overwrite existing local.appId or user-customized v3 settings on repeat runMigrations()', async () => {
    const { port, state } = createFakeStoragePort(
      {
        schemaVersion: 3,
        minimumAmount: 1,
        throttleMs: 500,
        rateProvider: 'auto'
      },
      {
        appId: 'already-local-key'
      }
    );
    const store = StorageModule.createStorage(port);

    await store.runMigrations();

    assert.equal(state.sync.minimumAmount, 1);
    assert.equal(state.sync.throttleMs, 500);
    assert.equal(state.sync.rateProvider, 'auto');
    assert.equal(state.local.appId, undefined);
    assert.equal(state.local.providerSecrets, undefined);
    assert.equal(await store.getAppId(), 'already-local-key');

    await store.saveProviderSecret('currencyapi', 'ck-999');
    assert.equal(await store.getProviderSecret('currencyapi'), 'ck-999');
    assert.equal(state.local.providerSecrets, undefined);
    assert.equal(state.local.appId, undefined);
    await store.saveRateError({ code: 'http_429', provider: 'currencyapi' });
    const ratesWithErr = await store.getRates();
    assert.equal(ratesWithErr.lastError.code, 'http_429');
    await store.saveRates({ USD: 1, RUB: 85 }, 'fawazahmed0');
    assert.equal((await store.getRates()).lastError, null);
  });

  it('saves and retrieves 16-currency fallback rates when local cache is empty', async () => {
    const { port } = createFakeStoragePort();
    const store = StorageModule.createStorage(port);

    const initial = await store.getRates();
    assert.equal(initial.source, 'default');
    assert.equal(initial.lastUpdated, 0);
    assert.equal(initial.rates.USD, 1);
    assert.ok(initial.rates.GBP > 0);
    assert.ok(initial.rates.KZT > 0);

    await store.saveRates({ USD: 1, RUB: 95.5 }, 'public_api');
    const cached = await store.getRates();
    assert.equal(cached.rates.RUB, 95.5);
    assert.equal(cached.source, 'public_api');
    assert.ok(cached.lastUpdated > 0);
  });

  it('sanitizes corrupted cached rates in getRates() and falls back cleanly when none are valid', async () => {
    const { port } = createFakeStoragePort(
      {},
      {
        rates: {
          USD: 0,
          RUB: -10,
          EUR: 'bad',
          usd: 1.5,
          TOO_LONG: 2,
          GBP: 0.8
        },
        lastUpdated: 12345,
        rateSource: 'public_api'
      }
    );
    const store = StorageModule.createStorage(port);
    const partial = await store.getRates();
    assert.equal(partial.source, 'public_api');
    assert.equal(partial.rates.GBP, 0.8);
    assert.equal(partial.rates.USD, 1);
    assert.equal(partial.rates.RUB, StorageModule.FALLBACK_RATES.RUB);
    assert.equal(partial.rates.usd, undefined);
    assert.equal(partial.rates.TOO_LONG, undefined);

    const { port: allInvalidPort } = createFakeStoragePort(
      {},
      { rates: { USD: -1, bad: 'x' }, lastUpdated: 999, rateSource: 'api' }
    );
    const fallbackOnly = await StorageModule.createStorage(allInvalidPort).getRates();
    assert.equal(fallbackOnly.source, 'default');
    assert.equal(fallbackOnly.lastUpdated, 0);
    assert.equal(fallbackOnly.rates.USD, 1);
  });

  it('does not expose legacy global CurrencyStorage alias', () => {
    assert.equal(/** @type {any} */ (globalThis).CurrencyStorage, undefined);
  });
});

describe('CurrencyExt.storage - Domain Boundary Matching & Per-Site Toggle', () => {
  it('normalizes raw URLs and domains while rejecting invalid or single-char noise', () => {
    assert.equal(StorageModule.normalizeDomain('https://www.Ebay.com/itm/123?foo=bar'), 'ebay.com');
    assert.equal(StorageModule.normalizeDomain('  sub.bank.ru:8443/login '), 'sub.bank.ru');
    assert.equal(StorageModule.normalizeDomain('localhost'), 'localhost');
    assert.equal(StorageModule.normalizeDomain('ftp://files.example.com'), null);
    assert.equal(StorageModule.normalizeDomain('a.b'), 'a.b');
    assert.equal(StorageModule.normalizeDomain('ab'), null);
    assert.equal(StorageModule.normalizeDomain(null), null);
    assert.equal(StorageModule.normalizeDomain(''), null);
    assert.equal(StorageModule.normalizeDomain('   '), null);
    assert.equal(StorageModule.normalizeDomain('not a domain'), null);
    assert.deepEqual(StorageModule.toggleIgnoredDomain('', ['ebay.com']), {
      domain: null,
      isIgnored: false,
      ignoredSites: ['ebay.com']
    });
    assert.equal(StorageModule.normalizeSettingsRecord({ separator: ',' }).thousandSeparator, ',');
    assert.equal(StorageModule.normalizeSettingsRecord({ separator: ' ' }).thousandSeparator, ' ');
    assert.equal(StorageModule.normalizeSettingsRecord({}).dollarCurrency, 'USD');
    assert.equal(
      StorageModule.normalizeSettingsRecord({ assumeDollarIsUSD: false }).dollarCurrency,
      'none'
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ dollarCurrency: 'CAD' }).assumeDollarIsUSD,
      true
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ dollarCurrency: 'NZD' }).dollarCurrency,
      'NZD'
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ dollarCurrency: 'SGD' }).dollarCurrency,
      'SGD'
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ dollarCurrency: 'HKD' }).dollarCurrency,
      'HKD'
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ dollarCurrency: 'none' }).assumeDollarIsUSD,
      false
    );

    // Formatting guards: roundingStep, conversionFeePercent, separator allowlist, base-ui heal, conflict guard
    assert.equal(
      StorageModule.normalizeSettingsRecord({ roundingStep: '100' }).roundingStep,
      '100'
    );
    assert.equal(StorageModule.normalizeSettingsRecord({ roundingStep: 10 }).roundingStep, '10');
    assert.equal(
      StorageModule.normalizeSettingsRecord({ roundingStep: '77' }).roundingStep,
      'auto'
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ conversionFeePercent: 2.556 }).conversionFeePercent,
      2.56
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ conversionFeePercent: 99 }).conversionFeePercent,
      50
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ conversionFeePercent: -3 }).conversionFeePercent,
      0
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ thousandSeparator: 'base-ui-_r_99_' })
        .thousandSeparator,
      ''
    );
    assert.equal(
      StorageModule.normalizeSettingsRecord({ thousandSeparator: 'invalid' }).thousandSeparator,
      ' '
    );
    const dotConflict = StorageModule.normalizeSettingsRecord({
      thousandSeparator: '.',
      decimalSeparator: '.'
    });
    assert.equal(dotConflict.thousandSeparator, '.');
    assert.equal(dotConflict.decimalSeparator, ',');
    const commaConflict = StorageModule.normalizeSettingsRecord({
      thousandSeparator: ',',
      decimalSeparator: ','
    });
    assert.equal(commaConflict.thousandSeparator, ',');
    assert.equal(commaConflict.decimalSeparator, '.');
  });

  it('falls back safely to defaults when storage port throws', async () => {
    const brokenStore = StorageModule.createStorage({
      sync: {
        async get() {
          throw new Error('Context invalidated');
        },
        async set() {},
        async remove() {}
      },
      local: {
        async get() {
          throw new Error('Context invalidated');
        },
        async set() {},
        async remove() {}
      }
    });
    const settings = await brokenStore.getSettings();
    assert.equal(settings.targetCurrency, 'RUB');
    const rates = await brokenStore.getRates();
    assert.equal(rates.source, 'default');
    assert.equal(await brokenStore.getAppId(), '');
    assert.equal(await brokenStore.consumeTargetOptionsTab(), null);
    const unsub = brokenStore.onContentRelevantChange(() => {});
    unsub();
  });

  it('rethrows Extension context invalidated errors from getSettings and getRates for content-script teardown', async () => {
    const invalidatedStore = StorageModule.createStorage({
      sync: {
        async get() {
          throw new Error('Extension context invalidated.');
        },
        async set() {},
        async remove() {}
      },
      local: {
        async get() {
          throw new Error('Extension context invalidated.');
        },
        async set() {},
        async remove() {}
      }
    });
    await assert.rejects(() => invalidatedStore.getSettings(), /Extension context invalidated/);
    await assert.rejects(() => invalidatedStore.getRates(), /Extension context invalidated/);
  });

  it('matches exact domains and subdomains without substring false positives (x.com vs netflix.com)', () => {
    const ignored = ['x.com', 'bank.ru'];

    assert.equal(StorageModule.isDomainIgnored('x.com', ignored), true);
    assert.equal(StorageModule.isDomainIgnored('www.x.com', ignored), true);
    assert.equal(StorageModule.isDomainIgnored('mobile.x.com', ignored), true);
    assert.equal(StorageModule.isDomainIgnored('netflix.com', ignored), false);
    assert.equal(StorageModule.isDomainIgnored('box.com', ignored), false);
    assert.equal(StorageModule.isDomainIgnored('notbank.ru', ignored), false);
    assert.equal(StorageModule.isDomainIgnored('my.bank.ru', ignored), true);
  });

  it('toggles domain in ignoredSites immutably (including removing parent/subdomain matches)', () => {
    const original = Object.freeze(['ebay.com']);
    const paused = StorageModule.toggleIgnoredDomain('https://www.github.com/trazxdxne', original);
    assert.equal(paused.isIgnored, true);
    assert.equal(paused.domain, 'github.com');
    assert.deepEqual(paused.ignoredSites, ['ebay.com', 'github.com']);

    const resumed = StorageModule.toggleIgnoredDomain('gist.github.com', paused.ignoredSites);
    assert.equal(resumed.isIgnored, false);
    assert.deepEqual(resumed.ignoredSites, ['ebay.com']);
  });
});

describe('CurrencyExt.storage - Filtered Change Watcher & Transient Tab Key', () => {
  it('ignores transient local UI keys like targetOptionsTab and appId in content-script watcher', async () => {
    const { port } = createFakeStoragePort();
    const store = StorageModule.createStorage(port);
    /** @type {Array<{ area: string, keys: string[] }>} */
    const events = [];
    const unsubscribe = store.onContentRelevantChange((evt) => events.push(evt));

    await store.setTargetOptionsTab('sites');
    await store.saveAppId('new-key');
    await store.saveSettings({ theme: 'dark', refreshInterval: 30 });
    assert.equal(events.length, 0);

    const consumed = await store.consumeTargetOptionsTab();
    assert.equal(consumed, 'sites');
    assert.equal(await store.consumeTargetOptionsTab(), null);
    assert.equal(events.length, 0);

    await store.saveSettings({ rounding: 'smart' });
    assert.equal(events.length, 1);
    assert.equal(events[0].area, 'sync');

    await store.saveRates({ USD: 1, RUB: 88 }, 'public_api');
    assert.equal(events.length, 2);
    assert.equal(events[1].area, 'local');

    unsubscribe();
    await store.saveSettings({ rounding: '2' });
    assert.equal(events.length, 2);
  });

  it('normalizes siteListMode, allowedSites, selectionChip, and manualRates and triggers content watcher', async () => {
    const { port } = createFakeStoragePort();
    const store = StorageModule.createStorage(port);
    const defaults = await store.getSettings();
    assert.equal(defaults.siteListMode, 'denylist');
    assert.deepEqual(defaults.allowedSites, []);
    assert.equal(defaults.selectionChip, true);
    assert.deepEqual(defaults.manualRates, {});

    const normalized = store.normalizeSettingsRecord({
      siteListMode: 'allowlist',
      allowedSites: ['https://www.Example.com/shop', 'invalid', 'example.com'],
      selectionChip: false,
      manualRates: {
        'usd->rub': 95.5,
        'EUR->EUR': 1,
        'USD->12': 2,
        'USD->EUR': -3,
        'USD->GBP': Number.NaN,
        'TOO->MANY->PARTS': 1,
        __proto__: 99
      }
    });
    assert.equal(normalized.siteListMode, 'allowlist');
    assert.deepEqual(normalized.allowedSites, ['example.com']);
    assert.equal(normalized.selectionChip, false);
    assert.deepEqual(normalized.manualRates, { 'USD->RUB': 95.5 });

    // Denylist & Allowlist site activity and toggling
    assert.equal(
      store.isSiteActive('ebay.com', { enabled: false, siteListMode: 'denylist' }),
      false
    );
    assert.equal(
      store.isSiteActive('ebay.com', {
        enabled: true,
        siteListMode: 'denylist',
        ignoredSites: ['ebay.com']
      }),
      false
    );
    assert.equal(
      store.isSiteActive('amazon.com', {
        enabled: true,
        siteListMode: 'allowlist',
        allowedSites: ['ebay.com']
      }),
      false
    );
    assert.equal(
      store.isSiteActive('shop.ebay.com', {
        enabled: true,
        siteListMode: 'allowlist',
        allowedSites: ['ebay.com']
      }),
      true
    );

    const denyToggle = store.toggleSiteForMode('ebay.com', {
      siteListMode: 'denylist',
      ignoredSites: []
    });
    assert.equal(denyToggle.isActive, false);
    assert.deepEqual(denyToggle.patch, { ignoredSites: ['ebay.com'] });

    const allowToggle = store.toggleSiteForMode('https://shop.amazon.com/deal', {
      siteListMode: 'allowlist',
      allowedSites: []
    });
    assert.equal(allowToggle.isActive, true);
    assert.deepEqual(allowToggle.patch, { allowedSites: ['shop.amazon.com'] });

    /** @type {Array<{ area: string, keys: string[] }>} */
    const events = [];
    store.onContentRelevantChange((evt) => events.push(evt));
    await store.saveSettings({ siteListMode: 'allowlist' });
    await store.saveSettings({ allowedSites: ['ebay.com'] });
    await store.saveSettings({ selectionChip: false });
    await store.saveSettings({ manualRates: { 'USD->RUB': 97 } });
    assert.equal(events.length, 4);
  });

  it('rejects Firefox system and extension URLs during domain normalization', () => {
    assert.equal(StorageModule.normalizeDomain('about:addons'), null);
    assert.equal(StorageModule.normalizeDomain('about:newtab'), null);
    assert.equal(
      StorageModule.normalizeDomain('moz-extension://1234/src/options/options.html'),
      null
    );
    assert.equal(StorageModule.normalizeDomain(`${'a'.repeat(260)}.example.com`), null);
  });

  it('stores secrets in IndexedDB vault, migrates legacy local keys out of storage.local, and caps collections', async () => {
    /** @type {Map<string, any>} */
    const idbRecords = new Map();
    let closedCount = 0;
    const fakeIdb = /** @type {any} */ ({
      open() {
        /** @type {any} */
        const req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
        const storeNames = new Set();
        const db = {
          objectStoreNames: { contains: (/** @type {string} */ n) => storeNames.has(n) },
          createObjectStore: (/** @type {string} */ n) => storeNames.add(n),
          close: () => {
            closedCount += 1;
          },
          transaction() {
            /** @type {any} */
            const tx = { oncomplete: null, onerror: null, onabort: null };
            tx.objectStore = () => ({
              get(/** @type {string} */ key) {
                /** @type {any} */
                const getReq = { result: undefined, onsuccess: null, onerror: null };
                queueMicrotask(() => {
                  getReq.result = idbRecords.get(key);
                  getReq.onsuccess?.();
                });
                return getReq;
              },
              put(/** @type {any} */ val, /** @type {string} */ key) {
                idbRecords.set(key, structuredClone(val));
                queueMicrotask(() => tx.oncomplete?.());
              }
            });
            return tx;
          }
        };
        queueMicrotask(() => {
          req.result = db;
          req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      }
    });

    const vault = StorageModule.createIndexedDbSecretStore(fakeIdb);
    const { port, state } = createFakeStoragePort({}, { appId: 'legacy-local-key' });
    const store = StorageModule.createStorage(port, vault);

    // First read migrates legacy storage.local appId into IndexedDB and purges storage.local
    assert.equal(await store.getProviderSecret('openexchangerates'), 'legacy-local-key');
    assert.equal(state.local.appId, undefined);
    assert.equal(state.local.providerSecrets, undefined);

    await store.saveProviderSecret('custom', 'custom-key-42');
    await store.saveProviderSecret('__proto__', 'blocked');
    assert.deepEqual(await store.getProviderSecrets(), {
      openexchangerates: 'legacy-local-key',
      custom: 'custom-key-42'
    });
    assert.equal(closedCount >= 3, true);

    // Collection caps prevent unbounded storage/regex payloads
    const hugeSites = Array.from({ length: 600 }, (_, i) => `s${i}.example.com`);
    const hugeManual = Object.fromEntries(
      Array.from({ length: 260 }, (_, i) => {
        const a = String.fromCharCode(65 + (Math.floor(i / 26) % 26));
        const b = String.fromCharCode(65 + (i % 26));
        return [`${a}${b}X->USD`, 1.5];
      })
    );
    const hugeCustom = Array.from({ length: 120 }, (_, i) => {
      const a = String.fromCharCode(65 + (Math.floor(i / 26) % 26));
      const b = String.fromCharCode(65 + (i % 26));
      return {
        code: `${a}${b}Z`,
        symbol: i === 0 ? 'too-long-symbol-12345' : i === 1 ? 'a\nb' : `$${i}`
      };
    });
    const bounded = StorageModule.normalizeSettingsRecord({
      ignoredSites: hugeSites,
      allowedSites: hugeSites,
      manualRates: hugeManual,
      customCurrencies: hugeCustom,
      enabledCurrencies: ['USD', 'USD', 'EUR']
    });
    assert.equal(bounded.ignoredSites.length, 500);
    assert.equal(bounded.allowedSites.length, 500);
    assert.equal(Object.keys(bounded.manualRates).length, 200);
    assert.equal(bounded.customCurrencies.length, 100);
    assert.equal(
      bounded.customCurrencies.some((c) => c.symbol.length > 12 || c.symbol.includes('\n')),
      false
    );
    assert.deepEqual(bounded.enabledCurrencies, ['USD', 'EUR']);
  });

  it('serializes concurrent saveProviderSecret calls so updates for different providers both persist', async () => {
    /** @type {Record<string, string>} */
    let vaultData = {};
    const slowVault = {
      async getAll() {
        await new Promise((r) => setTimeout(r, 10));
        return { ...vaultData };
      },
      /** @param {Record<string, string>} map */
      async setAll(map) {
        await new Promise((r) => setTimeout(r, 10));
        vaultData = { ...map };
      }
    };
    const { port } = createFakeStoragePort();
    const store = StorageModule.createStorage(port, slowVault);

    await Promise.all([
      store.saveProviderSecret('currencyapi', 'key-one'),
      store.saveProviderSecret('currencyfreaks', 'key-two')
    ]);

    assert.deepEqual(await store.getProviderSecrets(), {
      currencyapi: 'key-one',
      currencyfreaks: 'key-two'
    });
  });
});
