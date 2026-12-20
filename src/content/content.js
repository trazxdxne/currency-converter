// @ts-check
/**
 * Content script entry. Thin glue: load settings and rates, build the engine,
 * hand it to the DOM scanner, and react to storage and page events.
 */
(function () {
  'use strict';

  const ns = /** @type {any} */ (globalThis).CurrencyExt;
  if (!ns || !ns.storage || !ns.converter || !ns.domScanner) return;
  const { storage, converter, domScanner } = ns;

  /** @type {ReturnType<typeof domScanner.create> | null} */
  let scanner = null;
  let unsubscribe = () => {};
  let dead = false;

  function teardown() {
    if (scanner) scanner.stop();
    scanner = null;
  }

  /** @param {unknown} error */
  function handleFailure(error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Extension context invalidated')) {
      dead = true;
      unsubscribe();
      teardown();
      return;
    }
    console.warn('[Currency Converter] init failed:', error);
  }

  async function init() {
    if (dead) return;
    try {
      const [settings, ratesRecord] = await Promise.all([storage.getSettings(), storage.getRates()]);
      const hostname = window.location.hostname || '';
      if (!settings.enabled || storage.isDomainIgnored(hostname, settings.ignoredSites)) {
        teardown();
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

  /** @param {Event} event */
  function onInteraction(event) {
    const target = /** @type {Element | null} */ (event.target);
    if (!target || !target.closest) return;
    const selector =
      event.type === 'click'
        ? 'button, [role="button"], a, input[type="button"], input[type="submit"]'
        : 'input, select';
    if (target.closest(selector)) requestRescan();
  }

  unsubscribe = storage.onContentRelevantChange(() => {
    init();
  });

  window.addEventListener('yt-navigate-finish', requestRescan);
  window.addEventListener('popstate', requestRescan);
  document.addEventListener('click', onInteraction, true);
  document.addEventListener('input', onInteraction, true);
  document.addEventListener('change', onInteraction, true);

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request && request.action === 'getPageDomain') {
      sendResponse({ domain: storage.normalizeDomain(window.location.hostname) || '' });
    }
    return false;
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
