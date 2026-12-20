// @ts-check
/**
 * CurrencyExt.rateService - provider chain, validation, caching and alarm
 * scheduling for exchange rates. All I/O (fetch, storage, alarms) is injected.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt || (root.CurrencyExt = {}));
  ns.rateService = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  function () {
    'use strict';

    const ALARM_NAME = 'refresh_rates';
    const MIN_INTERVAL_MINUTES = 5;
    const DEFAULT_INTERVAL_MINUTES = 60;
    const FETCH_TIMEOUT_MS = 8000;
    const OPEN_EXCHANGE_BASE = 'https://openexchangerates.org/api/latest.json';
    const PUBLIC_API = 'https://open.er-api.com/v6/latest/USD';
    const BACKUP_API = 'https://api.exchangerate-api.com/v4/latest/USD';

    /**
     * Keep only finite positive numeric rates; require USD and RUB.
     * @param {unknown} payload
     * @returns {Record<string, number> | null}
     */
    function validateRates(payload) {
      const rates = payload && /** @type {any} */ (payload).rates;
      if (!rates || typeof rates !== 'object' || Array.isArray(rates)) return null;
      /** @type {Record<string, number>} */
      const clean = {};
      for (const [code, value] of Object.entries(rates)) {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) clean[code] = value;
      }
      return clean.USD && clean.RUB ? clean : null;
    }

    /** @param {unknown} minutes */
    function normalizeInterval(minutes) {
      const parsed = parseInt(String(minutes), 10);
      if (!Number.isFinite(parsed)) return DEFAULT_INTERVAL_MINUTES;
      return Math.max(MIN_INTERVAL_MINUTES, parsed);
    }

    /**
     * @param {{
     *   fetch: (url: string, init?: any) => Promise<any>,
     *   storage: any,
     *   alarms: { create: (name: string, info: { periodInMinutes: number }) => void },
     *   logger?: { warn: (...args: any[]) => void },
     *   timeoutMs?: number
     * }} deps
     */
    function create(deps) {
      const { storage, alarms } = deps;
      const logger = deps.logger || { warn() {} };
      const timeoutMs = deps.timeoutMs || FETCH_TIMEOUT_MS;
      /** @type {Promise<any> | null} */
      let inFlight = null;

      /** @param {string} provider @param {string} url */
      async function tryProvider(provider, url) {
        try {
          const response = await deps.fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
          if (!response.ok) {
            logger.warn('Rate provider returned an error status', { provider, status: response.status });
            return null;
          }
          const rates = validateRates(await response.json());
          if (!rates) logger.warn('Rate provider returned an invalid payload', { provider });
          return rates;
        } catch (error) {
          const reason = error instanceof Error ? error.name : 'unknown';
          logger.warn('Rate provider request failed', { provider, reason });
          return null;
        }
      }

      async function buildProviders() {
        const appId = String((await storage.getAppId()) || '').trim();
        /** @type {Array<[string, string]>} */
        const list = [];
        if (appId) {
          list.push(['openexchangerates', OPEN_EXCHANGE_BASE + '?app_id=' + encodeURIComponent(appId)]);
        }
        list.push(['public_api', PUBLIC_API], ['backup_api', BACKUP_API]);
        return list;
      }

      async function runRefresh() {
        for (const [source, url] of await buildProviders()) {
          const rates = await tryProvider(source, url);
          if (rates) {
            await storage.saveRates(rates, source);
            return { success: true, rates, source };
          }
        }
        const cached = await storage.getRates();
        if (cached && cached.rates) return { success: true, rates: cached.rates, source: 'cache' };
        return { success: false };
      }

      function refresh() {
        if (!inFlight) {
          inFlight = runRefresh().finally(() => {
            inFlight = null;
          });
        }
        return inFlight;
      }

      /** @param {unknown} minutes */
      function setupAlarm(minutes) {
        alarms.create(ALARM_NAME, { periodInMinutes: normalizeInterval(minutes) });
      }

      /** @param {{ action?: string, interval?: unknown }} request */
      function handleMessage(request) {
        if (!request) return undefined;
        if (request.action === 'refreshRates') {
          return refresh().catch(() => ({ success: false }));
        }
        if (request.action === 'updateAlarm') {
          setupAlarm(request.interval);
          return Promise.resolve({ success: true });
        }
        return undefined;
      }

      async function onInstalled() {
        await storage.runMigrations();
        const settings = await storage.getSettings();
        setupAlarm(settings.refreshInterval);
        await refresh();
      }

      /** @param {{ name?: string }} alarm */
      function onAlarm(alarm) {
        if (alarm && alarm.name === ALARM_NAME) return refresh();
        return undefined;
      }

      return Object.freeze({ refresh, setupAlarm, handleMessage, onInstalled, onAlarm });
    }

    return { ALARM_NAME, create, validateRates, normalizeInterval };
  }
);
