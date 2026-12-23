// @ts-check
/**
 * CurrencyExt.currencies - Immutable single-source currency catalog, symbols,
 * localized RU/EN names, fallback rates, and table header keywords.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, unknown>} */ (root.CurrencyExt);
  ns.currencies = api;
})(
  /** @type {typeof globalThis & { CurrencyExt?: Record<string, unknown> }} */ (
    typeof globalThis !== 'undefined' ? globalThis : this
  ),
  () => {
    /** @type {ReadonlyArray<string>} */
    const DEFAULT_ENABLED_CURRENCIES = Object.freeze([
      'USD',
      'EUR',
      'GBP',
      'CNY',
      'KZT',
      'BYN',
      'TRY',
      'UAH',
      'PLN',
      'CZK',
      'JPY',
      'CAD',
      'AUD',
      'CHF',
      'GEL'
    ]);

    /** @type {ReadonlyArray<string>} */
    const TARGET_CURRENCY_CODES = Object.freeze([
      'RUB',
      'USD',
      'EUR',
      'KZT',
      'BYN',
      'UAH',
      'TRY',
      'GEL',
      'PLN',
      'CZK',
      'GBP',
      'CNY',
      'JPY',
      'CAD',
      'AUD',
      'CHF'
    ]);

    /** @type {Readonly<Record<string, number>>} */
    const FALLBACK_RATES = Object.freeze({
      USD: 1,
      EUR: 0.92,
      RUB: 90,
      CZK: 23.5,
      GBP: 0.78,
      PLN: 3.95,
      UAH: 41.2,
      KZT: 475,
      BYN: 3.28,
      GEL: 2.7,
      TRY: 33.5,
      CNY: 7.25,
      JPY: 155,
      CAD: 1.37,
      AUD: 1.52,
      CHF: 0.89,
      AMD: 390,
      NZD: 1.68,
      SGD: 1.34,
      HKD: 7.8
    });

    /** @type {Readonly<Record<string, string>>} */
    const CURRENCY_SYMBOLS = Object.freeze({
      USD: '$',
      EUR: '€',
      GBP: '£',
      RUB: '₽',
      CZK: 'Kč',
      PLN: 'zł',
      UAH: '₴',
      KZT: '₸',
      BYN: 'Br',
      GEL: '₾',
      TRY: '₺',
      CAD: 'C$',
      AUD: 'A$',
      CHF: 'CHF',
      CNY: '¥',
      JPY: '¥',
      AMD: '֏',
      ILS: '₪',
      INR: '₹',
      KRW: '₩',
      THB: '฿',
      SEK: 'kr',
      NOK: 'kr',
      DKK: 'kr',
      AED: 'د.إ',
      SAR: '﷼',
      BRL: 'R$',
      AZN: '₼',
      UZS: "so'm",
      KGS: 'с',
      TJS: 'SM',
      NZD: 'NZ$',
      SGD: 'S$',
      HKD: 'HK$',
      ZAR: 'R',
      IDR: 'Rp',
      MYR: 'RM',
      PHP: '₱'
    });

    /** @type {ReadonlyArray<string>} */
    const PREFIX_SYMBOL_CURRENCIES = Object.freeze([
      'USD',
      'GBP',
      'CAD',
      'AUD',
      'NZD',
      'SGD',
      'HKD',
      'BRL',
      'PHP',
      'INR',
      'ILS',
      'KRW',
      'THB'
    ]);

    /** @type {ReadonlySet<string>} */
    const PREFIX_SYMBOL_SET = new Set(PREFIX_SYMBOL_CURRENCIES);

    /** @type {ReadonlySet<string>} */
    const EUROPEAN_DOT_THOUSAND_CURRENCIES = new Set([
      'EUR',
      'CZK',
      'PLN',
      'RUB',
      'KZT',
      'BYN',
      'UAH'
    ]);

    /**
     * Recognition aliases mapped to canonical ISO 4217 codes.
     * Note: bare ",-" is intentionally excluded and treated strictly as zero-decimal punctuation.
     * @type {Readonly<Record<string, string>>}
     */
    const DEFAULT_SYMBOL_MAP = Object.freeze({
      $: 'USD',
      US$: 'USD',
      USD: 'USD',
      '€': 'EUR',
      EUR: 'EUR',
      '£': 'GBP',
      GBP: 'GBP',
      '¥': 'JPY',
      JPY: 'JPY',
      '₽': 'RUB',
      RUB: 'RUB',
      руб: 'RUB',
      'руб.': 'RUB',
      рубли: 'RUB',
      рублей: 'RUB',
      рубля: 'RUB',
      Kč: 'CZK',
      kc: 'CZK',
      CZK: 'CZK',
      zł: 'PLN',
      zl: 'PLN',
      PLN: 'PLN',
      '₴': 'UAH',
      грн: 'UAH',
      'грн.': 'UAH',
      гривен: 'UAH',
      гривны: 'UAH',
      гривна: 'UAH',
      UAH: 'UAH',
      '₸': 'KZT',
      тг: 'KZT',
      тенге: 'KZT',
      KZT: 'KZT',
      Br: 'BYN',
      BYN: 'BYN',
      '₾': 'GEL',
      GEL: 'GEL',
      '₺': 'TRY',
      TL: 'TRY',
      TRY: 'TRY',
      C$: 'CAD',
      CAD: 'CAD',
      A$: 'AUD',
      AUD: 'AUD',
      CHF: 'CHF',
      CNY: 'CNY',
      RMB: 'CNY',
      'CN¥': 'CNY',
      SEK: 'SEK',
      NOK: 'NOK',
      DKK: 'DKK',
      '₪': 'ILS',
      ILS: 'ILS',
      '₹': 'INR',
      INR: 'INR',
      '₩': 'KRW',
      KRW: 'KRW',
      NZD: 'NZD',
      NZ$: 'NZD',
      SGD: 'SGD',
      S$: 'SGD',
      '฿': 'THB',
      THB: 'THB',
      ZAR: 'ZAR',
      BRL: 'BRL',
      R$: 'BRL',
      HKD: 'HKD',
      HK$: 'HKD',
      IDR: 'IDR',
      Rp: 'IDR',
      MYR: 'MYR',
      RM: 'MYR',
      PHP: 'PHP',
      '₱': 'PHP',
      AED: 'AED',
      SAR: 'SAR',
      '֏': 'AMD',
      AMD: 'AMD',
      AZN: 'AZN',
      '₼': 'AZN',
      UZS: 'UZS',
      KGS: 'KGS',
      TJS: 'TJS'
    });

    /** @type {Readonly<Record<string, { ru: string, en: string }>>} */
    const CURRENCY_NAMES = Object.freeze({
      RUB: Object.freeze({ ru: 'Российский рубль', en: 'Russian Ruble' }),
      USD: Object.freeze({ ru: 'Доллар США', en: 'US Dollar' }),
      EUR: Object.freeze({ ru: 'Евро', en: 'Euro' }),
      GBP: Object.freeze({ ru: 'Британский фунт', en: 'British Pound' }),
      CNY: Object.freeze({ ru: 'Китайский юань', en: 'Chinese Yuan' }),
      KZT: Object.freeze({ ru: 'Казахстанский тенге', en: 'Kazakhstani Tenge' }),
      BYN: Object.freeze({ ru: 'Белорусский рубль', en: 'Belarusian Ruble' }),
      UAH: Object.freeze({ ru: 'Украинская гривна', en: 'Ukrainian Hryvnia' }),
      TRY: Object.freeze({ ru: 'Турецкая лира', en: 'Turkish Lira' }),
      GEL: Object.freeze({ ru: 'Грузинский лари', en: 'Georgian Lari' }),
      PLN: Object.freeze({ ru: 'Польский злотый', en: 'Polish Zloty' }),
      CZK: Object.freeze({ ru: 'Чешская крона', en: 'Czech Koruna' }),
      JPY: Object.freeze({ ru: 'Японская иена', en: 'Japanese Yen' }),
      CAD: Object.freeze({ ru: 'Канадский доллар', en: 'Canadian Dollar' }),
      AUD: Object.freeze({ ru: 'Австралийский доллар', en: 'Australian Dollar' }),
      CHF: Object.freeze({ ru: 'Швейцарский франк', en: 'Swiss Franc' }),
      SEK: Object.freeze({ ru: 'Шведская крона', en: 'Swedish Krona' }),
      NOK: Object.freeze({ ru: 'Норвежская крона', en: 'Norwegian Krone' }),
      DKK: Object.freeze({ ru: 'Датская крона', en: 'Danish Krone' }),
      THB: Object.freeze({ ru: 'Тайский бат', en: 'Thai Baht' }),
      KRW: Object.freeze({ ru: 'Южнокорейская вона', en: 'South Korean Won' }),
      AED: Object.freeze({ ru: 'Дирхам ОАЭ', en: 'UAE Dirham' }),
      SAR: Object.freeze({ ru: 'Саудовский риял', en: 'Saudi Riyal' }),
      ILS: Object.freeze({ ru: 'Израильский шекель', en: 'Israeli Shekel' }),
      INR: Object.freeze({ ru: 'Индийская рупия', en: 'Indian Rupee' }),
      BRL: Object.freeze({ ru: 'Бразильский реал', en: 'Brazilian Real' }),
      AMD: Object.freeze({ ru: 'Армянский драм', en: 'Armenian Dram' }),
      AZN: Object.freeze({ ru: 'Азербайджанский манат', en: 'Azerbaijani Manat' }),
      UZS: Object.freeze({ ru: 'Узбекский сум', en: 'Uzbekistani Som' }),
      KGS: Object.freeze({ ru: 'Киргизский сом', en: 'Kyrgyzstani Som' }),
      TJS: Object.freeze({ ru: 'Таджикский сомони', en: 'Tajikistani Somoni' }),
      NZD: Object.freeze({ ru: 'Новозеландский доллар', en: 'New Zealand Dollar' }),
      SGD: Object.freeze({ ru: 'Сингапурский доллар', en: 'Singapore Dollar' }),
      HKD: Object.freeze({ ru: 'Гонконгский доллар', en: 'Hong Kong Dollar' }),
      ZAR: Object.freeze({ ru: 'Южноафриканский рэнд', en: 'South African Rand' }),
      IDR: Object.freeze({ ru: 'Индонезийская рупия', en: 'Indonesian Rupiah' }),
      MYR: Object.freeze({ ru: 'Малайзийский ринггит', en: 'Malaysian Ringgit' }),
      PHP: Object.freeze({ ru: 'Филиппинское песо', en: 'Philippine Peso' })
    });

    /** @type {Readonly<Record<string, ReadonlyArray<string>>>} */
    const HEADER_KEYWORDS = Object.freeze({
      USD: Object.freeze([
        '($)',
        '(ДОЛЛ)',
        'USD',
        'DOLLAR',
        'DOLLARS',
        'ПРИЗОВЫЕ',
        'PRIZEPOOL',
        'PRIZE',
        'ПРИЗ',
        'PRICE ($)',
        'PRICE (USD)'
      ]),
      EUR: Object.freeze(['EUR', 'EURO', 'EUROS', 'ЕВРО', 'PRICE (€)', 'PRICE (EUR)']),
      GBP: Object.freeze(['GBP', 'POUND', 'POUNDS', 'ФУНТ', 'ФУНТЫ', 'PRICE (£)', 'PRICE (GBP)']),
      CZK: Object.freeze(['CZK', 'KC', 'KČ', 'KORUN', 'CZECH KORUNA']),
      PLN: Object.freeze(['PLN', 'ZŁ', 'ZLOTY']),
      UAH: Object.freeze(['UAH', 'ГРН', 'ГРИВЕН', 'ГРИВНА']),
      KZT: Object.freeze(['KZT', 'ТЕНГЕ', 'ТГ']),
      RUB: Object.freeze(['RUB', 'РУБ', 'РУБЛЕЙ', 'РУБЛИ'])
    });

    /**
     * Validates and normalizes an ISO-style currency code (2-5 ASCII letters).
     * @param {unknown} rawCode
     * @returns {string | null}
     */
    function normalizeCurrencyCode(rawCode) {
      if (typeof rawCode !== 'string') return null;
      const trimmed = rawCode.trim().toUpperCase();
      return /^[A-Z]{2,5}$/.test(trimmed) ? trimmed : null;
    }

    /**
     * @param {string} code
     * @returns {string}
     */
    function getSymbol(code) {
      const upper = typeof code === 'string' ? code.toUpperCase() : '';
      return CURRENCY_SYMBOLS[upper] || upper;
    }

    /**
     * @param {string} code
     * @returns {boolean}
     */
    function isPrefixSymbol(code) {
      const upper = typeof code === 'string' ? code.toUpperCase() : '';
      return PREFIX_SYMBOL_SET.has(upper);
    }

    /**
     * @param {string} code
     * @returns {boolean}
     */
    function usesEuropeanDotThousands(code) {
      const upper = typeof code === 'string' ? code.toUpperCase() : '';
      return EUROPEAN_DOT_THOUSAND_CURRENCIES.has(upper);
    }

    /**
     * @param {string} code
     * @param {'ru' | 'en' | string} [lang='ru']
     * @returns {string}
     */
    function getCurrencyName(code, lang = 'ru') {
      const upper = typeof code === 'string' ? code.toUpperCase() : '';
      const entry = CURRENCY_NAMES[upper];
      if (!entry) return upper;
      return lang === 'en' ? entry.en : entry.ru;
    }

    /**
     * Builds localized target-currency options for Popup and Options `<select>` controls.
     * @param {'ru' | 'en' | string} [lang='ru']
     * @returns {Array<{ code: string, symbol: string, name: string, label: string }>}
     */
    function listTargetCurrencies(lang = 'ru') {
      return TARGET_CURRENCY_CODES.map((code) => {
        const symbol = getSymbol(code);
        const name = getCurrencyName(code, lang);
        const symSuffix = symbol !== code ? ` (${symbol})` : '';
        return {
          code,
          symbol,
          name,
          label: `${code}${symSuffix} · ${name}`
        };
      });
    }

    /**
     * Builds localized source-currency catalog for Options dropdown.
     * @param {'ru' | 'en' | string} [lang='ru']
     * @returns {Array<{ code: string, symbol: string, name: string, label: string }>}
     */
    function listSelectableCurrencies(lang = 'ru') {
      return Object.keys(CURRENCY_NAMES).map((code) => {
        const symbol = getSymbol(code);
        const name = getCurrencyName(code, lang);
        return {
          code,
          symbol,
          name,
          label: `${code} · ${name}`
        };
      });
    }

    /**
     * Lists all unique canonical ISO currency codes known to the built-in catalog.
     * @returns {string[]}
     */
    function listAllCatalogCodes() {
      return Array.from(
        new Set([...DEFAULT_ENABLED_CURRENCIES, ...Object.values(DEFAULT_SYMBOL_MAP)])
      );
    }

    return Object.freeze({
      DEFAULT_ENABLED_CURRENCIES,
      TARGET_CURRENCY_CODES,
      FALLBACK_RATES,
      CURRENCY_SYMBOLS,
      PREFIX_SYMBOL_CURRENCIES,
      DEFAULT_SYMBOL_MAP,
      CURRENCY_NAMES,
      HEADER_KEYWORDS,
      normalizeCurrencyCode,
      getSymbol,
      isPrefixSymbol,
      usesEuropeanDotThousands,
      getCurrencyName,
      listTargetCurrencies,
      listSelectableCurrencies,
      listAllCatalogCodes
    });
  }
);
