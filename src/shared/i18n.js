/**
 * I18n & Theme Helper Module
 */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CurrencyI18n = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const DICTIONARIES = {
    ru: {
      title: "Конвертер валют в рубли",
      enable: "Включить конвертацию",
      loading: "Загрузка данных...",
      refresh: "Обновить курсы сейчас",
      options: "Настройки",
      updating: "Обновление курсов...",
      updateSuccess: "Курсы успешно обновлены",
      updateFailed: "Не удалось обновить курсы",
      neverUpdated: "Курсы еще не обновлялись",
      quickConvertTitle: "Быстрый расчет",
      quickConvertPlaceholder: "Введите сумму (напр. $100 или 50 EUR)",
      rateSource: "Источник",
      themeLabel: "Тема оформления:",
      themeLight: "Светлая",
      themeDark: "Темная",
      themeSystem: "Системная",
      langLabel: "Язык интерфейса:",
      appIdLabel: "OpenExchangeRates App ID (опционально):",
      appIdHint: "Бесплатный ключ на <a href=\"https://openexchangerates.org/signup\" target=\"_blank\">openexchangerates.org</a>. Если не указан, используется публичный API.",
      displayModeLabel: "Режим отображения на сайтах:",
      append: "Добавлять рядом в скобках ($100 (9 000 ₽))",
      replace: "Заменять оригинальную цену (9 000 ₽)",
      roundingLabel: "Формат округления:",
      smart: "Умное (тыс./млн/млрд)",
      nearest: "До целого рубля (без копеек)",
      twoDec: "Два знака (с копейками)",
      noneExact: "Точное (без округления)",
      roundingDirLabel: "Направление округления:",
      roundUp: "В большую сторону (Math.ceil)",
      roundDown: "В меньшую сторону (Math.floor)",
      roundMath: "Математическое (Math.round)",
      targetCurrencyLabel: "Целевая валюта:",
      separatorLabel: "Разделитель тысяч:",
      thousandSeparatorLabel: "Разделитель тысяч:",
      decimalSeparatorLabel: "Десятичный разделитель:",
      space: "Пробел (1 000)",
      dot: "Точка (1.000)",
      comma: "Запятая (1,000)",
      sepSpace: "Пробел (1 000)",
      sepDot: "Точка (1.000)",
      sepComma: "Запятая (1,000)",
      sepNone: "Без разделителя (1000)",
      decComma: "Запятая (0,00 / 1,5 млн)",
      decDot: "Точка (0.00 / 1.5 млн)",
      smartThresholdLabel: "Порог Smart-сокращения:",
      threshold1k: "От 1 000 (1 500 → 1,5 тыс.)",
      threshold10k: "От 10 000 (15 000 → 15 тыс.)",
      threshold100k: "От 100 000 (25 000 ₽, но 150 тыс. ₽)",
      threshold1m: "Только миллионы — от 1 000 000 (1,5 млн)",
      smartStyleLabel: "Стиль Smart-сокращений:",
      styleClassic: "Классический (тыс. / млн / млрд / трлн)",
      styleSlang: "Сленговый / краткий (к / кк / ккк / кккк)",
      refreshIntervalLabel: "Интервал автообновления курсов (в минутах):",
      assumeDollarLabel: "Считать символ «$» долларом США (USD)",
      customCurrLabel: "Дополнительные валюты:",
      addCurr: "+ Добавить валюту",
      codePlaceholder: "Код (напр. KZT)",
      symPlaceholder: "Символ (напр. ₸)",
      ignoredSitesLabel: "Игнорируемые сайты (по одному домену на строку):",
      save: "Сохранить настройки",
      saved: "Настройки успешно сохранены!",
      testTitle: "Тестовый калькулятор (предпросмотр):",
      testInputPlaceholder: "Введите тестовую сумму, например: $149.99 или 500 €",
      testResult: "Результат конвертации:",
      tabGeneral: "Основные",
      tabFormatting: "Форматирование",
      tabSites: "Расширенные и API",
      tabCurrencies: "Валюты и сайты",
      tabPreview: "Тест",
      currentWebsite: "Текущий сайт",
      active: "Активно",
      paused: "На паузе",
      pausedOnSite: "Приостановлено на сайте",
      systemTab: "Системная страница",
      notSupported: "Недоступно",
      systemPageHint: "Конвертация недоступна на системных страницах браузера",
      pause: "Пауза",
      resume: "Включить",
      swap: "Сменить направление",
      paste: "Вставить",
      copy: "Копировать",
      copied: "Скопировано!",
      presets: "Пресеты:",
      sync: "Обновить",
      syncing: "Обновление...",
      advancedSettings: "Расширенные настройки",
      autoInPage: "Автоперевод на страницах",
      convertedTotal: "Сконвертировано",
      autosaved: "Все изменения сохранены",
      saving: "Сохранение...",
      appearance: "Внешний вид и регион",
      displayStyle: "Стиль отображения на страницах",
      appendBeside: "Добавлять рядом",
      appendDesc: "Оригинал всегда виден ($99 (9 200 ₽))",
      replaceOriginal: "Заменять оригинальную цену",
      replaceDesc: "Чистый вид, оригинал при наведении",
      roundingLogic: "Логика округления и точности",
      precisionMode: "Режим точности:",
      ignoredDomainsTitle: "Игнорируемые домены (не конвертировать на них)",
      ignoredDomainsSub: "Домены, где расширение автоматически отключается",
      addDomain: "+ Добавить",
      domainPlaceholder: "напр. ebay.com или bank.ru",
      feedSyncTitle: "Источники курсов и расписание",
      syncFreq: "Частота обновления:",
      every15m: "Каждые 15 минут",
      every1h: "Каждый 1 час (по умолчанию)",
      every6h: "Каждые 6 часов",
      every24h: "Раз в сутки",
      liveSandbox: "Интерактивная песочница",
      liveSandboxDesc: "Введите любую тестовую сумму, чтобы проверить формат и округление в реальном времени:",
      testInputLabel: "Тестовое выражение:",
      inlinePreviewLabel: "Предпросмотр на веб-странице:",
      extractedAmount: "Извлеченная сумма:",
      sourceLabel: "Исходная:",
      targetResult: "Результат:",
      sandboxNote: "Все изменения сразу отображаются в предпросмотре и автоматически сохраняются.",
      retailPricePrefix: "Розничная цена: ",
      sourceCurrenciesTitle: "Конвертируемые валюты",
      sourceCurrenciesSub: "Валюты для перевода на страницах",
      addCurrencyPlaceholder: "+ Выбрать валюту...",
      manualCodePlaceholder: "Код",
      presetPopular: "Основные",
      presetAll: "Все",
      presetClear: "Сброс",
      noCurrenciesSelected: "Не выбрано ни одной валюты"
    },
    en: {
      title: "Currency Converter",
      enable: "Enable Conversion",
      loading: "Loading data...",
      refresh: "Refresh Rates Now",
      options: "Settings",
      updating: "Updating rates...",
      updateSuccess: "Rates updated successfully",
      updateFailed: "Failed to update rates",
      neverUpdated: "Never updated",
      quickConvertTitle: "Quick Converter",
      quickConvertPlaceholder: "Enter amount (e.g. $100 or 50 EUR)",
      rateSource: "Source",
      themeLabel: "Theme:",
      themeLight: "Light",
      themeDark: "Dark",
      themeSystem: "System",
      langLabel: "Language:",
      appIdLabel: "OpenExchangeRates App ID (optional):",
      appIdHint: "Get a free App ID at <a href=\"https://openexchangerates.org/signup\" target=\"_blank\">openexchangerates.org</a>. If blank, free public API is used.",
      displayModeLabel: "Display Mode on Web Pages:",
      append: "Append in brackets ($100 (9,000 ₽))",
      replace: "Replace original price (9,000 ₽)",
      roundingLabel: "Rounding format:",
      smart: "Smart (k / mln / bn)",
      nearest: "Nearest integer (no cents)",
      twoDec: "Two decimals (with cents)",
      noneExact: "Exact (no rounding)",
      roundingDirLabel: "Rounding Direction:",
      roundUp: "Round Up (Math.ceil)",
      roundDown: "Round Down (Math.floor)",
      roundMath: "Mathematical (Math.round)",
      targetCurrencyLabel: "Target Currency:",
      separatorLabel: "Thousands separator:",
      thousandSeparatorLabel: "Thousands separator:",
      decimalSeparatorLabel: "Decimal separator:",
      space: "Space (1 000)",
      dot: "Dot (1.000)",
      comma: "Comma (1,000)",
      sepSpace: "Space (1 000)",
      sepDot: "Dot (1.000)",
      sepComma: "Comma (1,000)",
      sepNone: "None (1000)",
      decComma: "Comma (0,00 / 1,5M)",
      decDot: "Dot (0.00 / 1.5M)",
      smartThresholdLabel: "Smart threshold:",
      threshold1k: "From 1,000 (1,500 → 1.5 k)",
      threshold10k: "From 10,000 (15,000 → 15 k)",
      threshold100k: "From 100,000 (25,000 ₽, but 150 k)",
      threshold1m: "Millions only — from 1,000,000 (1.5 M)",
      smartStyleLabel: "Smart style:",
      styleClassic: "Classic (k / M / B / T)",
      styleSlang: "Slang / compact (k / kk / kkk / kkkk)",
      refreshIntervalLabel: "Rates auto-refresh interval (minutes):",
      assumeDollarLabel: "Treat generic \"$\" symbol as US Dollar (USD)",
      customCurrLabel: "Custom Tracked Currencies:",
      addCurr: "+ Add Currency",
      codePlaceholder: "Code (e.g. KZT)",
      symPlaceholder: "Symbol (e.g. ₸)",
      ignoredSitesLabel: "Ignored Sites (one domain per line):",
      save: "Save Settings",
      saved: "Settings saved successfully!",
      testTitle: "Live Preview / Test Calculator:",
      testInputPlaceholder: "Type a test amount, e.g. $149.99 or 500 €",
      testResult: "Conversion Result:",
      tabGeneral: "General",
      tabFormatting: "Formatting",
      tabSites: "Advanced & APIs",
      tabCurrencies: "Currencies & Sites",
      tabPreview: "Live Test",
      currentWebsite: "Current Website",
      active: "Active",
      paused: "Paused",
      pausedOnSite: "Paused on this site",
      systemTab: "System Page",
      notSupported: "Not Supported",
      systemPageHint: "Conversion is not supported on browser system pages",
      pause: "Pause",
      resume: "Resume",
      swap: "Swap direction",
      paste: "Paste",
      copy: "Copy",
      copied: "Copied!",
      presets: "Presets:",
      sync: "Sync",
      syncing: "Syncing...",
      advancedSettings: "Advanced Settings",
      autoInPage: "Auto In-Page Translation",
      convertedTotal: "Converted Total",
      autosaved: "All changes autosaved",
      saving: "Saving changes...",
      appearance: "Appearance & Regional",
      displayStyle: "In-Page Display Style",
      appendBeside: "Append Beside",
      appendDesc: "Keeps original visible at all times ($99 (9 200 ₽))",
      replaceOriginal: "Replace Original",
      replaceDesc: "Cleanest look, original on hover",
      roundingLogic: "Rounding & Precision Logic",
      precisionMode: "Precision Mode:",
      ignoredDomainsTitle: "Ignored Domains (Never Convert On These)",
      ignoredDomainsSub: "Domains where the extension is automatically disabled",
      addDomain: "+ Add Domain",
      domainPlaceholder: "e.g. ebay.com or internal-bank.ru",
      feedSyncTitle: "Rate Feeds & Sync Schedule",
      syncFreq: "Sync Frequency:",
      every15m: "Every 15 minutes",
      every1h: "Every 1 hour (Default)",
      every6h: "Every 6 hours",
      every24h: "Once per day",
      liveSandbox: "Interactive Live Sandbox",
      liveSandboxDesc: "Type any arbitrary price string below to test how your display mode, rounding, and separators look in real time:",
      testInputLabel: "Test Input Expression:",
      inlinePreviewLabel: "Webpage In-Line Preview:",
      extractedAmount: "Extracted Amount:",
      sourceLabel: "Source:",
      targetResult: "Target Result:",
      sandboxNote: "Any tweaks made to currency, rounding, or display options instantly reflect in this preview and are stored automatically.",
      retailPricePrefix: "Retail price: ",
      sourceCurrenciesTitle: "Source currencies",
      sourceCurrenciesSub: "Currencies to detect and convert on pages",
      addCurrencyPlaceholder: "+ Select currency...",
      manualCodePlaceholder: "Code",
      presetPopular: "Main",
      presetAll: "All",
      presetClear: "Reset",
      noCurrenciesSelected: "No currencies selected"
    }
  };

  let currentLang = "ru";

  function getTranslation(lang, key) {
    const l = DICTIONARIES[lang] || DICTIONARIES.ru;
    return l[key] || (DICTIONARIES.en && DICTIONARIES.en[key]) || key;
  }

  function applyI18n(lang = "ru", rootDoc = document) {
    currentLang = lang;
    const dict = DICTIONARIES[lang] || DICTIONARIES.ru;

    rootDoc.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) {
        if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit')) {
          el.value = dict[key];
        } else {
          el.textContent = dict[key];
        }
      }
    });

    rootDoc.querySelectorAll('[data-i18n-html]').forEach(el => {
      const key = el.getAttribute('data-i18n-html');
      if (dict[key]) {
        el.innerHTML = dict[key];
      }
    });

    rootDoc.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (dict[key]) {
        el.placeholder = dict[key];
      }
    });

    rootDoc.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      if (dict[key]) {
        el.title = dict[key];
      }
    });
  }

  let systemThemeListener = null;

  function applyTheme(theme = "system", rootDoc = document) {
    const body = rootDoc.body;
    if (!body) return;

    if (systemThemeListener && window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      if (media && media.removeEventListener) {
        media.removeEventListener('change', systemThemeListener);
      }
      systemThemeListener = null;
    }

    if (theme === 'dark') {
      body.classList.add('dark-theme');
      body.classList.remove('light-theme');
    } else if (theme === 'light') {
      body.classList.remove('dark-theme');
      body.classList.add('light-theme');
    } else {
      // system theme
      body.classList.remove('light-theme');
      const media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
      const updateSystemTheme = () => {
        if (media && media.matches) {
          body.classList.add('dark-theme');
        } else {
          body.classList.remove('dark-theme');
        }
      };
      updateSystemTheme();

      if (media && media.addEventListener) {
        systemThemeListener = updateSystemTheme;
        media.addEventListener('change', systemThemeListener);
      }
    }
  }

  return {
    DICTIONARIES,
    getTranslation,
    applyI18n,
    applyTheme
  };
});
