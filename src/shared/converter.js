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
    "Kč": "CZK",
    "kc": "CZK",
    "CZK": "CZK",
    ",-": "CZK",
    "zł": "PLN",
    "zl": "PLN",
    "PLN": "PLN",
    "₴": "UAH",
    "грн": "UAH",
    "UAH": "UAH",
    "₸": "KZT",
    "тг": "KZT",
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
    "RMB": "CNY"
  };

  const MULTIPLIERS = {
    "тыс": 1e3, "тысяч": 1e3, "k": 1e3, "K": 1e3,
    "млн": 1e6, "миллион": 1e6, "m": 1e6, "M": 1e6, "mln": 1e6,
    "млрд": 1e9, "миллиард": 1e9, "b": 1e9, "B": 1e9, "bn": 1e9
  };

  const MULTIPLIER_REGEX_STR = Object.keys(MULTIPLIERS)
    .sort((a, b) => b.length - a.length)
    .map(k => k.replace('.', '\\.'))
    .join('|');

  const STOP_WORDS_REGEX = /(?:Season|Сезон|Episode|Эпизод|Chapter|Глава|Page|Стр|Year|Год|Place|Место|Rank|Ранг|Pos|Поз|No\.?|№|#|Top|All|Best|Level|Part|Vol|Step|Шаг|v|ver|version)\s*$/i;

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

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Builds symbol map merging defaults with user custom currencies
   */
  function buildSymbolMap(customCurrencies = []) {
    const map = { ...DEFAULT_SYMBOL_MAP };
    if (Array.isArray(customCurrencies)) {
      for (const item of customCurrencies) {
        if (item && item.code && item.symbol) {
          map[item.symbol] = item.code.toUpperCase();
          map[item.code.toUpperCase()] = item.code.toUpperCase();
        }
      }
    }
    return map;
  }

  /**
   * Compiles regular expressions for content script matching
   */
  function buildMatchRegexes(symbolMap = DEFAULT_SYMBOL_MAP) {
    const sortedSymbols = Object.keys(symbolMap).sort((a, b) => b.length - a.length);
    const currencyCharsPattern = "(?:" + sortedSymbols.map(escapeRegex).join('|') + ")";
    const allCodes = Array.from(new Set(Object.values(symbolMap))).join('|');

    const isOnlyCurrencyRegex = new RegExp(`^\\s*(${currencyCharsPattern}|${allCodes})\\s*$`, 'i');
    const currencySuffixes = `(?:\\b[A-Z]{3}\\b|${currencyCharsPattern})`;

    // Main scanning regex: prefix + number + multiplier + suffix
    const regexStr = `((?:\\b[A-Z]{3}\\b|${currencyCharsPattern})\\s*)?([\\s.,\\u00A0\\u202F]*\\d(?:[\\d\\s.,\\u00A0\\u202F]|-(?=[\\s.,]|$)|,(?!-))*)(\\s*(?:${MULTIPLIER_REGEX_STR})(?![a-zA-Zа-яА-ЯёЁ])[.]?)?(\\s*${currencySuffixes})?`;

    return {
      isOnlyCurrencyRegex,
      mainRegex: new RegExp(regexStr, 'gi'),
      currencyCharsPattern,
      allCodes
    };
  }

  /**
   * Detects currency code from prefix or suffix tokens
   */
  function detectCurrency(prefix = '', suffix = '', symbolMap = DEFAULT_SYMBOL_MAP, assumeDollarIsUSD = true) {
    const p = (prefix || '').trim();
    const s = (suffix || '').trim();

    if (p.includes(",-") || s.includes(",-") || p.includes(". -") || s.includes(". -")) {
      return "CZK";
    }

    const cleanToken = (str) => str.replace(/[\d\s.,\u00A0\u202F]/g, "").trim();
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

      for (const key in symbolMap) {
        if (t.includes(key)) {
          if (symbolMap[key] === "USD" && key === "$" && !assumeDollarIsUSD) continue;
          return symbolMap[key];
        }
      }
    }

    return null;
  }

  /**
   * Parse various localized number representations into a float.
   */
  function parseNumber(rawStr) {
    if (!rawStr || typeof rawStr !== 'string') return NaN;

    let clean = rawStr.replace(/[\u00A0\u202F\u2009]/g, ' ').trim();

    // Remove trailing dash notation like ",-" or ".--" or ",--"
    clean = clean.replace(/[,.][\s-]*$/, '').trim();

    // If starts with space or unwanted punctuation
    clean = clean.replace(/^[^\d.,]+/, '').replace(/[^\d.,]+$/, '');

    if (!clean || !/\d/.test(clean)) return NaN;

    // Both comma and dot present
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
        clean = parts.join('');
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
        clean = parts.join('');
      } else if (parts.length === 2) {
        const [intPart, decPart] = parts;
        const cleanInt = intPart.replace(/\s+/g, '');
        clean = cleanInt + '.' + decPart;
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
    const factorKey = Object.keys(MULTIPLIERS)
      .sort((a, b) => b.length - a.length)
      .find(k => clean.startsWith(k.toLowerCase()));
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
   * Formats converted RUB value according to settings
   */
  function formatRUB(val, options = {}) {
    if (typeof val !== 'number' || isNaN(val)) return "";

    const r = options.rounding || '0';
    const dir = options.roundingDirection || 'up';
    const tSep = options.separator || ' ';

    const applyRound = (v) => {
      if (dir === 'up') return Math.ceil(v);
      if (dir === 'down') return Math.floor(v);
      return Math.round(v);
    };

    let num = val;
    let suffix = "";

    if (r === 'smart') {
      const roundedInt = applyRound(num);
      if (roundedInt >= 1e9) {
        num = (num / 1e9);
        suffix = " млрд";
      } else if (roundedInt >= 1e6) {
        num = (num / 1e6);
        suffix = " млн";
      } else if (roundedInt >= 1e3) {
        num = (num / 1e3);
        suffix = " тыс.";
      } else {
        num = roundedInt;
      }
    } else if (r === '0') {
      num = applyRound(num);
    } else if (r === '2') {
      num = applyRound(num * 100) / 100;
    }

    let numStr;
    if (r === 'smart') {
      if (suffix === " млрд" || suffix === " млн") {
        numStr = num.toFixed(2);
      } else if (suffix === " тыс.") {
        numStr = num.toFixed(1);
      } else {
        numStr = num.toFixed(0);
      }
    } else if (r === '2') {
      numStr = num.toFixed(2);
    } else if (r === '0') {
      numStr = num.toFixed(0);
    } else {
      numStr = Math.round(num * 100) / 100 === num ? num.toString() : num.toFixed(2);
    }

    const parts = numStr.split('.');
    let intPart = parts[0];
    const decPart = parts.length > 1 ? parts[1] : "";

    const dSep = tSep === "." ? "," : (tSep === "," ? "." : ",");
    const actualTSep = tSep;

    intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, actualTSep);

    let res = intPart;
    if (decPart && decPart !== "00") {
      res += dSep + decPart;
    }

    return res + suffix + " ₽";
  }

  /**
   * Checks if candidate match should be skipped (e.g. stop words, years, IP, etc.)
   */
  function shouldSkipMatch(textBefore, textAfter, amount, hasExplicitSymbol, minAmount = 1) {
    if (STOP_WORDS_REGEX.test(textBefore)) return true;

    if (hasExplicitSymbol && Number.isInteger(amount) && amount < 10) {
      if (/^\s+[A-Z][a-z]/.test(textAfter)) return true;
    }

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
    MULTIPLIERS,
    buildSymbolMap,
    buildMatchRegexes,
    detectCurrency,
    parseNumber,
    parseMultiplier,
    convert,
    formatRUB,
    shouldSkipMatch,
    checkHeaderForCurrency
  };
});
