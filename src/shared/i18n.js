// @ts-check
/**
 * CurrencyExt.i18n - RU/EN dictionaries, safe DOM binding (no innerHTML),
 * localized currency <select> builders, relative time/source formatters, and theme sync.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const currencies =
    typeof module === 'object' && module.exports ? require('./currencies.js') : ns.currencies;
  const api = factory(currencies);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.i18n = api;
  root.CurrencyI18n = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ Currencies) => {
    const DICTIONARIES = Object.freeze({
      ru: Object.freeze({
        title: 'Конвертер валют',
        autoInPage: 'Автоперевод цен на страницах',
        options: 'Настройки',
        globalToggleLabel: 'Включить или выключить конвертацию везде',
        loading: 'Загрузка данных...',
        sync: 'Обновить',
        syncing: 'Обновление...',
        updateFailed: 'Не удалось обновить курсы',
        neverUpdated: 'Курсы еще не обновлялись',
        updatedJustNow: 'Обновлено только что',
        updatedMinutesAgo: 'Обновлено {n} мин. назад',
        updatedHoursAgo: 'Обновлено {n} ч. назад',
        rateSource: 'Источник',
        sourceOpenExchangeRates: 'OpenExchangeRates (API)',
        sourcePublicApi: 'Open.er-api (Public)',
        sourceBackupApi: 'ExchangeRate-API',
        sourceCache: 'Кэш',
        sourceDefault: 'Базовые курсы',
        currentWebsite: 'Текущий сайт',
        active: 'Активно',
        paused: 'На паузе',
        globalDisabled: 'Отключено глобально',
        systemTab: 'Системная страница',
        notSupported: 'Недоступно',
        systemPageHint: 'Конвертация недоступна на системных страницах браузера',
        pause: 'Пауза',
        resume: 'Включить',
        targetCurrencyLabel: 'Целевая валюта:',
        quickConvertTitle: 'Быстрый расчет',
        swap: 'Сменить направление',
        paste: 'Вставить',
        copy: 'Копировать',
        copied: 'Скопировано!',
        copyFailed: 'Ошибка',
        presets: 'Пресеты:',
        convertedTotal: 'Сконвертировано',
        autosaved: 'Все изменения сохранены',
        saving: 'Сохранение...',
        saveFailed: 'Ошибка сохранения',
        tabsAriaLabel: 'Разделы настроек',
        tabGeneral: 'Основные',
        tabFormatting: 'Форматирование',
        tabSites: 'Расширенные и API',
        appearance: 'Внешний вид и регион',
        themeLabel: 'Тема оформления:',
        themeLight: 'Светлая',
        themeDark: 'Темная',
        themeSystem: 'Системная',
        langLabel: 'Язык интерфейса:',
        sourceCurrenciesTitle: 'Конвертируемые валюты',
        sourceCurrenciesSub: 'Валюты для обнаружения и перевода на страницах',
        addCurrencyPlaceholder: '+ Выбрать валюту...',
        manualCodePlaceholder: 'Код',
        addBtn: '+ Добавить',
        presetPopular: 'Основные (4)',
        presetReset: 'По умолчанию (15)',
        presetAll: 'Все',
        presetClear: 'Очистить',
        noCurrenciesSelected: 'Не выбрано ни одной валюты',
        displayStyle: 'Стиль отображения на страницах',
        appendBeside: 'Добавлять рядом',
        appendDesc: 'Оригинал всегда виден ($99 (8 910 ₽))',
        replaceOriginal: 'Заменять оригинальную цену',
        replaceDesc: 'Чистый вид, оригинал при наведении',
        assumeDollarLabel: 'Считать символ «$» долларом США (USD)',
        roundingLogic: 'Логика округления и точности',
        roundingLabel: 'Формат округления:',
        smart: 'Умное (тыс. / млн / млрд / трлн)',
        nearest: 'До целого (без дробной части)',
        twoDec: 'Два знака (0,00)',
        noneExact: 'Точное (без округления)',
        roundingDirLabel: 'Направление округления:',
        roundMath: 'Математическое (Math.round)',
        roundUp: 'В большую сторону (Math.ceil)',
        roundDown: 'В меньшую сторону (Math.floor)',
        smartThresholdLabel: 'Порог Smart-сокращения:',
        threshold1k: 'От 1 000 (1 500 → 1,5 тыс.)',
        threshold10k: 'От 10 000 (15 000 → 15 тыс.)',
        threshold100k: 'От 100 000 (25 000, но 150 тыс.)',
        threshold1m: 'От 1 000 000 (1,5 млн)',
        smartStyleLabel: 'Стиль Smart-сокращений:',
        styleClassic: 'Классический (тыс. / млн / млрд / трлн)',
        styleSlang: 'Сленговый / краткий (к / кк / ккк / кккк)',
        thousandSeparatorLabel: 'Разделитель тысяч:',
        sepSpace: 'Пробел (1 000 000)',
        sepDot: 'Точка (1.000.000)',
        sepComma: 'Запятая (1,000,000)',
        sepNone: 'Без разделителя (1000000)',
        decimalSeparatorLabel: 'Десятичный разделитель:',
        decComma: 'Запятая (0,99 / 1,5 млн)',
        decDot: 'Точка (0.99 / 1.5 млн)',
        scannerCardTitle: 'Сканер страницы и фильтрация',
        scannerCardSub: 'Порог суммы и частота обновления динамического DOM',
        minimumAmountLabel: 'Минимальная сумма конвертации:',
        minimumAmountHint: '0 — конвертировать любые цены, включая центы ($0.50)',
        throttleMsLabel: 'Задержка сканера DOM:',
        throttle50: '50 мс — Мгновенно',
        throttle150: '150 мс — Сбалансированно (по умолчанию)',
        throttle300: '300 мс — Умеренно',
        throttle500: '500 мс — Экономно',
        throttle1000: '1000 мс — Минимум нагрузки',
        ignoredDomainsTitle: 'Игнорируемые домены (не конвертировать на них)',
        ignoredDomainsSub: 'Домены и поддомены, где расширение автоматически отключается',
        domainPlaceholder: 'напр. ebay.com или bank.ru',
        noIgnoredDomains: 'Нет добавленных исключений',
        customCurrLabel: 'Дополнительные валюты:',
        addCurr: '+ Добавить валюту',
        codePlaceholder: 'Код (напр. KZT)',
        symPlaceholder: 'Символ (напр. ₸)',
        removeItemAria: 'Удалить {item}',
        feedSyncTitle: 'Источники курсов и расписание',
        appIdLabel: 'OpenExchangeRates App ID (локально):',
        showAppId: 'Показать ключ',
        hideAppId: 'Скрыть ключ',
        appIdHintPrefix: 'Бесплатный ключ на ',
        appIdHintSuffix: '. Хранится только локально; если пусто, используется публичный API.',
        syncFreq: 'Частота обновления:',
        every15m: 'Каждые 15 минут',
        every1h: 'Каждый 1 час (по умолчанию)',
        every6h: 'Каждые 6 часов',
        every24h: 'Раз в сутки',
        liveSandbox: 'Интерактивная песочница',
        liveSandboxDesc:
          'Введите тестовую сумму (например $149.99 или $1.5k), чтобы проверить формат и фильтры:',
        testInputLabel: 'Тестовое выражение:',
        inlinePreviewLabel: 'Предпросмотр на веб-странице:',
        retailPricePrefix: 'Розничная цена: ',
        extractedAmount: 'Разбор выражения:',
        sourceLabel: 'Исходная:',
        targetResult: 'Результат:',
        sandboxNote:
          'Все изменения сразу отображаются в предпросмотре и автоматически сохраняются.',
        sandboxBelowMinimum: 'Пропущено (< мин. {min})',
        sandboxDisabledCurrency: 'Валюта {code} отключена',
        sandboxNoCurrency: 'Укажите валюту (напр. $100)',
        sandboxInvalidInput: 'Некорректная сумма'
      }),
      en: Object.freeze({
        title: 'Currency Converter',
        autoInPage: 'Automatic in-page price conversion',
        options: 'Settings',
        globalToggleLabel: 'Enable or disable conversion everywhere',
        loading: 'Loading data...',
        sync: 'Sync',
        syncing: 'Syncing...',
        updateFailed: 'Failed to update rates',
        neverUpdated: 'Never updated',
        updatedJustNow: 'Updated just now',
        updatedMinutesAgo: 'Updated {n}m ago',
        updatedHoursAgo: 'Updated {n}h ago',
        rateSource: 'Source',
        sourceOpenExchangeRates: 'OpenExchangeRates (API)',
        sourcePublicApi: 'Open.er-api (Public)',
        sourceBackupApi: 'ExchangeRate-API',
        sourceCache: 'Cache',
        sourceDefault: 'Built-in Fallback',
        currentWebsite: 'Current Website',
        active: 'Active',
        paused: 'Paused',
        globalDisabled: 'Disabled globally',
        systemTab: 'System Page',
        notSupported: 'Not Supported',
        systemPageHint: 'Conversion is not supported on browser system pages',
        pause: 'Pause',
        resume: 'Resume',
        targetCurrencyLabel: 'Target Currency:',
        quickConvertTitle: 'Quick Converter',
        swap: 'Swap direction',
        paste: 'Paste',
        copy: 'Copy',
        copied: 'Copied!',
        copyFailed: 'Failed',
        presets: 'Presets:',
        convertedTotal: 'Converted Total',
        autosaved: 'All changes autosaved',
        saving: 'Saving changes...',
        saveFailed: 'Failed to save',
        tabsAriaLabel: 'Settings sections',
        tabGeneral: 'General',
        tabFormatting: 'Formatting',
        tabSites: 'Advanced & APIs',
        appearance: 'Appearance & Regional',
        themeLabel: 'Theme:',
        themeLight: 'Light',
        themeDark: 'Dark',
        themeSystem: 'System',
        langLabel: 'Language:',
        sourceCurrenciesTitle: 'Source Currencies',
        sourceCurrenciesSub: 'Currencies to detect and convert on web pages',
        addCurrencyPlaceholder: '+ Select currency...',
        manualCodePlaceholder: 'Code',
        addBtn: '+ Add',
        presetPopular: 'Core (4)',
        presetReset: 'Default (15)',
        presetAll: 'All',
        presetClear: 'Clear',
        noCurrenciesSelected: 'No currencies selected',
        displayStyle: 'In-Page Display Style',
        appendBeside: 'Append Beside',
        appendDesc: 'Keeps original visible ($99 (8,910 ₽))',
        replaceOriginal: 'Replace Original',
        replaceDesc: 'Cleanest look, original on hover',
        assumeDollarLabel: 'Treat generic "$" symbol as US Dollar (USD)',
        roundingLogic: 'Rounding & Precision Logic',
        roundingLabel: 'Rounding format:',
        smart: 'Smart (k / M / B / T)',
        nearest: 'Nearest integer (no decimals)',
        twoDec: 'Two decimals (0.00)',
        noneExact: 'Exact (no rounding)',
        roundingDirLabel: 'Rounding Direction:',
        roundMath: 'Mathematical (Math.round)',
        roundUp: 'Round Up (Math.ceil)',
        roundDown: 'Round Down (Math.floor)',
        smartThresholdLabel: 'Smart threshold:',
        threshold1k: 'From 1,000 (1,500 → 1.5 k)',
        threshold10k: 'From 10,000 (15,000 → 15 k)',
        threshold100k: 'From 100,000 (25,000, but 150 k)',
        threshold1m: 'From 1,000,000 (1.5 M)',
        smartStyleLabel: 'Smart style:',
        styleClassic: 'Classic (k / M / B / T)',
        styleSlang: 'Slang / compact (k / kk / kkk / kkkk)',
        thousandSeparatorLabel: 'Thousands separator:',
        sepSpace: 'Space (1 000 000)',
        sepDot: 'Dot (1.000.000)',
        sepComma: 'Comma (1,000,000)',
        sepNone: 'None (1000000)',
        decimalSeparatorLabel: 'Decimal separator:',
        decComma: 'Comma (0,99 / 1,5 M)',
        decDot: 'Dot (0.99 / 1.5 M)',
        scannerCardTitle: 'Page Scanner & Filtering',
        scannerCardSub: 'Minimum amount threshold and dynamic DOM scan throttling',
        minimumAmountLabel: 'Minimum amount to convert:',
        minimumAmountHint: '0 converts all prices, including cents ($0.50)',
        throttleMsLabel: 'DOM scanner throttle:',
        throttle50: '50 ms — Instant',
        throttle150: '150 ms — Balanced (Default)',
        throttle300: '300 ms — Moderate',
        throttle500: '500 ms — Conservative',
        throttle1000: '1000 ms — Low CPU',
        ignoredDomainsTitle: 'Ignored Domains (Never Convert On These)',
        ignoredDomainsSub: 'Domains and subdomains where the extension automatically pauses',
        domainPlaceholder: 'e.g. ebay.com or internal-bank.ru',
        noIgnoredDomains: 'No ignored domains',
        customCurrLabel: 'Custom Tracked Currencies:',
        addCurr: '+ Add Currency',
        codePlaceholder: 'Code (e.g. KZT)',
        symPlaceholder: 'Symbol (e.g. ₸)',
        removeItemAria: 'Remove {item}',
        feedSyncTitle: 'Rate Feeds & Sync Schedule',
        appIdLabel: 'OpenExchangeRates App ID (local only):',
        showAppId: 'Show key',
        hideAppId: 'Hide key',
        appIdHintPrefix: 'Get a free App ID at ',
        appIdHintSuffix: '. Stored locally on this device; leave blank to use the free public API.',
        syncFreq: 'Sync Frequency:',
        every15m: 'Every 15 minutes',
        every1h: 'Every 1 hour (Default)',
        every6h: 'Every 6 hours',
        every24h: 'Once per day',
        liveSandbox: 'Interactive Live Sandbox',
        liveSandboxDesc:
          'Type any price expression (such as $149.99 or $1.5k) to test formatting and filters:',
        testInputLabel: 'Test Input Expression:',
        inlinePreviewLabel: 'Webpage In-Line Preview:',
        retailPricePrefix: 'Retail price: ',
        extractedAmount: 'Expression Breakdown:',
        sourceLabel: 'Source:',
        targetResult: 'Target Result:',
        sandboxNote:
          'Changes to currency, rounding, or filters update this preview immediately and autosave.',
        sandboxBelowMinimum: 'Skipped (< min {min})',
        sandboxDisabledCurrency: 'Currency {code} is disabled',
        sandboxNoCurrency: 'Include a currency (e.g. $100)',
        sandboxInvalidInput: 'Invalid amount'
      })
    });

    /** @type {WeakMap<object, () => void>} */
    const themeCleanups = new WeakMap();

    /** @param {unknown} lang @returns {'ru' | 'en'} */
    function normalizeLang(lang) {
      return lang === 'en' ? 'en' : 'ru';
    }

    /**
     * @param {string} lang
     * @param {string} key
     * @param {Record<string, string | number>} [params]
     */
    function t(lang, key, params) {
      const code = normalizeLang(lang);
      const dict = /** @type {Record<string, string>} */ (DICTIONARIES[code]);
      const fallback = /** @type {Record<string, string>} */ (DICTIONARIES.en);
      let template = dict[key] || fallback[key] || key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          template = template.replaceAll(`{${k}}`, String(v));
        }
      }
      return template;
    }

    /**
     * @param {any} rootDoc
     * @param {string} attr
     * @param {(el: any, text: string) => void} applyFn
     * @param {'ru' | 'en'} lang
     */
    function bindAttribute(rootDoc, attr, applyFn, lang) {
      for (const el of Array.from(rootDoc.querySelectorAll(`[${attr}]`))) {
        const key = el.getAttribute(attr);
        if (key) applyFn(el, t(lang, key));
      }
    }

    /**
     * Applies safe text/attribute translations without touching innerHTML.
     * @param {string} [lang='ru']
     * @param {any} [rootDoc]
     */
    function applyI18n(lang = 'ru', rootDoc = typeof document !== 'undefined' ? document : null) {
      if (!rootDoc) return;
      const code = normalizeLang(lang);
      if (rootDoc.documentElement) {
        rootDoc.documentElement.setAttribute('lang', code);
      }

      bindAttribute(
        rootDoc,
        'data-i18n',
        (el, text) => {
          if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit')) {
            el.value = text;
          } else {
            el.textContent = text;
          }
        },
        code
      );
      bindAttribute(
        rootDoc,
        'data-i18n-placeholder',
        (el, text) => el.setAttribute('placeholder', text),
        code
      );
      bindAttribute(rootDoc, 'data-i18n-title', (el, text) => el.setAttribute('title', text), code);
      bindAttribute(
        rootDoc,
        'data-i18n-aria-label',
        (el, text) => el.setAttribute('aria-label', text),
        code
      );
      bindAttribute(
        rootDoc,
        'data-i18n-empty',
        (el, text) => el.setAttribute('data-empty-text', text),
        code
      );
    }

    /**
     * Sets `<select>` value across both standard DOM and linkedom environments.
     * @param {any} selectEl
     * @param {string} value
     */
    function setSelectValue(selectEl, value) {
      if (!selectEl) return;
      const target = String(value);
      const options = Array.from(selectEl.querySelectorAll('option'));
      for (const opt of options) {
        const optVal = opt.getAttribute('value') ?? opt.value ?? '';
        if (optVal !== target) {
          opt.removeAttribute('selected');
          if (opt.selected) opt.selected = false;
        }
      }
      for (const opt of options) {
        const optVal = opt.getAttribute('value') ?? opt.value ?? '';
        if (optVal === target) {
          opt.selected = true;
          opt.setAttribute('selected', '');
          break;
        }
      }
    }

    /**
     * Populates a `<select>` element with localized target currencies via DOM nodes.
     * @param {any} selectEl
     * @param {string} [lang='ru']
     * @param {string} [selectedCode]
     */
    function populateTargetCurrencySelect(selectEl, lang, selectedCode) {
      if (!selectEl || !Currencies) return;
      const doc = selectEl.ownerDocument;
      const target = selectedCode || selectEl.value || 'RUB';
      while (selectEl.firstChild) selectEl.removeChild(selectEl.firstChild);

      for (const item of Currencies.listTargetCurrencies(normalizeLang(lang))) {
        const opt = doc.createElement('option');
        opt.setAttribute('value', item.code);
        opt.value = item.code;
        opt.textContent = item.label;
        selectEl.appendChild(opt);
      }
      setSelectValue(selectEl, target);
    }

    /**
     * @param {number} timestamp
     * @param {string} [lang='ru']
     * @param {number} [nowMs]
     */
    function formatRelativeTime(timestamp, lang = 'ru', nowMs = Date.now()) {
      if (!timestamp || timestamp <= 0) return t(lang, 'neverUpdated');
      const diffMin = Math.max(0, Math.floor((nowMs - timestamp) / 60_000));
      const diffHours = Math.floor(diffMin / 60);
      if (diffMin < 1) return t(lang, 'updatedJustNow');
      if (diffMin < 60) return t(lang, 'updatedMinutesAgo', { n: diffMin });
      if (diffHours < 24) return t(lang, 'updatedHoursAgo', { n: diffHours });
      const d = new Date(timestamp);
      const locale = normalizeLang(lang) === 'en' ? 'en-US' : 'ru-RU';
      return `${d.toLocaleDateString(locale)} ${d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
    }

    /** @type {Record<string, string>} */
    const SOURCE_KEYS = Object.freeze({
      openexchangerates: 'sourceOpenExchangeRates',
      public_api: 'sourcePublicApi',
      backup_api: 'sourceBackupApi',
      cache: 'sourceCache',
      default: 'sourceDefault'
    });

    /** @param {string} source @param {string} [lang='ru'] */
    function formatRateSource(source, lang = 'ru') {
      const key = SOURCE_KEYS[source] || 'sourceDefault';
      return t(lang, key);
    }

    /**
     * @param {string} [theme='system']
     * @param {any} [rootDoc]
     */
    function applyTheme(
      theme = 'system',
      rootDoc = typeof document !== 'undefined' ? document : null
    ) {
      if (!rootDoc || !rootDoc.body) return;
      const body = rootDoc.body;
      const prevCleanup = themeCleanups.get(rootDoc);
      if (prevCleanup) {
        prevCleanup();
        themeCleanups.delete(rootDoc);
      }

      if (theme === 'dark') {
        body.classList.add('dark-theme');
        body.classList.remove('light-theme');
        return;
      }
      if (theme === 'light') {
        body.classList.remove('dark-theme');
        body.classList.add('light-theme');
        return;
      }

      body.classList.remove('light-theme');
      const view = rootDoc.defaultView || (typeof globalThis !== 'undefined' ? globalThis : null);
      const media =
        view && typeof view.matchMedia === 'function'
          ? view.matchMedia('(prefers-color-scheme: dark)')
          : null;
      const sync = () => body.classList.toggle('dark-theme', Boolean(media?.matches));
      sync();
      if (media && typeof media.addEventListener === 'function') {
        media.addEventListener('change', sync);
        themeCleanups.set(rootDoc, () => media.removeEventListener('change', sync));
      }
    }

    return Object.freeze({
      DICTIONARIES,
      t,
      getTranslation: t,
      applyI18n,
      applyTheme,
      setSelectValue,
      populateTargetCurrencySelect,
      formatRelativeTime,
      formatRateSource
    });
  }
);
