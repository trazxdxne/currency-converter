document.addEventListener('DOMContentLoaded', async () => {
  const toggle = document.getElementById('toggleEnabled');
  const info = document.getElementById('lastUpdated');
  const rateSource = document.getElementById('rateSource');
  const refreshBtn = document.getElementById('refreshBtn');
  const optionsBtn = document.getElementById('optionsBtn');
  const calcInput = document.getElementById('calcInput');
  const calcResult = document.getElementById('calcResult');

  const syncSettings = await CurrencyStorage.getSettings();
  const localData = await CurrencyStorage.getRates();

  CurrencyI18n.applyTheme(syncSettings.theme || 'system');
  CurrencyI18n.applyI18n(syncSettings.language || 'ru');

  toggle.checked = syncSettings.enabled !== false;

  function formatDateTime(timestamp, lang) {
    const d = new Date(timestamp);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    const timeStr = `${hh}:${mm}:${ss}`;

    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();

    const dateStr = (lang === 'en')
      ? `${month}/${day}/${year}`
      : `${day}.${month}.${year}`;

    return `${timeStr} ${dateStr}`;
  }

  function updateStatus(data) {
    if (!data || !data.lastUpdated) {
      info.textContent = CurrencyI18n.getTranslation(syncSettings.language, "neverUpdated");
      rateSource.textContent = "";
      return;
    }

    info.textContent = formatDateTime(data.lastUpdated, syncSettings.language);

    const src = data.source || 'default';
    let srcLabel = src;
    if (src === 'openexchangerates') srcLabel = 'OpenExchangeRates (API Key)';
    else if (src === 'public_api') srcLabel = 'Open.er-api (Public)';
    else if (src === 'backup_api') srcLabel = 'ExchangeRate-API (Backup)';
    else if (src === 'cache') srcLabel = 'Offline Cache';
    else if (src === 'default') srcLabel = 'Default Rates';

    rateSource.textContent = `${CurrencyI18n.getTranslation(syncSettings.language, "rateSource")}: ${srcLabel}`;
  }

  updateStatus(localData);

  toggle.addEventListener('change', async () => {
    await CurrencyStorage.saveSettings({ enabled: toggle.checked });
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        chrome.tabs.reload(tabs[0].id);
      }
    });
  });

  refreshBtn.addEventListener('click', () => {
    info.textContent = CurrencyI18n.getTranslation(syncSettings.language, "updating");
    refreshBtn.disabled = true;

    chrome.runtime.sendMessage({ action: "refreshRates" }, async (response) => {
      refreshBtn.disabled = false;
      if (response && response.success) {
        const freshData = await CurrencyStorage.getRates();
        updateStatus(freshData);
      } else {
        info.textContent = CurrencyI18n.getTranslation(syncSettings.language, "updateFailed");
      }
    });
  });

  optionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Quick Calculator
  const symbolMap = CurrencyEngine.buildSymbolMap(syncSettings.customCurrencies);

  calcInput.addEventListener('input', () => {
    const val = calcInput.value.trim();
    if (!val) {
      calcResult.textContent = '';
      return;
    }

    const amount = CurrencyEngine.parseNumber(val);
    const curr = CurrencyEngine.detectCurrency(val, val, symbolMap, syncSettings.assumeDollarIsUSD);

    if (isNaN(amount)) {
      calcResult.textContent = '';
      return;
    }

    const targetCurr = curr || 'USD';
    const converted = CurrencyEngine.convert(amount, targetCurr, 'RUB', localData.rates);

    if (!isNaN(converted)) {
      const formatted = CurrencyEngine.formatRUB(converted, {
        rounding: syncSettings.rounding,
        roundingDirection: syncSettings.roundingDirection,
        separator: syncSettings.separator
      });
      calcResult.textContent = `${amount} ${targetCurr} ≈ ${formatted}`;
    } else {
      calcResult.textContent = '';
    }
  });
});
