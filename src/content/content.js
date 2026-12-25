// @ts-check
/**
 * Content script entry. Thin glue: load settings and rates, build the engine,
 * hand it to the DOM scanner, and react to storage and SPA navigation events.
 */
(() => {
  const ns = /** @type {any} */ (globalThis).CurrencyExt;
  if (!ns?.storage || !ns.converter || !ns.domScanner) return;
  const { storage, converter, domScanner } = ns;

  /** @type {ReturnType<typeof domScanner.create> | null} */
  let scanner = null;
  /** @type {any} */
  let chip = null;
  let unsubscribe = () => {};
  let dead = false;
  let initSeq = 0;

  function teardownScanner() {
    if (scanner) scanner.stop();
    scanner = null;
  }

  function teardownChip() {
    if (chip) chip.stop();
    chip = null;
  }

  function teardown() {
    teardownScanner();
    teardownChip();
  }

  /** @param {unknown} error */
  function handleFailure(error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Extension context invalidated') || message.includes('context unloaded')) {
      dead = true;
      unsubscribe();
      teardown();
      return;
    }
    console.warn('[Currency Converter] init failed:', error);
  }

  async function init() {
    if (dead) return;
    const seq = ++initSeq;
    try {
      const [settings, ratesRecord] = await Promise.all([
        storage.getSettings(),
        storage.getRates()
      ]);
      if (dead || seq !== initSeq) return;
      if (!settings.enabled) {
        teardown();
        return;
      }

      if (ns.selectionChip && settings.selectionChip !== false) {
        const chipEngine = converter.compile({
          settings: { ...settings, enabledCurrencies: null, minimumAmount: 0 },
          rates: ratesRecord.rates
        });
        const isEn = settings.language === 'en';
        const copyLabel = isEn ? 'Copy' : 'Копировать';
        const copiedLabel = isEn ? 'Copied' : 'Скопировано';
        if (chip) {
          chip.update({ engine: chipEngine, copyLabel, copiedLabel });
        } else {
          chip = ns.selectionChip.create({
            document,
            engine: chipEngine,
            copyLabel,
            copiedLabel
          });
          chip.start();
        }
      } else {
        teardownChip();
      }

      const hostname = window.location.hostname || '';
      if (!storage.isSiteActive(hostname, settings)) {
        teardownScanner();
        return;
      }
      const engine = converter.compile({ settings, rates: ratesRecord.rates });
      if (scanner) {
        scanner.update({ engine, throttleMs: settings.throttleMs });
      } else {
        scanner = domScanner.create({ document, engine, throttleMs: settings.throttleMs });
        scanner.start();
      }
    } catch (error) {
      handleFailure(error);
    }
  }

  function requestRescan() {
    if (scanner) scanner.requestRescan();
  }

  unsubscribe = storage.onContentRelevantChange(() => {
    init();
  });

  window.addEventListener('yt-navigate-finish', requestRescan);
  window.addEventListener('popstate', requestRescan);

  const extApi = /** @type {any} */ (globalThis).browser ?? /** @type {any} */ (globalThis).chrome;
  extApi?.runtime?.onMessage?.addListener(
    (
      /** @type {any} */ request,
      /** @type {any} */ sender,
      /** @type {(response: any) => void} */ sendResponse
    ) => {
      if (window !== window.top) return false;
      if (extApi.runtime?.id && sender?.id && sender.id !== extApi.runtime.id) return false;
      if (request && request.action === 'getPageDomain') {
        sendResponse({ domain: storage.normalizeDomain(window.location.hostname) || '' });
      }
      return false;
    }
  );

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
