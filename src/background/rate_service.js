// @ts-check
/**
 * CurrencyExt.rateService - provider chain execution, optional host permission
 * checks, eval-free normalization via CurrencyExt.providers, structured error
 * reporting, connection testing, caching, and alarm scheduling.
 */
((root, factory) => {
  const defaultProviders =
    typeof module === 'object' && module.exports
      ? require('../shared/providers.js')
      : /** @type {any} */ (root.CurrencyExt?.providers);
  const api = factory(defaultProviders);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  ns.rateService = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ DefaultProviders) => {
    const ALARM_NAME = 'refresh_rates';
    const MIN_INTERVAL_MINUTES = 5;
    const DEFAULT_INTERVAL_MINUTES = 60;
    const FETCH_TIMEOUT_MS = 8000;

    /** @param {unknown} minutes */
    function normalizeInterval(minutes) {
      const parsed = Number.parseInt(String(minutes), 10);
      if (!Number.isFinite(parsed)) return DEFAULT_INTERVAL_MINUTES;
      return Math.max(MIN_INTERVAL_MINUTES, parsed);
    }

    /** @param {number} status */
    function classifyHttpStatus(status) {
      if (status === 401 || status === 403) return 'http_401';
      if (status === 429) return 'http_429';
      return 'http_error';
    }

    /** @param {unknown} error */
    function classifyFetchError(error) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        return 'timeout';
      }
      return 'network';
    }

    /**
     * Verifies that a runtime message sender belongs to a top-level extension page
     * of this extension rather than an untrusted webpage content script or external sender.
     * @param {any} sender
     * @param {{ id?: string, getURL?: (path: string) => string } | null | undefined} runtime
     * @returns {boolean}
     */
    function isTrustedSender(sender, runtime) {
      if (!sender || typeof sender !== 'object') return false;
      if (!runtime || typeof runtime.getURL !== 'function') return false;
      if (typeof runtime.id === 'string' && sender.id !== runtime.id) return false;
      const rawBase = runtime.getURL('');
      if (typeof rawBase !== 'string' || !rawBase) return false;
      const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
      if (typeof sender.url !== 'string' || !sender.url.startsWith(base)) return false;
      if (sender.frameId !== undefined && sender.frameId !== 0) return false;
      if (sender.tab && typeof sender.tab.url === 'string' && !sender.tab.url.startsWith(base)) {
        return false;
      }
      return true;
    }

    /**
     * @param {{
     *   fetch: (url: string, init?: any) => Promise<any>,
     *   storage: any,
     *   alarms: { create: (name: string, info: { periodInMinutes: number }) => void },
     *   providers?: any,
     *   permissions?: { contains: (query: { origins: string[] }) => Promise<boolean> } | null,
     *   runtime?: { id?: string, getURL?: (path: string) => string } | null,
     *   logger?: { warn: (...args: any[]) => void },
     *   timeoutMs?: number
     * }} deps
     */
    function create(deps) {
      const { storage, alarms } = deps;
      const providers = deps.providers || DefaultProviders;
      const permissions = deps.permissions || null;
      const runtime = deps.runtime || null;
      const logger = deps.logger || { warn() {} };
      const timeoutMs = deps.timeoutMs || FETCH_TIMEOUT_MS;
      /** @type {Promise<any> | null} */
      let inFlight = null;

      /** @param {any} entry */
      async function hasOriginPermission(entry) {
        if (!entry.requiresOptionalPermission || !permissions) return true;
        try {
          return Boolean(await permissions.contains({ origins: [entry.origin] }));
        } catch {
          return false;
        }
      }

      /** @param {any} entry */
      async function tryProvider(entry) {
        const permitted = await hasOriginPermission(entry);
        if (!permitted) {
          logger.warn('Optional host permission missing for rate provider', {
            provider: entry.id,
            origin: entry.origin
          });
          return { ok: false, error: 'permission_required', provider: entry.id };
        }
        try {
          const response = await deps.fetch(entry.url, {
            headers: entry.headers,
            signal: AbortSignal.timeout(timeoutMs),
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error'
          });
          if (response.redirected || response.type === 'opaqueredirect') {
            logger.warn('Rate provider redirect blocked', { provider: entry.id });
            return { ok: false, error: 'network', provider: entry.id };
          }
          if (!response.ok) {
            const error = classifyHttpStatus(response.status);
            logger.warn('Rate provider returned an error status', {
              provider: entry.id,
              status: response.status
            });
            return { ok: false, error, status: response.status, provider: entry.id };
          }
          const payload = await response.json();
          const rates = providers.extractRates(payload, entry.extractor);
          if (!rates) {
            logger.warn('Rate provider returned an invalid payload', { provider: entry.id });
            return { ok: false, error: 'invalid_payload', provider: entry.id };
          }
          return { ok: true, rates, source: entry.id };
        } catch (error) {
          const code = classifyFetchError(error);
          const reason = error instanceof Error ? error.name : 'unknown';
          logger.warn('Rate provider request failed', { provider: entry.id, reason });
          return { ok: false, error: code, provider: entry.id };
        }
      }

      async function resolveActiveChain() {
        const [settings, secrets] = await Promise.all([
          typeof storage.getSettings === 'function' ? storage.getSettings() : {},
          typeof storage.getProviderSecrets === 'function'
            ? storage.getProviderSecrets()
            : typeof storage.getAppId === 'function'
              ? { openexchangerates: String((await storage.getAppId()) || '').trim() }
              : {}
        ]);
        return providers.buildProviderChain({
          rateProvider: settings.rateProvider || 'auto',
          customApiConfig: settings.customApiConfig || null,
          secrets
        });
      }

      async function runRefresh() {
        const chain = await resolveActiveChain();
        /** @type {{ code: string, provider?: string, status?: number } | null} */
        let primaryFailure = null;

        for (const entry of chain) {
          const result = await tryProvider(entry);
          if (result.ok) {
            await storage.saveRates(result.rates, result.source);
            return {
              success: true,
              rates: result.rates,
              source: result.source,
              warning: primaryFailure
            };
          }
          if (!primaryFailure) {
            primaryFailure = {
              code: String(result.error || 'network'),
              provider: result.provider,
              status: result.status
            };
          }
        }

        if (typeof storage.saveRateError === 'function' && primaryFailure) {
          await storage.saveRateError(primaryFailure);
        }

        const cached = await storage.getRates();
        if (cached?.rates && cached.lastUpdated > 0) {
          return {
            success: true,
            rates: cached.rates,
            source: 'cache',
            error: primaryFailure?.code || 'network'
          };
        }
        return {
          success: false,
          error: primaryFailure?.code || 'network',
          provider: primaryFailure?.provider,
          status: primaryFailure?.status
        };
      }

      function refresh() {
        if (!inFlight) {
          inFlight = runRefresh().finally(() => {
            inFlight = null;
          });
        }
        return inFlight;
      }

      /**
       * Tests a single built-in or draft custom provider without modifying cached rates.
       * @param {{ providerId?: string, customApiConfig?: any, secret?: string }} params
       */
      async function testProvider(params) {
        const providerId = params?.providerId || 'auto';
        const secret = typeof params?.secret === 'string' ? params.secret.trim() : '';

        if (providerId === 'auto') {
          const chain = providers.buildProviderChain({ rateProvider: 'auto' });
          /** @type {{ error: string, status?: number } | null} */
          let firstFailure = null;
          for (const entry of chain) {
            const res = await tryProvider(entry);
            if (res.ok) {
              return {
                ok: true,
                source: res.source,
                count: Object.keys(res.rates).length,
                rates: res.rates
              };
            }
            if (!firstFailure) {
              firstFailure = { error: String(res.error || 'network'), status: res.status };
            }
          }
          return {
            ok: false,
            error: firstFailure?.error || 'network',
            status: firstFailure?.status
          };
        }

        if (providerId === 'custom') {
          const validated = providers.validateCustomConfig(params?.customApiConfig);
          if (!validated.ok) return { ok: false, error: validated.error };
          const cfg = validated.config;
          const entry = providers.buildRequest(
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
          const res = await tryProvider(entry);
          if (!res.ok) return { ok: false, error: res.error, status: res.status };
          return {
            ok: true,
            source: 'custom',
            count: Object.keys(res.rates).length,
            rates: res.rates
          };
        }

        const meta = providers.getProvider(providerId);
        if (!meta) return { ok: false, error: 'unknown_provider' };
        if (meta.requiresKey && !secret) return { ok: false, error: 'missing_api_key' };

        const entry = providers.buildRequest(meta, secret);
        const res = await tryProvider(entry);
        if (!res.ok) return { ok: false, error: res.error, status: res.status };
        return {
          ok: true,
          source: res.source,
          count: Object.keys(res.rates).length,
          rates: res.rates
        };
      }

      /** @param {unknown} minutes */
      function setupAlarm(minutes) {
        alarms.create(ALARM_NAME, { periodInMinutes: normalizeInterval(minutes) });
      }

      /**
       * @param {{ action?: string, interval?: unknown, providerId?: string, customApiConfig?: any, secret?: string }} request
       * @param {any} [sender]
       */
      function handleMessage(request, sender) {
        if (!request) return undefined;
        if (runtime && !isTrustedSender(sender, runtime)) return undefined;
        if (request.action === 'refreshRates') {
          return refresh().catch(() => ({ success: false, error: 'network' }));
        }
        if (request.action === 'updateAlarm') {
          setupAlarm(request.interval);
          return Promise.resolve({ success: true });
        }
        if (request.action === 'testProvider') {
          return testProvider(request).catch(() => ({ ok: false, error: 'network' }));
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

      return Object.freeze({
        refresh,
        testProvider,
        setupAlarm,
        handleMessage,
        onInstalled,
        onAlarm
      });
    }

    return Object.freeze({ ALARM_NAME, create, normalizeInterval, isTrustedSender });
  }
);
