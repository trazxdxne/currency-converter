// @ts-check
/**
 * CurrencyExt.options - Options page UI controller owning WAI-ARIA tabs,
 * source-currency chips (Reset vs Clear), Scanner & Filtering controls,
 * masked local-only appId secret, Live Sandbox, and error-safe autosave.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  ns.options = api;

  const isBrowserExtensionPage =
    typeof document !== 'undefined' &&
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime && chrome.storage) &&
    !(typeof module === 'object' && module.exports);

  if (isBrowserExtensionPage) {
    const boot = () => {
      api
        .initOptions({
          document,
          window,
          storage: ns.storage,
          converter: ns.converter,
          i18n: ns.i18n,
          currencies: ns.currencies,
          runtime: chrome.runtime
        })
        .catch((err) => console.warn('[Options] init failed:', err));
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
      boot();
    }
  }
})(/** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this), () => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /** @param {any} doc */
  function clearChildren(doc) {
    while (doc?.firstChild) doc.removeChild(doc.firstChild);
  }

  /** @param {any} doc */
  function createCloseIcon(doc) {
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M18 6 6 18M6 6l12 12');
    svg.appendChild(path);
    return svg;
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
   *   saveDebounceMs?: number
   * }} deps
   */
  async function initOptions(deps) {
    const { document, window, storage, converter, i18n, currencies, runtime } = deps;
    const debounceMs = Number.isFinite(deps.saveDebounceMs) ? Number(deps.saveDebounceMs) : 300;

    const brandBadge = document.getElementById('optionsBrandBadge');
    const themeSelect = document.getElementById('theme');
    const langSelect = document.getElementById('language');
    const targetCurrencySelect = document.getElementById('targetCurrency');
    const modeAppendRadio = document.getElementById('modeAppend');
    const modeReplaceRadio = document.getElementById('modeReplace');
    const radioCardAppend = document.getElementById('radioCardAppend');
    const radioCardReplace = document.getElementById('radioCardReplace');
    const assumeDollarCheckbox = document.getElementById('assumeDollarIsUSD');

    const roundingSelect = document.getElementById('rounding');
    const roundingDirectionSelect = document.getElementById('roundingDirection');
    const smartOptionsRow = document.getElementById('smartOptionsRow');
    const smartThresholdSelect = document.getElementById('smartThreshold');
    const smartStyleSelect = document.getElementById('smartStyle');
    const thousandSeparatorSelect = document.getElementById('thousandSeparator');
    const decimalSeparatorSelect = document.getElementById('decimalSeparator');

    const minimumAmountInput = document.getElementById('minimumAmount');
    const throttleMsSelect = document.getElementById('throttleMs');
    const newDomainInput = document.getElementById('newDomainInput');
    const addDomainBtn = document.getElementById('addDomainBtn');
    const domainChipsContainer = document.getElementById('domainChipsContainer');
    const customList = document.getElementById('customCurrenciesList');
    const addCurrencyBtn = document.getElementById('addCurrencyBtn');
    const appIdInput = document.getElementById('appId');
    const toggleAppIdBtn = document.getElementById('toggleAppIdBtn');
    const refreshIntervalSelect = document.getElementById('refreshInterval');

    const sourceChipsContainer = document.getElementById('sourceCurrenciesChipsContainer');
    const sourceCurrenciesSelect = document.getElementById('sourceCurrenciesSelect');
    const manualCurrencyInput = document.getElementById('manualCurrencyInput');
    const addSourceCurrencyBtn = document.getElementById('addSourceCurrencyBtn');
    const presetPopularBtn = document.getElementById('presetPopularBtn');
    const presetResetBtn = document.getElementById('presetResetBtn');
    const presetAllBtn = document.getElementById('presetAllBtn');
    const presetClearBtn = document.getElementById('presetClearBtn');

    const liveTestInput = document.getElementById('liveTestInput');
    const livePriceSpan = document.getElementById('livePriceSpan');
    const livePreviewSrc = document.getElementById('livePreviewSrc');
    const livePreviewTarget = document.getElementById('livePreviewTarget');

    const saveIndicator = document.getElementById('optionsSaveIndicator');
    const saveStatusText = document.getElementById('saveStatusText');
    const tabList = document.querySelector('[role="tablist"]');
    const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
    const tabPanels = Array.from(document.querySelectorAll('.tab-panel'));

    let [currentSettings, ratesData, initialAppId] = await Promise.all([
      storage.getSettings(),
      storage.getRates(),
      storage.getAppId()
    ]);

    let lastSavedAppId = String(initialAppId || '').trim();
    let lastSavedInterval = Number(currentSettings.refreshInterval) || 60;
    /** @type {string[]} */
    let enabledCurrenciesList = [];
    /** @type {any} */
    let autoSaveTimer = null;

    const activeLang = () => langSelect.value || currentSettings.language || 'ru';

    /** @param {'saved' | 'saving' | 'error'} state */
    function setSaveState(state) {
      const key = state === 'saving' ? 'saving' : state === 'error' ? 'saveFailed' : 'autosaved';
      saveIndicator.dataset.state = state;
      saveIndicator.setAttribute('data-state', state);
      saveStatusText.textContent = i18n.t(activeLang(), key);
    }

    /** @param {string} rawTab @param {boolean} [moveFocus] */
    function switchTab(rawTab, moveFocus = false) {
      const normalized = rawTab === 'advanced' ? 'sites' : rawTab;
      if (!tabBtns.some((b) => b.getAttribute('data-tab') === normalized)) return;

      for (const btn of tabBtns) {
        const isActive = btn.getAttribute('data-tab') === normalized;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.setAttribute('tabindex', isActive ? '0' : '-1');
        if (isActive && moveFocus && typeof btn.focus === 'function') btn.focus();
      }
      for (const panel of tabPanels) {
        const isActive = panel.id === `panel-${normalized}`;
        panel.classList.toggle('active', isActive);
        panel.hidden = !isActive;
      }
    }

    function setupTabs() {
      for (const btn of tabBtns) {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-tab') || 'general';
          switchTab(tab, false);
          if (window.location) window.location.hash = tab;
        });
      }
      if (tabList) {
        tabList.addEventListener('keydown', (/** @type {any} */ e) => {
          const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
          if (!keys.includes(e.key)) return;
          e.preventDefault();
          const currentIdx = Math.max(
            0,
            tabBtns.findIndex((b) => b.getAttribute('aria-selected') === 'true')
          );
          let nextIdx = currentIdx;
          if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabBtns.length;
          else if (e.key === 'ArrowLeft')
            nextIdx = (currentIdx - 1 + tabBtns.length) % tabBtns.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = tabBtns.length - 1;

          const nextTab = tabBtns[nextIdx].getAttribute('data-tab') || 'general';
          switchTab(nextTab, true);
          if (window.location) window.location.hash = nextTab;
        });
      }
      window.addEventListener('hashchange', () => {
        const hashTab = String(window.location.hash || '')
          .replace('#', '')
          .trim();
        if (hashTab) switchTab(hashTab, false);
      });
    }

    function syncBrandAndVisibility() {
      if (brandBadge) {
        brandBadge.textContent = currencies.getSymbol(targetCurrencySelect.value || 'RUB');
      }
      radioCardAppend.classList.toggle('active', Boolean(modeAppendRadio.checked));
      radioCardReplace.classList.toggle('active', !modeAppendRadio.checked);
      if (smartOptionsRow) {
        smartOptionsRow.style.display = roundingSelect.value === 'smart' ? 'grid' : 'none';
      }
    }

    function getDomainsFromChips() {
      return Array.from(domainChipsContainer.querySelectorAll('.chip'))
        .map((chip) => chip.getAttribute('data-domain') || '')
        .filter(Boolean);
    }

    /** @param {string} rawDomain */
    function addDomainChip(rawDomain) {
      const domain = storage.normalizeDomain(rawDomain);
      if (!domain || getDomainsFromChips().includes(domain)) return false;

      const chip = document.createElement('span');
      chip.className = 'chip font-mono';
      chip.setAttribute('data-domain', domain);

      const label = document.createElement('span');
      label.textContent = domain;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute(
        'aria-label',
        i18n.t(activeLang(), 'removeItemAria', { item: domain })
      );
      removeBtn.textContent = '\u00D7';
      removeBtn.addEventListener('click', () => {
        chip.remove();
        triggerAutoSave();
      });

      chip.append(label, removeBtn);
      domainChipsContainer.appendChild(chip);
      return true;
    }

    function getCustomCurrenciesFromUI() {
      /** @type {Array<{ code: string, symbol: string }>} */
      const list = [];
      for (const row of Array.from(customList.querySelectorAll('.currency-row'))) {
        const code = currencies.normalizeCurrencyCode(row.querySelector('.curr-code').value);
        const symbol = String(row.querySelector('.curr-sym').value || '').trim();
        if (code && symbol) list.push({ code, symbol });
      }
      return list;
    }

    /** @param {string} [code] @param {string} [symbol] */
    function renderCustomCurrencyRow(code = '', symbol = '') {
      const row = document.createElement('div');
      row.className = 'currency-row';

      const codeInput = document.createElement('input');
      codeInput.type = 'text';
      codeInput.className = 'curr-code font-mono';
      codeInput.value = code;
      codeInput.maxLength = 5;
      codeInput.placeholder = i18n.t(activeLang(), 'codePlaceholder');
      codeInput.setAttribute('aria-label', i18n.t(activeLang(), 'codePlaceholder'));
      codeInput.autocomplete = 'off';

      const symbolInput = document.createElement('input');
      symbolInput.type = 'text';
      symbolInput.className = 'curr-sym font-mono';
      symbolInput.value = symbol;
      symbolInput.placeholder = i18n.t(activeLang(), 'symPlaceholder');
      symbolInput.setAttribute('aria-label', i18n.t(activeLang(), 'symPlaceholder'));
      symbolInput.autocomplete = 'off';

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn-remove-curr';
      removeBtn.setAttribute(
        'aria-label',
        i18n.t(activeLang(), 'removeItemAria', { item: code || 'currency' })
      );
      removeBtn.appendChild(createCloseIcon(document));

      const onEdit = () => {
        triggerAutoSave();
        updateLiveSandbox();
      };
      removeBtn.addEventListener('click', () => {
        row.remove();
        onEdit();
      });
      codeInput.addEventListener('input', onEdit);
      symbolInput.addEventListener('input', onEdit);

      row.append(codeInput, symbolInput, removeBtn);
      customList.appendChild(row);
    }

    function updateSourceCurrenciesDropdown() {
      const lang = activeLang();
      clearChildren(sourceCurrenciesSelect);

      const placeholderOpt = document.createElement('option');
      placeholderOpt.setAttribute('value', '');
      placeholderOpt.value = '';
      placeholderOpt.textContent = i18n.t(lang, 'addCurrencyPlaceholder');
      sourceCurrenciesSelect.appendChild(placeholderOpt);

      for (const item of currencies.listSelectableCurrencies(lang)) {
        if (enabledCurrenciesList.includes(item.code)) continue;
        const opt = document.createElement('option');
        opt.setAttribute('value', item.code);
        opt.value = item.code;
        opt.textContent = item.label;
        sourceCurrenciesSelect.appendChild(opt);
      }
      i18n.setSelectValue(sourceCurrenciesSelect, '');
    }

    function renderSourceCurrencyChips() {
      clearChildren(sourceChipsContainer);
      for (const code of enabledCurrenciesList) {
        const chip = document.createElement('span');
        chip.className = 'chip font-mono';
        chip.setAttribute('data-currency-code', code);

        const textSpan = document.createElement('span');
        textSpan.textContent = code;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'chip-remove';
        removeBtn.setAttribute(
          'aria-label',
          i18n.t(activeLang(), 'removeItemAria', { item: code })
        );
        removeBtn.textContent = '\u00D7';
        removeBtn.addEventListener('click', () => {
          enabledCurrenciesList = enabledCurrenciesList.filter((c) => c !== code);
          renderSourceCurrencyChips();
          triggerAutoSave();
          updateLiveSandbox();
        });

        chip.append(textSpan, removeBtn);
        sourceChipsContainer.appendChild(chip);
      }
      updateSourceCurrenciesDropdown();
    }

    /** @param {string} rawCode */
    function addSourceCurrency(rawCode) {
      const code = currencies.normalizeCurrencyCode(rawCode);
      if (!code || enabledCurrenciesList.includes(code)) return;
      enabledCurrenciesList = [...enabledCurrenciesList, code];
      renderSourceCurrencyChips();
      triggerAutoSave();
      updateLiveSandbox();
    }

    function buildDraftSettings() {
      const rawMin = Number.parseFloat(minimumAmountInput.value);
      const minAmount = Number.isFinite(rawMin) && rawMin >= 0 ? rawMin : 0;
      const throttle = Number.parseInt(throttleMsSelect.value, 10) || 150;
      return {
        theme: themeSelect.value || 'system',
        language: activeLang(),
        targetCurrency: targetCurrencySelect.value || 'RUB',
        displayMode: modeReplaceRadio.checked ? 'replace' : 'append',
        rounding: roundingSelect.value || '0',
        roundingDirection: roundingDirectionSelect.value || 'round',
        smartThreshold: Number.parseInt(smartThresholdSelect.value, 10) || 100000,
        smartStyle: smartStyleSelect.value || 'classic',
        thousandSeparator: thousandSeparatorSelect.value ?? ' ',
        decimalSeparator: decimalSeparatorSelect.value || ',',
        minimumAmount: minAmount,
        throttleMs: throttle,
        refreshInterval: Math.max(5, Number.parseInt(refreshIntervalSelect.value, 10) || 60),
        assumeDollarIsUSD: Boolean(assumeDollarCheckbox.checked),
        ignoredSites: getDomainsFromChips(),
        customCurrencies: getCustomCurrenciesFromUI(),
        enabledCurrencies: [...enabledCurrenciesList]
      };
    }

    function updateLiveSandbox() {
      const rawText = String(liveTestInput.value || '').trim();
      if (!rawText) {
        livePriceSpan.textContent = '—';
        livePreviewSrc.textContent = '—';
        livePreviewTarget.textContent = '—';
        return;
      }

      const draft = buildDraftSettings();
      const lang = draft.language;
      const engine = converter.compile({ settings: draft, rates: ratesData.rates });
      const res = engine.evaluate(rawText, { ignoreEnabledFilter: false });

      if (!res.ok) {
        livePriceSpan.textContent = rawText;
        livePriceSpan.classList.add('cur-conv-muted');
        livePreviewTarget.textContent = '—';
        if (res.reason === 'disabled_currency') {
          livePreviewSrc.textContent = i18n.t(lang, 'sandboxDisabledCurrency', { code: res.from });
        } else if (res.reason === 'no_currency') {
          livePreviewSrc.textContent = i18n.t(lang, 'sandboxNoCurrency');
        } else {
          livePreviewSrc.textContent = i18n.t(lang, 'sandboxInvalidInput');
        }
        return;
      }

      livePriceSpan.textContent = res.preview;
      livePriceSpan.classList.toggle('cur-conv-muted', Boolean(res.filteredByMinimum));
      livePreviewSrc.textContent = `${res.amount} ${res.from}`;
      livePreviewTarget.textContent = res.filteredByMinimum
        ? i18n.t(lang, 'sandboxBelowMinimum', { min: draft.minimumAmount })
        : res.formatted;
    }

    /** @param {Record<string, any>} payload */
    async function sendRuntimeMessage(payload) {
      if (!runtime || typeof runtime.sendMessage !== 'function') return;
      await Promise.resolve(runtime.sendMessage(payload));
    }

    function triggerAutoSave() {
      setSaveState('saving');
      if (autoSaveTimer) clearTimeout(autoSaveTimer);

      autoSaveTimer = setTimeout(async () => {
        try {
          const draft = buildDraftSettings();
          const nextAppId = String(appIdInput.value || '').trim();
          const appIdChanged = nextAppId !== lastSavedAppId;
          const intervalChanged = draft.refreshInterval !== lastSavedInterval;

          await storage.saveSettings(draft);
          if (appIdChanged) {
            await storage.saveAppId(nextAppId);
            lastSavedAppId = nextAppId;
          }
          currentSettings = { ...currentSettings, ...draft };

          if (intervalChanged) {
            await sendRuntimeMessage({ action: 'updateAlarm', interval: draft.refreshInterval });
            lastSavedInterval = draft.refreshInterval;
          }
          if (appIdChanged) {
            await sendRuntimeMessage({ action: 'refreshRates' });
          }
          setSaveState('saved');
        } catch (err) {
          console.warn('[Options] autosave failed:', err);
          setSaveState('error');
        }
      }, debounceMs);
    }

    function syncAppIdToggleButton() {
      const revealed = appIdInput.getAttribute('type') === 'text';
      toggleAppIdBtn.setAttribute('aria-pressed', revealed ? 'true' : 'false');
      toggleAppIdBtn.textContent = i18n.t(activeLang(), revealed ? 'hideAppId' : 'showAppId');
    }

    /** @param {Record<string, any>} settings */
    function populateFormattingControls(settings) {
      i18n.setSelectValue(roundingSelect, settings.rounding || '0');
      i18n.setSelectValue(roundingDirectionSelect, settings.roundingDirection || 'round');
      i18n.setSelectValue(smartThresholdSelect, String(settings.smartThreshold || 100000));
      i18n.setSelectValue(smartStyleSelect, settings.smartStyle || 'classic');
      i18n.setSelectValue(
        thousandSeparatorSelect,
        settings.thousandSeparator !== undefined ? settings.thousandSeparator : ' '
      );
      i18n.setSelectValue(decimalSeparatorSelect, settings.decimalSeparator || ',');
      minimumAmountInput.value = String(settings.minimumAmount ?? 0);
      i18n.setSelectValue(throttleMsSelect, String(settings.throttleMs ?? 150));
      i18n.setSelectValue(refreshIntervalSelect, String(settings.refreshInterval || 60));
    }

    /** @param {Record<string, any>} settings */
    function populateForm(settings) {
      const lang = settings.language || 'ru';
      i18n.applyTheme(settings.theme || 'system', document);
      i18n.applyI18n(lang, document);

      i18n.setSelectValue(themeSelect, settings.theme || 'system');
      i18n.setSelectValue(langSelect, lang);
      i18n.populateTargetCurrencySelect(
        targetCurrencySelect,
        lang,
        settings.targetCurrency || 'RUB'
      );

      modeReplaceRadio.checked = settings.displayMode === 'replace';
      modeAppendRadio.checked = settings.displayMode !== 'replace';
      assumeDollarCheckbox.checked = settings.assumeDollarIsUSD !== false;

      populateFormattingControls(settings);
      appIdInput.value = lastSavedAppId;
      syncAppIdToggleButton();

      enabledCurrenciesList = Array.isArray(settings.enabledCurrencies)
        ? [...settings.enabledCurrencies]
        : [...currencies.DEFAULT_ENABLED_CURRENCIES];
      renderSourceCurrencyChips();

      clearChildren(domainChipsContainer);
      for (const d of settings.ignoredSites || []) addDomainChip(d);

      clearChildren(customList);
      for (const item of settings.customCurrencies || []) {
        renderCustomCurrencyRow(item.code, item.symbol);
      }

      syncBrandAndVisibility();
      setSaveState('saved');
      updateLiveSandbox();
    }

    function wireCollectionEvents() {
      addDomainBtn.addEventListener('click', () => {
        if (addDomainChip(newDomainInput.value)) triggerAutoSave();
        newDomainInput.value = '';
      });
      newDomainInput.addEventListener('keydown', (/** @type {any} */ e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (addDomainChip(newDomainInput.value)) triggerAutoSave();
          newDomainInput.value = '';
        }
      });
      addCurrencyBtn.addEventListener('click', () => {
        renderCustomCurrencyRow();
        customList.lastElementChild?.querySelector('.curr-code')?.focus?.();
      });
      sourceCurrenciesSelect.addEventListener('change', () => {
        if (sourceCurrenciesSelect.value) addSourceCurrency(sourceCurrenciesSelect.value);
      });
      addSourceCurrencyBtn.addEventListener('click', () => {
        addSourceCurrency(manualCurrencyInput.value);
        manualCurrencyInput.value = '';
      });
      manualCurrencyInput.addEventListener('keydown', (/** @type {any} */ e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addSourceCurrency(manualCurrencyInput.value);
          manualCurrencyInput.value = '';
        }
      });
    }

    function wirePresetAndSeparatorEvents() {
      /** @param {string[]} list */
      const applyCurrencyPreset = (list) => {
        enabledCurrenciesList = list;
        renderSourceCurrencyChips();
        triggerAutoSave();
        updateLiveSandbox();
      };
      presetPopularBtn.addEventListener('click', () =>
        applyCurrencyPreset(['USD', 'EUR', 'GBP', 'CNY'])
      );
      presetResetBtn.addEventListener('click', () =>
        applyCurrencyPreset([...currencies.DEFAULT_ENABLED_CURRENCIES])
      );
      presetAllBtn.addEventListener('click', () =>
        applyCurrencyPreset(currencies.listAllCatalogCodes())
      );
      presetClearBtn.addEventListener('click', () => applyCurrencyPreset([]));

      thousandSeparatorSelect.addEventListener('change', () => {
        if (thousandSeparatorSelect.value === '.' && decimalSeparatorSelect.value === '.') {
          i18n.setSelectValue(decimalSeparatorSelect, ',');
        } else if (thousandSeparatorSelect.value === ',' && decimalSeparatorSelect.value === ',') {
          i18n.setSelectValue(decimalSeparatorSelect, '.');
        }
        triggerAutoSave();
        updateLiveSandbox();
      });
      decimalSeparatorSelect.addEventListener('change', () => {
        if (decimalSeparatorSelect.value === '.' && thousandSeparatorSelect.value === '.') {
          i18n.setSelectValue(thousandSeparatorSelect, ',');
        } else if (decimalSeparatorSelect.value === ',' && thousandSeparatorSelect.value === ',') {
          i18n.setSelectValue(thousandSeparatorSelect, '.');
        }
        triggerAutoSave();
        updateLiveSandbox();
      });
    }

    function wireFieldEvents() {
      const saveAndPreview = () => {
        syncBrandAndVisibility();
        triggerAutoSave();
        updateLiveSandbox();
      };
      for (const el of [modeAppendRadio, modeReplaceRadio, targetCurrencySelect, roundingSelect]) {
        el.addEventListener('change', saveAndPreview);
      }
      toggleAppIdBtn.addEventListener('click', () => {
        const isHidden = appIdInput.getAttribute('type') !== 'text';
        appIdInput.setAttribute('type', isHidden ? 'text' : 'password');
        syncAppIdToggleButton();
      });
      themeSelect.addEventListener('change', () => {
        i18n.applyTheme(themeSelect.value, document);
        triggerAutoSave();
      });
      langSelect.addEventListener('change', () => {
        const nextLang = activeLang();
        i18n.applyI18n(nextLang, document);
        i18n.populateTargetCurrencySelect(
          targetCurrencySelect,
          nextLang,
          targetCurrencySelect.value
        );
        renderSourceCurrencyChips();
        syncAppIdToggleButton();
        setSaveState(/** @type {any} */ (saveIndicator.dataset.state || 'saved'));
        triggerAutoSave();
        updateLiveSandbox();
      });
      for (const el of [
        roundingDirectionSelect,
        smartThresholdSelect,
        smartStyleSelect,
        assumeDollarCheckbox,
        throttleMsSelect,
        refreshIntervalSelect
      ]) {
        el.addEventListener('change', saveAndPreview);
      }
      minimumAmountInput.addEventListener('input', saveAndPreview);
      appIdInput.addEventListener('input', triggerAutoSave);
      liveTestInput.addEventListener('input', updateLiveSandbox);
    }

    setupTabs();
    populateForm(currentSettings);
    wireCollectionEvents();
    wirePresetAndSeparatorEvents();
    wireFieldEvents();

    const hashTab = String(window.location?.hash || '')
      .replace('#', '')
      .trim();
    const targetTab = hashTab || (await storage.consumeTargetOptionsTab());
    if (targetTab) switchTab(targetTab, false);
  }

  return Object.freeze({ initOptions });
});
