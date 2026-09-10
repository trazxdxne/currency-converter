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
      separatorLabel: "Разделитель тысяч:",
      space: "Пробел (1 000 ₽)",
      dot: "Точка (1.000,00 ₽)",
      comma: "Запятая (1,000.00 ₽)",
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
      tabCurrencies: "Валюты и сайты",
      tabPreview: "Тест"
    },
    en: {
      title: "Currency to RUB Converter",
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
      separatorLabel: "Thousands separator:",
      space: "Space (1 000 ₽)",
      dot: "Dot (1.000,00 ₽)",
      comma: "Comma (1,000.00 ₽)",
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
      tabCurrencies: "Currencies & Sites",
      tabPreview: "Live Test"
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
