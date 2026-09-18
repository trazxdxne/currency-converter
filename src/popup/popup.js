document.addEventListener('DOMContentLoaded', async () => {
  const toggle = document.getElementById('toggleEnabled');
  const targetCurrencySelect = document.getElementById('popupTargetCurrency');
  const info = document.getElementById('lastUpdated');
  const rateSource = document.getElementById('rateSource');
  const refreshBtn = document.getElementById('refreshBtn');
  const syncIcon = document.getElementById('syncIcon');
  const optionsBtn = document.getElementById('optionsBtn');

  // Quick Calculator elements
  const calcInput = document.getElementById('calcInput');
  const calcPrefix = document.getElementById('calcPrefix');
  const calcResult = document.getElementById('calcResult');
  const calcSwapBtn = document.getElementById('calcSwapBtn');
  const calcSwapText = document.getElementById('calcSwapText');
  const calcPasteBtn = document.getElementById('calcPasteBtn');
  const calcCopyBtn = document.getElementById('calcCopyBtn');
  const copyBtnText = document.getElementById('copyBtnText');
  const presetPills = document.querySelectorAll('.preset-pill');

  let syncSettings = await CurrencyStorage.getSettings();
  let localData = await CurrencyStorage.getRates();

  const lang = syncSettings.language || 'ru';
  CurrencyI18n.applyTheme(syncSettings.theme || 'system');
  CurrencyI18n.applyI18n(lang);

  toggle.checked = syncSettings.enabled !== false;

  if (targetCurrencySelect) {
    targetCurrencySelect.value = syncSettings.targetCurrency || 'RUB';
  }

  // --- Date & Status Formatter ---
  function formatRelativeTime(timestamp, currentLanguage) {
    if (!timestamp) return CurrencyI18n.getTranslation(currentLanguage, "neverUpdated");
    const diffMs = Date.now() - timestamp;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMin / 60);

    if (diffMin < 1) {
      return currentLanguage === 'ru' ? 'Обновлено только что' : 'Updated just now';
    } else if (diffMin < 60) {
      return currentLanguage === 'ru' ? `Обновлено ${diffMin} мин. назад` : `Updated ${diffMin}m ago`;
    } else if (diffHours < 24) {
      return currentLanguage === 'ru' ? `Обновлено ${diffHours} ч. назад` : `Updated ${diffHours}h ago`;
    } else {
      const d = new Date(timestamp);
      return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
  }

  function updateStatus(data) {
    if (!data || !data.lastUpdated) {
      info.textContent = CurrencyI18n.getTranslation(lang, "neverUpdated");
      rateSource.textContent = "";
      return;
    }

    info.textContent = formatRelativeTime(data.lastUpdated, lang);

    const src = data.source || 'default';
    let srcLabel = src;
    if (src === 'openexchangerates') srcLabel = 'OpenExchangeRates (API)';
    else if (src === 'public_api') srcLabel = 'Open.er-api (Public)';
    else if (src === 'backup_api') srcLabel = 'ExchangeRate-API';
    else if (src === 'cache') srcLabel = 'Cache';
    else if (src === 'default') srcLabel = 'Default Fallback';

    rateSource.textContent = `${CurrencyI18n.getTranslation(lang, "rateSource")}: ${srcLabel}`;
  }

  updateStatus(localData);

  toggle.addEventListener('change', async () => {
    await CurrencyStorage.saveSettings({ enabled: toggle.checked });
  });

  if (targetCurrencySelect) {
    targetCurrencySelect.addEventListener('change', async () => {
      syncSettings.targetCurrency = targetCurrencySelect.value;
      await CurrencyStorage.saveSettings({ targetCurrency: targetCurrencySelect.value });
      updateSwapDirectionUI();
      recalcQuickCalc();
    });
  }

  // Refresh Rates Handler
  refreshBtn.addEventListener('click', () => {
    info.textContent = CurrencyI18n.getTranslation(lang, "syncing");
    refreshBtn.disabled = true;
    if (syncIcon) syncIcon.classList.add('animate-spin');

    chrome.runtime.sendMessage({ action: "refreshRates" }, async (response) => {
      refreshBtn.disabled = false;
      if (syncIcon) syncIcon.classList.remove('animate-spin');

      if (response && response.success) {
        localData = await CurrencyStorage.getRates();
        updateStatus(localData);
        recalcQuickCalc();
      } else {
        info.textContent = CurrencyI18n.getTranslation(lang, "updateFailed");
      }
    });
  });

  // --- Options Page Navigation ---
  async function openOptionsWithTab(tabName) {
    const optionsUrl = chrome.runtime.getURL(`src/options/options.html#${tabName}`);
    try {
      await chrome.storage.local.set({ targetOptionsTab: tabName });
    } catch (e) {}

    try {
      const tabs = await chrome.tabs.query({});
      const existing = tabs.find(t => t.url && t.url.includes('src/options/options.html'));
      if (existing) {
        await chrome.tabs.update(existing.id, { url: optionsUrl, active: true });
        if (existing.windowId) {
          await chrome.windows.update(existing.windowId, { focused: true });
        }
        window.close();
        return;
      }
    } catch (e) {}

    try {
      await chrome.tabs.create({ url: optionsUrl });
      window.close();
    } catch (e) {
      chrome.runtime.openOptionsPage();
    }
  }

  // Header gear icon opens Options page
  optionsBtn.addEventListener('click', () => openOptionsWithTab('general'));

  // --- Quick Calculator ---
  const symbolMap = CurrencyEngine.buildSymbolMap(syncSettings.customCurrencies);
  let isSwapped = false;

  function getCurrencySymbol(code) {
    const symbols = {
      RUB: '₽', USD: '$', EUR: '€', KZT: '₸', BYN: 'Br',
      UAH: 'грн', TRY: '₺', GEL: '₾', PLN: 'zł', CZK: 'Kč',
      GBP: '£', CNY: '¥', JPY: '¥', CAD: 'C$', AUD: 'A$', CHF: 'CHF'
    };
    return symbols[code] || code;
  }

  function updateSwapDirectionUI() {
    const targetCurr = targetCurrencySelect?.value || syncSettings.targetCurrency || 'RUB';
    const primaryCurr = targetCurr === 'USD' ? 'EUR' : 'USD';

    const source = isSwapped ? targetCurr : primaryCurr;
    const target = isSwapped ? primaryCurr : targetCurr;

    calcSwapText.textContent = `${source} → ${target}`;
    calcPrefix.textContent = getCurrencySymbol(source);
  }

  updateSwapDirectionUI();

  calcSwapBtn.addEventListener('click', () => {
    isSwapped = !isSwapped;
    updateSwapDirectionUI();
    recalcQuickCalc();
  });

  // Preset Buttons
  presetPills.forEach(pill => {
    pill.addEventListener('click', () => {
      calcInput.value = pill.dataset.preset;
      recalcQuickCalc();
    });
  });

  // Clipboard Paste Button
  calcPasteBtn.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        calcInput.value = text.trim();
        recalcQuickCalc();
      }
    } catch (e) {
      calcInput.focus();
    }
  });

  // 1-Click Copy Result Button
  let copyTimeout;
  calcCopyBtn.addEventListener('click', () => {
    const textToCopy = calcResult.textContent.trim();
    if (!textToCopy || textToCopy === '—') return;

    navigator.clipboard?.writeText?.(textToCopy);
    copyBtnText.textContent = CurrencyI18n.getTranslation(lang, 'copied');
    calcCopyBtn.classList.add('btn-secondary');
    calcCopyBtn.classList.remove('btn-primary');

    clearTimeout(copyTimeout);
    copyTimeout = setTimeout(() => {
      copyBtnText.textContent = CurrencyI18n.getTranslation(lang, 'copy');
      calcCopyBtn.classList.add('btn-primary');
      calcCopyBtn.classList.remove('btn-secondary');
    }, 1500);
  });

  function recalcQuickCalc() {
    const rawVal = calcInput.value.trim();
    if (!rawVal) {
      calcResult.textContent = '—';
      return;
    }

    const amount = CurrencyEngine.parseNumber(rawVal);
    if (isNaN(amount)) {
      calcResult.textContent = '—';
      return;
    }

    const targetCurr = targetCurrencySelect?.value || syncSettings.targetCurrency || 'RUB';
    const defaultSource = targetCurr === 'USD' ? 'EUR' : 'USD';

    let detected = CurrencyEngine.detectCurrency(rawVal, rawVal, symbolMap, syncSettings.assumeDollarIsUSD);

    let fromCurr;
    let toCurr;

    if (isSwapped) {
      fromCurr = targetCurr;
      toCurr = detected && detected !== targetCurr ? detected : defaultSource;
    } else {
      fromCurr = detected || defaultSource;
      toCurr = targetCurr;
    }

    const converted = CurrencyEngine.convert(amount, fromCurr, toCurr, localData.rates);

    if (!isNaN(converted)) {
      const formatted = CurrencyEngine.formatCurrency(converted, toCurr, {
        rounding: syncSettings.rounding,
        roundingDirection: syncSettings.roundingDirection,
        thousandSeparator: syncSettings.thousandSeparator,
        decimalSeparator: syncSettings.decimalSeparator,
        smartThreshold: syncSettings.smartThreshold,
        smartStyle: syncSettings.smartStyle,
        language: lang
      });
      calcResult.textContent = formatted;
    } else {
      calcResult.textContent = '—';
    }
  }

  calcInput.addEventListener('input', recalcQuickCalc);
  recalcQuickCalc();
});
