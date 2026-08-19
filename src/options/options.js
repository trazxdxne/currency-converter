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
    CurrencyI18n.applyTheme(theme);
    CurrencyI18n.applyI18n(lang);
  }

  function renderCustomCurrencyRow(code = '', symbol = '') {
    const div = document.createElement('div');
    div.className = 'currency-row';
    div.innerHTML = `
      <input type="text" class="curr-code" value="${code}" data-i18n-placeholder="codePlaceholder" placeholder="${CurrencyI18n.getTranslation(currentSettings.language, 'codePlaceholder')}">
      <input type="text" class="curr-sym" value="${symbol}" data-i18n-placeholder="symPlaceholder" placeholder="${CurrencyI18n.getTranslation(currentSettings.language, 'symPlaceholder')}">
      <button type="button" class="btn-remove" title="Remove">✕</button>
    `;
    div.querySelector('.btn-remove').addEventListener('click', () => {
      div.remove();
      updateLivePreview();
    });
    div.querySelectorAll('input').forEach(inp => inp.addEventListener('input', updateLivePreview));
    customList.appendChild(div);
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
    CurrencyI18n.applyTheme(e.target.value);
  });

  langSelect.addEventListener('change', (e) => {
    currentSettings.language = e.target.value;
    CurrencyI18n.applyI18n(e.target.value);
    updateLivePreview();
  });

  [displayModeSelect, roundingSelect, roundingDirectionSelect, separatorSelect, assumeDollarCheckbox].forEach(el => {
    el.addEventListener('change', updateLivePreview);
  });

  testInput.addEventListener('input', updateLivePreview);
  addCurrencyBtn.addEventListener('click', () => {
    renderCustomCurrencyRow();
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
