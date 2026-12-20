// @ts-check
/**
 * CurrencyExt.popup - Popup UI controller owning global toggle, per-site
 * Pause/Resume card, localized target currency selection, and Quick Calculator.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  ns.popup = api;

  const isBrowserExtensionPage =
    typeof document !== 'undefined' &&
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime && chrome.storage) &&
    !(typeof module === 'object' && module.exports);

  if (isBrowserExtensionPage) {
    const boot = () => {
      api
        .initPopup({
          document,
          window,
          storage: ns.storage,
          converter: ns.converter,
          i18n: ns.i18n,
          currencies: ns.currencies,
          runtime: chrome.runtime,
          tabs: chrome.tabs,
          clipboard: navigator.clipboard
        })
        .catch((err) => console.warn('[Popup] init failed:', err));
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
      boot();
    }
  }
})(/** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this), () => {
  /**
   * Queries the active tab's hostname using `activeTab` URL or content-script `getPageDomain`.
   * @param {any} tabs
   * @param {any} runtime
   * @param {any} storage
   * @returns {Promise<{ kind: 'web' | 'system', domain: string | null }>}
   */
  async function resolveActiveSite(tabs, runtime, storage) {
    if (!tabs || typeof tabs.query !== 'function') {
      return { kind: 'system', domain: null };
    }
    try {
      const list = await tabs.query({ active: true, currentWindow: true });
      const tab = Array.isArray(list) ? list[0] : null;
      if (!tab) return { kind: 'system', domain: null };

      if (typeof tab.url === 'string' && tab.url.length > 0) {
        const domain = storage.normalizeDomain(tab.url);
        return domain ? { kind: 'web', domain } : { kind: 'system', domain: null };
      }

      if (typeof tab.id === 'number' && typeof tabs.sendMessage === 'function') {
        const reply = await new Promise((resolve) => {
          tabs.sendMessage(tab.id, { action: 'getPageDomain' }, (/** @type {any} */ resp) => {
            if (runtime?.lastError) {
              resolve(null);
              return;
            }
            resolve(resp || null);
          });
        });
        const domain = reply?.domain ? storage.normalizeDomain(reply.domain) : null;
        if (domain) return { kind: 'web', domain };
      }
    } catch {
      // Restricted or closed tab
    }
    return { kind: 'system', domain: null };
  }

  /**
   * @param {{
   *   document: any,
   *   window: any,
   *   storage: any,
   *   converter: any,
   *   i18n: any,
   *   currencies: any,
   *   runtime: any,
   *   tabs?: any,
   *   clipboard?: any
   * }} deps
   */
  async function initPopup(deps) {
    const { document, storage, converter, i18n, currencies, runtime, tabs, clipboard } = deps;

    const toggle = document.getElementById('toggleEnabled');
    const brandBadge = document.getElementById('brandBadge');
    const targetSelect = document.getElementById('popupTargetCurrency');
    const siteDomainEl = document.getElementById('currentSiteDomain');
    const siteBadgeEl = document.getElementById('currentSiteBadge');
    const siteHintEl = document.getElementById('currentSiteHint');
    const toggleSiteBtn = document.getElementById('toggleSiteBtn');
    const info = document.getElementById('lastUpdated');
    const rateSource = document.getElementById('rateSource');
    const syncStatusDot = document.getElementById('syncStatusDot');
    const syncErrorBanner = document.getElementById('syncErrorBanner');
    const syncErrorText = document.getElementById('syncErrorText');
    const rateAttributionLink = document.getElementById('rateAttributionLink');
    const versionBadge = document.getElementById('versionBadge');
    const refreshBtn = document.getElementById('refreshBtn');
    const syncIcon = document.getElementById('syncIcon');
    const optionsBtn = document.getElementById('optionsBtn');

    const calcInput = document.getElementById('calcInput');
    const calcPrefix = document.getElementById('calcPrefix');
    const calcResult = document.getElementById('calcResult');
    const calcRateHint = document.getElementById('calcRateHint');
    const calcSwapBtn = document.getElementById('calcSwapBtn');
    const calcSwapText = document.getElementById('calcSwapText');
    const calcPasteBtn = document.getElementById('calcPasteBtn');
    const calcCopyBtn = document.getElementById('calcCopyBtn');
    const copyBtnText = document.getElementById('copyBtnText');

    if (versionBadge && runtime && typeof runtime.getManifest === 'function') {
      const manifestVersion = runtime.getManifest()?.version;
      if (manifestVersion) versionBadge.textContent = `v${manifestVersion}`;
    }

    let [settings, ratesData, siteState] = await Promise.all([
      storage.getSettings(),
      storage.getRates(),
      resolveActiveSite(tabs, runtime, storage)
    ]);

    const lang = settings.language || 'ru';
    let isSwapped = false;
    /** @type {any} */
    let copyTimer = null;
    let engine = converter.compile({ settings, rates: ratesData.rates });

    i18n.applyTheme(settings.theme || 'system', document);
    i18n.applyI18n(lang, document);
    i18n.populateTargetCurrencySelect(targetSelect, lang, settings.targetCurrency);
    toggle.checked = settings.enabled !== false;

    function syncBrandBadge() {
      if (brandBadge) brandBadge.textContent = currencies.getSymbol(settings.targetCurrency);
    }

    function renderSiteCard() {
      if (siteState.kind !== 'web' || !siteState.domain) {
        siteDomainEl.textContent = i18n.t(lang, 'systemTab');
        siteBadgeEl.className = 'badge badge-system';
        siteBadgeEl.textContent = i18n.t(lang, 'notSupported');
        toggleSiteBtn.disabled = true;
        toggleSiteBtn.textContent = i18n.t(lang, 'pause');
        if (siteHintEl) siteHintEl.hidden = false;
        return;
      }

      if (siteHintEl) siteHintEl.hidden = true;
      siteDomainEl.textContent = siteState.domain;
      const ignored = storage.isDomainIgnored(siteState.domain, settings.ignoredSites);
      toggleSiteBtn.disabled = false;
      toggleSiteBtn.textContent = i18n.t(lang, ignored ? 'resume' : 'pause');

      if (ignored) {
        siteBadgeEl.className = 'badge badge-paused';
        siteBadgeEl.textContent = i18n.t(lang, 'paused');
      } else if (!settings.enabled) {
        siteBadgeEl.className = 'badge badge-paused';
        siteBadgeEl.textContent = i18n.t(lang, 'globalDisabled');
      } else {
        siteBadgeEl.className = 'badge badge-active';
        siteBadgeEl.textContent = i18n.t(lang, 'active');
      }
    }

    /** @param {{ code?: string, status?: number } | null} errInfo */
    function renderSyncError(errInfo) {
      if (!syncErrorBanner || !syncErrorText) return;
      if (!errInfo || !errInfo.code) {
        syncErrorBanner.hidden = true;
        syncErrorText.textContent = '';
        return;
      }
      syncErrorText.textContent = i18n.formatSyncError(errInfo.code, lang, errInfo.status);
      syncErrorBanner.hidden = false;
    }

    function renderSyncStatus(warningInfo = null) {
      const activeSource = ratesData?.source || 'default';
      if (rateAttributionLink) {
        rateAttributionLink.hidden =
          activeSource !== 'open_er_api' && activeSource !== 'public_api';
      }

      if (!ratesData || !ratesData.lastUpdated) {
        info.textContent = i18n.t(lang, 'neverUpdated');
        rateSource.textContent = '';
        if (syncStatusDot) syncStatusDot.className = 'status-dot status-dot-idle';
        renderSyncError(ratesData?.lastError || warningInfo);
        return;
      }

      info.textContent = i18n.formatRelativeTime(ratesData.lastUpdated, lang);
      const srcLabel = i18n.formatRateSource(activeSource, lang);
      const errInfo = warningInfo || ratesData?.lastError || null;
      rateSource.textContent = `${i18n.t(lang, 'rateSource')}: ${srcLabel}`;
      if (syncStatusDot) {
        syncStatusDot.className = errInfo ? 'status-dot status-dot-warning' : 'status-dot';
      }
      renderSyncError(errInfo);
    }

    function renderDefaultSwapPair() {
      const target = settings.targetCurrency || 'RUB';
      const primary = target === 'USD' ? 'EUR' : 'USD';
      const from = isSwapped ? target : primary;
      const to = isSwapped ? primary : target;
      calcSwapText.textContent = `${from} → ${to}`;
      calcPrefix.textContent = currencies.getSymbol(from);
    }

    function recalcQuickCalc() {
      const res = engine.evaluate(calcInput.value, {
        ignoreEnabledFilter: true,
        swapped: isSwapped
      });
      if (res.ok) {
        calcSwapText.textContent = res.directionLabel;
        calcPrefix.textContent = res.fromSymbol;
        calcResult.textContent = res.formatted;
        if (calcRateHint) {
          const fromRate = ratesData?.rates?.[res.from];
          const toRate = ratesData?.rates?.[res.to];
          if (fromRate > 0 && toRate > 0) {
            const unitRate = toRate / fromRate;
            const formattedRate = unitRate >= 1 ? unitRate.toFixed(2) : unitRate.toFixed(4);
            calcRateHint.textContent = `1 ${res.from} = ${formattedRate} ${res.to}`;
          } else {
            calcRateHint.textContent = '';
          }
        }
      } else {
        renderDefaultSwapPair();
        calcResult.textContent = '—';
        if (calcRateHint) calcRateHint.textContent = '';
      }
    }

    /** @param {'copied' | 'copyFailed'} key @param {'btn-secondary' | 'btn-danger'} variant */
    function flashCopyButton(key, variant) {
      copyBtnText.textContent = i18n.t(lang, key);
      calcCopyBtn.classList.remove('btn-primary', 'btn-secondary', 'btn-danger');
      calcCopyBtn.classList.add(variant);
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copyBtnText.textContent = i18n.t(lang, 'copy');
        calcCopyBtn.classList.remove('btn-secondary', 'btn-danger');
        calcCopyBtn.classList.add('btn-primary');
      }, 1500);
    }

    toggle.addEventListener('change', async () => {
      settings = { ...settings, enabled: Boolean(toggle.checked) };
      await storage.saveSettings({ enabled: settings.enabled });
      renderSiteCard();
    });

    toggleSiteBtn.addEventListener('click', async () => {
      if (siteState.kind !== 'web' || !siteState.domain) return;
      const toggled = storage.toggleIgnoredDomain(siteState.domain, settings.ignoredSites);
      settings = { ...settings, ignoredSites: toggled.ignoredSites };
      await storage.saveSettings({ ignoredSites: toggled.ignoredSites });
      renderSiteCard();
    });

    targetSelect.addEventListener('change', async () => {
      const nextTarget = targetSelect.value || 'RUB';
      settings = { ...settings, targetCurrency: nextTarget };
      engine = converter.compile({ settings, rates: ratesData.rates });
      syncBrandBadge();
      await storage.saveSettings({ targetCurrency: nextTarget });
      recalcQuickCalc();
    });

    refreshBtn.addEventListener('click', () => {
      info.textContent = i18n.t(lang, 'syncing');
      refreshBtn.disabled = true;
      if (syncIcon) syncIcon.classList.add('animate-spin');

      runtime.sendMessage({ action: 'refreshRates' }, async (/** @type {any} */ response) => {
        const err = runtime.lastError;
        refreshBtn.disabled = false;
        if (syncIcon) syncIcon.classList.remove('animate-spin');

        if (!err && response && response.success) {
          ratesData = await storage.getRates();
          engine = converter.compile({ settings, rates: ratesData.rates });
          renderSyncStatus(response.warning || (response.error ? { code: response.error } : null));
          recalcQuickCalc();
        } else {
          if (syncStatusDot) syncStatusDot.className = 'status-dot status-dot-error';
          info.textContent = i18n.t(lang, 'updateFailed');
          renderSyncError(
            response?.error
              ? { code: response.error, status: response.status }
              : { code: 'network' }
          );
        }
      });
    });

    optionsBtn.addEventListener('click', async () => {
      await storage.setTargetOptionsTab('general');
      if (runtime && typeof runtime.openOptionsPage === 'function') {
        runtime.openOptionsPage();
      }
    });

    if (rateSource) {
      rateSource.addEventListener('click', async () => {
        await storage.setTargetOptionsTab('sites');
        if (runtime && typeof runtime.openOptionsPage === 'function') {
          runtime.openOptionsPage();
        }
      });
    }

    calcSwapBtn.addEventListener('click', () => {
      isSwapped = !isSwapped;
      recalcQuickCalc();
    });

    for (const pill of Array.from(document.querySelectorAll('.preset-pill'))) {
      pill.addEventListener('click', () => {
        calcInput.value = pill.getAttribute('data-preset') || '';
        recalcQuickCalc();
      });
    }

    calcPasteBtn.addEventListener('click', async () => {
      try {
        if (!clipboard || typeof clipboard.readText !== 'function') {
          calcInput.focus();
          return;
        }
        const text = await clipboard.readText();
        if (text) {
          calcInput.value = text.trim();
          recalcQuickCalc();
        }
      } catch {
        calcInput.focus();
      }
    });

    calcCopyBtn.addEventListener('click', async () => {
      const textToCopy = (calcResult.textContent || '').trim();
      if (!textToCopy || textToCopy === '—') return;
      try {
        if (!clipboard || typeof clipboard.writeText !== 'function') {
          throw new Error('Clipboard unavailable');
        }
        await clipboard.writeText(textToCopy);
        flashCopyButton('copied', 'btn-secondary');
      } catch {
        flashCopyButton('copyFailed', 'btn-danger');
      }
    });

    calcInput.addEventListener('input', recalcQuickCalc);

    storage.onContentRelevantChange(async () => {
      settings = await storage.getSettings();
      toggle.checked = settings.enabled !== false;
      renderSiteCard();
    });

    syncBrandBadge();
    renderSiteCard();
    renderSyncStatus();
    recalcQuickCalc();
  }

  return Object.freeze({ initPopup, resolveActiveSite });
});
