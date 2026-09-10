document.addEventListener('DOMContentLoaded', async () => {
  const themeSelect = document.getElementById('theme');
  const langSelect = document.getElementById('language');
  const appIdInput = document.getElementById('appId');
  const displayModeSelect = document.getElementById('displayMode');
  const roundingSelect = document.getElementById('rounding');
  const roundingDirectionSelect = document.getElementById('roundingDirection');
  const separatorSelect = document.getElementById('separator');
  const refreshIntervalInput = document.getElementById('refreshInterval');
  const assumeDollarCheckbox = document.getElementById('assumeDollarIsUSD');
  const customList = document.getElementById('customCurrenciesList');
  const addCurrencyBtn = document.getElementById('addCurrencyBtn');
  const ignoredSitesInput = document.getElementById('ignoredSites');
  const testInput = document.getElementById('testInput');
  const testOutput = document.getElementById('testOutput');
  const status = document.getElementById('status');
  const saveBtn = document.getElementById('save');

  let currentSettings = await CurrencyStorage.getSettings();
  const ratesData = await CurrencyStorage.getRates();

  function applyUI(lang, theme) {
    CurrencyI18n.applyTheme(theme || currentSettings.theme || 'system');
    CurrencyI18n.applyI18n(lang || currentSettings.language || 'ru');
  }

  function renderCustomCurrencyRow(code = '', symbol = '') {
    const row = document.createElement('div');
    row.className = 'currency-row';

    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.className = 'curr-code';
    codeInput.value = code;
    codeInput.autocomplete = 'off';
    codeInput.spellcheck = false;
    codeInput.dataset.i18nPlaceholder = 'codePlaceholder';

    const symbolInput = document.createElement('input');
    symbolInput.type = 'text';
    symbolInput.className = 'curr-sym';
    symbolInput.value = symbol;
    symbolInput.autocomplete = 'off';
    symbolInput.spellcheck = false;
    symbolInput.dataset.i18nPlaceholder = 'symPlaceholder';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-remove';

    // Static SVG only; stored currency values are assigned via .value.
    removeBtn.innerHTML = `
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M18 6 6 18M6 6l12 12"/>
      </svg>
    `;

    row.append(codeInput, symbolInput, removeBtn);
    customList.appendChild(row);

    codeInput.addEventListener('input', updateLivePreview);
    symbolInput.addEventListener('input', updateLivePreview);

    removeBtn.addEventListener('click', () => {
      const nextTarget =
        row.nextElementSibling?.querySelector('.curr-code') ||
        row.previousElementSibling?.querySelector('.curr-code') ||
        addCurrencyBtn;

      row.remove();
      nextTarget.focus();
      updateLivePreview();
    });

    updateCurrencyRowLabels();

    return row;
  }

  function updateCurrencyRowLabels() {
    const lang = currentSettings.language || 'ru';

    customList.querySelectorAll('.currency-row').forEach(row => {
      const codeInput = row.querySelector('.curr-code');
      const symbolInput = row.querySelector('.curr-sym');
      const removeBtn = row.querySelector('.btn-remove');

      const codeLabel = CurrencyI18n.getTranslation(lang, 'codePlaceholder');
      const symbolLabel = CurrencyI18n.getTranslation(lang, 'symPlaceholder');
      const removeLabel = lang === 'ru' ? 'Удалить валюту' : 'Remove currency';

      codeInput.placeholder = codeLabel;
      codeInput.setAttribute('aria-label', codeLabel);

      symbolInput.placeholder = symbolLabel;
      symbolInput.setAttribute('aria-label', symbolLabel);

      removeBtn.title = removeLabel;
      removeBtn.setAttribute('aria-label', removeLabel);
    });
  }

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

  function updateLivePreview() {
    const testVal = (testInput.value || '').trim();
    if (!testVal) {
      testOutput.textContent = '';
      return;
    }

    const customCurrencies = getCustomCurrenciesFromUI();
    const symbolMap = CurrencyEngine.buildSymbolMap(customCurrencies);
    const assumeDollar = assumeDollarCheckbox.checked;

    const amount = CurrencyEngine.parseNumber(testVal);
    const detected = CurrencyEngine.detectCurrency(testVal, testVal, symbolMap, assumeDollar);

    if (isNaN(amount)) {
      testOutput.textContent = CurrencyI18n.getTranslation(currentSettings.language, 'testResult') + ' -';
      return;
    }

    const curr = detected || 'USD';
    const converted = CurrencyEngine.convert(amount, curr, 'RUB', ratesData.rates);

    if (!isNaN(converted)) {
      const formatted = CurrencyEngine.formatRUB(converted, {
        rounding: roundingSelect.value,
        roundingDirection: roundingDirectionSelect.value,
        separator: separatorSelect.value
      });

      const mode = displayModeSelect.value;
      if (mode === 'replace') {
        testOutput.textContent = `${testVal} → ${formatted}`;
      } else {
        testOutput.textContent = `${testVal} (${formatted})`;
      }
    } else {
      testOutput.textContent = `${testVal} → ? ₽`;
    }
  }

  // Tab Navigation
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;

      tabBtns.forEach(b => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });

      tabPanels.forEach(panel => {
        const isActive = panel.id === `panel-${targetTab}`;
        panel.classList.toggle('active', isActive);
      });
    });
  });

  // Populate UI values
  function populateUI(settings) {
    themeSelect.value = settings.theme || 'system';
    langSelect.value = settings.language || 'ru';
    appIdInput.value = settings.appId || '';
    displayModeSelect.value = settings.displayMode || 'append';
    roundingSelect.value = settings.rounding || '0';
    roundingDirectionSelect.value = settings.roundingDirection || 'up';
    separatorSelect.value = settings.separator || ' ';
    refreshIntervalInput.value = settings.refreshInterval || 60;
    assumeDollarCheckbox.checked = settings.assumeDollarIsUSD !== false;
    ignoredSitesInput.value = (settings.ignoredSites || []).join('\n');

    applyUI(settings.language, settings.theme);

    customList.innerHTML = '';
    if (Array.isArray(settings.customCurrencies)) {
      settings.customCurrencies.forEach(c => renderCustomCurrencyRow(c.code, c.symbol));
    }

    updateLivePreview();
  }

  populateUI(currentSettings);

  // Event Listeners
  themeSelect.addEventListener('change', (e) => {
    currentSettings.theme = e.target.value;
    CurrencyI18n.applyTheme(e.target.value);
  });

  langSelect.addEventListener('change', (e) => {
    currentSettings.language = e.target.value;
    CurrencyI18n.applyI18n(e.target.value);
    updateCurrencyRowLabels();
    updateLivePreview();
  });

  [displayModeSelect, roundingSelect, roundingDirectionSelect, separatorSelect, assumeDollarCheckbox].forEach(el => {
    el.addEventListener('change', updateLivePreview);
  });

  testInput.addEventListener('input', updateLivePreview);
  addCurrencyBtn.addEventListener('click', () => {
    const row = renderCustomCurrencyRow();
    row.querySelector('.curr-code').focus();
    updateLivePreview();
  });

  saveBtn.addEventListener('click', async () => {
    const updatedSettings = {
      theme: themeSelect.value,
      language: langSelect.value,
      appId: appIdInput.value.trim(),
      displayMode: displayModeSelect.value,
      rounding: roundingSelect.value,
      roundingDirection: roundingDirectionSelect.value,
      separator: separatorSelect.value,
      refreshInterval: Math.max(5, parseInt(refreshIntervalInput.value, 10) || 60),
      assumeDollarIsUSD: assumeDollarCheckbox.checked,
      ignoredSites: ignoredSitesInput.value.split('\n').map(s => s.trim()).filter(Boolean),
      customCurrencies: getCustomCurrenciesFromUI()
    };

    await CurrencyStorage.saveSettings(updatedSettings);
    currentSettings = { ...currentSettings, ...updatedSettings };

    chrome.runtime.sendMessage({ action: "updateAlarm", interval: updatedSettings.refreshInterval });
    if (updatedSettings.appId) {
      chrome.runtime.sendMessage({ action: "refreshRates" });
    }

    status.textContent = CurrencyI18n.getTranslation(updatedSettings.language, 'saved');
    setTimeout(() => {
      status.textContent = '';
    }, 2500);
  });
});
