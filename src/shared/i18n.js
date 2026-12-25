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
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ Currencies) => {
    const DICTIONARIES = Object.freeze({
      ru: Object.freeze({
        title: 'Конвертер валют',
        autoInPage: 'Автоконвертация цен на страницах',
        options: 'Настройки',
        globalToggleLabel: 'Включить или выключить конвертацию везде',
        globalOffNotice: 'Конвертация выключена везде',
        turnOnBtn: 'Включить',
        loading: 'Загрузка...',
        sync: 'Обновить',
        syncing: 'Обновление...',
        updateFailed: 'Не удалось обновить курсы',
        neverUpdated: 'Курсы ещё не обновлялись',
        updatedJustNow: 'Обновлено только что',
        updatedMinutesAgo: 'Обновлено {n} мин. назад',
        updatedHoursAgo: 'Обновлено {n} ч. назад',
        rateSource: 'Источник',
        sourceOpenExchangeRates: 'OpenExchangeRates',
        sourcePublicApi: 'Open.er-api',
        sourceBackupApi: 'ExchangeRate-API',
        sourceFawazahmed0: 'fawazahmed0 (CDN)',
        sourceFawazahmed0Pages: 'fawazahmed0 (Pages)',
        sourceFrankfurterV2: 'Frankfurter v2',
        sourceCbrDaily: 'ЦБ РФ',
        sourceFloatRates: 'FloatRates',
        sourceExchangeRateApiV6: 'ExchangeRate-API v6',
        sourceCurrencyFreaks: 'CurrencyFreaks',
        sourceCurrencyApi: 'CurrencyAPI.com',
        sourceFxRatesApi: 'FXRatesAPI',
        sourceFreeCurrencyApi: 'FreeCurrencyAPI.com',
        sourceCustom: 'Свой API',
        sourceCache: 'Кэш',
        sourceDefault: 'Базовые курсы',
        rateAttribution: 'Курсы: ExchangeRate-API',
        openErApiAttributionPrefix: 'Источник данных: ',
        syncErrorHttp401: 'Неверный ключ API (401/403)',
        syncErrorHttp429: 'Превышен лимит запросов (429)',
        syncErrorHttp: 'Ошибка сервера (HTTP)',
        syncErrorTimeout: 'Истекло время ожидания',
        syncErrorInvalidPayload: 'Некорректный ответ JSON',
        syncErrorPermission: 'Нужен доступ к сайту провайдера',
        syncErrorNetwork: 'Нет соединения с сервером',
        syncErrorMissingKey: 'Введите ключ API',
        syncErrorHttpsRequired: 'Адрес должен начинаться с https://',
        syncErrorInvalidUrl: 'Введите корректный URL',
        syncErrorDisallowedHost: 'Локальные и внутренние адреса не поддерживаются',
        syncErrorInvalidHeader: 'Недопустимое имя HTTP-заголовка',
        syncErrorMissingAuthParam: 'Укажите имя параметра или заголовка',
        syncErrorMissingArrayFields: 'Укажите поля кода и курса',
        syncErrorInvalidBase: 'Неверный код базовой валюты',
        fallbackWarningSuffix: ' (резервный источник)',
        cachedCurrenciesLabel: '{n} валют',
        currentWebsite: 'Текущий сайт',
        active: 'Активно',
        paused: 'На паузе',
        globalDisabled: 'Выключено',
        systemTab: 'Системная страница',
        notSupported: 'Недоступно',
        systemPageHint: 'На системных страницах браузера конвертация недоступна',
        systemTabNotice: 'На системных страницах браузера конвертация недоступна',
        pause: 'Пауза',
        resume: 'Включить',
        targetCurrencyLabel: 'Целевая валюта',
        quickConvertTitle: 'Быстрая конвертация',
        quickCalcFromLabel: 'Из валюты',
        quickCalcToLabel: 'В валюту',
        swap: 'Поменять валюты местами',
        paste: 'Вставить',
        copy: 'Копировать',
        copied: 'Скопировано',
        copyFailed: 'Ошибка',
        presets: 'Суммы',
        currencyPresetsLabel: 'Наборы',
        convertedTotal: 'Результат',
        autosaved: 'Сохранено',
        saving: 'Сохранение...',
        saveFailed: 'Ошибка сохранения',
        tabsAriaLabel: 'Разделы настроек',
        tabGeneral: 'Общие',
        tabCurrencies: 'Валюты',
        tabFormat: 'Формат',
        tabFormatting: 'Формат',
        tabSites: 'Сайты',
        tabRates: 'Курсы',
        appearance: 'Внешний вид',
        themeLabel: 'Тема',
        themeLight: 'Светлая',
        themeDark: 'Тёмная',
        themeSystem: 'Система',
        langLabel: 'Язык',
        sourceCurrenciesTitle: 'Распознаваемые валюты',
        sourceCurrenciesSub: 'Валюты, которые расширение ищет и конвертирует на страницах',
        addCurrencyPlaceholder: 'Добавить валюту...',
        manualCodePlaceholder: 'Код',
        addBtn: 'Добавить',
        presetPopular: 'Основные (4)',
        presetReset: 'По умолчанию (15)',
        presetAll: 'Все',
        presetClear: 'Очистить',
        noCurrenciesSelected: 'Валюты не выбраны',
        displayStyle: 'Отображение на страницах',
        appendBeside: 'Рядом с ценой',
        appendDesc: 'Исходная цена остаётся видимой',
        replaceOriginal: 'Заменять цену',
        replaceDesc: 'Оригинал доступен при наведении',
        modeAppendShort: 'Рядом',
        modeReplaceShort: 'Замена',
        assumeDollarLabel: 'Считать знак «$» долларом США (USD)',
        detectionRulesTitle: 'Правила распознавания',
        bareDollarLabel: 'Знак «$» без префикса',
        bareDollarHint: 'Валюта для одиночного знака «$» без префикса',
        bareDollarOff: 'Откл.',
        bareDollarExampleOff: 'Только US$, C$, A$, USD',
        bareDollarExampleMapped: '$100 → {code}',
        searchCurrencyPlaceholder: 'Поиск по названию, коду или символу...',
        addCustomIsoCode: 'Добавить код «{code}»',
        noCurrencyMatches: 'Ничего не найдено',
        customSymbolsToggle: 'Свои символы',
        performanceCardTitle: 'Скорость сканирования',
        resetDialogTitle: 'Сбросить настройки?',
        resetDialogDesc:
          'Сбросит валюты, формат, стиль отображения, сайты на паузе и источник курсов. Язык, тема и локальные API-ключи останутся без изменений.',
        sandboxQuickSamples: 'Примеры',
        roundingLogic: 'Формат чисел',
        formatLiveSampleLabel: 'Пример',
        roundingLabel: 'Округление',
        smart: 'Сокращённое (тыс., млн, млрд)',
        nearest: 'Целое число',
        twoDec: 'Два знака (0,00)',
        noneExact: 'Точное (без округления)',
        roundingShortSmart: 'Сокращённое',
        roundingShortNearest: 'Целое',
        roundingShortTwoDec: '0,00',
        roundingShortExact: 'Точное',
        roundingDirLabel: 'Направление округления',
        roundMath: 'К ближайшему',
        roundUp: 'В большую сторону',
        roundDown: 'В меньшую сторону',
        roundShortMath: 'Ближайшее',
        roundShortUp: 'Вверх',
        roundShortDown: 'Вниз',
        roundingStepLabel: 'Шаг округления',
        roundingStepAuto: 'Авто',
        roundingStep1: '1',
        roundingStep10: '10',
        roundingStep100: '100',
        roundingStep1000: '1 000',
        conversionFeeTitle: 'Комиссия конвертации',
        conversionFeeSub: 'Добавляет наценку банка или карты к курсу перед округлением',
        conversionFeeLabel: 'Наценка',
        conversionFeePresetsLabel: 'Частые',
        manualRatesTitle: 'Фиксированные курсы',
        manualRatesSub: 'Переопределяют рыночный курс для выбранной пары валют',
        manualRateCurrencyLabel: 'Валюта',
        manualRateValueLabel: 'Курс',
        manualRateSaveBtn: 'Сохранить',
        manualRateInvalidError: 'Введите положительное число',
        manualRateSameCurrencyError: 'Выберите валюту, отличную от целевой',
        noManualRates: 'Нет фиксированных курсов',
        manualRateBadge: 'Свой курс',
        selectionChipLabel: 'Пересчёт по выделению',
        selectionChipDesc:
          'Показывать плавающую плашку с суммой и копированием, даже на сайтах на паузе',
        shortcutsTitle: 'Горячие клавиши',
        shortcutsSub: 'Быстрое управление без открытия окна расширения',
        shortcutToggleSite: 'Пауза или запуск на текущем сайте',
        shortcutToggleDisplay: 'Переключить режим рядом или замена',
        shortcutNotSet: 'Не назначено',
        shortcutsOpenBtn: 'Настроить клавиши',
        shortcutsCustomizeHint: 'Назначьте или измените сочетания в настройках браузера',
        smartThresholdLabel: 'Сокращать от',
        threshold1k: 'От 1 000',
        threshold10k: 'От 10 000',
        threshold100k: 'От 100 000',
        threshold1m: 'От 1 000 000',
        thresholdShort1k: '1 тыс.',
        thresholdShort10k: '10 тыс.',
        thresholdShort100k: '100 тыс.',
        thresholdShort1m: '1 млн',
        smartStyleLabel: 'Стиль сокращений',
        styleClassic: 'тыс. / млн / млрд',
        styleSlang: 'к / кк / ккк',
        styleShortClassic: 'тыс. / млн',
        styleShortSlang: 'к / кк',
        thousandSeparatorLabel: 'Разделитель тысяч',
        sepSpace: 'Пробел',
        sepDot: 'Точка (.)',
        sepComma: 'Запятая (,)',
        sepNone: 'Нет',
        sepShortSpace: 'Пробел',
        sepShortDot: 'Точка .',
        sepShortComma: 'Запятая ,',
        sepShortNone: 'Нет',
        decimalSeparatorLabel: 'Десятичный разделитель',
        decComma: 'Запятая ,',
        decDot: 'Точка .',
        scannerCardTitle: 'Скорость сканирования',
        scannerCardSub: 'Как часто проверять новые цены при прокрутке и загрузке',
        minimumAmountLabel: 'Минимальная сумма',
        minimumAmountHint: 'Скрывает конвертацию цен меньше порога ({code}); 0 — показывать все',
        throttleMsLabel: 'Задержка между проверками',
        throttle50: '50 мс — Мгновенно',
        throttle150: '150 мс — Баланс',
        throttle300: '300 мс — Умеренно',
        throttle500: '500 мс — Экономно',
        throttle1000: '1 с — Минимум',
        throttleShort50: '50 мс',
        throttleShort150: '150 мс',
        throttleShort300: '300 мс',
        throttleShort500: '500 мс',
        throttleShort1000: '1 с',
        ignoredDomainsTitle: 'Сайты на паузе',
        ignoredDomainsSub: 'На этих доменах и поддоменах конвертация отключена',
        domainPlaceholder: 'Например, ebay.com или bank.ru',
        domainInvalidError: 'Введите корректный домен, например ebay.com',
        domainDuplicateError: 'Этот сайт уже на паузе',
        noIgnoredDomains: 'Нет сайтов на паузе',
        siteListModeLabel: 'Режим списка сайтов',
        siteModeDenylist: 'Чёрный список',
        siteModeAllowlist: 'Белый список',
        allowedDomainsTitle: 'Разрешённые сайты',
        allowedDomainsSub: 'Автоконвертация работает только на этих доменах и поддоменах',
        noAllowedDomains: 'Нет разрешённых сайтов',
        domainDuplicateAllowedError: 'Этот сайт уже в списке разрешённых',
        allowSiteBtn: 'Разрешить',
        siteNotAllowed: 'Не в списке',
        siteAllowed: 'Разрешён',
        customCurrLabel: 'Свои символы',
        addCurr: 'Добавить',
        codePlaceholder: 'Код (KZT)',
        symPlaceholder: 'Символ (₸)',
        customSymbolInvalidError: 'Укажите код из 2–5 букв и символ',
        customSymbolDuplicateError: 'Символ для {code} уже добавлен',
        removeItemAria: 'Удалить {item}',
        feedSyncTitle: 'Источник курсов',
        feedSyncSub: 'Открытые провайдеры без ключа, API по ключу или свой JSON-адрес',
        providerSelectLabel: 'Провайдер',
        providerGroupAuto: 'Авто',
        providerGroupOpen: 'Без ключа',
        providerGroupKeyed: 'С ключом API',
        providerGroupCustom: 'Свой API',
        providerAutoOption: 'Автовыбор (CDN → Open.er-api → Frankfurter)',
        providerCustomOption: 'Свой HTTPS JSON API',
        providerBadgeAuto: 'Авто',
        providerBadgeOpen: 'Без ключа',
        providerBadgeKeyed: 'API-ключ',
        providerBadgeCustom: 'Свой',
        providerMetaCoverage: 'Валют: {n}',
        providerMetaCadence: 'Обновление: {t}',
        providerDocsLink: 'Документация',
        providerSignupLink: 'Получить ключ',
        providerKeyLabel: 'Ключ API для {provider}',
        providerKeyHint: 'Хранится только на этом устройстве и не синхронизируется',
        apiKeyPlaceholder: 'Введите ключ API',
        providerPermissionHint: 'Доступ к {origin} запрашивается при нажатии на проверку',
        testConnectionBtn: 'Проверить и обновить',
        testAndRefreshBtn: 'Проверить и обновить',
        testingConnection: 'Проверка...',
        testSuccess: 'Готово · {n} валют · {sample}',
        testFailedPrefix: 'Ошибка: ',
        customApiTitle: 'Свой JSON API',
        customTemplatesLabel: 'Шаблоны',
        customNameLabel: 'Название',
        customNamePlaceholder: 'Мой источник курсов',
        customUrlLabel: 'Адрес HTTPS',
        customUrlPlaceholder: 'https://api.example.com/v1/latest',
        customAuthModeLabel: 'Авторизация',
        authNone: 'Нет',
        authQuery: 'Параметр',
        authBearer: 'Bearer',
        authCustomHeader: 'Заголовок',
        customAuthParamLabel: 'Имя параметра или заголовка',
        customAuthParamPlaceholder: 'apikey или X-API-Key',
        customFormatLabel: 'Формат ответа',
        formatMap: 'Объект',
        formatArray: 'Массив',
        customRatesPathLabel: 'Путь к курсам',
        customRatesPathPlaceholder: 'rates, data или пусто (корень)',
        customValueFieldLabel: 'Поле значения',
        customValueFieldPlaceholder: 'value или rate',
        customCodeFieldLabel: 'Поле кода валюты',
        customArrayRateFieldLabel: 'Поле курса',
        customScaleFieldLabel: 'Поле номинала',
        customScaleFieldPlaceholder: 'Nominal или Cur_Scale',
        customKeyPrefixLabel: 'Убрать префикс ключа',
        customKeyPrefixPlaceholder: 'USD (USDRUB → RUB)',
        customBaseCurrencyLabel: 'Базовая валюта',
        customBasePathLabel: 'Путь к базовой валюте',
        customBasePathPlaceholder: 'base или base_code',
        customInvertedLabel: 'Обратные курсы (единиц базы за 1 валюту, как в ЦБ РФ)',
        customTestAndSaveBtn: 'Сохранить и проверить',
        backupTitle: 'Резервная копия',
        backupSub: 'Экспорт и импорт настроек в JSON без локальных API-ключей',
        exportSettingsBtn: 'Экспорт JSON',
        importSettingsBtn: 'Импорт JSON',
        resetSettingsBtn: 'Сбросить настройки',
        confirmResetBtn: 'Сбросить',
        cancelBtn: 'Отмена',
        backupExported: 'Настройки экспортированы',
        backupImported: 'Настройки импортированы',
        backupInvalidFile: 'Неверный формат файла настроек',
        backupResetDone: 'Настройки сброшены по умолчанию',
        appIdLabel: 'Ключ OpenExchangeRates',
        showAppId: 'Показать',
        hideAppId: 'Скрыть',
        appIdHintPrefix: 'Бесплатный ключ на ',
        appIdHintSuffix: '. Хранится локально; если пусто, используется открытый источник.',
        syncFreq: 'Частота обновления',
        every15m: 'Каждые 15 минут',
        every1h: 'Каждый час',
        every6h: 'Каждые 6 часов',
        every24h: 'Раз в сутки',
        interval15m: '15 мин',
        interval1h: '1 ч',
        interval6h: '6 ч',
        interval24h: '24 ч',
        openApiSettings: 'Открыть настройки курсов',
        liveSandbox: 'Предпросмотр',
        liveSandboxDesc: 'Введите цену, чтобы проверить распознавание, формат и фильтры',
        testInputLabel: 'Пробная цена',
        inlinePreviewLabel: 'Как на странице',
        retailPricePrefix: 'Цена: ',
        extractedAmount: 'Детали',
        sourceLabel: 'Распознано',
        targetResult: 'Результат',
        sandboxNote: 'Изменения применяются сразу и сохраняются автоматически',
        sandboxBelowMinimum: 'Пропущено (< мин. {min})',
        sandboxDisabledCurrency: 'Валюта {code} отключена',
        sandboxSameCurrency: 'Уже в {code}',
        sandboxNoCurrency: 'Укажите валюту, например $100',
        sandboxInvalidInput: 'Некорректная сумма'
      }),
      en: Object.freeze({
        title: 'Currency Converter',
        autoInPage: 'Automatic price conversion on web pages',
        options: 'Settings',
        globalToggleLabel: 'Enable or disable conversion everywhere',
        globalOffNotice: 'Conversion is off everywhere',
        turnOnBtn: 'Turn on',
        loading: 'Loading...',
        sync: 'Refresh',
        syncing: 'Refreshing...',
        updateFailed: 'Failed to refresh rates',
        neverUpdated: 'Rates not refreshed yet',
        updatedJustNow: 'Updated just now',
        updatedMinutesAgo: 'Updated {n}m ago',
        updatedHoursAgo: 'Updated {n}h ago',
        rateSource: 'Source',
        sourceOpenExchangeRates: 'OpenExchangeRates',
        sourcePublicApi: 'Open.er-api',
        sourceBackupApi: 'ExchangeRate-API',
        sourceFawazahmed0: 'fawazahmed0 (CDN)',
        sourceFawazahmed0Pages: 'fawazahmed0 (Pages)',
        sourceFrankfurterV2: 'Frankfurter v2',
        sourceCbrDaily: 'CBR Daily',
        sourceFloatRates: 'FloatRates',
        sourceExchangeRateApiV6: 'ExchangeRate-API v6',
        sourceCurrencyFreaks: 'CurrencyFreaks',
        sourceCurrencyApi: 'CurrencyAPI.com',
        sourceFxRatesApi: 'FXRatesAPI',
        sourceFreeCurrencyApi: 'FreeCurrencyAPI.com',
        sourceCustom: 'Custom API',
        sourceCache: 'Cache',
        sourceDefault: 'Built-in fallback',
        rateAttribution: 'Rates by ExchangeRate-API',
        openErApiAttributionPrefix: 'Data attribution: ',
        syncErrorHttp401: 'Invalid API key (401/403)',
        syncErrorHttp429: 'Rate limit exceeded (429)',
        syncErrorHttp: 'Server error (HTTP)',
        syncErrorTimeout: 'Request timed out',
        syncErrorInvalidPayload: 'Invalid JSON response',
        syncErrorPermission: 'Allow access to provider domain',
        syncErrorNetwork: 'Network error reaching provider',
        syncErrorMissingKey: 'Enter an API key',
        syncErrorHttpsRequired: 'URL must start with https://',
        syncErrorInvalidUrl: 'Enter a valid URL',
        syncErrorDisallowedHost: 'Local and private network hosts are not allowed',
        syncErrorInvalidHeader: 'Invalid HTTP header name',
        syncErrorMissingAuthParam: 'Enter a query param or header name',
        syncErrorMissingArrayFields: 'Enter code and rate fields',
        syncErrorInvalidBase: 'Invalid base currency code',
        fallbackWarningSuffix: ' (used fallback)',
        cachedCurrenciesLabel: '{n} currencies',
        currentWebsite: 'Current site',
        active: 'Active',
        paused: 'Paused',
        globalDisabled: 'Off',
        systemTab: 'System page',
        notSupported: 'Unavailable',
        systemPageHint: 'Conversion is unavailable on browser system pages',
        systemTabNotice: 'Conversion is unavailable on browser system pages',
        pause: 'Pause',
        resume: 'Resume',
        targetCurrencyLabel: 'Target currency',
        quickConvertTitle: 'Quick convert',
        quickCalcFromLabel: 'From currency',
        quickCalcToLabel: 'To currency',
        swap: 'Swap currencies',
        paste: 'Paste',
        copy: 'Copy',
        copied: 'Copied',
        copyFailed: 'Failed',
        presets: 'Amounts',
        currencyPresetsLabel: 'Sets',
        convertedTotal: 'Converted',
        autosaved: 'Saved',
        saving: 'Saving...',
        saveFailed: 'Save failed',
        tabsAriaLabel: 'Settings sections',
        tabGeneral: 'General',
        tabCurrencies: 'Currencies',
        tabFormat: 'Format',
        tabFormatting: 'Format',
        tabSites: 'Sites',
        tabRates: 'Rates',
        appearance: 'Appearance',
        themeLabel: 'Theme',
        themeLight: 'Light',
        themeDark: 'Dark',
        themeSystem: 'System',
        langLabel: 'Language',
        sourceCurrenciesTitle: 'Detected currencies',
        sourceCurrenciesSub: 'Currencies detected and converted on web pages',
        addCurrencyPlaceholder: 'Add currency...',
        manualCodePlaceholder: 'Code',
        addBtn: 'Add',
        presetPopular: 'Core (4)',
        presetReset: 'Default (15)',
        presetAll: 'All',
        presetClear: 'Clear',
        noCurrenciesSelected: 'No currencies selected',
        displayStyle: 'In-page display',
        appendBeside: 'Beside price',
        appendDesc: 'Keeps the original price visible',
        replaceOriginal: 'Replace price',
        replaceDesc: 'Shows original on hover',
        modeAppendShort: 'Beside',
        modeReplaceShort: 'Replace',
        assumeDollarLabel: 'Treat bare "$" as US Dollar (USD)',
        detectionRulesTitle: 'Detection rules',
        bareDollarLabel: 'Bare "$" symbol',
        bareDollarHint: 'Currency assumed for a standalone "$" without a prefix',
        bareDollarOff: 'Off',
        bareDollarExampleOff: 'Only US$, C$, A$, USD',
        bareDollarExampleMapped: '$100 → {code}',
        searchCurrencyPlaceholder: 'Search by name, code, or symbol...',
        addCustomIsoCode: 'Add code "{code}"',
        noCurrencyMatches: 'No matches found',
        customSymbolsToggle: 'Custom symbols',
        performanceCardTitle: 'Page scan speed',
        resetDialogTitle: 'Reset settings?',
        resetDialogDesc:
          'Resets currencies, formatting, display style, paused sites, and rate provider to defaults. Language, theme, and local API keys stay unchanged.',
        sandboxQuickSamples: 'Samples',
        roundingLogic: 'Number format',
        formatLiveSampleLabel: 'Preview',
        roundingLabel: 'Rounding',
        smart: 'Compact (k, M, B)',
        nearest: 'Whole number',
        twoDec: 'Two decimals (0.00)',
        noneExact: 'Exact (no rounding)',
        roundingShortSmart: 'Compact',
        roundingShortNearest: 'Whole',
        roundingShortTwoDec: '0.00',
        roundingShortExact: 'Exact',
        roundingDirLabel: 'Rounding direction',
        roundMath: 'Nearest',
        roundUp: 'Up',
        roundDown: 'Down',
        roundShortMath: 'Nearest',
        roundShortUp: 'Up',
        roundShortDown: 'Down',
        roundingStepLabel: 'Rounding step',
        roundingStepAuto: 'Auto',
        roundingStep1: '1',
        roundingStep10: '10',
        roundingStep100: '100',
        roundingStep1000: '1,000',
        conversionFeeTitle: 'Conversion fee',
        conversionFeeSub: 'Adds card or bank FX markup to the rate before rounding',
        conversionFeeLabel: 'Markup',
        conversionFeePresetsLabel: 'Presets',
        manualRatesTitle: 'Manual rate overrides',
        manualRatesSub: 'Override the market feed rate for a specific currency pair',
        manualRateCurrencyLabel: 'Currency',
        manualRateValueLabel: 'Rate',
        manualRateSaveBtn: 'Save',
        manualRateInvalidError: 'Enter a positive number',
        manualRateSameCurrencyError: 'Pick a currency different from the target',
        noManualRates: 'No manual overrides',
        manualRateBadge: 'Custom rate',
        selectionChipLabel: 'Selection conversion chip',
        selectionChipDesc:
          'Show a floating pill with copy button when selecting a price, even on paused sites',
        shortcutsTitle: 'Keyboard shortcuts',
        shortcutsSub: 'Quick actions without opening the popup',
        shortcutToggleSite: 'Pause or resume current site',
        shortcutToggleDisplay: 'Toggle append or replace display mode',
        shortcutNotSet: 'Not set',
        shortcutsOpenBtn: 'Configure shortcuts',
        shortcutsCustomizeHint: 'Assign or change bindings in browser extension shortcuts',
        smartThresholdLabel: 'Compact from',
        threshold1k: '1,000',
        threshold10k: '10,000',
        threshold100k: '100,000',
        threshold1m: '1,000,000',
        thresholdShort1k: '1k',
        thresholdShort10k: '10k',
        thresholdShort100k: '100k',
        thresholdShort1m: '1M',
        smartStyleLabel: 'Compact style',
        styleClassic: 'k / M / B',
        styleSlang: 'k / kk / kkk',
        styleShortClassic: 'k / M',
        styleShortSlang: 'k / kk',
        thousandSeparatorLabel: 'Thousands separator',
        sepSpace: 'Space',
        sepDot: 'Dot (.)',
        sepComma: 'Comma (,)',
        sepNone: 'None',
        sepShortSpace: 'Space',
        sepShortDot: 'Dot .',
        sepShortComma: 'Comma ,',
        sepShortNone: 'None',
        decimalSeparatorLabel: 'Decimal separator',
        decComma: 'Comma ,',
        decDot: 'Dot .',
        scannerCardTitle: 'Page scan speed',
        scannerCardSub: 'How often new prices are checked while scrolling or loading',
        minimumAmountLabel: 'Minimum amount',
        minimumAmountHint: 'Skips prices below this converted amount ({code}); 0 converts all',
        throttleMsLabel: 'Delay between scans',
        throttle50: '50 ms — Instant',
        throttle150: '150 ms — Balanced',
        throttle300: '300 ms — Moderate',
        throttle500: '500 ms — Light',
        throttle1000: '1s — Minimal',
        throttleShort50: '50 ms',
        throttleShort150: '150 ms',
        throttleShort300: '300 ms',
        throttleShort500: '500 ms',
        throttleShort1000: '1s',
        ignoredDomainsTitle: 'Paused sites',
        ignoredDomainsSub: 'Conversion stays paused on these domains and subdomains',
        domainPlaceholder: 'e.g. ebay.com or bank.ru',
        domainInvalidError: 'Enter a valid domain, e.g. ebay.com',
        domainDuplicateError: 'This site is already paused',
        noIgnoredDomains: 'No paused sites',
        siteListModeLabel: 'Site list mode',
        siteModeDenylist: 'Denylist',
        siteModeAllowlist: 'Allowlist',
        allowedDomainsTitle: 'Allowed sites',
        allowedDomainsSub: 'Auto-conversion runs only on these domains and subdomains',
        noAllowedDomains: 'No allowed sites',
        domainDuplicateAllowedError: 'This site is already allowed',
        allowSiteBtn: 'Allow',
        siteNotAllowed: 'Not allowed',
        siteAllowed: 'Allowed',
        customCurrLabel: 'Custom symbols',
        addCurr: 'Add',
        codePlaceholder: 'Code (KZT)',
        symPlaceholder: 'Symbol (₸)',
        customSymbolInvalidError: 'Enter a 2–5 letter ISO code and a symbol',
        customSymbolDuplicateError: 'A custom symbol for {code} already exists',
        removeItemAria: 'Remove {item}',
        feedSyncTitle: 'Rate source',
        feedSyncSub: 'Keyless feeds, API-key providers, or your own JSON endpoint',
        providerSelectLabel: 'Provider',
        providerGroupAuto: 'Auto',
        providerGroupOpen: 'Keyless',
        providerGroupKeyed: 'API key',
        providerGroupCustom: 'Custom API',
        providerAutoOption: 'Auto chain (CDN → Open.er-api → Frankfurter)',
        providerCustomOption: 'Custom HTTPS JSON API',
        providerBadgeAuto: 'Auto',
        providerBadgeOpen: 'Keyless',
        providerBadgeKeyed: 'API key',
        providerBadgeCustom: 'Custom',
        providerMetaCoverage: 'Currencies: {n}',
        providerMetaCadence: 'Updates: {t}',
        providerDocsLink: 'Docs',
        providerSignupLink: 'Get API key',
        providerKeyLabel: '{provider} API key',
        providerKeyHint: 'Stored locally on this device and never synced',
        apiKeyPlaceholder: 'Enter API key',
        providerPermissionHint: 'Access to {origin} is requested when you run a test',
        testConnectionBtn: 'Test & refresh',
        testAndRefreshBtn: 'Test & refresh',
        testingConnection: 'Testing...',
        testSuccess: 'Ready · {n} currencies · {sample}',
        testFailedPrefix: 'Error: ',
        customApiTitle: 'Custom JSON API',
        customTemplatesLabel: 'Templates',
        customNameLabel: 'Display name',
        customNamePlaceholder: 'My FX gateway',
        customUrlLabel: 'HTTPS URL',
        customUrlPlaceholder: 'https://api.example.com/v1/latest',
        customAuthModeLabel: 'Authentication',
        authNone: 'None',
        authQuery: 'Query',
        authBearer: 'Bearer',
        authCustomHeader: 'Header',
        customAuthParamLabel: 'Param or header name',
        customAuthParamPlaceholder: 'apikey or X-API-Key',
        customFormatLabel: 'Response shape',
        formatMap: 'Object',
        formatArray: 'Array',
        customRatesPathLabel: 'Rates path',
        customRatesPathPlaceholder: 'rates, data, or blank (root)',
        customValueFieldLabel: 'Value field',
        customValueFieldPlaceholder: 'value or rate',
        customCodeFieldLabel: 'Code field',
        customArrayRateFieldLabel: 'Rate field',
        customScaleFieldLabel: 'Scale field',
        customScaleFieldPlaceholder: 'Nominal or Cur_Scale',
        customKeyPrefixLabel: 'Strip key prefix',
        customKeyPrefixPlaceholder: 'USD (USDRUB → RUB)',
        customBaseCurrencyLabel: 'Base currency',
        customBasePathLabel: 'Base currency path',
        customBasePathPlaceholder: 'base or base_code',
        customInvertedLabel: 'Inverted rates (base units per 1 foreign unit, e.g. CBR)',
        customTestAndSaveBtn: 'Save & test',
        backupTitle: 'Backup & reset',
        backupSub: 'Export or import settings as JSON without local API keys',
        exportSettingsBtn: 'Export JSON',
        importSettingsBtn: 'Import JSON',
        resetSettingsBtn: 'Reset settings',
        confirmResetBtn: 'Reset',
        cancelBtn: 'Cancel',
        backupExported: 'Settings exported',
        backupImported: 'Settings imported',
        backupInvalidFile: 'Invalid settings file format',
        backupResetDone: 'Settings reset to defaults',
        appIdLabel: 'OpenExchangeRates key',
        showAppId: 'Show',
        hideAppId: 'Hide',
        appIdHintPrefix: 'Free key at ',
        appIdHintSuffix: '. Stored locally; leave blank to use keyless feeds.',
        syncFreq: 'Refresh interval',
        every15m: 'Every 15 minutes',
        every1h: 'Every hour',
        every6h: 'Every 6 hours',
        every24h: 'Once a day',
        interval15m: '15m',
        interval1h: '1h',
        interval6h: '6h',
        interval24h: '24h',
        openApiSettings: 'Open rate settings',
        liveSandbox: 'Live preview',
        liveSandboxDesc: 'Enter a price to check detection, formatting, and filters',
        testInputLabel: 'Sample price',
        inlinePreviewLabel: 'Webpage preview',
        retailPricePrefix: 'Price: ',
        extractedAmount: 'Details',
        sourceLabel: 'Detected',
        targetResult: 'Converted',
        sandboxNote: 'Changes apply immediately and save automatically',
        sandboxBelowMinimum: 'Skipped (< min {min})',
        sandboxDisabledCurrency: 'Currency {code} is off',
        sandboxSameCurrency: 'Already in {code}',
        sandboxNoCurrency: 'Include a currency, e.g. $100',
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
      exchangerate_api_v6: 'sourceExchangeRateApiV6',
      currencyfreaks: 'sourceCurrencyFreaks',
      currencyapi: 'sourceCurrencyApi',
      fxratesapi: 'sourceFxRatesApi',
      freecurrencyapi: 'sourceFreeCurrencyApi',
      fawazahmed0: 'sourceFawazahmed0',
      fawazahmed0_pages: 'sourceFawazahmed0Pages',
      open_er_api: 'sourcePublicApi',
      frankfurter_v2: 'sourceFrankfurterV2',
      cbr_daily: 'sourceCbrDaily',
      floatrates: 'sourceFloatRates',
      custom: 'sourceCustom',
      public_api: 'sourcePublicApi',
      backup_api: 'sourceBackupApi',
      cache: 'sourceCache',
      default: 'sourceDefault'
    });

    /** @type {Record<string, string>} */
    const ERROR_KEYS = Object.freeze({
      http_401: 'syncErrorHttp401',
      http_429: 'syncErrorHttp429',
      http_error: 'syncErrorHttp',
      timeout: 'syncErrorTimeout',
      invalid_payload: 'syncErrorInvalidPayload',
      permission_required: 'syncErrorPermission',
      network: 'syncErrorNetwork',
      missing_api_key: 'syncErrorMissingKey',
      https_required: 'syncErrorHttpsRequired',
      invalid_url: 'syncErrorInvalidUrl',
      disallowed_host: 'syncErrorDisallowedHost',
      invalid_auth_header: 'syncErrorInvalidHeader',
      missing_auth_param: 'syncErrorMissingAuthParam',
      missing_array_fields: 'syncErrorMissingArrayFields',
      invalid_base_currency: 'syncErrorInvalidBase'
    });

    /** @param {string} source @param {string} [lang='ru'] */
    function formatRateSource(source, lang = 'ru') {
      const key = SOURCE_KEYS[source] || 'sourceDefault';
      return t(lang, key);
    }

    /** @param {string} code @param {string} [lang] @param {number} [status] */
    function formatSyncError(code, lang, status) {
      const resolvedLang = lang || 'ru';
      const key = ERROR_KEYS[code] || 'syncErrorNetwork';
      const msg = t(resolvedLang, key);
      if (code === 'http_error' && status) {
        return `${msg} ${status}`;
      }
      return msg;
    }

    /**
     * Localizes provider update cadence strings such as "24h" or "24h / 5m".
     * @param {string} cadence
     * @param {string} [lang='ru']
     */
    function formatCadence(cadence, lang = 'ru') {
      if (!cadence || typeof cadence !== 'string') return '';
      if (normalizeLang(lang) !== 'ru') return cadence;
      return cadence.replace(/(\d+)h/g, '$1 ч').replace(/(\d+)m/g, '$1 мин');
    }

    /**
     * @param {string} [theme='system']
     * @param {any} [rootDoc]
     */
    function applyTheme(
      theme = 'system',
      rootDoc = typeof document !== 'undefined' ? document : null
    ) {
      if (!rootDoc?.body) return;
      const body = rootDoc.body;
      const docEl = rootDoc.documentElement;
      const prevCleanup = themeCleanups.get(rootDoc);
      if (prevCleanup) {
        prevCleanup();
        themeCleanups.delete(rootDoc);
      }

      /** @param {boolean} isDark */
      const syncClasses = (isDark) => {
        body.classList.toggle('dark-theme', isDark);
        if (docEl) {
          docEl.classList.toggle('dark', isDark);
          if (docEl.style) docEl.style.colorScheme = isDark ? 'dark' : 'light';
        }
      };

      if (theme === 'dark') {
        body.classList.remove('light-theme');
        syncClasses(true);
        return;
      }
      if (theme === 'light') {
        body.classList.add('light-theme');
        syncClasses(false);
        return;
      }

      body.classList.remove('light-theme');
      const view = rootDoc.defaultView || (typeof globalThis !== 'undefined' ? globalThis : null);
      const media =
        view && typeof view.matchMedia === 'function'
          ? view.matchMedia('(prefers-color-scheme: dark)')
          : null;
      const sync = () => syncClasses(Boolean(media?.matches));
      sync();
      if (media && typeof media.addEventListener === 'function') {
        media.addEventListener('change', sync);
        themeCleanups.set(rootDoc, () => media.removeEventListener('change', sync));
      }
    }

    return Object.freeze({
      DICTIONARIES,
      t,
      applyI18n,
      applyTheme,
      setSelectValue,
      populateTargetCurrencySelect,
      formatRelativeTime,
      formatRateSource,
      formatSyncError,
      formatCadence
    });
  }
);
