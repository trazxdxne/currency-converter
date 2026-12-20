const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const RateService = require('../src/background/rate_service.js');

const GOOD = { USD: 1, RUB: 90, EUR: 0.92 };

/** @param {any} body @param {boolean} [ok] @param {number} [status] */
function jsonResponse(body, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

/**
 * @param {{
 *   responses?: any[],
 *   appId?: string,
 *   cached?: any,
 *   interval?: number
 * }} [opts]
 */
function makeEnv({ responses = [], appId = '', cached = null, interval = 60 } = {}) {
  /** @type {any[]} */
  const calls = [];
  /** @type {any[]} */
  const saved = [];
  /** @type {any[]} */
  const alarms = [];
  /** @type {any[]} */
  const warnings = [];
  /** @type {any[]} */
  const queue = [...responses];
  /** @type {Record<string, any>} */
  const env = {
    calls,
    saved,
    alarms,
    warnings,
    migrations: 0,
    fetch: async (/** @type {string} */ url, /** @type {any} */ init) => {
      calls.push({ url, init });
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next || jsonResponse({}, false, 500);
    },
    storage: {
      getAppId: async () => appId,
      getSettings: async () => ({ refreshInterval: interval }),
      getRates: async () => cached || { rates: null, lastUpdated: 0, source: 'default' },
      saveRates: async (/** @type {any} */ rates, /** @type {string} */ source) =>
        saved.push({ rates, source }),
      runMigrations: async () => {
        env.migrations += 1;
      }
    },
    alarmsApi: {
      create: (/** @type {string} */ name, /** @type {any} */ info) => alarms.push({ name, info })
    },
    logger: { warn: (/** @type {any[]} */ ...args) => warnings.push(args) }
  };
  env.service = RateService.create({
    fetch: env.fetch,
    storage: env.storage,
    alarms: env.alarmsApi,
    logger: env.logger
  });
  return env;
}

describe('CurrencyExt.rateService - provider chain', () => {
  it('uses OpenExchangeRates with a URL-encoded appId when one is stored', async () => {
    const env = makeEnv({ appId: 'a b&c', responses: [jsonResponse({ rates: GOOD })] });
    const result = await env.service.refresh();
    assert.equal(result.success, true);
    assert.equal(result.source, 'openexchangerates');
    assert.match(env.calls[0].url, /app_id=a%20b%26c$/);
    assert.ok(env.calls[0].init.signal, 'fetch must carry a timeout signal');
    assert.deepEqual(env.saved, [{ rates: GOOD, source: 'openexchangerates' }]);
  });

  it('falls through failing providers and never logs the appId', async () => {
    const env = makeEnv({
      appId: 'SECRETKEY',
      responses: [
        new Error('network down'),
        jsonResponse({}, false, 503),
        jsonResponse({ rates: GOOD })
      ]
    });
    const result = await env.service.refresh();
    assert.equal(result.source, 'backup_api');
    assert.equal(env.calls.length, 3);
    assert.ok(env.warnings.length >= 2);
    assert.equal(JSON.stringify(env.warnings).includes('SECRETKEY'), false);
  });

  it('skips OpenExchangeRates without an appId and starts at the public API', async () => {
    const env = makeEnv({ responses: [jsonResponse({ rates: GOOD })] });
    const result = await env.service.refresh();
    assert.equal(result.source, 'public_api');
    assert.match(env.calls[0].url, /open\.er-api\.com/);
  });

  it('rejects payloads missing USD/RUB, non-numeric rates, or invalid currency code keys', async () => {
    const env = makeEnv({
      appId: 'k',
      responses: [
        jsonResponse({ rates: { USD: 1, EUR: 0.9 } }),
        jsonResponse({ rates: { USD: 1, RUB: 'x' } }),
        jsonResponse({
          rates: {
            USD: 1,
            RUB: 90,
            EUR: -3,
            BAD: Number.NaN,
            usd: 1.1,
            TOOLONG: 5,
            A: 2,
            123: 4,
            OK: 2
          }
        })
      ]
    });
    const result = await env.service.refresh();
    assert.equal(result.success, true);
    assert.deepEqual(result.rates, { USD: 1, RUB: 90, OK: 2 });
    assert.equal(Object.isFrozen(RateService), true);
  });

  it('serves cached rates when every provider fails and reports failure with no cache', async () => {
    const cachedEnv = makeEnv({ cached: { rates: GOOD, lastUpdated: 5, source: 'public_api' } });
    const fromCache = await cachedEnv.service.refresh();
    assert.deepEqual(
      { success: fromCache.success, source: fromCache.source, rates: fromCache.rates },
      { success: true, source: 'cache', rates: GOOD }
    );
    const emptyEnv = makeEnv();
    assert.deepEqual(await emptyEnv.service.refresh(), { success: false });
  });

  it('deduplicates concurrent refreshes into one provider pass', async () => {
    const env = makeEnv({ responses: [jsonResponse({ rates: GOOD })] });
    const [a, b] = await Promise.all([env.service.refresh(), env.service.refresh()]);
    assert.equal(env.calls.length, 1);
    assert.deepEqual(a, b);
  });
});

describe('CurrencyExt.rateService - alarms and messages', () => {
  it('clamps the alarm period to at least 5 minutes and defaults to 60', () => {
    const env = makeEnv();
    env.service.setupAlarm(1);
    env.service.setupAlarm('abc');
    env.service.setupAlarm(120);
    assert.deepEqual(
      env.alarms.map((/** @type {any} */ a) => a.info.periodInMinutes),
      [5, 60, 120]
    );
    assert.equal(env.alarms[0].name, 'refresh_rates');
  });

  it('handles refreshRates and updateAlarm messages and ignores unknown ones', async () => {
    const env = makeEnv({ responses: [jsonResponse({ rates: GOOD })] });
    const refreshed = await env.service.handleMessage({ action: 'refreshRates' });
    assert.equal(refreshed.success, true);
    const alarm = await env.service.handleMessage({ action: 'updateAlarm', interval: 30 });
    assert.deepEqual(alarm, { success: true });
    assert.equal(env.service.handleMessage({ action: 'nope' }), undefined);
  });

  it('runs migrations, alarm setup, first fetch on install, and triggers refresh on matching alarm', async () => {
    const env = makeEnv({
      interval: 15,
      responses: [jsonResponse({ rates: GOOD }), jsonResponse({ rates: GOOD })]
    });
    await env.service.onInstalled();
    assert.equal(env.migrations, 1);
    assert.equal(env.alarms[0].info.periodInMinutes, 15);
    assert.equal(env.saved.length, 1);

    assert.equal(env.service.onAlarm({ name: 'unrelated' }), undefined);
    await env.service.onAlarm({ name: RateService.ALARM_NAME });
    assert.equal(env.saved.length, 2);
  });
});
