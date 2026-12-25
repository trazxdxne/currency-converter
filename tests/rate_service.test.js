const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const RateService = require('../src/background/rate_service.js');

const FAWAZ_GOOD = { date: '2026-12-20', usd: { eur: 0.92, rub: 90 } };
const FRANKFURTER_GOOD = [
  { date: '2026-12-20', base: 'USD', quote: 'EUR', rate: 0.92 },
  { date: '2026-12-20', base: 'USD', quote: 'RUB', rate: 90 }
];

/** @param {any} body @param {boolean} [ok] @param {number} [status] */
function jsonResponse(body, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

/**
 * @param {{
 *   responses?: any[],
 *   rateProvider?: string,
 *   customApiConfig?: any,
 *   secrets?: Record<string, string>,
 *   cached?: any,
 *   interval?: number,
 *   grantedOrigins?: string[] | null
 * }} [opts]
 */
function makeEnv({
  responses = [],
  rateProvider = 'auto',
  customApiConfig = null,
  secrets = {},
  cached = null,
  interval = 60,
  grantedOrigins = null
} = {}) {
  /** @type {any[]} */
  const calls = [];
  /** @type {any[]} */
  const saved = [];
  /** @type {any[]} */
  const savedErrors = [];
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
    savedErrors,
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
      getProviderSecrets: async () => ({ ...secrets }),
      getAppId: async () => secrets.openexchangerates || '',
      getSettings: async () => ({ refreshInterval: interval, rateProvider, customApiConfig }),
      getRates: async () => cached || { rates: null, lastUpdated: 0, source: 'default' },
      saveRates: async (/** @type {any} */ rates, /** @type {string} */ source) =>
        saved.push({ rates, source }),
      saveRateError: async (/** @type {any} */ err) => savedErrors.push(err),
      runMigrations: async () => {
        env.migrations += 1;
      }
    },
    alarmsApi: {
      create: (/** @type {string} */ name, /** @type {any} */ info) => alarms.push({ name, info })
    },
    permissions:
      grantedOrigins === null
        ? null
        : {
            contains: async (/** @type {{ origins: string[] }} */ query) =>
              query.origins.every((o) => grantedOrigins.includes(o))
          },
    logger: { warn: (/** @type {any[]} */ ...args) => warnings.push(args) }
  };
  env.service = RateService.create({
    fetch: env.fetch,
    storage: env.storage,
    alarms: env.alarmsApi,
    permissions: env.permissions,
    logger: env.logger
  });
  return env;
}

describe('CurrencyExt.rateService - v3 multi-provider chain', () => {
  it('uses fawazahmed0 jsDelivr CDN first in auto mode with zero keys required', async () => {
    const env = makeEnv({ responses: [jsonResponse(FAWAZ_GOOD)] });
    const result = await env.service.refresh();
    assert.equal(result.success, true);
    assert.equal(result.source, 'fawazahmed0');
    assert.match(env.calls[0].url, /cdn\.jsdelivr\.net/);
    assert.ok(env.calls[0].init.signal, 'fetch must carry a timeout signal');
    assert.equal(env.calls[0].init.credentials, 'omit');
    assert.equal(env.calls[0].init.referrerPolicy, 'no-referrer');
    assert.equal(env.calls[0].init.redirect, 'error');
    assert.deepEqual(env.saved, [{ rates: { USD: 1, EUR: 0.92, RUB: 90 }, source: 'fawazahmed0' }]);
  });

  it('falls through jsDelivr -> Cloudflare Pages -> open.er-api -> Frankfurter v2', async () => {
    const env = makeEnv({
      responses: [
        new Error('jsDelivr down'),
        jsonResponse({}, false, 503),
        jsonResponse({ bad: true }),
        jsonResponse(FRANKFURTER_GOOD)
      ]
    });
    const result = await env.service.refresh();
    assert.equal(result.success, true);
    assert.equal(result.source, 'frankfurter_v2');
    assert.equal(env.calls.length, 4);
    assert.deepEqual(result.rates, { USD: 1, EUR: 0.92, RUB: 90 });
    assert.equal(result.warning.code, 'network');
  });

  it('uses selected keyed provider with URL-encoded query secret and never logs secret on failure', async () => {
    const env = makeEnv({
      rateProvider: 'openexchangerates',
      secrets: { openexchangerates: 'SECRET a&b' },
      responses: [jsonResponse({}, false, 401), jsonResponse(FAWAZ_GOOD)]
    });
    const result = await env.service.refresh();
    assert.equal(result.success, true);
    assert.equal(result.source, 'fawazahmed0');
    assert.match(env.calls[0].url, /app_id=SECRET\+a%26b/);
    assert.equal(result.warning.code, 'http_401');
    assert.equal(JSON.stringify(env.warnings).includes('SECRET'), false);
  });

  it('skips custom or keyed provider when optional host permission is missing', async () => {
    const env = makeEnv({
      rateProvider: 'currencyapi',
      secrets: { currencyapi: 'ck-1' },
      grantedOrigins: [],
      responses: [jsonResponse(FAWAZ_GOOD)]
    });
    const result = await env.service.refresh();
    assert.equal(result.success, true);
    assert.equal(result.source, 'fawazahmed0');
    assert.equal(result.warning.code, 'permission_required');
    assert.match(env.calls[0].url, /cdn\.jsdelivr\.net/);
  });

  it('serves cached rates with error code when every provider fails and reports failure with no cache', async () => {
    const cachedEnv = makeEnv({
      cached: { rates: { USD: 1, RUB: 90 }, lastUpdated: 5, source: 'open_er_api' },
      responses: [
        jsonResponse({}, false, 429),
        jsonResponse({}, false, 500),
        jsonResponse({}, false, 500),
        jsonResponse({}, false, 500)
      ]
    });
    const fromCache = await cachedEnv.service.refresh();
    assert.equal(fromCache.success, true);
    assert.equal(fromCache.source, 'cache');
    assert.equal(fromCache.error, 'http_429');
    assert.equal(cachedEnv.savedErrors[0].code, 'http_429');

    const timeoutErr = new Error('timed out');
    timeoutErr.name = 'TimeoutError';
    const emptyEnv = makeEnv({ responses: [timeoutErr] });
    const failed = await emptyEnv.service.refresh();
    assert.equal(failed.success, false);
    assert.equal(failed.error, 'timeout');
  });

  it('deduplicates concurrent refreshes into one provider pass', async () => {
    const env = makeEnv({ responses: [jsonResponse(FAWAZ_GOOD)] });
    const [a, b] = await Promise.all([env.service.refresh(), env.service.refresh()]);
    assert.equal(env.calls.length, 1);
    assert.deepEqual(a, b);
  });
});

describe('CurrencyExt.rateService - testProvider, alarms and messages', () => {
  it('tests auto, keyed, and custom providers via testProvider without saving cache', async () => {
    const env = makeEnv({
      responses: [
        jsonResponse(FAWAZ_GOOD),
        jsonResponse({ data: { EUR: { value: 0.9 }, RUB: { value: 88 } } }),
        jsonResponse({
          items: [
            { code: 'EUR', val: 0.91 },
            { code: 'RUB', val: 87 }
          ]
        })
      ]
    });

    const autoRes = await env.service.testProvider({ providerId: 'auto' });
    assert.equal(autoRes.ok, true);
    assert.equal(autoRes.count, 3);

    // Auto test falls back to second provider when primary fails
    const fallbackEnv = makeEnv({
      responses: [jsonResponse({}, false, 503), jsonResponse(FAWAZ_GOOD)]
    });
    const fallbackAuto = await fallbackEnv.service.testProvider({ providerId: 'auto' });
    assert.equal(fallbackAuto.ok, true);
    assert.equal(fallbackAuto.source, 'fawazahmed0_pages');
    assert.equal(fallbackEnv.calls.length, 2);

    // Auto test returns first failure when entire chain fails
    const deadEnv = makeEnv({
      responses: [
        jsonResponse({}, false, 429),
        jsonResponse({}, false, 500),
        jsonResponse({}, false, 500),
        jsonResponse({}, false, 500)
      ]
    });
    const failedAuto = await deadEnv.service.testProvider({ providerId: 'auto' });
    assert.equal(failedAuto.ok, false);
    assert.equal(failedAuto.error, 'http_429');
    assert.equal(failedAuto.status, 429);

    const missingKey = await env.service.testProvider({ providerId: 'currencyapi', secret: '' });
    assert.equal(missingKey.ok, false);
    assert.equal(missingKey.error, 'missing_api_key');

    const keyedRes = await env.service.testProvider({ providerId: 'currencyapi', secret: 'abc' });
    assert.equal(keyedRes.ok, true);
    assert.equal(keyedRes.rates.RUB, 88);

    const customRes = await env.service.handleMessage({
      action: 'testProvider',
      providerId: 'custom',
      customApiConfig: {
        url: 'https://my-fx.example/api',
        authMode: 'none',
        format: 'array',
        ratesPath: 'items',
        codeField: 'code',
        arrayRateField: 'val',
        baseCurrency: 'USD'
      }
    });
    assert.equal(customRes.ok, true);
    assert.equal(customRes.rates.RUB, 87);
    assert.equal(env.saved.length, 0);

    const badCustom = await env.service.testProvider({
      providerId: 'custom',
      customApiConfig: { url: 'http://insecure.example/api' }
    });
    assert.equal(badCustom.ok, false);
    assert.equal(badCustom.error, 'https_required');

    const unknown = await env.service.testProvider({ providerId: 'nope' });
    assert.equal(unknown.error, 'unknown_provider');
  });

  it('clamps alarm period, handles messages, and runs migrations on install', async () => {
    const env = makeEnv({
      interval: 15,
      responses: [jsonResponse(FAWAZ_GOOD), jsonResponse(FAWAZ_GOOD), jsonResponse(FAWAZ_GOOD)]
    });
    env.service.setupAlarm(1);
    env.service.setupAlarm('abc');
    env.service.setupAlarm(120);
    assert.deepEqual(
      env.alarms.map((/** @type {any} */ a) => a.info.periodInMinutes),
      [5, 60, 120]
    );

    const refreshed = await env.service.handleMessage({ action: 'refreshRates' });
    assert.equal(refreshed.success, true);
    const alarm = await env.service.handleMessage({ action: 'updateAlarm', interval: 30 });
    assert.deepEqual(alarm, { success: true });
    assert.equal(env.service.handleMessage({ action: 'nope' }), undefined);

    await env.service.onInstalled();
    assert.equal(env.migrations, 1);
    assert.equal(env.service.onAlarm({ name: 'unrelated' }), undefined);
    await env.service.onAlarm({ name: RateService.ALARM_NAME });
    assert.equal(env.saved.length, 3);
    assert.equal(Object.isFrozen(RateService), true);

    // Handles permissions.contains() throwing by failing safely as permission_required
    const throwingPermEnv = makeEnv({
      rateProvider: 'currencyapi',
      secrets: { currencyapi: 'ck-1' },
      responses: [jsonResponse(FAWAZ_GOOD)]
    });
    throwingPermEnv.service = RateService.create({
      fetch: throwingPermEnv.fetch,
      storage: throwingPermEnv.storage,
      alarms: throwingPermEnv.alarmsApi,
      permissions: {
        contains: async () => {
          throw new Error('perm api error');
        }
      },
      logger: throwingPermEnv.logger
    });
    const permRes = await throwingPermEnv.service.refresh();
    assert.equal(permRes.warning.code, 'permission_required');
  });

  it('blocks redirected responses and rejects untrusted runtime message senders', async () => {
    const redirectedEnv = makeEnv({
      responses: [
        { ok: true, status: 200, redirected: true, json: async () => FAWAZ_GOOD },
        { ok: false, status: 0, type: 'opaqueredirect', json: async () => FAWAZ_GOOD },
        jsonResponse({ base_code: 'USD', rates: { EUR: 0.92, RUB: 90 } })
      ]
    });
    const res = await redirectedEnv.service.refresh();
    assert.equal(res.success, true);
    assert.equal(res.source, 'open_er_api');
    assert.equal(res.warning.code, 'network');

    const runtime = {
      id: 'ext-abc',
      getURL: (/** @type {string} */ p) => `chrome-extension://ext-abc/${p}`
    };
    assert.equal(
      RateService.isTrustedSender(
        { id: 'ext-abc', url: 'chrome-extension://ext-abc/src/popup/popup.html' },
        runtime
      ),
      true
    );
    assert.equal(
      RateService.isTrustedSender(
        {
          id: 'ext-abc',
          url: 'chrome-extension://ext-abc/src/options/options.html#rates',
          frameId: 0,
          tab: { id: 9, url: 'chrome-extension://ext-abc/src/options/options.html#rates' }
        },
        runtime
      ),
      true
    );
    assert.equal(
      RateService.isTrustedSender(
        {
          id: 'ext-abc',
          url: 'https://evil.example/page',
          frameId: 0,
          tab: { id: 2, url: 'https://evil.example/page' }
        },
        runtime
      ),
      false
    );
    assert.equal(
      RateService.isTrustedSender(
        {
          id: 'ext-abc',
          url: 'chrome-extension://ext-abc/src/options/options.html',
          frameId: 2
        },
        runtime
      ),
      false
    );
    assert.equal(
      RateService.isTrustedSender(
        { id: 'other-ext', url: 'chrome-extension://ext-abc/src/popup/popup.html' },
        runtime
      ),
      false
    );
    assert.equal(RateService.isTrustedSender(null, runtime), false);
    assert.equal(RateService.isTrustedSender({}, null), false);

    const guardedEnv = makeEnv({ responses: [jsonResponse(FAWAZ_GOOD)] });
    guardedEnv.service = RateService.create({
      fetch: guardedEnv.fetch,
      storage: guardedEnv.storage,
      alarms: guardedEnv.alarmsApi,
      runtime,
      logger: guardedEnv.logger
    });
    assert.equal(
      guardedEnv.service.handleMessage(
        { action: 'refreshRates' },
        { id: 'ext-abc', url: 'https://evil.example/' }
      ),
      undefined
    );
    const trustedReply = await guardedEnv.service.handleMessage(
      { action: 'refreshRates' },
      { id: 'ext-abc', url: 'chrome-extension://ext-abc/src/popup/popup.html', frameId: 0 }
    );
    assert.equal(trustedReply.success, true);
  });
});
