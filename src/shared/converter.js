/**
 * CurrencyConverterEngine - Deep module for currency parsing, calculation, and formatting.
 * Designed with a minimal interface and deep implementation.
 */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CurrencyEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  // Base currency mappings
  const DEFAULT_SYMBOL_MAP = {
    "$": "USD",
    "US$": "USD",
    "USD": "USD",
    "€": "EUR",
    "EUR": "EUR",
    "£": "GBP",
    "GBP": "GBP",
    "¥": "JPY",
    "JPY": "JPY",
    "₽": "RUB",
    "RUB": "RUB",
    "руб": "RUB",
    "руб.": "RUB",
    "рубли": "RUB",
    "рублей": "RUB",
    "рубля": "RUB",
    "Kč": "CZK",
    "kc": "CZK",
    "CZK": "CZK",
    ",-": "CZK",
    "zł": "PLN",
    "zl": "PLN",
    "PLN": "PLN",
    "₴": "UAH",
    "грн": "UAH",
    "гривен": "UAH",
    "гривны": "UAH",
    "гривна": "UAH",
    "UAH": "UAH",
    "₸": "KZT",
    "тг": "KZT",
    "тенге": "KZT",
    "KZT": "KZT",
    "Br": "BYN",
    "BYN": "BYN",
    "₾": "GEL",
    "GEL": "GEL",
    "₺": "TRY",
    "TL": "TRY",
    "TRY": "TRY",
    "C$": "CAD",
    "CAD": "CAD",
    "A$": "AUD",
    "AUD": "AUD",
    "CHF": "CHF",
    "CNY": "CNY",
    "RMB": "CNY",
    "SEK": "SEK",
    "NOK": "NOK",
    "DKK": "DKK",
    "ILS": "ILS",
    "INR": "INR",
    "KRW": "KRW",
    "NZD": "NZD",
    "SGD": "SGD",
    "THB": "THB",
    "ZAR": "ZAR",
    "BRL": "BRL",
    "HKD": "HKD",
    "IDR": "IDR",
    "MYR": "MYR",
    "PHP": "PHP",
    "AED": "AED",
    "SAR": "SAR",
    "AMD": "AMD",
    "AZN": "AZN",
    "UZS": "UZS",
    "KGS": "KGS",
    "TJS": "TJS"
  };

  const CURRENCY_SYMBOLS = {
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
    "RUB": "₽",
    "CZK": "Kč",
    "PLN": "zł",
    "UAH": "грн",
    "KZT": "₸",
    "BYN": "Br",
    "GEL": "₾",
    "TRY": "₺",
    "CAD": "C$",
    "AUD": "A$",
    "CHF": "CHF",
    "CNY": "¥",
    "JPY": "¥"
  };

  const PREFIX_SYMBOL_CURRENCIES = new Set(["USD", "GBP", "CAD", "AUD"]);

  const MULTIPLIERS = {
    // Russian slang
    "кккк": 1e12, "ккк": 1e9, "кк": 1e6, "к": 1e3,
    // Russian abbreviations and inflections
    "тыс.": 1e3, "тыс": 1e3,
    "тысячами": 1e3, "тысячах": 1e3, "тысячей": 1e3, "тысячам": 1e3,
    "тысяча": 1e3, "тысячи": 1e3, "тысячу": 1e3, "тысяч": 1e3,
    "млн.": 1e6, "млн": 1e6,
    "миллионами": 1e6, "миллионах": 1e6, "миллионам": 1e6, "миллионом": 1e6, "миллиону": 1e6, "миллионе": 1e6,
    "миллиона": 1e6, "миллионов": 1e6, "миллионы": 1e6, "миллион": 1e6,
    "млрд.": 1e9, "млрд": 1e9,
    "миллиардами": 1e9, "миллиардах": 1e9, "миллиардам": 1e9, "миллиардом": 1e9, "миллиарду": 1e9, "миллиарде": 1e9,
    "миллиарда": 1e9, "миллиардов": 1e9, "миллиарды": 1e9, "миллиард": 1e9,
    "трлн.": 1e12, "трлн": 1e12,
    "триллионами": 1e12, "триллионах": 1e12, "триллионам": 1e12, "триллионом": 1e12, "триллиону": 1e12, "триллионе": 1e12,
    "триллиона": 1e12, "триллионов": 1e12, "триллионы": 1e12, "триллион": 1e12,
    // English abbreviations and words
    "thousands": 1e3, "thousand": 1e3, "k": 1e3, "K": 1e3,
    "millions": 1e6, "million": 1e6, "mln": 1e6, "m": 1e6, "M": 1e6,
    "billions": 1e9, "billion": 1e9, "bn": 1e9, "b": 1e9, "B": 1e9,
    "trillions": 1e12, "trillion": 1e12, "t": 1e12, "T": 1e12
  };

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const LETTER_CLASS = '[a-zA-Zа-яА-ЯёЁ\\u00C0-\u024F]';

  function formatSymbolPattern(sym) {
    const escaped = escapeRegex(sym);
    const startsLetter = new RegExp('^' + LETTER_CLASS).test(sym);
    const endsLetter = new RegExp(LETTER_CLASS + '$').test(sym);
    const prefix = startsLetter ? `(?<!${LETTER_CLASS})` : '';
    const suffix = endsLetter ? `(?!${LETTER_CLASS})` : '';
    return `${prefix}${escaped}${suffix}`;
  }

  const MULTIPLIER_REGEX_STR = Object.keys(MULTIPLIERS)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');

  const STOP_WORDS_REGEX = /(?:Season|Сезон|Episode|Эпизод|Chapter|Глава|Page|Стр|Year|Год|Place|Место|Rank|Ранг|Pos|Поз|No\.?|№|#|Level|Part|Vol|Step|Шаг|v|ver|version)\s*$/i;

  const HEADER_KEYWORDS = {
    "USD": ["($)", "(ДОЛЛ)", "USD", "DOLLAR", "DOLLARS", "ПРИЗОВЫЕ", "PRIZEPOOL", "PRIZE", "ПРИЗ", "PRICE ($)", "PRICE (USD)"],
    "EUR": ["EUR", "EURO", "EUROS", "ЕВРО", "PRICE (€)", "PRICE (EUR)"],
    "GBP": ["GBP", "POUND", "POUNDS", "ФУНТ", "ФУНТЫ", "PRICE (£)", "PRICE (GBP)"],
    "CZK": ["CZK", "KC", "KČ", "KORUN", "CZECH KORUNA"],
    "PLN": ["PLN", "ZŁ", "ZLOTY"],
    "UAH": ["UAH", "ГРН", "ГРИВЕН", "ГРИВНА"],
    "KZT": ["KZT", "ТЕНГЕ", "ТГ"],
    "RUB": ["RUB", "РУБ", "РУБЛЕЙ", "РУБЛИ"]
  };

  const CONFLICTING_CODES = new Set(["AMD", "XDR", "TRY_AGAIN", "SET", "GET", "FOR", "AND"]);

  /**
   * Builds symbol map merging defaults with user custom currencies and filtering by enabled currencies.
   */
  function buildSymbolMap(customCurrencies = [], enabledCurrencies = null) {
    let baseMap = DEFAULT_SYMBOL_MAP;
    if (Array.isArray(enabledCurrencies) && enabledCurrencies.length > 0) {
      const enabledSet = new Set(enabledCurrencies.map(c => typeof c === 'string' ? c.toUpperCase() : ''));
      baseMap = {};
      for (const [sym, code] of Object.entries(DEFAULT_SYMBOL_MAP)) {
        if (enabledSet.has(code.toUpperCase())) {
          baseMap[sym] = code;
        }
      }
    }

    const map = { ...baseMap };
    if (Array.isArray(customCurrencies)) {
      for (const item of customCurrencies) {
        if (item && item.code && item.symbol) {
          const codeUpper = item.code.toUpperCase();
          if (!enabledCurrencies || enabledCurrencies.length === 0 || enabledCurrencies.map(c => c.toUpperCase()).includes(codeUpper)) {
            map[item.symbol] = codeUpper;
            map[codeUpper] = codeUpper;
          }
        }
      }
    }
    return map;
  }

  /**
   * Compiles regular expressions for content script matching with strict boundary safety.
   */
  function buildMatchRegexes(symbolMap = DEFAULT_SYMBOL_MAP) {
    const sortedSymbols = Object.keys(symbolMap).sort((a, b) => b.length - a.length);
    const currencyCharsPattern = "(?:" + sortedSymbols.map(formatSymbolPattern).join('|') + ")";
    const allCodes = Array.from(new Set(Object.values(symbolMap))).join('|');

    const isOnlyCurrencyRegex = new RegExp(`^\\s*(${sortedSymbols.map(escapeRegex).join('|')}|${allCodes})\\s*$`, 'i');
    const currencyCodePattern = `(?<!${LETTER_CLASS})(?:${allCodes})(?!${LETTER_CLASS})`;
    const currencySuffixes = `(?:${currencyCodePattern}|${currencyCharsPattern})`;

    // Strict number pattern that doesn't swallow leading/trailing whitespace or sentence-ending dots:
    // Matches digits, followed by valid thousands/decimal separators (comma, dot, nbsp, space) followed by digits,
    // and optional dash notation (,- or .--).
    const numberPattern = `(?:\\d+(?:(?:[.,\\u00A0\\u202F]|\\s(?!\\s))\\d+)*(?:[,.][-–—]+|[-–—]+)?|[.,]\\d+)`;

    // Main scanning regex: prefix + number + multiplier + suffix
    // Notice: prefix must ONLY match valid currency codes or symbols, NEVER arbitrary 3-letter words like "for", "and", "the"!
    const regexStr = `((?:${currencyCodePattern}|${currencyCharsPattern})\\s*)?(${numberPattern})(\\s*(?:${MULTIPLIER_REGEX_STR})(?!${LETTER_CLASS}))?(\\s*${currencySuffixes})?`;

    return {
      isOnlyCurrencyRegex,
      mainRegex: new RegExp(regexStr, 'gi'),
      currencyCharsPattern,
      allCodes
    };
  }

  /**
   * Detects currency code from prefix or suffix tokens safely without false positives
   */
  function detectCurrency(prefix = '', suffix = '', symbolMap = DEFAULT_SYMBOL_MAP, assumeDollarIsUSD = true) {
    const p = (prefix || '').trim();
    const s = (suffix || '').trim();

    if (p.includes(",-") || s.includes(",-") || p.includes(". -") || s.includes(". -")) {
      return "CZK";
    }

    const cleanToken = (str) => str
      .replace(/[\d\s.,\u00A0\u202F]/g, "")
      .replace(/^[\(\[\{"'«]+|[\)\]\}"'»:]+$/g, "")
      .trim();

    const tokens = [cleanToken(p), cleanToken(s)].filter(Boolean);

    for (const t of tokens) {
      const upper = t.toUpperCase();
      if (CONFLICTING_CODES.has(upper)) continue;
      if (t === "$" && !assumeDollarIsUSD) continue;

      if (symbolMap[t]) {
        if (symbolMap[t] === "USD" && t === "$" && !assumeDollarIsUSD) continue;
        return symbolMap[t];
      }

      if (symbolMap[upper]) {
        if (symbolMap[upper] === "USD" && upper === "$" && !assumeDollarIsUSD) continue;
        return symbolMap[upper];
      }
    }

    return null;
  }

  /**
   * Parse various localized number representations into a float.
   */
  function parseNumber(rawStr, currencyCode = null) {
    if (!rawStr || typeof rawStr !== 'string') return NaN;

    let clean = rawStr.replace(/[\u00A0\u202F\u2009]/g, ' ').trim();

    // Remove trailing dash notation like ",-" or ".--" or ",--"
    clean = clean.replace(/[,.][\s-–—]*$/, '').trim();

    // Remove leading/trailing non-numeric punctuation except dot/comma
    clean = clean.replace(/^[^\d.,]+/, '').replace(/[^\d.,]+$/, '');

    if (!clean || !/\d/.test(clean)) return NaN;

    // Both comma and dot present: e.g. 1,234.56 or 1.234,56
    if (clean.includes(',') && clean.includes('.')) {
      const lastComma = clean.lastIndexOf(',');
      const lastDot = clean.lastIndexOf('.');
      if (lastDot > lastComma) {
        // e.g. 1,234,567.89 -> remove commas, keep dot
        clean = clean.replace(/,/g, '').replace(/\s+/g, '');
      } else {
        // e.g. 1.234.567,89 -> remove dots, comma to dot
        clean = clean.replace(/\./g, '').replace(/,/g, '.').replace(/\s+/g, '');
      }
    } else if (clean.includes(',')) {
      // Only comma present
      const parts = clean.split(',');
      if (parts.length > 2) {
        // Multiple commas: e.g. 1,000,000 -> thousands separators
        clean = parts.join('').replace(/\s+/g, '');
      } else if (parts.length === 2) {
        const [intPart, decPart] = parts;
        const cleanInt = intPart.replace(/\s+/g, '');
        if (decPart.length === 3 && cleanInt.length >= 1 && cleanInt.length <= 3 && !clean.includes(' ')) {
          clean = cleanInt + decPart;
        } else {
          clean = cleanInt + '.' + decPart;
        }
      }
    } else if (clean.includes('.')) {
      // Only dot present
      const parts = clean.split('.');
      if (parts.length > 2) {
        // Multiple dots: e.g. 1.000.000 -> thousands separators
        clean = parts.join('').replace(/\s+/g, '');
      } else if (parts.length === 2) {
        const [intPart, decPart] = parts;
        const cleanInt = intPart.replace(/\s+/g, '');
        const isEuropeanCurrency = currencyCode && ["EUR", "CZK", "PLN", "RUB", "KZT", "BYN", "UAH"].includes(currencyCode.toUpperCase());
        if (decPart.length === 3 && cleanInt.length >= 1 && cleanInt.length <= 3 && !clean.includes(' ') && isEuropeanCurrency) {
          clean = cleanInt + decPart;
        } else {
          clean = cleanInt + '.' + decPart;
        }
      }
    } else {
      // No dot or comma, only spaces e.g. 1 000 000
      clean = clean.replace(/\s+/g, '');
    }

    const val = parseFloat(clean);
    return isFinite(val) ? val : NaN;
  }

  /**
   * Parse multiplier string to numeric factor
   */
  function parseMultiplier(multiplierStr) {
    if (!multiplierStr) return 1;
    const clean = multiplierStr.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, "").toLowerCase();
    if (!clean) return 1;
    if (MULTIPLIERS[clean]) return MULTIPLIERS[clean];
    const factorKey = Object.keys(MULTIPLIERS)
      .sort((a, b) => b.length - a.length)
      .find(k => {
        const cleanK = k.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, "").toLowerCase();
        return clean === cleanK || clean.startsWith(cleanK);
      });
    return factorKey ? MULTIPLIERS[factorKey] : 1;
  }

  /**
   * Converts amount from source currency to target currency (defaults to RUB)
   */
  function convert(amount, fromCode, toCode = "RUB", rates = null) {
    if (typeof amount !== 'number' || isNaN(amount)) return NaN;
    if (fromCode === toCode) return amount;
    if (!rates) return NaN;

    const fromRate = rates[fromCode];
    const toRate = rates[toCode];

    if (!fromRate || !toRate) return NaN;

    return (amount / fromRate) * toRate;
  }

  /**
   * Universal currency formatting supporting any target currency,
   * customizable thousands & decimal separators, smart mode thresholds, and slang styles.
   */
  function formatCurrency(val, targetCurrency = "RUB", options = {}) {
    if (typeof val !== 'number' || isNaN(val)) return "";

    const r = options.rounding || '0';
    const dir = options.roundingDirection || 'up';
    const lang = options.language || 'ru';

    // Support new separated settings with fallback to legacy options.separator
    let tSep = options.thousandSeparator;
    let dSep = options.decimalSeparator;

    if (tSep === undefined) {
      if (options.separator === ".") {
        tSep = ".";
        dSep = dSep || ",";
      } else if (options.separator === ",") {
        tSep = ",";
        dSep = dSep || ".";
      } else if (options.separator === " ") {
        tSep = " ";
        dSep = dSep || ",";
      } else {
        tSep = lang === 'en' ? "," : " ";
        dSep = dSep || (lang === 'en' ? "." : ",");
      }
    }
    if (dSep === undefined) {
      dSep = tSep === "." ? "," : (tSep === "," ? "." : (lang === 'en' ? "." : ","));
    }

    const smartThreshold = typeof options.smartThreshold === 'number'
      ? options.smartThreshold
      : (parseInt(options.smartThreshold, 10) || 100000);
    const smartStyle = options.smartStyle || 'classic'; // 'classic' | 'slang'

    const applyRound = (v) => {
      if (dir === 'up') return Math.ceil(v);
      if (dir === 'down') return Math.floor(v);
      return Math.round(v);
    };

    let num = val;
    let suffix = "";
    let isSmartAbbreviated = false;

    if (r === 'smart') {
      const roundedInt = applyRound(num);
      if (roundedInt >= smartThreshold) {
        isSmartAbbreviated = true;
        if (roundedInt >= 1e12) {
          num = num / 1e12;
          suffix = smartStyle === 'slang' ? "кккк" : (lang === 'en' ? " T" : " трлн");
        } else if (roundedInt >= 1e9) {
          num = num / 1e9;
          suffix = smartStyle === 'slang' ? "ккк" : (lang === 'en' ? " B" : " млрд");
        } else if (roundedInt >= 1e6) {
          num = num / 1e6;
          suffix = smartStyle === 'slang' ? "кк" : (lang === 'en' ? " M" : " млн");
        } else if (roundedInt >= 1e3) {
          num = num / 1e3;
          suffix = smartStyle === 'slang' ? "к" : (lang === 'en' ? " k" : " тыс.");
        }
      } else {
        // Below smart threshold: format as full integer number
        num = roundedInt;
      }
    } else if (r === '0') {
      num = applyRound(num);
    } else if (r === '2') {
      num = applyRound(num * 100) / 100;
    }

    let numStr;
    if (isSmartAbbreviated) {
      // Smart abbreviation: format up to 2 decimal places and strip redundant trailing zeros
      let s = num.toFixed(2);
      s = s.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
      numStr = s;
    } else if (r === '2') {
      numStr = num.toFixed(2);
    } else if (r === '0' || (r === 'smart' && !isSmartAbbreviated)) {
      numStr = num.toFixed(0);
    } else {
      numStr = Math.round(num * 100) / 100 === num ? num.toString() : num.toFixed(2);
    }

    const parts = numStr.split('.');
    let intPart = parts[0];
    const decPart = parts.length > 1 ? parts[1] : "";

    if (tSep) {
      intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, tSep);
    }

    let res = intPart;
    if (decPart) {
      res += dSep + decPart;
    }

    if (suffix) {
      res += suffix;
    }

    const sym = CURRENCY_SYMBOLS[targetCurrency] || targetCurrency;
    const isPrefix = PREFIX_SYMBOL_CURRENCIES.has(targetCurrency);

    if (isPrefix) {
      return sym + res;
    } else {
      return res + " " + sym;
    }
  }

  /**
   * Backward-compatible RUB formatter calling formatCurrency
   */
  function formatRUB(val, options = {}) {
    return formatCurrency(val, "RUB", options);
  }

  /**
   * Formats hover tooltip without 'Оригинал:' or '=':
   * e.g. "$100 (89.50 ₽)" or "100 € ($1.08)"
   */
  function formatTooltip(originalDisplay, originalCurrency, targetCurrency, rates, options = {}) {
    if (!rates || !originalCurrency || !targetCurrency) return originalDisplay;
    const rate = convert(1, originalCurrency, targetCurrency, rates);
    if (isNaN(rate)) return originalDisplay;

    const dSep = options.decimalSeparator || (options.language === 'en' ? '.' : ',');
    const formattedRate = rate >= 10 ? rate.toFixed(2) : (rate >= 1 ? rate.toFixed(2) : rate.toFixed(4));
    const localizedRate = formattedRate.replace('.', dSep);

    const sym = CURRENCY_SYMBOLS[targetCurrency] || targetCurrency;
    const isPrefix = PREFIX_SYMBOL_CURRENCIES.has(targetCurrency);
    const rateDisplay = isPrefix ? `${sym}${localizedRate}` : `${localizedRate} ${sym}`;

    return `${originalDisplay} (${rateDisplay})`;
  }

  /**
   * Checks if candidate match should be skipped (e.g. stop words, years, IP, etc.)
   */
  function shouldSkipMatch(textBefore, textAfter, amount, hasExplicitSymbol, minAmount = 1) {
    if (!hasExplicitSymbol && STOP_WORDS_REGEX.test(textBefore)) return true;

    if (!hasExplicitSymbol) {
      if (amount < 100) return true;
      if (amount >= 1900 && amount <= 2100) return true;
      if (amount < minAmount) return true;
    } else {
      if (amount <= 0) return true;
    }

    return false;
  }

  /**
   * Check table header for currency indications
   */
  function checkHeaderForCurrency(headerText) {
    if (!headerText) return null;
    const clean = headerText.toUpperCase();
    if (HEADER_KEYWORDS["RUB"].some(k => clean.includes(k))) return "RUB";

    for (const cur in HEADER_KEYWORDS) {
      if (cur === "RUB") continue;
      if (HEADER_KEYWORDS[cur].some(k => clean.includes(k))) {
        return cur;
      }
    }
    return null;
  }

  return {
    DEFAULT_SYMBOL_MAP,
    CURRENCY_SYMBOLS,
    PREFIX_SYMBOL_CURRENCIES,
    MULTIPLIERS,
    buildSymbolMap,
    buildMatchRegexes,
    detectCurrency,
    parseNumber,
    parseMultiplier,
    convert,
    formatCurrency,
    formatRUB,
    formatTooltip,
    shouldSkipMatch,
    checkHeaderForCurrency
  };
});

