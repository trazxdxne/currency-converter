const { describe, it } = require('node:test');
const assert = require('node:assert');
const CurrencyEngine = require('../src/shared/converter.js');

describe('CurrencyEngine - Number Parsing', () => {
  it('parses standard integer and decimal numbers', () => {
    assert.strictEqual(CurrencyEngine.parseNumber('100'), 100);
    assert.strictEqual(CurrencyEngine.parseNumber('99.99'), 99.99);
    assert.strictEqual(CurrencyEngine.parseNumber('0.50'), 0.5);
    assert.strictEqual(CurrencyEngine.parseNumber('.50'), 0.5);
  });

  it('parses US format numbers with commas', () => {
    assert.strictEqual(CurrencyEngine.parseNumber('1,234.56'), 1234.56);
    assert.strictEqual(CurrencyEngine.parseNumber('1,000,000.00'), 1000000);
    assert.strictEqual(CurrencyEngine.parseNumber('50,000'), 50000);
  });

  it('parses European format numbers with dots and decimal comma', () => {
    assert.strictEqual(CurrencyEngine.parseNumber('1.234,56'), 1234.56);
    assert.strictEqual(CurrencyEngine.parseNumber('1.000.000,00'), 1000000);
    assert.strictEqual(CurrencyEngine.parseNumber('12,50'), 12.5);
    assert.strictEqual(CurrencyEngine.parseNumber('1.000.000'), 1000000);
  });

  it('parses spaces and non-breaking space separators', () => {
    assert.strictEqual(CurrencyEngine.parseNumber('1 000 000'), 1000000);
    assert.strictEqual(CurrencyEngine.parseNumber('1\u00A0234,56'), 1234.56);
    assert.strictEqual(CurrencyEngine.parseNumber('1\u202F500.00'), 1500);
  });

  it('parses dash notations e.g. Czech/German prices', () => {
    assert.strictEqual(CurrencyEngine.parseNumber('1200,-'), 1200);
    assert.strictEqual(CurrencyEngine.parseNumber('500.--'), 500);
    assert.strictEqual(CurrencyEngine.parseNumber('99,- Kč'), 99);
  });

  it('returns NaN for invalid inputs', () => {
    assert.strictEqual(isNaN(CurrencyEngine.parseNumber('abc')), true);
    assert.strictEqual(isNaN(CurrencyEngine.parseNumber('')), true);
    assert.strictEqual(isNaN(CurrencyEngine.parseNumber(null)), true);
  });
});

describe('CurrencyEngine - Multipliers', () => {
  it('identifies thousands multipliers', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('k'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('K'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тыс'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тыс.'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тысяч'), 1000);
  });

  it('identifies millions multipliers', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('m'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('M'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('млн'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллион'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('mln'), 1000000);
  });

  it('identifies billions multipliers', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('b'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('млрд'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('bn'), 1e9);
  });
});

describe('CurrencyEngine - Currency Detection', () => {
  const map = CurrencyEngine.DEFAULT_SYMBOL_MAP;

  it('detects common currency prefixes and suffixes', () => {
    assert.strictEqual(CurrencyEngine.detectCurrency('$', '', map, true), 'USD');
    assert.strictEqual(CurrencyEngine.detectCurrency('US$', '', map, true), 'USD');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'USD', map, true), 'USD');
    assert.strictEqual(CurrencyEngine.detectCurrency('€', '', map, true), 'EUR');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'EUR', map, true), 'EUR');
    assert.strictEqual(CurrencyEngine.detectCurrency('£', '', map, true), 'GBP');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'Kč', map, true), 'CZK');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'zł', map, true), 'PLN');
    assert.strictEqual(CurrencyEngine.detectCurrency('', '₸', map, true), 'KZT');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'грн', map, true), 'UAH');
    assert.strictEqual(CurrencyEngine.detectCurrency('', '₺', map, true), 'TRY');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'TL', map, true), 'TRY');
  });

  it('respects assumeDollarIsUSD setting', () => {
    assert.strictEqual(CurrencyEngine.detectCurrency('$', '', map, false), null);
    assert.strictEqual(CurrencyEngine.detectCurrency('US$', '', map, false), 'USD');
  });

  it('supports custom currencies added dynamically', () => {
    const customMap = CurrencyEngine.buildSymbolMap([
      { code: 'KRW', symbol: '₩' },
      { code: 'RSD', symbol: 'din' }
    ]);
    assert.strictEqual(CurrencyEngine.detectCurrency('₩', '', customMap, true), 'KRW');
    assert.strictEqual(CurrencyEngine.detectCurrency('', 'din', customMap, true), 'RSD');
  });
});

describe('CurrencyEngine - Conversion & Formatting', () => {
  const mockRates = {
    USD: 1,
    EUR: 0.92,
    RUB: 90,
    CZK: 23.5,
    GBP: 0.78
  };

  it('correctly calculates converted values', () => {
    // 100 USD -> 9000 RUB
    assert.strictEqual(CurrencyEngine.convert(100, 'USD', 'RUB', mockRates), 9000);

    // 92 EUR -> (92 / 0.92) * 90 = 9000 RUB
    assert.strictEqual(CurrencyEngine.convert(92, 'EUR', 'RUB', mockRates), 9000);

    // 235 CZK -> (235 / 23.5) * 90 = 900 RUB
    assert.strictEqual(CurrencyEngine.convert(235, 'CZK', 'RUB', mockRates), 900);
  });

  it('formats RUB with default smart rounding and space separator', () => {
    assert.strictEqual(CurrencyEngine.formatRUB(9450, { rounding: '0', separator: ' ' }), '9 450 ₽');
    assert.strictEqual(CurrencyEngine.formatRUB(1234567, { rounding: '0', separator: ' ' }), '1 234 567 ₽');
    assert.strictEqual(CurrencyEngine.formatRUB(99.4, { rounding: '2', separator: ' ' }), '99,40 ₽');
  });

  it('formats RUB with smart rounding multipliers', () => {
    assert.strictEqual(CurrencyEngine.formatRUB(1500000, { rounding: 'smart', separator: ' ' }), '1,50 млн ₽');
    assert.strictEqual(CurrencyEngine.formatRUB(2500000000, { rounding: 'smart', separator: ' ' }), '2,50 млрд ₽');
    assert.strictEqual(CurrencyEngine.formatRUB(25000, { rounding: 'smart', separator: ' ' }), '25,0 тыс. ₽');
  });

  it('formats RUB with custom decimal separators', () => {
    assert.strictEqual(CurrencyEngine.formatRUB(1234.56, { rounding: '2', separator: '.' }), '1.234,56 ₽');
    assert.strictEqual(CurrencyEngine.formatRUB(1234.56, { rounding: '2', separator: ',' }), '1,234.56 ₽');
  });
});

describe('CurrencyEngine - Skip / False Positives Filter', () => {
  it('skips stop words like Season, Episode, Chapter, Year', () => {
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Season ', '', 5, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Сезон ', '', 2, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Ep. ', '', 12, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Year ', '', 2024, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('v', '', 2, false), true);
  });

  it('skips plain years without currency symbols', () => {
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('', '', 1999, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('', '', 2025, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('', '', 2025, true), false); // explicit $2025 allowed
  });
});
