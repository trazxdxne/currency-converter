// @ts-check
/**
 * CurrencyExt.options - Options page UI controller owning WAI-ARIA tabs,
 * source-currency chips (Reset vs Clear), Scanner & Filtering controls,
 * multi-provider rate selector, BYO Custom API builder with MV3 optional host
 * permissions, settings export/import, Live Sandbox, and error-safe autosave.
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
          providers: ns.providers,
          runtime: chrome.runtime,
          permissions: chrome.permissions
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

  /** @param {any} el */
  function clearChildren(el) {
    while (el?.firstChild) el.removeChild(el.firstChild);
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
   *   providers?: any,
   *   runtime: any,
   *   permissions?: {
   *     request: (q: { origins: string[] }) => Promise<boolean>,
   *     contains: (q: { origins: string[] }) => Promise<boolean>,
   *     remove: (q: { origins: string[] }) => Promise<boolean>
   *   } | null,
   *   saveDebounceMs?: number
   * }} deps
   */
  async function initOptions(deps) {
    const { document, window, storage, converter, i18n, currencies, runtime } = deps;
    const providers =
      deps.providers ||
      (typeof module === 'object' && module.exports
        ? require('../shared/providers.js')
        : /** @type {any} */ (globalThis).CurrencyExt?.providers);
    const permissions = deps.permissions || null;
    const debounceMs = Number.isFinite(deps.saveDebounceMs) ? Number(deps.saveDebounceMs) : 300;

    const brandBadge = document.getElementById('optionsBrandBadge');
    const versionBadge = document.getElementById('optionsVersionBadge');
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

    const rateProviderSelect = document.getElementById('rateProvider');
    const refreshIntervalSelect = document.getElementById('refreshInterval');
    const providerTierBadge = document.getElementById('providerTierBadge');
    const providerMetaCoverage = document.getElementById('providerMetaCoverage');
    const providerMetaCadence = document.getElementById('providerMetaCadence');
    const providerDocsLink = document.getElementById('providerDocsLink');
    const providerSignupLink = document.getElementById('providerSignupLink');
    const providerPermissionNotice = document.getElementById('providerPermissionNotice');
    const providerAttributionHint = document.getElementById('providerAttributionHint');
    const testProviderBtn = document.getElementById('testProviderBtn');
    const providerTestStatus = document.getElementById('providerTestStatus');

    const providerKeyGroup = document.getElementById('providerKeyGroup');
    const providerKeyLabel = document.getElementById('providerKeyLabel');
    const appIdInput = document.getElementById('appId');
    const toggleAppIdBtn = document.getElementById('toggleAppIdBtn');

    const customApiBuilder = document.getElementById('customApiBuilder');
    const customTemplatesRow = document.getElementById('customTemplatesRow');
    const customApiName = document.getElementById('customApiName');
    const customApiUrl = document.getElementById('customApiUrl');
    const customAuthMode = document.getElementById('customAuthMode');
    const customAuthParamGroup = document.getElementById('customAuthParamGroup');
    const customAuthParam = document.getElementById('customAuthParam');
    const customFormat = document.getElementById('customFormat');
    const customRatesPath = document.getElementById('customRatesPath');
    const customMapFieldsRow = document.getElementById('customMapFieldsRow');
    const customArrayFieldsRow = document.getElementById('customArrayFieldsRow');
    const customValueField = document.getElementById('customValueField');
    const customKeyPrefix = document.getElementById('customKeyPrefix');
    const customCodeField = document.getElementById('customCodeField');
    const customArrayRateField = document.getElementById('customArrayRateField');
    const customScaleField = document.getElementById('customScaleField');
    const customBaseCurrency = document.getElementById('customBaseCurrency');
    const customBasePath = document.getElementById('customBasePath');
    const customInvertedRates = document.getElementById('customInvertedRates');
    const customTestSaveBtn = document.getElementById('customTestSaveBtn');

    const exportSettingsBtn = document.getElementById('exportSettingsBtn');
    const importSettingsBtn = document.getElementById('importSettingsBtn');
    const importSettingsFile = document.getElementById('importSettingsFile');
    const resetSettingsBtn = document.getElementById('resetSettingsBtn');
    const resetConfirmGroup = document.getElementById('resetConfirmGroup');
    const confirmResetBtn = document.getElementById('confirmResetBtn');
    const cancelResetBtn = document.getElementById('cancelResetBtn');
    const backupStatusText = document.getElementById('backupStatusText');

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

    if (versionBadge && runtime && typeof runtime.getManifest === 'function') {
      const manifestVersion = runtime.getManifest()?.version;
      if (manifestVersion) versionBadge.textContent = `v${manifestVersion}`;
    }

    const loadSecrets = () =>
      typeof storage.getProviderSecrets === 'function'
        ? storage.getProviderSecrets()
        : storage.getAppId().then((/** @type {string} */ k) => (k ? { openexchangerates: k } : {}));

    let [currentSettings, ratesData, initialSecrets] = await Promise.all([
      storage.getSettings(),
      storage.getRates(),
      loadSecrets()
    ]);

    /** @type {Record<string, string>} */
    const secretsCache = { ...(initialSecrets || {}) };
    let lastSavedProvider = currentSettings.rateProvider || 'auto';
    let lastSavedCustomOrigin = providers.toOriginPattern(
      currentSettings.customApiConfig?.url || ''
    );
    let lastSavedSecret = secretsCache[lastSavedProvider] || '';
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

    /** @param {'hidden' | 'testing' | 'ok' | 'error'} state @param {string} [text] */
    function setProviderTestStatus(state, text = '') {
      if (!providerTestStatus) return;
      if (state === 'hidden') {
        providerTestStatus.hidden = true;
        providerTestStatus.textContent = '';
        providerTestStatus.removeAttribute('data-state');
        return;
      }
      providerTestStatus.hidden = false;
      providerTestStatus.setAttribute('data-state', state);
      providerTestStatus.textContent = text;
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

    function populateProviderSelect(selectedId = 'auto') {
      if (!rateProviderSelect) return;
      const lang = activeLang();
      clearChildren(rateProviderSelect);

      /** @param {string} label */
      const addGroup = (label) => {
        const grp = document.createElement('optgroup');
        grp.setAttribute('label', label);
        rateProviderSelect.appendChild(grp);
        return grp;
      };
      /** @param {any} parent @param {string} val @param {string} text */
      const addOpt = (parent, val, text) => {
        const opt = document.createElement('option');
        opt.setAttribute('value', val);
        opt.value = val;
        opt.textContent = text;
        parent.appendChild(opt);
      };

      const grpAuto = addGroup(i18n.t(lang, 'providerGroupAuto'));
      addOpt(grpAuto, 'auto', i18n.t(lang, 'providerAutoOption'));

      const grpOpen = addGroup(i18n.t(lang, 'providerGroupOpen'));
      for (const item of providers.CATALOG) {
        if (item.tier === 'open') addOpt(grpOpen, item.id, item.label);
      }

      const grpKeyed = addGroup(i18n.t(lang, 'providerGroupKeyed'));
      for (const item of providers.CATALOG) {
        if (item.tier === 'keyed') addOpt(grpKeyed, item.id, item.label);
      }

      const grpCustom = addGroup(i18n.t(lang, 'providerGroupCustom'));
      addOpt(grpCustom, 'custom', i18n.t(lang, 'providerCustomOption'));

      i18n.setSelectValue(rateProviderSelect, selectedId);
    }

    function renderCustomTemplates() {
      if (!customTemplatesRow) return;
      const existingBtns = Array.from(customTemplatesRow.querySelectorAll('.preset-btn'));
      for (const btn of existingBtns) btn.remove();
      for (const tpl of providers.CUSTOM_TEMPLATES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-btn';
        btn.setAttribute('data-template-id', tpl.id);
        btn.textContent = tpl.label;
        btn.addEventListener('click', () => {
          applyCustomConfigToForm({ ...providers.DEFAULT_CUSTOM_CONFIG, ...tpl.config });
          syncProviderUI();
          setProviderTestStatus('hidden');
          triggerAutoSave();
        });
        customTemplatesRow.appendChild(btn);
      }
    }

    /** @param {Record<string, any>} cfg */
    function applyCustomConfigToForm(cfg) {
      const clean = providers.sanitizeCustomConfig(cfg);
      if (customApiName) customApiName.value = clean.name;
      if (customApiUrl) customApiUrl.value = clean.url;
      if (customAuthMode) i18n.setSelectValue(customAuthMode, clean.authMode);
      if (customAuthParam) customAuthParam.value = clean.authParamOrHeader;
      if (customFormat) i18n.setSelectValue(customFormat, clean.format);
      if (customRatesPath) customRatesPath.value = clean.ratesPath;
      if (customValueField) customValueField.value = clean.valueField;
      if (customKeyPrefix) customKeyPrefix.value = clean.keyPrefixToStrip;
      if (customCodeField) customCodeField.value = clean.codeField;
      if (customArrayRateField) customArrayRateField.value = clean.arrayRateField;
      if (customScaleField) customScaleField.value = clean.scaleField;
      if (customBaseCurrency) customBaseCurrency.value = clean.baseCurrency;
      if (customBasePath) customBasePath.value = clean.basePath;
      if (customInvertedRates) customInvertedRates.checked = Boolean(clean.invertedRates);
    }

    function readCustomConfigFromForm() {
      return providers.sanitizeCustomConfig({
        name: customApiName?.value,
        url: customApiUrl?.value,
        authMode: customAuthMode?.value || 'none',
        authParamOrHeader: customAuthParam?.value,
        format: customFormat?.value || 'map',
        ratesPath: customRatesPath?.value,
        valueField: customValueField?.value,
        keyPrefixToStrip: customKeyPrefix?.value,
        codeField: customCodeField?.value,
        arrayRateField: customArrayRateField?.value,
        scaleField: customScaleField?.value,
        baseCurrency: customBaseCurrency?.value || 'USD',
        basePath: customBasePath?.value,
        invertedRates: Boolean(customInvertedRates?.checked)
      });
    }

    function syncProviderUI() {
      const lang = activeLang();
      const selectedId = rateProviderSelect?.value || 'auto';
      const meta = providers.getProvider(selectedId);
      const isCustom = selectedId === 'custom';

      if (customApiBuilder) customApiBuilder.hidden = !isCustom;
      if (isCustom) {
        const format = customFormat?.value === 'array' ? 'array' : 'map';
        if (customMapFieldsRow) customMapFieldsRow.hidden = format === 'array';
        if (customArrayFieldsRow) customArrayFieldsRow.hidden = format !== 'array';
        const authMode = customAuthMode?.value || 'none';
        if (customAuthParamGroup) {
          customAuthParamGroup.hidden = authMode !== 'query' && authMode !== 'header_custom';
        }
      }

      if (providerAttributionHint) {
        providerAttributionHint.hidden = selectedId !== 'auto' && selectedId !== 'open_er_api';
      }

      const requiresKey = isCustom
        ? (customAuthMode?.value || 'none') !== 'none'
        : Boolean(meta?.requiresKey);

      if (providerKeyGroup) providerKeyGroup.hidden = !requiresKey;
      if (requiresKey && providerKeyLabel) {
        const labelName = isCustom ? i18n.t(lang, 'sourceCustom') : meta?.label || selectedId;
        providerKeyLabel.textContent = i18n.t(lang, 'providerKeyLabel', { provider: labelName });
      }

      if (providerTierBadge) {
        if (selectedId === 'auto') {
          providerTierBadge.className = 'badge badge-active';
          providerTierBadge.textContent = i18n.t(lang, 'providerBadgeAuto');
        } else if (isCustom) {
          providerTierBadge.className = 'badge badge-info';
          providerTierBadge.textContent = i18n.t(lang, 'providerBadgeCustom');
        } else if (meta?.tier === 'keyed') {
          providerTierBadge.className = 'badge badge-paused';
          providerTierBadge.textContent = i18n.t(lang, 'providerBadgeKeyed');
        } else {
          providerTierBadge.className = 'badge badge-active';
          providerTierBadge.textContent = i18n.t(lang, 'providerBadgeOpen');
        }
      }

      if (providerMetaCoverage) {
        providerMetaCoverage.textContent =
          selectedId === 'auto'
            ? i18n.t(lang, 'providerMetaCoverage', { n: '200+' })
            : meta
              ? i18n.t(lang, 'providerMetaCoverage', { n: meta.coverage })
              : '';
      }
      if (providerMetaCadence) {
        providerMetaCadence.textContent =
          selectedId === 'auto'
            ? i18n.t(lang, 'providerMetaCadence', { t: '24h' })
            : meta
              ? i18n.t(lang, 'providerMetaCadence', { t: meta.cadence })
              : '';
      }
      if (providerDocsLink) {
        const docsUrl =
          selectedId === 'auto'
            ? 'https://github.com/fawazahmed0/exchange-api'
            : meta?.docsUrl || '';
        providerDocsLink.hidden = !docsUrl;
        if (docsUrl) providerDocsLink.setAttribute('href', docsUrl);
      }
      if (providerSignupLink) {
        const signupUrl = meta?.signupUrl || '';
        providerSignupLink.hidden = !signupUrl;
        if (signupUrl) providerSignupLink.setAttribute('href', signupUrl);
      }

      if (providerPermissionNotice) {
        const targetOrigin = isCustom
          ? providers.toOriginPattern(customApiUrl?.value || '')
          : meta
            ? providers.toOriginPattern(meta.url)
            : null;
        const needsPerm = Boolean(targetOrigin && !providers.isBuiltinHost(targetOrigin));
        providerPermissionNotice.hidden = !needsPerm;
        if (needsPerm && targetOrigin) {
          providerPermissionNotice.textContent = i18n.t(lang, 'providerPermissionHint', {
            origin: targetOrigin
          });
        }
      }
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
        rateProvider: rateProviderSelect?.value || 'auto',
        customApiConfig: readCustomConfigFromForm(),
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
      if (!runtime || typeof runtime.sendMessage !== 'function') return undefined;
      return Promise.resolve(runtime.sendMessage(payload));
    }

    /** @param {string} providerId @param {string} value */
    async function persistSecret(providerId, value) {
      const clean = value.trim();
      if (typeof storage.saveProviderSecret === 'function') {
        await storage.saveProviderSecret(providerId, clean);
      } else if (providerId === 'openexchangerates') {
        await storage.saveAppId(clean);
      }
      if (clean) secretsCache[providerId] = clean;
      else delete secretsCache[providerId];
    }

    /** @param {string | null} oldOrigin @param {string | null} newOrigin */
    async function cleanupUnusedOrigin(oldOrigin, newOrigin) {
      if (!permissions || !oldOrigin || oldOrigin === newOrigin) return;
      if (providers.isBuiltinHost(oldOrigin)) return;
      try {
        await permissions.remove({ origins: [oldOrigin] });
      } catch {
        // Safe to ignore if already removed
      }
    }

    function triggerAutoSave() {
      setSaveState('saving');
      if (autoSaveTimer) clearTimeout(autoSaveTimer);

      autoSaveTimer = setTimeout(async () => {
        try {
          const draft = buildDraftSettings();
          const nextProvider = draft.rateProvider || 'auto';
          const nextSecret = String(appIdInput?.value || '').trim();
          const providerChanged = nextProvider !== lastSavedProvider;
          const secretChanged =
            (nextProvider === 'custom' || providers.getProvider(nextProvider)?.requiresKey) &&
            nextSecret !== lastSavedSecret;
          const intervalChanged = draft.refreshInterval !== lastSavedInterval;
          const nextCustomOrigin = providers.toOriginPattern(draft.customApiConfig?.url || '');

          await storage.saveSettings(draft);

          if (secretChanged) {
            await persistSecret(nextProvider, nextSecret);
            lastSavedSecret = nextSecret;
          }

          if (providerChanged) {
            if (lastSavedProvider === 'custom' && nextProvider !== 'custom') {
              await cleanupUnusedOrigin(lastSavedCustomOrigin, null);
            }
            lastSavedProvider = nextProvider;
            lastSavedSecret = secretsCache[nextProvider] || '';
          }
          if (nextProvider === 'custom') {
            lastSavedCustomOrigin = nextCustomOrigin;
          }
          currentSettings = { ...currentSettings, ...draft };

          if (intervalChanged) {
            await sendRuntimeMessage({ action: 'updateAlarm', interval: draft.refreshInterval });
            lastSavedInterval = draft.refreshInterval;
          }
          if (providerChanged || secretChanged) {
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
      populateProviderSelect(settings.rateProvider || 'auto');
      renderCustomTemplates();
      applyCustomConfigToForm(settings.customApiConfig || providers.DEFAULT_CUSTOM_CONFIG);
      appIdInput.value = secretsCache[settings.rateProvider || 'auto'] || '';
      lastSavedProvider = settings.rateProvider || 'auto';
      lastSavedSecret = appIdInput.value;
      syncAppIdToggleButton();
      syncProviderUI();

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

    /** @param {boolean} persistAfterSuccess */
    async function runProviderTest(persistAfterSuccess) {
      const lang = activeLang();
      const providerId = rateProviderSelect?.value || 'auto';
      const isCustom = providerId === 'custom';
      const meta = providers.getProvider(providerId);
      const secret = String(appIdInput?.value || '').trim();
      const customCfg = isCustom ? readCustomConfigFromForm() : null;

      /** @type {string | null} */
      let targetOrigin = null;
      if (isCustom) {
        const validated = providers.validateCustomConfig(customCfg);
        if (!validated.ok) {
          setProviderTestStatus(
            'error',
            `${i18n.t(lang, 'testFailedPrefix')}${i18n.formatSyncError(validated.error, lang)}`
          );
          return;
        }
        targetOrigin = validated.origin;
      } else if (meta) {
        if (meta.requiresKey && !secret) {
          setProviderTestStatus(
            'error',
            `${i18n.t(lang, 'testFailedPrefix')}${i18n.formatSyncError('missing_api_key', lang)}`
          );
          return;
        }
        targetOrigin = providers.toOriginPattern(meta.url);
      }

      // Request optional host permission immediately while still in the user gesture!
      if (targetOrigin && !providers.isBuiltinHost(targetOrigin) && permissions) {
        let granted = false;
        try {
          granted = await permissions.request({ origins: [targetOrigin] });
        } catch {
          granted = false;
        }
        if (!granted) {
          setProviderTestStatus(
            'error',
            `${i18n.t(lang, 'testFailedPrefix')}${i18n.formatSyncError('permission_required', lang)}`
          );
          return;
        }
      }

      setProviderTestStatus('testing', i18n.t(lang, 'testingConnection'));
      try {
        const response = await sendRuntimeMessage({
          action: 'testProvider',
          providerId,
          customApiConfig: customCfg,
          secret
        });
        if (!response || !response.ok) {
          const code = response?.error || 'network';
          setProviderTestStatus(
            'error',
            `${i18n.t(lang, 'testFailedPrefix')}${i18n.formatSyncError(code, lang, response?.status)}`
          );
          return;
        }

        const targetCode = targetCurrencySelect.value || 'RUB';
        const targetRate = response.rates?.[targetCode];
        const sample =
          targetRate > 0
            ? `1 USD = ${targetRate >= 1 ? targetRate.toFixed(2) : targetRate.toFixed(4)} ${targetCode}`
            : 'USD = 1';
        setProviderTestStatus(
          'ok',
          i18n.t(lang, 'testSuccess', {
            n: response.count || Object.keys(response.rates || {}).length,
            sample
          })
        );

        if (persistAfterSuccess) {
          const draft = buildDraftSettings();
          await storage.saveSettings(draft);
          if (secret || isCustom || meta?.requiresKey) {
            await persistSecret(providerId, secret);
          }
          lastSavedProvider = providerId;
          lastSavedSecret = secret;
          if (isCustom && targetOrigin) {
            if (lastSavedCustomOrigin && lastSavedCustomOrigin !== targetOrigin) {
              await cleanupUnusedOrigin(lastSavedCustomOrigin, targetOrigin);
            }
            lastSavedCustomOrigin = targetOrigin;
          }
          await sendRuntimeMessage({ action: 'refreshRates' });
          ratesData = await storage.getRates();
          updateLiveSandbox();
          setSaveState('saved');
        }
      } catch {
        setProviderTestStatus(
          'error',
          `${i18n.t(lang, 'testFailedPrefix')}${i18n.formatSyncError('network', lang)}`
        );
      }
    }

    /** @param {string} msg @param {boolean} [isError] */
    function showBackupStatus(msg, isError = false) {
      if (!backupStatusText) return;
      backupStatusText.hidden = false;
      backupStatusText.textContent = msg;
      backupStatusText.className = isError ? 'hint text-danger' : 'hint';
    }

    function wireBackupEvents() {
      if (exportSettingsBtn) {
        exportSettingsBtn.addEventListener('click', () => {
          const draft = buildDraftSettings();
          const blob = new Blob(
            [JSON.stringify({ schemaVersion: storage.SCHEMA_VERSION, ...draft }, null, 2)],
            {
              type: 'application/json'
            }
          );
          const url = window.URL?.createObjectURL?.(blob);
          if (url) {
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', 'currency-converter-settings.json');
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL?.revokeObjectURL?.(url);
          }
          showBackupStatus(i18n.t(activeLang(), 'backupExported'));
        });
      }

      if (importSettingsBtn && importSettingsFile) {
        importSettingsBtn.addEventListener('click', () => {
          importSettingsFile.click();
        });
        importSettingsFile.addEventListener('change', async () => {
          const file = importSettingsFile.files?.[0];
          if (!file) return;
          try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              throw new Error('Invalid JSON');
            }
            const normalized = storage.normalizeSettingsRecord(parsed);
            await storage.saveSettings(normalized);
            currentSettings = normalized;
            populateForm(normalized);
            showBackupStatus(i18n.t(activeLang(), 'backupImported'));
          } catch {
            showBackupStatus(i18n.t(activeLang(), 'backupInvalidFile'), true);
          } finally {
            importSettingsFile.value = '';
          }
        });
      }

      if (resetSettingsBtn && resetConfirmGroup && confirmResetBtn && cancelResetBtn) {
        resetSettingsBtn.addEventListener('click', () => {
          resetSettingsBtn.hidden = true;
          resetConfirmGroup.hidden = false;
        });
        cancelResetBtn.addEventListener('click', () => {
          resetConfirmGroup.hidden = true;
          resetSettingsBtn.hidden = false;
        });
        confirmResetBtn.addEventListener('click', async () => {
          const defaults = storage.normalizeSettingsRecord(storage.DEFAULT_SETTINGS);
          await storage.saveSettings(defaults);
          currentSettings = defaults;
          populateForm(defaults);
          resetConfirmGroup.hidden = true;
          resetSettingsBtn.hidden = false;
          showBackupStatus(i18n.t(activeLang(), 'backupResetDone'));
        });
      }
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

    function wireProviderEvents() {
      if (rateProviderSelect) {
        rateProviderSelect.addEventListener('change', () => {
          const nextId = rateProviderSelect.value || 'auto';
          appIdInput.value = secretsCache[nextId] || '';
          appIdInput.setAttribute('type', 'password');
          syncAppIdToggleButton();
          syncProviderUI();
          setProviderTestStatus('hidden');
          triggerAutoSave();
        });
      }

      if (testProviderBtn) {
        testProviderBtn.addEventListener('click', () => {
          runProviderTest(false);
        });
      }
      if (customTestSaveBtn) {
        customTestSaveBtn.addEventListener('click', () => {
          runProviderTest(true);
        });
      }

      for (const el of [
        customApiName,
        customApiUrl,
        customAuthMode,
        customAuthParam,
        customFormat,
        customRatesPath,
        customValueField,
        customKeyPrefix,
        customCodeField,
        customArrayRateField,
        customScaleField,
        customBaseCurrency,
        customBasePath
      ]) {
        if (!el) continue;
        const evtName = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(evtName, () => {
          syncProviderUI();
          triggerAutoSave();
        });
      }
      if (customInvertedRates) {
        customInvertedRates.addEventListener('change', () => {
          triggerAutoSave();
        });
      }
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
        populateProviderSelect(rateProviderSelect?.value || 'auto');
        syncProviderUI();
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
    wireProviderEvents();
    wireBackupEvents();
    wireFieldEvents();

    const hashTab = String(window.location?.hash || '')
      .replace('#', '')
      .trim();
    const targetTab = hashTab || (await storage.consumeTargetOptionsTab());
    if (targetTab) switchTab(targetTab, false);
  }

  return Object.freeze({ initOptions });
});
