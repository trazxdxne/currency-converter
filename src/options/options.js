document.addEventListener('DOMContentLoaded', async () => {
  // Elements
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

  const newDomainInput = document.getElementById('newDomainInput');
  const addDomainBtn = document.getElementById('addDomainBtn');
  const domainChipsContainer = document.getElementById('domainChipsContainer');
  const customList = document.getElementById('customCurrenciesList');
  const addCurrencyBtn = document.getElementById('addCurrencyBtn');
  const appIdInput = document.getElementById('appId');
  const refreshIntervalSelect = document.getElementById('refreshInterval');

  // Source Currencies Elements
  const sourceCurrenciesChipsContainer = document.getElementById('sourceCurrenciesChipsContainer');
  const sourceCurrenciesSelect = document.getElementById('sourceCurrenciesSelect');
  const manualCurrencyInput = document.getElementById('manualCurrencyInput');
  const addSourceCurrencyBtn = document.getElementById('addSourceCurrencyBtn');
  const presetPopularBtn = document.getElementById('presetPopularBtn');
  const presetAllBtn = document.getElementById('presetAllBtn');
  const presetClearBtn = document.getElementById('presetClearBtn');

  // Live Sandbox Elements
  const liveTestInput = document.getElementById('liveTestInput');
  const livePriceSpan = document.getElementById('livePriceSpan');
  const livePreviewSrc = document.getElementById('livePreviewSrc');
  const livePreviewTarget = document.getElementById('livePreviewTarget');

  // Autosave Status Pill
  const saveIndicator = document.getElementById('optionsSaveIndicator');
  const saveStatusText = document.getElementById('saveStatusText');

  let currentSettings = await CurrencyStorage.getSettings();
  let ratesData = await CurrencyStorage.getRates();

  function applyUI(lang, theme) {
    CurrencyI18n.applyTheme(theme || currentSettings.theme || 'system');
    CurrencyI18n.applyI18n(lang || currentSettings.language || 'ru');
  }

  // Tab Navigation
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');

  function switchOptionsTab(targetTab) {
    if (!targetTab) return;
    if (targetTab === 'advanced') targetTab = 'sites';

    tabBtns.forEach(b => {
      const isActive = b.dataset.tab === targetTab;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    tabPanels.forEach(panel => {
      const isActive = panel.id === `panel-${targetTab}`;
      panel.classList.toggle('active', isActive);
    });
  }

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      switchOptionsTab(targetTab);
      window.location.hash = targetTab;
    });
  });

  async function checkInitialTab() {
    let tab = window.location.hash.replace('#', '').trim();
    if (!tab) {
      try {
        const stored = await chrome.storage.local.get(['targetOptionsTab']);
        if (stored && stored.targetOptionsTab) {
          tab = stored.targetOptionsTab;
          await chrome.storage.local.remove(['targetOptionsTab']);
        }
      } catch (e) {}
    }
    if (tab) {
      switchOptionsTab(tab);
    }
  }

  checkInitialTab();

  window.addEventListener('hashchange', () => {
    const tab = window.location.hash.replace('#', '').trim();
    if (tab) switchOptionsTab(tab);
  });

  // Radio Cards Active State Handler
  function updateRadioCards() {
    if (modeAppendRadio.checked) {
      radioCardAppend.classList.add('active');
      radioCardReplace.classList.remove('active');
    } else {
      radioCardAppend.classList.remove('active');
      radioCardReplace.classList.add('active');
    }
  }

  [modeAppendRadio, modeReplaceRadio].forEach(radio => {
    radio.addEventListener('change', () => {
      updateRadioCards();
      triggerAutoSave();
      updateLiveSandbox();
    });
  });

  // Domain Chip Manager
  function addDomainChip(rawDomain) {
    if (!rawDomain) return;
    const domain = rawDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
    if (!domain) return;

    // Check duplicates
    const existing = Array.from(domainChipsContainer.querySelectorAll('.chip span')).map(s => s.textContent);
    if (existing.includes(domain)) return;

    const chip = document.createElement('span');
    chip.className = 'chip font-mono';

    const textSpan = document.createElement('span');
    textSpan.textContent = domain;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'chip-remove';
    removeBtn.setAttribute('aria-label', `Remove ${domain}`);
    removeBtn.innerHTML = '&times;';

    removeBtn.addEventListener('click', () => {
      chip.remove();
      triggerAutoSave();
    });

    chip.appendChild(textSpan);
    chip.appendChild(removeBtn);
    domainChipsContainer.appendChild(chip);
  }

  function getDomainsFromChips() {
    return Array.from(domainChipsContainer.querySelectorAll('.chip span:first-child')).map(s => s.textContent.trim()).filter(Boolean);
  }

  addDomainBtn.addEventListener('click', () => {
    addDomainChip(newDomainInput.value);
    newDomainInput.value = '';
    triggerAutoSave();
  });

  newDomainInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDomainChip(newDomainInput.value);
      newDomainInput.value = '';
      triggerAutoSave();
    }
  });

  // Custom Currencies List
  function renderCustomCurrencyRow(code = '', symbol = '') {
    const row = document.createElement('div');
    row.className = 'currency-row';

    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.className = 'curr-code font-mono';
    codeInput.value = code;
    codeInput.placeholder = CurrencyI18n.getTranslation(currentSettings.language, 'codePlaceholder') || 'USD';
    codeInput.autocomplete = 'off';

    const symbolInput = document.createElement('input');
    symbolInput.type = 'text';
    symbolInput.className = 'curr-sym font-mono';
    symbolInput.value = symbol;
    symbolInput.placeholder = CurrencyI18n.getTranslation(currentSettings.language, 'symPlaceholder') || '$';
    symbolInput.autocomplete = 'off';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-remove-curr';
    removeBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M18 6 6 18M6 6l12 12"/>
      </svg>
    `;

    removeBtn.addEventListener('click', () => {
      row.remove();
      triggerAutoSave();
      updateLiveSandbox();
    });

    codeInput.addEventListener('input', () => {
      triggerAutoSave();
      updateLiveSandbox();
    });

    symbolInput.addEventListener('input', () => {
      triggerAutoSave();
      updateLiveSandbox();
    });

    row.append(codeInput, symbolInput, removeBtn);
    customList.appendChild(row);
  }

  addCurrencyBtn.addEventListener('click', () => {
    renderCustomCurrencyRow();
    const lastRow = customList.lastElementChild;
    lastRow?.querySelector('.curr-code')?.focus();
    triggerAutoSave();
  });

  function getCustomCurrenciesFromUI() {
    const rows = customList.querySelectorAll('.currency-row');
    const list = [];
    rows.forEach(row => {
      const code = row.querySelector('.curr-code').value.trim().toUpperCase();
      const symbol = row.querySelector('.curr-sym').value.trim();
      if (code && symbol) {
        list.push({ code, symbol });
      }
    });
    return list;
  }

  function updateSmartVisibility() {
    if (smartOptionsRow) {
      smartOptionsRow.style.display = roundingSelect.value === 'smart' ? 'grid' : 'none';
    }
  }

  // Number Separator Conflict Prevention
  thousandSeparatorSelect.addEventListener('change', () => {
    if (thousandSeparatorSelect.value === '.' && decimalSeparatorSelect.value === '.') {
      decimalSeparatorSelect.value = ',';
    } else if (thousandSeparatorSelect.value === ',' && decimalSeparatorSelect.value === ',') {
      decimalSeparatorSelect.value = '.';
    }
    triggerAutoSave();
    updateLiveSandbox();
  });

  decimalSeparatorSelect.addEventListener('change', () => {
    if (decimalSeparatorSelect.value === '.' && thousandSeparatorSelect.value === '.') {
      thousandSeparatorSelect.value = ',';
    } else if (decimalSeparatorSelect.value === ',' && thousandSeparatorSelect.value === ',') {
      thousandSeparatorSelect.value = '.';
    }
    triggerAutoSave();
    updateLiveSandbox();
  });

  // Source Currencies Manager
  let enabledCurrenciesList = [];

  const ALL_BASE_CURRENCIES = [
    { code: "USD", name: "Доллар" },
    { code: "EUR", name: "Евро" },
    { code: "GBP", name: "Фунт" },
    { code: "CNY", name: "Юань" },
    { code: "KZT", name: "Тенге" },
    { code: "BYN", name: "Рубль" },
    { code: "TRY", name: "Лира" },
    { code: "GEL", name: "Лари" },
    { code: "PLN", name: "Злотый" },
    { code: "CZK", name: "Крона" },
    { code: "JPY", name: "Иена" },
    { code: "CAD", name: "Доллар" },
    { code: "AUD", name: "Доллар" },
    { code: "CHF", name: "Франк" },
    { code: "UAH", name: "Гривна" },
    { code: "SEK", name: "Крона" },
    { code: "NOK", name: "Крона" },
    { code: "DKK", name: "Крона" },
    { code: "THB", name: "Бат" },
    { code: "KRW", name: "Вона" },
    { code: "AED", name: "Дирхам" },
    { code: "SAR", name: "Риял" },
    { code: "ILS", name: "Шекель" },
    { code: "INR", name: "Рупия" },
    { code: "BRL", name: "Реал" }
  ];

  function getCurrencyDisplayName(code) {
    return code;
  }

  function updateSourceCurrenciesDropdown() {
    if (!sourceCurrenciesSelect) return;
    const currentLang = langSelect?.value || currentSettings.language || 'ru';
    const placeholder = CurrencyI18n.getTranslation(currentLang, 'addCurrencyPlaceholder') || '+ Выбрать валюту...';
    sourceCurrenciesSelect.innerHTML = `<option value="">${placeholder}</option>`;

    const unadded = ALL_BASE_CURRENCIES.filter(item => !enabledCurrenciesList.includes(item.code));
    for (const item of unadded) {
      const opt = document.createElement('option');
      opt.value = item.code;
      opt.textContent = `${item.code} · ${item.name}`;
      sourceCurrenciesSelect.appendChild(opt);
    }
  }

  function renderSourceCurrencyChips() {
    if (!sourceCurrenciesChipsContainer) return;
    sourceCurrenciesChipsContainer.innerHTML = '';
    for (const code of enabledCurrenciesList) {
      const chip = document.createElement('span');
      chip.className = 'chip font-mono';
      chip.dataset.currencyCode = code;

      const textSpan = document.createElement('span');
      textSpan.textContent = getCurrencyDisplayName(code);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute('aria-label', `Remove ${code}`);
      removeBtn.innerHTML = '&times;';

      removeBtn.addEventListener('click', () => {
        enabledCurrenciesList = enabledCurrenciesList.filter(c => c !== code);
        renderSourceCurrencyChips();
        triggerAutoSave();
        updateLiveSandbox();
      });

      chip.appendChild(textSpan);
      chip.appendChild(removeBtn);
      sourceCurrenciesChipsContainer.appendChild(chip);
    }
    updateSourceCurrenciesDropdown();
  }

  function addSourceCurrency(rawCode) {
    if (!rawCode) return;
    const code = rawCode.trim().toUpperCase();
    if (!code || code.length < 2 || code.length > 5) return;
    if (enabledCurrenciesList.includes(code)) return;

    enabledCurrenciesList.push(code);
    renderSourceCurrencyChips();
    triggerAutoSave();
    updateLiveSandbox();
  }

  if (sourceCurrenciesSelect) {
    sourceCurrenciesSelect.addEventListener('change', () => {
      const val = sourceCurrenciesSelect.value;
      if (val) {
        addSourceCurrency(val);
        sourceCurrenciesSelect.value = '';
      }
    });
  }

  if (addSourceCurrencyBtn) {
    addSourceCurrencyBtn.addEventListener('click', () => {
      addSourceCurrency(manualCurrencyInput.value);
      manualCurrencyInput.value = '';
    });
  }

  if (manualCurrencyInput) {
    manualCurrencyInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addSourceCurrency(manualCurrencyInput.value);
        manualCurrencyInput.value = '';
      }
    });
  }

  if (presetPopularBtn) {
    presetPopularBtn.addEventListener('click', () => {
      enabledCurrenciesList = ["USD", "EUR", "GBP", "CNY"];
      renderSourceCurrencyChips();
      triggerAutoSave();
      updateLiveSandbox();
    });
  }

  if (presetAllBtn) {
    presetAllBtn.addEventListener('click', () => {
      const allSet = new Set([
        ...CurrencyStorage.DEFAULT_ENABLED_CURRENCIES,
        ...Object.values(CurrencyEngine.DEFAULT_SYMBOL_MAP)
      ]);
      enabledCurrenciesList = Array.from(allSet);
      renderSourceCurrencyChips();
      triggerAutoSave();
      updateLiveSandbox();
    });
  }

  if (presetClearBtn) {
    presetClearBtn.addEventListener('click', () => {
      enabledCurrenciesList = [];
      renderSourceCurrencyChips();
      triggerAutoSave();
      updateLiveSandbox();
    });
  }

  // Live Sandbox Simulation
  function updateLiveSandbox() {
    const testVal = (liveTestInput.value || '').trim();
    if (!testVal) {
      livePriceSpan.textContent = '—';
      livePreviewSrc.textContent = '—';
      livePreviewTarget.textContent = '—';
      return;
    }

    const customCurrencies = getCustomCurrenciesFromUI();
    const symbolMap = CurrencyEngine.buildSymbolMap(customCurrencies, enabledCurrenciesList);
    const assumeDollar = assumeDollarCheckbox.checked;

    const amount = CurrencyEngine.parseNumber(testVal);
    const detected = CurrencyEngine.detectCurrency(testVal, testVal, symbolMap, assumeDollar);

    if (isNaN(amount)) {
      livePriceSpan.textContent = `${testVal} (?)`;
      livePreviewSrc.textContent = 'NaN';
      livePreviewTarget.textContent = '—';
      return;
    }

    const curr = detected || 'USD';
    const targetCurr = targetCurrencySelect.value || 'RUB';
    const converted = CurrencyEngine.convert(amount, curr, targetCurr, ratesData.rates);

    livePreviewSrc.textContent = `${amount} ${curr}`;

    if (!isNaN(converted)) {
      const formatted = CurrencyEngine.formatCurrency(converted, targetCurr, {
        rounding: roundingSelect.value,
        roundingDirection: roundingDirectionSelect.value,
        thousandSeparator: thousandSeparatorSelect.value,
        decimalSeparator: decimalSeparatorSelect.value,
        smartThreshold: parseInt(smartThresholdSelect.value, 10) || 100000,
        smartStyle: smartStyleSelect.value,
        language: langSelect.value
      });

      livePreviewTarget.textContent = formatted;

      const isReplace = modeReplaceRadio.checked;
      if (isReplace) {
        livePriceSpan.textContent = formatted;
      } else {
        livePriceSpan.textContent = `${testVal} (${formatted})`;
      }
    } else {
      livePreviewTarget.textContent = `? ${targetCurr}`;
      livePriceSpan.textContent = `${testVal} → ? ${targetCurr}`;
    }
  }

  liveTestInput.addEventListener('input', updateLiveSandbox);

  // Autosave Engine
  let autoSaveTimeout = null;

  function setSaveIndicatorState(saving) {
    const lang = langSelect.value || 'ru';
    if (saving) {
      saveIndicator.innerHTML = `
        <svg class="save-icon-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
        <span id="saveStatusText">${CurrencyI18n.getTranslation(lang, 'saving')}</span>
      `;
    } else {
      saveIndicator.innerHTML = `
        <svg class="save-icon-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
        <span id="saveStatusText">${CurrencyI18n.getTranslation(lang, 'autosaved')}</span>
      `;
    }
  }

  function triggerAutoSave() {
    setSaveIndicatorState(true);
    clearTimeout(autoSaveTimeout);

    autoSaveTimeout = setTimeout(async () => {
      const updatedSettings = {
        theme: themeSelect.value,
        language: langSelect.value,
        appId: appIdInput.value.trim(),
        targetCurrency: targetCurrencySelect.value,
        displayMode: modeReplaceRadio.checked ? 'replace' : 'append',
        rounding: roundingSelect.value,
        roundingDirection: roundingDirectionSelect.value,
        smartThreshold: parseInt(smartThresholdSelect.value, 10) || 100000,
        smartStyle: smartStyleSelect.value,
        thousandSeparator: thousandSeparatorSelect.value,
        decimalSeparator: decimalSeparatorSelect.value,
        refreshInterval: Math.max(5, parseInt(refreshIntervalSelect.value, 10) || 60),
        assumeDollarIsUSD: assumeDollarCheckbox.checked,
        ignoredSites: getDomainsFromChips(),
        customCurrencies: getCustomCurrenciesFromUI(),
        enabledCurrencies: [...enabledCurrenciesList]
      };

      await CurrencyStorage.saveSettings(updatedSettings);
      currentSettings = { ...currentSettings, ...updatedSettings };

      chrome.runtime.sendMessage({ action: "updateAlarm", interval: updatedSettings.refreshInterval });
      if (updatedSettings.appId) {
        chrome.runtime.sendMessage({ action: "refreshRates" });
      }

      setSaveIndicatorState(false);
    }, 350);
  }

  // Populate UI values on init
  function populateUI(settings) {
    themeSelect.value = settings.theme || 'system';
    langSelect.value = settings.language || 'ru';
    targetCurrencySelect.value = settings.targetCurrency || 'RUB';

    if (settings.displayMode === 'replace') {
      modeReplaceRadio.checked = true;
    } else {
      modeAppendRadio.checked = true;
    }
    updateRadioCards();

    roundingSelect.value = settings.rounding || '0';
    roundingDirectionSelect.value = settings.roundingDirection || 'round';
    smartThresholdSelect.value = (settings.smartThreshold || 100000).toString();
    smartStyleSelect.value = settings.smartStyle || 'classic';
    thousandSeparatorSelect.value = settings.thousandSeparator !== undefined ? settings.thousandSeparator : ' ';
    decimalSeparatorSelect.value = settings.decimalSeparator || ',';
    assumeDollarCheckbox.checked = settings.assumeDollarIsUSD !== false;

    appIdInput.value = settings.appId || '';
    refreshIntervalSelect.value = (settings.refreshInterval || 60).toString();

    applyUI(settings.language, settings.theme);
    updateSmartVisibility();

    // Populate Source Currency Chips
    enabledCurrenciesList = Array.isArray(settings.enabledCurrencies)
      ? [...settings.enabledCurrencies]
      : [...CurrencyStorage.DEFAULT_ENABLED_CURRENCIES];
    renderSourceCurrencyChips();

    // Populate Domain Chips
    domainChipsContainer.innerHTML = '';
    if (Array.isArray(settings.ignoredSites)) {
      settings.ignoredSites.forEach(d => addDomainChip(d));
    }

    // Populate Custom Currencies
    customList.innerHTML = '';
    if (Array.isArray(settings.customCurrencies)) {
      settings.customCurrencies.forEach(c => renderCustomCurrencyRow(c.code, c.symbol));
    }

    updateLiveSandbox();
  }

  populateUI(currentSettings);

  // Change Listeners for Autosave
  themeSelect.addEventListener('change', (e) => {
    CurrencyI18n.applyTheme(e.target.value);
    triggerAutoSave();
  });

  langSelect.addEventListener('change', (e) => {
    CurrencyI18n.applyI18n(e.target.value);
    updateSourceCurrenciesDropdown();
    triggerAutoSave();
    updateLiveSandbox();
  });

  targetCurrencySelect.addEventListener('change', () => {
    triggerAutoSave();
    updateLiveSandbox();
  });

  roundingSelect.addEventListener('change', () => {
    updateSmartVisibility();
    triggerAutoSave();
    updateLiveSandbox();
  });

  [roundingDirectionSelect, smartThresholdSelect, smartStyleSelect, assumeDollarCheckbox, refreshIntervalSelect].forEach(el => {
    el.addEventListener('change', () => {
      triggerAutoSave();
      updateLiveSandbox();
    });
  });

  appIdInput.addEventListener('input', triggerAutoSave);
});
