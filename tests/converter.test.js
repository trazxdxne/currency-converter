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

  it('parses European format with 3-digit dot as thousands for European currencies', () => {
    assert.strictEqual(CurrencyEngine.parseNumber('1.500', 'EUR'), 1500);
    assert.strictEqual(CurrencyEngine.parseNumber('2.500', 'CZK'), 2500);
    assert.strictEqual(CurrencyEngine.parseNumber('1.500', 'USD'), 1.5);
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
  it('identifies thousands multipliers including morphology and slang', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('k'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('K'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('к'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тыс'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тыс.'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тысяч'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('тысячи'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('thousand'), 1000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('thousands'), 1000);
  });

  it('identifies millions multipliers including morphology and slang', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('m'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('M'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('млн'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('млн.'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллион'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллиона'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллионов'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('mln'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('million'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('millions'), 1000000);
    assert.strictEqual(CurrencyEngine.parseMultiplier('кк'), 1000000);
  });

  it('identifies billions multipliers including morphology and slang', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('b'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('B'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('млрд'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллиард'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллиарда'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('миллиардов'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('bn'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('billion'), 1e9);
    assert.strictEqual(CurrencyEngine.parseMultiplier('ккк'), 1e9);
  });

  it('identifies trillions multipliers including morphology and slang', () => {
    assert.strictEqual(CurrencyEngine.parseMultiplier('t'), 1e12);
    assert.strictEqual(CurrencyEngine.parseMultiplier('трлн'), 1e12);
    assert.strictEqual(CurrencyEngine.parseMultiplier('триллион'), 1e12);
    assert.strictEqual(CurrencyEngine.parseMultiplier('триллиона'), 1e12);
    assert.strictEqual(CurrencyEngine.parseMultiplier('триллионов'), 1e12);
    assert.strictEqual(CurrencyEngine.parseMultiplier('trillion'), 1e12);
    assert.strictEqual(CurrencyEngine.parseMultiplier('кккк'), 1e12);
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
    GBP: 0.78,
    KZT: 475
  };

  it('correctly calculates converted values', () => {
    assert.strictEqual(CurrencyEngine.convert(100, 'USD', 'RUB', mockRates), 9000);
    assert.strictEqual(CurrencyEngine.convert(92, 'EUR', 'RUB', mockRates), 9000);
    assert.strictEqual(CurrencyEngine.convert(235, 'CZK', 'RUB', mockRates), 900);
  });

  it('formats RUB with default smart rounding and space separator', () => {
    assert.strictEqual(CurrencyEngine.formatCurrency(9450, 'RUB', { rounding: '0', thousandSeparator: ' ' }), '9 450 ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(1234567, 'RUB', { rounding: '0', thousandSeparator: ' ' }), '1 234 567 ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(99.4, 'RUB', { rounding: '2', thousandSeparator: ' ', decimalSeparator: ',' }), '99,40 ₽');
  });

  it('formats RUB with smart rounding multipliers and strips redundant trailing zeroes', () => {
    // 1500000 -> 1,5 млн (not 1,50 млн)
    assert.strictEqual(CurrencyEngine.formatCurrency(1500000, 'RUB', { rounding: 'smart', smartThreshold: 100000, decimalSeparator: ',' }), '1,5 млн ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(2500000000, 'RUB', { rounding: 'smart', smartThreshold: 100000, decimalSeparator: ',' }), '2,5 млрд ₽');
    // Below 100k threshold -> keeps full number with thousand separator
    assert.strictEqual(CurrencyEngine.formatCurrency(25000, 'RUB', { rounding: 'smart', smartThreshold: 100000, thousandSeparator: ' ' }), '25 000 ₽');
    // Above 100k threshold -> abbreviates to тыс.
    assert.strictEqual(CurrencyEngine.formatCurrency(150000, 'RUB', { rounding: 'smart', smartThreshold: 100000 }), '150 тыс. ₽');
  });

  it('formats smart mode with slang style (k, kk, kkk, kkkk)', () => {
    assert.strictEqual(CurrencyEngine.formatCurrency(250000, 'RUB', { rounding: 'smart', smartStyle: 'slang', smartThreshold: 100000, decimalSeparator: ',' }), '250к ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(1500000, 'RUB', { rounding: 'smart', smartStyle: 'slang', smartThreshold: 100000, decimalSeparator: ',' }), '1,5кк ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(2000000000, 'RUB', { rounding: 'smart', smartStyle: 'slang', smartThreshold: 100000, decimalSeparator: ',' }), '2ккк ₽');
  });

  it('formats with independent thousand and decimal separators without flipping', () => {
    assert.strictEqual(CurrencyEngine.formatCurrency(1234.56, 'RUB', { rounding: '2', thousandSeparator: '.', decimalSeparator: ',' }), '1.234,56 ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(1234.56, 'RUB', { rounding: '2', thousandSeparator: ',', decimalSeparator: '.' }), '1,234.56 ₽');
    assert.strictEqual(CurrencyEngine.formatCurrency(1234.56, 'RUB', { rounding: '2', thousandSeparator: ' ', decimalSeparator: '.' }), '1 234.56 ₽');
  });

  it('formats various target currencies with appropriate symbol positions', () => {
    assert.strictEqual(CurrencyEngine.formatCurrency(1500, 'USD', { rounding: '0', thousandSeparator: ',' }), '$1,500');
    assert.strictEqual(CurrencyEngine.formatCurrency(1500, 'EUR', { rounding: '0', thousandSeparator: ' ' }), '1 500 €');
    assert.strictEqual(CurrencyEngine.formatCurrency(1500, 'KZT', { rounding: '0', thousandSeparator: ' ' }), '1 500 ₸');
  });

  it('generates clean tooltip format without "Оригинал:" or "="', () => {
    const tipUSD = CurrencyEngine.formatTooltip('$100', 'USD', 'RUB', mockRates, { decimalSeparator: ',' });
    assert.strictEqual(tipUSD, '$100 (90,00 ₽)');

    const tipEUR = CurrencyEngine.formatTooltip('100 €', 'EUR', 'USD', mockRates, { decimalSeparator: '.' });
    assert.strictEqual(tipEUR, '100 € ($1.09)');
  });
});

describe('CurrencyEngine - Regex & Match Boundaries', () => {
  const matchRegexes = CurrencyEngine.buildMatchRegexes();

  it('matches full morphology multiplier words like миллиона without leaving word fragments', () => {
    const text = 'Призовой фонд $1.5 миллиона рублей';
    const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
    const match = regex.exec(text);
    assert.notStrictEqual(match, null);
    assert.strictEqual(match[1].trim(), '$');
    assert.strictEqual(match[2], '1.5');
    assert.strictEqual(match[3].trim(), 'миллиона');
  });

  it('does not swallow sentence-ending dots into numbers', () => {
    const text = 'The price was $5. 10 people bought it.';
    const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
    const match1 = regex.exec(text);
    assert.notStrictEqual(match1, null);
    assert.strictEqual(match1[1].trim(), '$');
    assert.strictEqual(match1[2], '5');
  });

  it('does not swallow English prepositions like "for" into currency match (best smart phone for 400 usd)', () => {
    const text = 'best smart phone for 400 usd, why I should buy';
    const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
    const match = regex.exec(text);
    assert.notStrictEqual(match, null);
    assert.strictEqual(match[0], '400 usd');
    assert.strictEqual(match[1], undefined);
    assert.strictEqual(match[2], '400');
    assert.strictEqual(match[4].trim(), 'usd');
  });

  it('correctly isolates $100 without touching surrounding words or 400+ FPS in YouTube video title', () => {
    const text = 'I Built The Best $100 Gaming PC That Gets 400+ FPS';
    const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
    const matches = [];
    let m;
    while ((m = regex.exec(text)) !== null) {
      matches.push(m);
    }
    // $100 should be the first match
    assert.strictEqual(matches[0][0], '$100');
    assert.strictEqual(matches[0][1], '$');
    assert.strictEqual(matches[0][2], '100');

    const cur = CurrencyEngine.detectCurrency(matches[0][1], matches[0][4]);
    assert.strictEqual(cur, 'USD');

    const textBefore = text.slice(0, matches[0].index);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch(textBefore, '', 100, true, 1), false);
  });
});

describe('CurrencyEngine - Skip / False Positives Filter', () => {
  it('skips stop words like Season, Episode, Chapter, Year when no explicit symbol is present', () => {
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Season ', '', 5, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Сезон ', '', 2, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Ep. ', '', 12, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Year ', '', 2024, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('v', '', 2, false), true);
  });

  it('does NOT skip numbers when explicit currency symbol is present even if preceded by words', () => {
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Best ', '', 100, true), false);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('Top ', '', 50, true), false);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('No. 1 ', '', 100, true), false);
  });

  it('skips plain years without currency symbols', () => {
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('', '', 1999, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('', '', 2025, false), true);
    assert.strictEqual(CurrencyEngine.shouldSkipMatch('', '', 2025, true), false);
  });
});

describe('DOM Sibling Currency Resolution Scenarios', () => {
  const matchRegexes = CurrencyEngine.buildMatchRegexes();
  const symbolMap = CurrencyEngine.buildSymbolMap();

  function mockNode(type, text, tagName = 'DIV') {
    return {
      nodeType: type,
      tagName: tagName,
      nodeValue: type === 3 ? text : null,
      textContent: text,
      previousSibling: null,
      nextSibling: null,
      parentElement: null,
      getAttribute: () => null,
      dataset: {}
    };
  }

  function linkSiblings(parent, children) {
    parent.children = children;
    for (let i = 0; i < children.length; i++) {
      children[i].parentElement = parent;
      children[i].previousSibling = i > 0 ? children[i - 1] : null;
      children[i].nextSibling = i < children.length - 1 ? children[i + 1] : null;
    }
  }

  it('detects currency in tariff slider: <label class="price"> " $ " <span>17.4</span> </label>', () => {
    const label = mockNode(1, '$ 17.4', 'LABEL');
    const dollarText = mockNode(3, ' $ ');
    const span = mockNode(1, '17.4', 'SPAN');
    const numText = mockNode(3, '17.4');

    linkSiblings(label, [dollarText, span]);
    linkSiblings(span, [numText]);

    // Test looking behind from numText
    let curr = numText;
    let sibling = curr.previousSibling;
    if (!sibling && curr.parentElement) {
      sibling = curr.parentElement.previousSibling;
    }

    assert.notStrictEqual(sibling, null);
    assert.strictEqual(sibling.textContent.trim(), '$');

    const code = CurrencyEngine.detectCurrency(sibling.textContent.trim(), '', symbolMap, true);
    assert.strictEqual(code, 'USD');
  });

  it('detects currency in Digiseller: <div id="goods_price"><span id="price_value">20.17</span>"&nbsp;"<span id="price_currency">USD</span></div>', () => {
    const container = mockNode(1, '20.17\u00A0USD', 'DIV');
    const valSpan = mockNode(1, '20.17', 'SPAN');
    const numText = mockNode(3, '20.17');
    const nbspText = mockNode(3, '\u00A0');
    const curSpan = mockNode(1, 'USD', 'SPAN');
    const curText = mockNode(3, 'USD');

    linkSiblings(container, [valSpan, nbspText, curSpan]);
    linkSiblings(valSpan, [numText]);
    linkSiblings(curSpan, [curText]);

    // Test looking ahead from numText skipping whitespace/nbsp
    let curr = numText;
    let sibling = curr.nextSibling;
    if (!sibling && curr.parentElement) {
      sibling = curr.parentElement.nextSibling;
    }

    while (sibling && sibling.nodeType === 3 && sibling.nodeValue.replace(/[\s\u00A0]/g, '').length === 0) {
      sibling = sibling.nextSibling;
    }

    assert.notStrictEqual(sibling, null);
    assert.strictEqual(sibling.textContent.trim(), 'USD');

    const code = CurrencyEngine.detectCurrency('', sibling.textContent.trim(), symbolMap, true);
    assert.strictEqual(code, 'USD');
  });

  it('detects currency in tariff slider when moved to 5.8 with previously hidden currency sibling', () => {
    const label = mockNode(1, '', 'LABEL');
    // Sibling was hidden and saved original text in dataset
    const hiddenSibling = mockNode(1, '', 'SPAN');
    hiddenSibling.getAttribute = (attr) => attr === 'data-cur-sibling-hidden' ? 'true' : null;
    hiddenSibling.dataset = { curPrevText: ' $ ' };

    const valSpan = mockNode(1, '5.8', 'SPAN');
    const newNumText = mockNode(3, '5.8');

    linkSiblings(label, [hiddenSibling, valSpan]);
    linkSiblings(valSpan, [newNumText]);

    // Test looking behind from newNumText
    let curr = newNumText;
    let sibling = curr.previousSibling;
    if (!sibling && curr.parentElement) {
      sibling = curr.parentElement.previousSibling;
    }

    assert.notStrictEqual(sibling, null);
    const txt = sibling.dataset && sibling.dataset.curPrevText ? sibling.dataset.curPrevText.trim() : sibling.textContent.trim();
    assert.strictEqual(txt, '$');

    const code = CurrencyEngine.detectCurrency(txt, '', symbolMap, true);
    assert.strictEqual(code, 'USD');

    const amount = CurrencyEngine.parseNumber('5.8', code);
    assert.strictEqual(amount, 5.8);

    const converted = CurrencyEngine.convert(amount, code, 'RUB', { 'USD': 1, 'RUB': 84 });
    assert.strictEqual(Math.round(converted), 487);
  });
});

describe('CurrencyEngine - Word Boundary & False Positives Prevention', () => {
  const matchRegexes = CurrencyEngine.buildMatchRegexes();
  const symbolMap = CurrencyEngine.DEFAULT_SYMBOL_MAP;

  it('does NOT match "12 Broken" as "12 Br" (BYN) in YouTube title', () => {
    const text = 'I Bought 12 Broken Ryzen CPUs for $10 Each - Can I Profit?';
    const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
    const matches = [];
    let m;
    while ((m = regex.exec(text)) !== null) {
      const cur = CurrencyEngine.detectCurrency(m[1], m[4], symbolMap, true);
      if (cur) {
        matches.push({ match: m[0], cur, amount: m[2] });
      }
    }

    // Only $10 should be matched and detected as currency!
    assert.strictEqual(matches.length, 1);
    assert.strictEqual(matches[0].match.trim(), '$10');
    assert.strictEqual(matches[0].cur, 'USD');
  });

  it('does NOT match currency abbreviations embedded in words like kcal, рубашек, Brothers', () => {
    const testCases = [
      { text: 'Burned 250 kcal during workout', invalidCur: 'CZK' },
      { text: 'Купил 100 рубашек оптом', invalidCur: 'RUB' },
      { text: 'Met 5 Brothers at the reunion', invalidCur: 'BYN' },
      { text: 'Has 24 Brands available in store', invalidCur: 'BYN' }
    ];

    for (const { text, invalidCur } of testCases) {
      const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
      let m;
      while ((m = regex.exec(text)) !== null) {
        const cur = CurrencyEngine.detectCurrency(m[1], m[4], symbolMap, true);
        assert.notStrictEqual(cur, invalidCur, `Text "${text}" falsely matched currency ${invalidCur}`);
      }
    }
  });

  it('still correctly matches valid currency suffixes with boundaries', () => {
    const validCases = [
      { text: 'Price is 12 Br for this item', expectedCur: 'BYN', expectedAmount: 12 },
      { text: 'Total: 100 руб. с доставкой', expectedCur: 'RUB', expectedAmount: 100 },
      { text: 'Total: 100 руб с доставкой', expectedCur: 'RUB', expectedAmount: 100 },
      { text: 'Cost: 50 Kč in Prague', expectedCur: 'CZK', expectedAmount: 50 },
      { text: 'Cost: 50zł in Warsaw', expectedCur: 'PLN', expectedAmount: 50 },
      { text: 'Bought for $10 on sale', expectedCur: 'USD', expectedAmount: 10 }
    ];

    for (const { text, expectedCur, expectedAmount } of validCases) {
      const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
      let found = false;
      let m;
      while ((m = regex.exec(text)) !== null) {
        const cur = CurrencyEngine.detectCurrency(m[1], m[4], symbolMap, true);
        if (cur === expectedCur) {
          found = true;
          assert.strictEqual(CurrencyEngine.parseNumber(m[2], cur), expectedAmount);
        }
      }
      assert.strictEqual(found, true, `Valid currency expression failed to match in "${text}"`);
    }
  });

  it('does NOT match words starting with currency letters as prefix like Bring, Brand, Bread', () => {
    const invalidPrefixCases = [
      { text: 'Bring 10 apples from store', invalidCur: 'BYN' },
      { text: 'Brand 50 was popular', invalidCur: 'BYN' },
      { text: 'Bread 12 slices left', invalidCur: 'BYN' }
    ];

    for (const { text, invalidCur } of invalidPrefixCases) {
      const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
      let m;
      while ((m = regex.exec(text)) !== null) {
        const cur = CurrencyEngine.detectCurrency(m[1], m[4], symbolMap, true);
        assert.notStrictEqual(cur, invalidCur, `Text "${text}" falsely matched prefix currency ${invalidCur}`);
      }
    }
  });

  it('still correctly matches valid currency prefixes with boundaries', () => {
    const validPrefixCases = [
      { text: 'Price is Br 12 for this item', expectedCur: 'BYN', expectedAmount: 12 },
      { text: 'Price is Br12 for this item', expectedCur: 'BYN', expectedAmount: 12 },
      { text: 'Price is 12Br for this item', expectedCur: 'BYN', expectedAmount: 12 }
    ];

    for (const { text, expectedCur, expectedAmount } of validPrefixCases) {
      const regex = new RegExp(matchRegexes.mainRegex.source, 'gi');
      let found = false;
      let m;
      while ((m = regex.exec(text)) !== null) {
        const cur = CurrencyEngine.detectCurrency(m[1], m[4], symbolMap, true);
        if (cur === expectedCur) {
          found = true;
          assert.strictEqual(CurrencyEngine.parseNumber(m[2], cur), expectedAmount);
        }
      }
      assert.strictEqual(found, true, `Valid currency expression failed to match in "${text}"`);
    }
  });
});

describe('CurrencyEngine - Configurable Source Currencies Filtering', () => {
  it('buildSymbolMap filters by enabledCurrencies when provided', () => {
    const filteredMap = CurrencyEngine.buildSymbolMap([], ['USD', 'EUR']);
    assert.strictEqual(filteredMap['$'], 'USD');
    assert.strictEqual(filteredMap['USD'], 'USD');
    assert.strictEqual(filteredMap['€'], 'EUR');
    assert.strictEqual(filteredMap['EUR'], 'EUR');
    assert.strictEqual(filteredMap['Br'], undefined);
    assert.strictEqual(filteredMap['BYN'], undefined);
    assert.strictEqual(filteredMap['Kč'], undefined);
    assert.strictEqual(filteredMap['CZK'], undefined);
  });

  it('mainRegex only matches enabled currencies when filtered map is used', () => {
    const filteredMap = CurrencyEngine.buildSymbolMap([], ['USD', 'EUR']);
    const regexes = CurrencyEngine.buildMatchRegexes(filteredMap);
    const text = '12 Br was converted but $10 and 20 EUR should match';
    const regex = new RegExp(regexes.mainRegex.source, 'gi');
    const matchedCurrencies = [];
    let m;
    while ((m = regex.exec(text)) !== null) {
      const cur = CurrencyEngine.detectCurrency(m[1], m[4], filteredMap, true);
      if (cur) matchedCurrencies.push(cur);
    }
    assert.deepStrictEqual(matchedCurrencies, ['USD', 'EUR']);
  });
});

