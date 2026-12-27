// @ts-check
/**
 * CurrencyExt.converterFormat - Multipliers, number parsing, conversion math,
 * rounding steps, and localized currency formatting.
 */
((root, factory) => {
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  const currencies =
    typeof module === 'object' && module.exports ? require('./currencies.js') : ns.currencies;
  const settingsSchema =
    typeof module === 'object' && module.exports
      ? require('./settings_schema.js')
      : ns.settingsSchema;
  const api = factory(currencies, settingsSchema);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  ns.converterFormat = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  (/** @type {any} */ Currencies, /** @type {any} */ SettingsSchema) => {
    const DASHES = '-\\u2013\\u2014';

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
      if (!SettingsSchema.ALLOWED_ROUNDING_STEPS.has(stepKey) || stepKey === 'auto') {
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
      const thousand = SettingsSchema.resolveThousandSeparator(
        s.thousandSeparator,
        lang === 'en' ? ',' : ' '
      );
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

    return Object.freeze({
      DASHES,
      MULTIPLIERS,
      MULTIPLIER_PATTERN,
      escapeRegex,
      convert,
      parseNumber,
      parseMultiplier,
      applyConversionFee,
      formatCurrency
    });
  }
);
