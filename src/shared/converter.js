// @ts-check
/**
 * CurrencyExt.converter - compile-once, immutable conversion engine.
 *
 * Interface: compile({ settings, rates }) -> engine with
 *   scanText / evaluate / resolveToken / resolveHeader / formatAmount /
 *   formatRateTooltip / withPatch.
 * Regex compilation, number parsing, multipliers, guards and rounding stay
 * behind that seam.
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
  ns.converter = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ Currencies) => {
    const LETTER = '[a-zA-Z\\u0400-\\u04FF\\u00C0-\\u024F]';
    const SP = '[ \\u00A0\\u202F\\t]';
    const DASHES = '-\\u2013\\u2014';
    const NUMBER_PATTERN = `(?:\\d+(?:[.,]\\d+|[ \\u00A0\\u202F]\\d{3}(?!\\d))*(?:[,.][${DASHES}]+)?|[.,]\\d+)`;

    /** @type {Record<string, number>} */
    const MULTIPLIERS = Object.freeze({
      кккк: 1e12,
      ккк: 1e9,
      кк: 1e6,
      к: 1e3,
      'тыс.': 1e3,
      тыс: 1e3,
      тысяча: 1e3,
      тысячи: 1e3,
      тысячу: 1e3,
      тысяч: 1e3,
      тысячей: 1e3,
      тысячам: 1e3,
      тысячами: 1e3,
      тысячах: 1e3,
      'млн.': 1e6,
      млн: 1e6,
      миллион: 1e6,
      миллиона: 1e6,
      миллионов: 1e6,
      миллионы: 1e6,
      миллиону: 1e6,
      миллионом: 1e6,
      миллионе: 1e6,
      миллионам: 1e6,
      миллионами: 1e6,
      миллионах: 1e6,
      'млрд.': 1e9,
      млрд: 1e9,
      миллиард: 1e9,
      миллиарда: 1e9,
      миллиардов: 1e9,
      миллиарды: 1e9,
      миллиарду: 1e9,
      миллиардом: 1e9,
      миллиарде: 1e9,
      миллиардам: 1e9,
      миллиардами: 1e9,
      миллиардах: 1e9,
      'трлн.': 1e12,
      трлн: 1e12,
      триллион: 1e12,
      триллиона: 1e12,
      триллионов: 1e12,
      триллионы: 1e12,
      триллиону: 1e12,
      триллионом: 1e12,
      триллионе: 1e12,
      триллионам: 1e12,
      триллионами: 1e12,
      триллионах: 1e12,
      thousand: 1e3,
      thousands: 1e3,
      k: 1e3,
      million: 1e6,
      millions: 1e6,
      mln: 1e6,
      m: 1e6,
      billion: 1e9,
      billions: 1e9,
      bn: 1e9,
      b: 1e9,
      trillion: 1e12,
      trillions: 1e12,
      t: 1e12
    });

    /** @param {string} str */
    function escapeRegex(str) {
      return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /** @param {string} str */
    function stripToLetters(str) {
      return str.replace(/[^a-zA-Z\u0400-\u04FF]/g, '').toLowerCase();
    }

    /** @type {Map<string, number>} */
    const MULTIPLIER_LOOKUP = new Map(
      Object.entries(MULTIPLIERS).map(([key, factor]) => [stripToLetters(key), factor])
    );

    const MULTIPLIER_PATTERN = Object.keys(MULTIPLIERS)
      .sort((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join('|');

    const STOP_WORDS =
      /(?:Season|Сезон|Episode|Эпизод|Chapter|Глава|Page|Стр|Year|Год|Place|Место|Rank|Ранг|Pos|Поз|No\.?|№|#|Level|Part|Vol|Step|Шаг|v|ver|version)\s*$/i;
    const HARDWARE_AFTER_AMD =
      /^\s*(?:Ryzen|Radeon|EPYC|Threadripper|Athlon|Instinct)(?![a-zA-Z])/i;
    const RANGE_SEP_RE = /^[ \u00A0\u202F\t]*[-\u2013\u2014~][ \u00A0\u202F\t]*$/;
    const RANGE_BARRIER_AFTER_RE =
      /^[ \u00A0\u202F\t]*(?:%|(?:x|px|em|rem|gb|mb|tb|kb|kg|mg|g|cm|mm|km|m|days?|hours?|hrs?|mins?|months?|years?|seats?|users?|items?|pcs?)(?![a-zA-Z])|[-\u2013\u2014]\s*\d)/i;
    const RANGE_BARRIER_BEFORE_RE = /[\d-\u2013\u2014][ \u00A0\u202F\t]*$/;
    const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
    const MAX_CUSTOM_CURRENCIES = 100;
    const MAX_CUSTOM_SYMBOL_LENGTH = 12;
    /** @param {string} value */
    function hasControlChars(value) {
      for (let i = 0; i < value.length; i++) {
        const c = value.charCodeAt(i);
        if (c < 0x20 || c === 0x7f) return true;
      }
      return false;
    }

    /** @type {Record<string, any>} */
    const DEFAULT_SETTINGS = Object.freeze({
      targetCurrency: 'RUB',
      rounding: '0',
      roundingDirection: 'round',
      roundingStep: 'auto',
      conversionFeePercent: 0,
      smartThreshold: 100000,
      smartStyle: 'classic',
      language: 'ru',
      displayMode: 'append',
      dollarCurrency: 'USD',
      assumeDollarIsUSD: true,
      minimumAmount: 0,
      enabledCurrencies: null,
      customCurrencies: [],
      manualRates: {}
    });

    /** @param {unknown} value @param {number} fallback */
    function toFiniteNumber(value, fallback) {
      const n = typeof value === 'number' ? value : Number.parseFloat(String(value));
      return Number.isFinite(n) ? n : fallback;
    }

    const DOLLAR_CURRENCIES = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'none']);

    /** @param {unknown} raw @returns {Record<string, number>} */
    function sanitizeManualRates(raw) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      /** @type {Record<string, number>} */
      const out = {};
      for (const [key, value] of Object.entries(raw)) {
        if (FORBIDDEN_KEYS.has(key)) continue;
        const parts = key.split('->');
        if (parts.length !== 2) continue;
        const from = Currencies.normalizeCurrencyCode(parts[0]);
        const to = Currencies.normalizeCurrencyCode(parts[1]);
        if (!from || !to || from === to) continue;
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          out[`${from}->${to}`] = value;
        }
      }
      return out;
    }

    /** @param {Record<string, any> | null | undefined} raw */
    function normalizeSettings(raw) {
      /** @type {Record<string, any>} */
      const merged = { ...DEFAULT_SETTINGS };
      for (const [key, value] of Object.entries(raw || {})) {
        if (value !== undefined && value !== null) merged[key] = value;
        else if (key === 'enabledCurrencies') merged.enabledCurrencies = null;
      }
      const target = Currencies.normalizeCurrencyCode(String(merged.targetCurrency));
      merged.targetCurrency = target || 'RUB';
      const rawDollar = raw?.dollarCurrency;
      if (DOLLAR_CURRENCIES.has(rawDollar)) {
        merged.dollarCurrency = rawDollar;
      } else {
        merged.dollarCurrency = merged.assumeDollarIsUSD === false ? 'none' : 'USD';
      }
      merged.assumeDollarIsUSD = merged.dollarCurrency !== 'none';
      merged.minimumAmount = Math.max(0, toFiniteNumber(merged.minimumAmount, 0));
      merged.conversionFeePercent = Math.min(
        50,
        Math.max(0, Math.round(toFiniteNumber(merged.conversionFeePercent, 0) * 100) / 100)
      );
      merged.smartThreshold = toFiniteNumber(merged.smartThreshold, 100000);
      if (!Array.isArray(merged.customCurrencies)) merged.customCurrencies = [];
      merged.manualRates = Object.freeze(sanitizeManualRates(merged.manualRates));
      return Object.freeze(merged);
    }

    /** @param {Record<string, any> | null | undefined} raw */
    function normalizeRates(raw) {
      /** @type {Record<string, number>} */
      const out = { ...Currencies.FALLBACK_RATES };
      for (const [code, value] of Object.entries(raw || {})) {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          out[code.toUpperCase()] = value;
        }
      }
      return Object.freeze(out);
    }

    /**
     * @param {number} amount
     * @param {string} from
     * @param {string} to
     * @param {Record<string, number> | null | undefined} rates
     * @param {Record<string, number> | null | undefined} [manualRates]
     */
    function convert(amount, from, to, rates, manualRates) {
      if (typeof amount !== 'number' || Number.isNaN(amount)) return Number.NaN;
      if (from === to) return amount;
      if (manualRates) {
        const direct = manualRates[`${from}->${to}`];
        if (typeof direct === 'number' && Number.isFinite(direct) && direct > 0) {
          return amount * direct;
        }
        const inverse = manualRates[`${to}->${from}`];
        if (typeof inverse === 'number' && Number.isFinite(inverse) && inverse > 0) {
          return amount / inverse;
        }
      }
      const fromRate = rates?.[from];
      const toRate = rates?.[to];
      if (!fromRate || !toRate) return Number.NaN;
      return (amount / fromRate) * toRate;
    }

    /** @param {string | null | undefined} multiplierStr */
    function parseMultiplier(multiplierStr) {
      if (!multiplierStr) return 1;
      return MULTIPLIER_LOOKUP.get(stripToLetters(multiplierStr)) || 1;
    }

    /** @param {string} clean @param {string | null} currencyCode */
    function parseSingleSeparator(clean, currencyCode) {
      const sep = clean.includes(',') ? ',' : '.';
      const parts = clean.split(sep);
      if (parts.length > 2) return parts.join('');
      const [intPart, decPart] = parts;
      const looksLikeThousands =
        decPart.length === 3 && intPart.length >= 1 && intPart.length <= 3 && !clean.includes(' ');
      const dotIsThousands =
        sep === '.' && currencyCode ? Currencies.usesEuropeanDotThousands(currencyCode) : false;
      if (looksLikeThousands && (sep === ',' || dotIsThousands)) return intPart + decPart;
      return `${intPart}.${decPart}`;
    }

    /** @param {string} rawStr @param {string | null} [currencyCode] */
    function parseNumber(rawStr, currencyCode = null) {
      if (!rawStr || typeof rawStr !== 'string') return Number.NaN;
      let clean = rawStr.replace(/[\u00A0\u202F\u2009]/g, ' ').trim();
      clean = clean.replace(new RegExp(`[,.][\\s${DASHES}]*$`), '').trim();
      clean = clean.replace(/^[^\d.,]+/, '').replace(/[^\d.,]+$/, '');
      if (!clean || !/\d/.test(clean)) return Number.NaN;

      if (clean.includes(',') && clean.includes('.')) {
        const commaLast = clean.lastIndexOf(',') > clean.lastIndexOf('.');
        clean = commaLast ? clean.replace(/\./g, '').replace(',', '.') : clean.replace(/,/g, '');
      } else if (clean.includes(',') || clean.includes('.')) {
        clean = parseSingleSeparator(clean, currencyCode);
      }
      const val = Number.parseFloat(clean.replace(/\s+/g, ''));
      return Number.isFinite(val) ? val : Number.NaN;
    }

    /**
     * @param {number} amount
     * @param {string} from
     * @param {string} to
     * @param {number} feePercent
     */
    function applyConversionFee(amount, from, to, feePercent) {
      if (from === to || !(feePercent > 0)) return amount;
      return amount * (1 + feePercent / 100);
    }

    // ---------- formatting ----------

    const ALLOWED_THOUSAND_SEPARATORS = new Set([' ', '.', ',', '']);
    const ALLOWED_ROUNDING_STEPS = new Set(['auto', '1', '10', '100', '1000']);
    const EXPLICIT_STEP_LADDER = [1000, 100, 10, 1];
    const FLOAT_EPS = 1e-9;

    /** @param {number} v @param {string} dir */
    function roundBy(v, dir) {
      if (dir === 'up') {
        const floored = Math.floor(v);
        return v - floored <= FLOAT_EPS ? floored : Math.ceil(v - FLOAT_EPS);
      }
      if (dir === 'down') {
        const ceiled = Math.ceil(v);
        return ceiled - v <= FLOAT_EPS ? ceiled : Math.floor(v + FLOAT_EPS);
      }
      return Math.round(v + (v >= 0 ? FLOAT_EPS : -FLOAT_EPS));
    }

    /** @param {number} absVal @param {unknown} rawStep */
    function resolveRoundingStep(absVal, rawStep) {
      const stepKey = rawStep !== undefined && rawStep !== null ? String(rawStep) : 'auto';
      if (!ALLOWED_ROUNDING_STEPS.has(stepKey) || stepKey === 'auto') {
        if (absVal >= 100000) return 1000;
        if (absVal >= 10000) return 100;
        if (absVal >= 1000) return 50;
        if (absVal >= 100) return 10;
        return 1;
      }
      const step = Number(stepKey);
      if (absVal < step) {
        return EXPLICIT_STEP_LADDER.find((s) => s < step && s <= absVal) || 1;
      }
      return step;
    }

    /** @param {number} val @param {unknown} rawStep @param {string} dir */
    function roundToStep(val, rawStep, dir) {
      const step = resolveRoundingStep(Math.abs(val), rawStep);
      const rounded = step <= 1 ? roundBy(val, dir) : roundBy(val / step, dir) * step;
      return Object.is(rounded, -0) ? 0 : rounded;
    }

    /** @type {Array<[number, string, string, string]>} */
    const SMART_STEPS = [
      [1e12, 'кккк', ' T', ' трлн'],
      [1e9, 'ккк', ' B', ' млрд'],
      [1e6, 'кк', ' M', ' млн'],
      [1e3, 'к', ' k', ' тыс.']
    ];

    /** @param {number} val @param {Record<string, any>} s @param {string} lang */
    function formatBody(val, s, lang) {
      const mode = s.rounding;
      const dir = s.roundingDirection;
      let num = val;
      let suffix = '';
      let str = '';
      if (mode === 'smart') {
        const stepped = roundToStep(num, s.roundingStep, dir);
        const step =
          Math.abs(stepped) >= s.smartThreshold
            ? SMART_STEPS.find((st) => Math.abs(stepped) >= st[0])
            : undefined;
        if (step) {
          num = roundBy((stepped / step[0]) * 100, dir) / 100;
          if (Object.is(num, -0)) num = 0;
          suffix = s.smartStyle === 'slang' ? step[1] : lang === 'en' ? step[2] : step[3];
          str = num
            .toFixed(2)
            .replace(/\.00$/, '')
            .replace(/(\.\d)0$/, '$1');
        } else {
          num = stepped;
          str = num.toFixed(0);
        }
      } else if (mode === '0') {
        num = roundToStep(num, s.roundingStep, dir);
        str = num.toFixed(0);
      } else if (mode === '2') {
        num = roundBy(num * 100, 'round') / 100;
        if (Object.is(num, -0)) num = 0;
        str = num.toFixed(2);
      } else {
        num = roundBy(num * 10000, 'round') / 10000;
        if (Object.is(num, -0)) num = 0;
        str = num
          .toFixed(4)
          .replace(/(\.\d*?[1-9])0+$/, '$1')
          .replace(/\.0+$/, '');
      }
      const [int, dec = ''] = str.split('.');
      return { int, dec, suffix };
    }

    /** @param {Record<string, any>} s @param {string} lang */
    function resolveSeparators(s, lang) {
      let thousand = lang === 'en' ? ',' : ' ';
      if (typeof s.thousandSeparator === 'string') {
        if (ALLOWED_THOUSAND_SEPARATORS.has(s.thousandSeparator)) {
          thousand = s.thousandSeparator;
        } else if (s.thousandSeparator.startsWith('base-ui-')) {
          thousand = '';
        }
      }
      let decimal =
        s.decimalSeparator === '.' || s.decimalSeparator === ',' ? s.decimalSeparator : undefined;
      if (decimal === undefined) {
        if (thousand === '.') decimal = ',';
        else if (thousand === ',') decimal = '.';
        else decimal = lang === 'en' ? '.' : ',';
      }
      if (thousand !== '' && thousand === decimal) {
        decimal = thousand === '.' ? ',' : '.';
      }
      return { thousand, decimal };
    }

    /** @param {number} val @param {string} target @param {Record<string, any>} s */
    function formatCurrency(val, target, s) {
      if (typeof val !== 'number' || Number.isNaN(val)) return '';
      const lang = s.language === 'en' ? 'en' : 'ru';
      const { thousand, decimal } = resolveSeparators(s, lang);
      const body = formatBody(val, s, lang);
      let text = body.int;
      if (thousand) text = text.replace(/\B(?=(\d{3})+(?!\d))/g, thousand);
      if (body.dec) text += decimal + body.dec;
      text += body.suffix;
      const sym = Currencies.getSymbol(target);
      return Currencies.isPrefixSymbol(target) ? sym + text : `${text} ${sym}`;
    }

    // ---------- token tables and regex compilation ----------

    /** @param {Record<string, any>} settings @returns {Set<string> | null} */
    function enabledSetOf(settings) {
      const list = settings.enabledCurrencies;
      if (!Array.isArray(list)) return null;
      return new Set(list.map((c) => Currencies.normalizeCurrencyCode(String(c))).filter(Boolean));
    }

    /** @param {Record<string, any>} settings @param {boolean} ignoreEnabled */
    function buildTokenMap(settings, ignoreEnabled) {
      const enabled = ignoreEnabled ? null : enabledSetOf(settings);
      /** @type {Map<string, string>} */
      const map = new Map();
      const allowed = (/** @type {string} */ code) => enabled === null || enabled.has(code);
      const dollarTarget = settings.dollarCurrency;
      for (const [token, code] of Object.entries(Currencies.DEFAULT_SYMBOL_MAP)) {
        if (token === '$') {
          if (dollarTarget === 'none') continue;
          if (allowed(dollarTarget)) map.set('$', dollarTarget);
          continue;
        }
        if (allowed(String(code))) map.set(token.toLowerCase(), String(code));
      }
      for (const item of settings.customCurrencies.slice(0, MAX_CUSTOM_CURRENCIES)) {
        const code =
          item && typeof item.code === 'string' ? Currencies.normalizeCurrencyCode(item.code) : '';
        const symbol = item && typeof item.symbol === 'string' ? item.symbol.trim() : '';
        if (
          !code ||
          !symbol ||
          symbol.length > MAX_CUSTOM_SYMBOL_LENGTH ||
          hasControlChars(symbol) ||
          !allowed(code)
        ) {
          continue;
        }
        map.set(symbol.toLowerCase(), code);
        map.set(code.toLowerCase(), code);
      }
      return map;
    }

    /** @param {string} token */
    function tokenPattern(token) {
      const startsLetter = new RegExp(`^${LETTER}`).test(token);
      const endsLetter = new RegExp(`${LETTER}$`).test(token);
      return (
        (startsLetter ? `(?<!${LETTER})` : '') +
        escapeRegex(token) +
        (endsLetter ? `(?!${LETTER})` : '')
      );
    }

    const ISO_CODE_RE = /^[A-Za-z]{2,5}$/;
    const DOLLAR_CODE_SET = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD']);
    const YEN_YUAN_SET = new Set(['JPY', 'CNY']);
    const LEADING_DOLLAR_RE = /(?:^|[^a-zA-Z\u0400-\u04FF])(\$[ \u00A0\u202F\t]*)$/;

    /**
     * True when a symbol prefix and alphabetic ISO suffix describe the same price.
     * @param {string} prefix @param {string} suffix @param {Map<string, string>} map @param {string} rest
     */
    function isCompatibleDualToken(prefix, suffix, map, rest) {
      if (!ISO_CODE_RE.test(suffix) || ISO_CODE_RE.test(prefix) || /^\d/.test(rest)) return false;
      const prefixCode = map.get(prefix.toLowerCase());
      const suffixCode = map.get(suffix.toLowerCase());
      if (!prefixCode || !suffixCode) return false;
      if (prefixCode === suffixCode) return true;
      if (prefix === '$' && DOLLAR_CODE_SET.has(suffixCode)) return true;
      return prefix === '¥' && YEN_YUAN_SET.has(suffixCode);
    }

    /** @param {Map<string, string>} map */
    function buildMatcher(map) {
      const tokens = [...map.keys()].sort((a, b) => b.length - a.length);
      const token = tokens.length ? `(?:${tokens.map(tokenPattern).join('|')})` : '(?!)';
      const mult = `(${SP}*(?:${MULTIPLIER_PATTERN})(?!${LETTER}))?`;
      const source = `(${token}${SP}*)?(${NUMBER_PATTERN})${mult}(${SP}*${token})?`;
      return { map, source, regex: new RegExp(source, 'gi') };
    }

    /**
     * @typedef {{ start: number, end: number, numberText: string, multiplier: string,
     *   token: string | null, hasPrefixToken: boolean, hasSuffixToken: boolean }} Candidate
     */

    /** @param {string} text @param {{ source: string, regex: RegExp, map: Map<string, string> }} matcher @returns {Candidate[]} */
    function collectCandidates(text, matcher) {
      const regex = matcher.regex;
      regex.lastIndex = 0;
      /** @type {Candidate[]} */
      const out = [];
      try {
        for (let m = regex.exec(text); m !== null; m = regex.exec(text)) {
          if (m[0] === '') {
            regex.lastIndex++;
            continue;
          }
          let start = m.index;
          let end = m.index + m[0].length;
          let suffix = m[4] || '';
          let token = (m[1] || suffix).trim() || null;
          let hasPrefixToken = Boolean(m[1]);
          let hasSuffixToken = Boolean(suffix);
          if (m[1] && suffix) {
            if (isCompatibleDualToken(m[1].trim(), suffix.trim(), matcher.map, text.slice(end))) {
              token = suffix.trim();
            } else {
              // The trailing token belongs to the next number, not to this one.
              end -= suffix.length;
              regex.lastIndex = end;
              suffix = '';
              hasSuffixToken = false;
              token = m[1].trim();
            }
          } else if (!m[1] && suffix) {
            const suffixCode = matcher.map.get(suffix.trim().toLowerCase()) || '';
            const leading =
              ISO_CODE_RE.test(suffix.trim()) && DOLLAR_CODE_SET.has(suffixCode)
                ? LEADING_DOLLAR_RE.exec(text.slice(0, start))
                : null;
            if (leading) {
              start -= leading[1].length;
              hasPrefixToken = true;
            }
          }
          out.push({
            start,
            end,
            numberText: m[2],
            multiplier: (m[3] || '').trim(),
            token,
            hasPrefixToken,
            hasSuffixToken
          });
        }
        return out;
      } finally {
        regex.lastIndex = 0;
      }
    }

    /** @param {string} text @param {Candidate} cand @param {number} amount */
    function failsImplicitGuards(text, cand, amount) {
      if (STOP_WORDS.test(text.slice(0, cand.start))) return true;
      if (amount < 100) return true;
      return amount >= 1900 && amount <= 2100;
    }

    /** @template T @param {() => T} fn @returns {T | null} */
    function safeCall(fn) {
      try {
        return fn() || null;
      } catch (err) {
        console.warn('[CurrencyConverter] context callback failed:', err);
        return null;
      }
    }

    /**
     * @param {(code: string) => boolean} isEnabled
     * @param {string} dollarCurrency
     * @returns {Record<string, RegExp[]>}
     */
    function buildHeaderMatchers(isEnabled, dollarCurrency) {
      /** @type {Record<string, RegExp[]>} */
      const out = {};
      const edge = 'A-ZА-ЯЁŁČ';
      const toRegex = (/** @type {string} */ k) => {
        const start = new RegExp(`^[${edge}]`, 'i').test(k) ? `(?<![${edge}])` : '';
        const end = new RegExp(`[${edge}]$`, 'i').test(k) ? `(?![${edge}])` : '';
        return new RegExp(start + escapeRegex(k) + end);
      };
      const usdDollarKeywords = /** @type {string[]} */ (Currencies.HEADER_KEYWORDS.USD).filter(
        (k) => k.includes('$')
      );
      for (const [code, keywords] of Object.entries(Currencies.HEADER_KEYWORDS)) {
        if (!isEnabled(code)) continue;
        const filtered =
          code === 'USD' && dollarCurrency !== 'USD'
            ? /** @type {string[]} */ (keywords).filter((k) => !k.includes('$'))
            : /** @type {string[]} */ (keywords);
        out[code] = filtered.map(toRegex);
      }
      if (
        dollarCurrency !== 'USD' &&
        dollarCurrency !== 'none' &&
        isEnabled(dollarCurrency) &&
        usdDollarKeywords.length > 0
      ) {
        const extra = usdDollarKeywords.map(toRegex);
        out[dollarCurrency] = [...(out[dollarCurrency] || []), ...extra];
      }
      return out;
    }

    // ---------- evaluate (Quick Calculator and Live Sandbox) ----------

    /**
     * @typedef {{
     *   ok: true,
     *   amount: number,
     *   from: string,
     *   to: string,
     *   fromSymbol: string,
     *   toSymbol: string,
     *   converted: number,
     *   formatted: string,
     *   directionLabel: string,
     *   filteredByMinimum: boolean,
     *   preview: string
     * } | {
     *   ok: false,
     *   reason: string,
     *   from?: string,
     *   to?: string
     * }} EvaluationResult
     */

    /**
     * @param {Candidate} cand @param {string} source @param {string} text
     * @param {boolean} ignore @param {boolean} swapped @param {Record<string, any>} env
     * @returns {EvaluationResult}
     */
    function finishEvaluation(cand, source, text, ignore, swapped, env) {
      const amount = parseNumber(cand.numberText, source) * parseMultiplier(cand.multiplier);
      if (!Number.isFinite(amount)) return { ok: false, reason: 'invalid_input' };
      const from = swapped ? env.target : source;
      const to = swapped ? source : env.target;
      const convertedBase = convert(amount, from, to, env.rates, env.settings.manualRates);
      if (!Number.isFinite(convertedBase)) return { ok: false, reason: 'no_rate', from, to };
      const converted = applyConversionFee(
        convertedBase,
        from,
        to,
        env.settings.conversionFeePercent
      );
      const formatted = formatCurrency(converted, to, env.settings);
      const filteredByMinimum = !ignore && converted < env.settings.minimumAmount;
      let preview = `${text} (${formatted})`;
      if (filteredByMinimum) preview = text;
      else if (env.settings.displayMode === 'replace') preview = formatted;
      return {
        ok: true,
        amount,
        from,
        to,
        fromSymbol: Currencies.getSymbol(from),
        toSymbol: Currencies.getSymbol(to),
        converted,
        formatted,
        directionLabel: `${from} \u2192 ${to}`,
        filteredByMinimum,
        preview
      };
    }

    /**
     * @param {string} input
     * @param {{ ignoreEnabledFilter?: boolean, swapped?: boolean, defaultSource?: string }} opts
     * @param {Record<string, any>} env
     * @returns {EvaluationResult}
     */
    function evaluateInput(input, opts, env) {
      const text = typeof input === 'string' ? input.trim() : '';
      if (!text) return { ok: false, reason: 'empty' };
      const cand = collectCandidates(text, env.matcher)[0];
      if (!cand) return { ok: false, reason: 'invalid_input' };
      const found = cand.token ? env.lookup(cand.token, env.matcher.map) : null;
      const ignore = Boolean(opts.ignoreEnabledFilter);
      if (found && env.hardwareBlocks(found.code, text.slice(cand.end))) {
        return { ok: false, reason: 'invalid_input' };
      }
      if (!found && !ignore) return { ok: false, reason: 'no_currency' };
      const explicitDefault =
        typeof opts.defaultSource === 'string'
          ? Currencies.normalizeCurrencyCode(opts.defaultSource)
          : null;
      const fallbackSource = explicitDefault || (env.target === 'USD' ? 'EUR' : 'USD');
      const source = found ? found.code : fallbackSource;
      if (!ignore && !opts.swapped && source === env.target) {
        return { ok: false, reason: 'same_currency', from: source, to: env.target };
      }
      if (found && !ignore && !env.isEnabled(found.code)) {
        return { ok: false, reason: 'disabled_currency', from: found.code };
      }
      return finishEvaluation(cand, source, text, ignore, Boolean(opts.swapped), env);
    }

    // ---------- engine ----------

    /**
     * @typedef {{ code: string, symbol: string }} Token
     * @typedef {{
     *   siblingBefore?: () => Token | null,
     *   tableCurrency?: () => string | null,
     *   textAfterNode?: string
     * }} ScanContext
     */

    /** @param {{ settings?: Record<string, any>, rates?: Record<string, number> }} [config] */
    function compile(config = {}) {
      const settings = normalizeSettings(config.settings);
      const rates = normalizeRates(config.rates);
      const target = settings.targetCurrency;
      const enabled = enabledSetOf(settings);
      const isEnabled = (/** @type {string} */ code) => enabled === null || enabled.has(code);
      const scanMap = buildTokenMap(settings, false);
      const scanMatcher = buildMatcher(scanMap);
      /** @type {ReturnType<typeof buildMatcher> | null} */
      let fullMatcher = null;
      const getFullMatcher = () => {
        if (!fullMatcher) fullMatcher = buildMatcher(buildTokenMap(settings, true));
        return fullMatcher;
      };
      /** @type {{ map: Map<string, string>, trailingRe: RegExp | null, leadingRe: RegExp | null } | null} */
      let conflictMatcher = null;
      const getConflictMatcher = () => {
        if (!conflictMatcher) {
          const map = getFullMatcher().map;
          const tokens = [...map.keys()].sort((a, b) => b.length - a.length);
          const tokRe = tokens.length ? tokens.map(tokenPattern).join('|') : '';
          conflictMatcher = {
            map,
            trailingRe: tokRe ? new RegExp(`^${SP}*(${tokRe})`, 'i') : null,
            leadingRe: tokRe ? new RegExp(`(${tokRe})${SP}*$`, 'i') : null
          };
        }
        return conflictMatcher;
      };
      const headerMatchers = buildHeaderMatchers(isEnabled, String(settings.dollarCurrency));

      /** @param {string} raw @param {Map<string, string>} map */
      const lookup = (raw, map) => {
        const t = raw.trim();
        if (!t) return null;
        const direct = map.get(t.toLowerCase());
        if (direct) return { code: direct, symbol: t };
        const stripped = t.replace(/^[\s([{"'«]+|[\s)\]}"'»:.,\d\u00A0\u202F]+$/g, '');
        const code = stripped ? map.get(stripped.toLowerCase()) : undefined;
        return code ? { code, symbol: stripped } : null;
      };

      /** @param {string} code @param {string | undefined} textAfter */
      const hardwareBlocks = (code, textAfter) =>
        code === 'AMD' && HARDWARE_AFTER_AMD.test(textAfter || '');

      /** @param {string} token @param {{ textAfter?: string }} [ctx] */
      function resolveToken(token, ctx) {
        if (typeof token !== 'string') return null;
        const found = lookup(token, scanMap);
        if (!found || hardwareBlocks(found.code, ctx?.textAfter)) return null;
        return found;
      }

      /** @param {string} headerText */
      function resolveHeader(headerText) {
        if (typeof headerText !== 'string' || !headerText) return null;
        const upper = headerText.toUpperCase();
        const order = ['RUB', ...Object.keys(headerMatchers).filter((c) => c !== 'RUB')];
        for (const code of order) {
          const patterns = headerMatchers[code];
          if (patterns?.some((re) => re.test(upper))) return code;
        }
        return null;
      }

      /**
       * True when the candidate carries an unowned explicit currency token in the unfiltered map
       * that disagrees with the currency being propagated (disabled or different enabled currency).
       * @param {Candidate[]} list
       * @param {number} idx
       * @param {string} expectedCode
       * @param {string} text
       * @param {string} textAfterNode
       * @returns {boolean}
       */
      function hasConflictingToken(list, idx, expectedCode, text, textAfterNode) {
        const { map: fullMap, trailingRe, leadingRe } = getConflictMatcher();
        if (!trailingRe || !leadingRe) return false;
        const cand = list[idx];
        const beforeStart = idx > 0 ? list[idx - 1].end : 0;
        const before = text.slice(beforeStart, cand.start);
        const after =
          idx + 1 < list.length
            ? text.slice(cand.end, list[idx + 1].start)
            : text.slice(cand.end) + textAfterNode;
        const trailingMatch = after.trim() ? trailingRe.exec(after) : null;
        const trailingFound = trailingMatch ? lookup(trailingMatch[1], fullMap) : null;
        if (trailingFound && trailingFound.code !== expectedCode) return true;
        const leadingMatch = before.trim() ? leadingRe.exec(before) : null;
        const leadingFound = leadingMatch ? lookup(leadingMatch[1], fullMap) : null;
        return Boolean(leadingFound && leadingFound.code !== expectedCode);
      }

      /**
       * Propagates currency tokens across simple numeric ranges such as `$10-20` or `50 - 100 EUR`.
       * @param {Candidate[]} candidates
       * @param {string} text
       * @param {string} textAfterNode
       * @returns {Candidate[]}
       */
      function propagateRangeTokens(candidates, text, textAfterNode) {
        if (candidates.length < 2) return candidates;
        const out = candidates.slice();
        for (let i = 1; i < out.length; i++) {
          const prev = out[i - 1];
          const curr = out[i];
          if (!RANGE_SEP_RE.test(text.slice(prev.end, curr.start))) continue;

          if (prev.token && prev.hasPrefixToken && !curr.token) {
            const afterCurr =
              curr.end + 64 < text.length
                ? text.slice(curr.end, curr.end + 64)
                : text.slice(curr.end) + textAfterNode.slice(0, 64);
            if (RANGE_BARRIER_AFTER_RE.test(afterCurr)) continue;
            const found = lookup(prev.token, scanMap);
            if (!found || hardwareBlocks(found.code, text.slice(prev.end, prev.end + 64))) continue;
            if (hasConflictingToken(out, i, found.code, text, textAfterNode)) continue;
            const prevAmt =
              parseNumber(prev.numberText, found.code) * parseMultiplier(prev.multiplier);
            const currAmt =
              parseNumber(curr.numberText, found.code) * parseMultiplier(curr.multiplier);
            if (
              Number.isFinite(prevAmt) &&
              Number.isFinite(currAmt) &&
              prevAmt > 0 &&
              currAmt > 0 &&
              prevAmt <= currAmt
            ) {
              out[i] = { ...curr, token: prev.token };
            }
          } else if (!prev.token && curr.token && curr.hasSuffixToken) {
            const beforePrev = text.slice(Math.max(0, prev.start - 64), prev.start);
            if (STOP_WORDS.test(beforePrev) || RANGE_BARRIER_BEFORE_RE.test(beforePrev)) continue;
            const found = lookup(curr.token, scanMap);
            const afterCurr =
              curr.end + 64 < text.length
                ? text.slice(curr.end, curr.end + 64)
                : text.slice(curr.end) + textAfterNode.slice(0, 64);
            if (!found || hardwareBlocks(found.code, afterCurr)) continue;
            if (hasConflictingToken(out, i - 1, found.code, text, textAfterNode)) continue;
            const prevAmt =
              parseNumber(prev.numberText, found.code) * parseMultiplier(prev.multiplier);
            const currAmt =
              parseNumber(curr.numberText, found.code) * parseMultiplier(curr.multiplier);
            if (
              Number.isFinite(prevAmt) &&
              Number.isFinite(currAmt) &&
              prevAmt > 0 &&
              currAmt > 0 &&
              prevAmt <= currAmt
            ) {
              out[i - 1] = { ...prev, token: curr.token };
            }
          }
        }
        return out;
      }

      /**
       * @param {Candidate} cand @param {string} from
       * @param {'inline' | 'sibling' | 'table'} source @param {string} text @param {string} symbol
       */
      function buildMatch(cand, from, source, text, symbol) {
        if (from === target) return null;
        const amount = parseNumber(cand.numberText, from) * parseMultiplier(cand.multiplier);
        if (!Number.isFinite(amount) || amount <= 0) return null;
        if (source === 'table' && failsImplicitGuards(text, cand, amount)) return null;
        const convertedBase = convert(amount, from, target, rates, settings.manualRates);
        if (!Number.isFinite(convertedBase)) return null;
        const converted = applyConversionFee(
          convertedBase,
          from,
          target,
          settings.conversionFeePercent
        );
        if (converted < settings.minimumAmount) return null;
        const match = {
          text: text.slice(cand.start, cand.end),
          amount,
          from,
          symbol: symbol || Currencies.getSymbol(from),
          to: target,
          converted,
          formatted: formatCurrency(converted, target, settings),
          source
        };
        // Offsets are non-enumerable so matches compare by content only.
        Object.defineProperty(match, 'start', { value: cand.start });
        Object.defineProperty(match, 'end', { value: cand.end });
        return match;
      }

      /** @param {Candidate} cand @param {string} text @param {string} after */
      function inlineMatch(cand, text, after) {
        const found = lookup(/** @type {string} */ (cand.token), scanMap);
        if (!found || hardwareBlocks(found.code, after)) return null;
        return buildMatch(cand, found.code, 'inline', text, found.symbol);
      }

      /** @param {Candidate} cand @param {string} text @param {ScanContext} ctx */
      function contextMatch(cand, text, ctx) {
        const before = text.slice(0, cand.start);
        if (before.trim() !== '' && !STOP_WORDS.test(before)) return null;
        if (text.slice(cand.end).trim() !== '') return null;
        const sib = ctx.siblingBefore ? safeCall(ctx.siblingBefore) : null;
        if (sib && isEnabled(sib.code))
          return buildMatch(cand, sib.code, 'sibling', text, sib.symbol);
        const tableCode = ctx.tableCurrency ? safeCall(ctx.tableCurrency) : null;
        if (tableCode && isEnabled(tableCode))
          return buildMatch(cand, tableCode, 'table', text, '');
        return null;
      }

      /** @param {string} text @param {ScanContext} [ctx] */
      function scanText(text, ctx = {}) {
        if (typeof text !== 'string' || !text || scanMap.size === 0) return [];
        const matches = [];
        const candidates = propagateRangeTokens(
          collectCandidates(text, scanMatcher),
          text,
          ctx.textAfterNode || ''
        );
        for (const cand of candidates) {
          const after = text.slice(cand.end) + (ctx.textAfterNode || '');
          const match = cand.token ? inlineMatch(cand, text, after) : contextMatch(cand, text, ctx);
          if (match) matches.push(match);
        }
        return matches;
      }

      /** @param {string} original @param {string} from @param {string} to */
      function formatRateTooltip(original, from, to) {
        const rawRate = convert(1, from, to, rates, settings.manualRates);
        if (!Number.isFinite(rawRate)) return original;
        const fee = from !== to ? settings.conversionFeePercent : 0;
        const rate = applyConversionFee(rawRate, from, to, fee);
        const dSep = settings.decimalSeparator || (settings.language === 'en' ? '.' : ',');
        const localized = (rate >= 1 ? rate.toFixed(2) : rate.toFixed(4)).replace('.', dSep);
        const sym = Currencies.getSymbol(to);
        const shown = Currencies.isPrefixSymbol(to) ? sym + localized : `${localized} ${sym}`;
        const feeNote = fee > 0 ? ` · +${String(fee).replace('.', dSep)}%` : '';
        return `${original} (${shown}${feeNote})`;
      }

      /** @param {string} input @param {{ ignoreEnabledFilter?: boolean, swapped?: boolean, defaultSource?: string }} [opts] */
      function evaluate(input, opts = {}) {
        return evaluateInput(input, opts, {
          settings,
          rates,
          target,
          isEnabled,
          lookup,
          hardwareBlocks,
          matcher: getFullMatcher()
        });
      }

      /** @param {{ settings?: Record<string, any>, rates?: Record<string, number> }} [patch] */
      function withPatch(patch = {}) {
        return compile({
          settings: { ...config.settings, ...patch.settings },
          rates: patch.rates || config.rates
        });
      }

      return Object.freeze({
        settings,
        rates,
        hasActiveCurrencies: scanMap.size > 0,
        scanText,
        resolveToken,
        resolveHeader,
        evaluate,
        withPatch,
        formatRateTooltip,
        getUnitRate: (/** @type {string} */ from, /** @type {string} */ to) =>
          convert(1, from, to, rates, settings.manualRates),
        formatAmount: (/** @type {number} */ value, /** @type {string} */ to = target) =>
          formatCurrency(value, to, settings)
      });
    }

    return Object.freeze({
      MULTIPLIERS,
      compile,
      convert,
      parseNumber,
      parseMultiplier
    });
  }
);
