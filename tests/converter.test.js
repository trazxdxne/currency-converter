const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Converter = require('../src/shared/converter.js');

const MOCK_RATES = Object.freeze({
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
  AMD: 390
});

describe('CurrencyExt.converter - Number, Dash & Multiplier Scanning', () => {
  const engine = Converter.compile({
    settings: {
      targetCurrency: 'RUB',
      rounding: '2',
      roundingDirection: 'round',
      thousandSeparator: ' ',
      decimalSeparator: ',',
      enabledCurrencies: null
    },
    rates: MOCK_RATES
  });

  it('parses US, European, NBSP, and decimal-only formats via scanText', () => {
    const m1 = engine.scanText('US $1,234.56 and €1.234,56 and $1\u00A0500.00 and $.50');
    assert.equal(m1.length, 4);
    assert.equal(m1[0].amount, 1234.56);
    assert.equal(m1[0].from, 'USD');
    assert.equal(m1[1].amount, 1234.56);
    assert.equal(m1[1].from, 'EUR');
    assert.equal(m1[2].amount, 1500);
    assert.equal(m1[3].amount, 0.5);
  });

  it('applies European 3-digit dot-thousands heuristic only for European currencies', () => {
    const eur = engine.scanText('1.500 EUR');
    const czk = engine.scanText('2.500 Kč');
    const usd = engine.scanText('$1.500');
    assert.equal(eur[0].amount, 1500);
    assert.equal(czk[0].amount, 2500);
    assert.equal(usd[0].amount, 1.5);
  });

  it('treats ",-" and ".--" strictly as zero-decimal punctuation, NOT implicit CZK', () => {
    assert.deepEqual(engine.scanText('Price: 1 200,- only'), []);
    assert.deepEqual(engine.scanText('Price: 500.-- only'), []);

    const withEur = engine.scanText('Price: 500,- €');
    assert.equal(withEur.length, 1);
    assert.equal(withEur[0].from, 'EUR');
    assert.equal(withEur[0].amount, 500);

    const withCzk = engine.scanText('Cena: 99,- Kč');
    assert.equal(withCzk.length, 1);
    assert.equal(withCzk[0].from, 'CZK');
    assert.equal(withCzk[0].amount, 99);
  });

  it('consumes compatible dual-token symbol + ISO prices and disambiguates ambiguous symbols', () => {
    /** @type {Array<[string, string, number]>} */
    const cases = [
      ['$19.99 USD', 'USD', 19.99],
      ['US$19.99 USD', 'USD', 19.99],
      ['€9.99 EUR', 'EUR', 9.99],
      ['£15 GBP', 'GBP', 15],
      ['C$20 CAD', 'CAD', 20],
      ['¥1000 JPY', 'JPY', 1000]
    ];
    for (const [input, expectedFrom, expectedAmount] of cases) {
      const res = engine.scanText(input);
      assert.equal(res.length, 1, `Expected 1 match for "${input}"`);
      assert.equal(res[0].text, input);
      assert.equal(/** @type {any} */ (res[0]).end, input.length);
      assert.equal(res[0].from, expectedFrom);
      assert.equal(res[0].amount, expectedAmount);
    }

    const disambig = Converter.compile({
      settings: { targetCurrency: 'RUB', dollarCurrency: 'USD', enabledCurrencies: null },
      rates: MOCK_RATES
    });
    const cad = disambig.scanText('$9.99 CAD');
    assert.equal(cad.length, 1);
    assert.equal(cad[0].text, '$9.99 CAD');
    assert.equal(cad[0].from, 'CAD');

    const cny = disambig.scanText('¥100 CNY');
    assert.equal(cny.length, 1);
    assert.equal(cny[0].text, '¥100 CNY');
    assert.equal(cny[0].from, 'CNY');

    const cadDefault = Converter.compile({
      settings: { targetCurrency: 'RUB', dollarCurrency: 'CAD', enabledCurrencies: null },
      rates: MOCK_RATES
    });
    const usdFromCad = cadDefault.scanText('$9.99 USD');
    assert.equal(usdFromCad.length, 1);
    assert.equal(usdFromCad[0].text, '$9.99 USD');
    assert.equal(usdFromCad[0].from, 'USD');

    const noBareDollar = Converter.compile({
      settings: { targetCurrency: 'RUB', dollarCurrency: 'none', enabledCurrencies: null },
      rates: MOCK_RATES
    });
    const explicitSuffix = noBareDollar.scanText('$19.99 USD');
    assert.equal(explicitSuffix.length, 1);
    assert.equal(explicitSuffix[0].text, '$19.99 USD');
    assert.equal(explicitSuffix[0].from, 'USD');
    assert.equal(explicitSuffix[0].amount, 19.99);

    const prefixedText = noBareDollar.scanText('Total: $19.99 USD');
    assert.equal(prefixedText.length, 1);
    assert.equal(prefixedText[0].text, '$19.99 USD');

    const evalUsd = disambig.evaluate('$19.99 USD', { ignoreEnabledFilter: true });
    assert.equal(evalUsd.ok, true);
    assert.equal(evalUsd.from, 'USD');
    const evalCad = disambig.evaluate('$9.99 CAD', { ignoreEnabledFilter: true });
    assert.equal(evalCad.ok, true);
    assert.equal(evalCad.from, 'CAD');
  });

  it('keeps adjacent distinct prices separate instead of merging incompatible tokens', () => {
    const twoDollars = engine.scanText('$5 $10');
    assert.equal(twoDollars.length, 2);
    assert.equal(twoDollars[0].text, '$5');
    assert.equal(twoDollars[1].text, '$10');

    const diffSymbols = engine.scanText('$5 €10');
    assert.equal(diffSymbols.length, 2);
    assert.equal(diffSymbols[0].text, '$5');
    assert.equal(diffSymbols[1].text, '€10');

    const diffCode = engine.scanText('$5 EUR 10');
    assert.equal(diffCode.length, 2);
    assert.equal(diffCode[0].text, '$5');
    assert.equal(diffCode[1].text, 'EUR 10');

    const dualPair = engine.scanText('$5 USD $10 USD');
    assert.equal(dualPair.length, 2);
    assert.equal(dualPair[0].text, '$5 USD');
    assert.equal(dualPair[1].text, '$10 USD');

    const isoPair = engine.scanText('USD 5 USD 10');
    assert.equal(isoPair.length, 2);
    assert.equal(isoPair[0].text, 'USD 5');
    assert.equal(isoPair[1].text, 'USD 10');

    const gluedDigit = engine.scanText('$5 USD10');
    assert.equal(gluedDigit.length, 2);
    assert.equal(gluedDigit[0].text, '$5');
    assert.equal(gluedDigit[1].text, 'USD10');
  });

  it('scales numbers by English, Russian morphology, and slang multipliers', () => {
    /** @type {Array<[string, number]>} */
    const cases = [
      ['$1.5k', 1500],
      ['$2K', 2000],
      ['$3 тыс.', 3000],
      ['$4 тысячи', 4000],
      ['$1.5 миллиона', 1_500_000],
      ['2 млн €', 2_000_000],
      ['$2.5B', 2_500_000_000],
      ['$3 млрд', 3_000_000_000],
      ['$1.2 трлн', 1_200_000_000_000],
      ['$5кк', 5_000_000],
      ['$2ккк', 2_000_000_000],
      ['$1кккк', 1_000_000_000_000]
    ];
    for (const [sample, expected] of cases) {
      const res = engine.scanText(sample);
      assert.equal(res.length, 1, `Expected 1 match for "${sample}"`);
      assert.equal(res[0].amount, expected, `Amount mismatch for "${sample}"`);
    }
  });
});

describe('CurrencyExt.converter - Boundaries, Case-Folding, AMD & Filters', () => {
  it('matches mixed-case symbols and codes case-insensitively while blocking embedded words', () => {
    const engine = Converter.compile({
      settings: { targetCurrency: 'RUB', enabledCurrencies: null },
      rates: MOCK_RATES
    });

    assert.equal(engine.scanText('Price is 12 br today')[0]?.from, 'BYN');
    assert.equal(engine.scanText('Price is 12 BR today')[0]?.from, 'BYN');
    assert.equal(engine.scanText('Cost 50 kč in Prague')[0]?.from, 'CZK');
    assert.equal(engine.scanText('Cost 40 ZŁ in Warsaw')[0]?.from, 'PLN');

    // Word-boundary false-positive rejections
    assert.deepEqual(engine.scanText('I Bought 12 Broken Ryzen CPUs'), []);
    assert.deepEqual(engine.scanText('Burned 250 kcal during workout'), []);
    assert.deepEqual(engine.scanText('Купил 100 рубашек оптом'), []);
    assert.deepEqual(engine.scanText('Bring 10 apples from store'), []);
    assert.deepEqual(engine.scanText('The price was $5. 10 people bought it.'), [
      engine.scanText('$5')[0]
    ]);
  });

  it('converts Armenian Dram (AMD) while filtering AMD Ryzen/Radeon/EPYC/Threadripper hardware tokens', () => {
    const engine = Converter.compile({
      settings: { targetCurrency: 'RUB', enabledCurrencies: ['AMD', 'USD'] },
      rates: MOCK_RATES
    });

    const valid = engine.scanText('Dinner cost 5000 AMD in Yerevan');
    assert.equal(valid.length, 1);
    assert.equal(valid[0].from, 'AMD');
    assert.equal(valid[0].amount, 5000);

    const validPrefix = engine.scanText('Total: AMD 2500 paid');
    assert.equal(validPrefix.length, 1);
    assert.equal(validPrefix[0].from, 'AMD');

    // Inline hardware exclusions
    assert.deepEqual(engine.scanText('CPU: 500 AMD Ryzen 7 7800X3D'), []);
    assert.deepEqual(engine.scanText('GPU: AMD Radeon RX 7900'), []);
    assert.deepEqual(engine.scanText('Server: 2 AMD EPYC 9654'), []);
    assert.deepEqual(engine.scanText('Workstation: 64-core AMD Threadripper'), []);

    // Cross-sibling hardware exclusion via textAfterNode / resolveToken
    assert.deepEqual(engine.scanText('500 AMD', { textAfterNode: ' Ryzen 5 5600' }), []);
    assert.equal(engine.resolveToken('AMD', { textAfter: ' Radeon GPU' }), null);
    assert.deepEqual(engine.resolveToken('AMD', { textAfter: ' total' }), {
      code: 'AMD',
      symbol: 'AMD'
    });
  });

  it('strictly converts NOTHING when enabledCurrencies is an empty array []', () => {
    const emptyEngine = Converter.compile({
      settings: {
        targetCurrency: 'RUB',
        enabledCurrencies: [],
        customCurrencies: [{ code: 'KRW', symbol: '₩' }]
      },
      rates: MOCK_RATES
    });

    assert.equal(emptyEngine.hasActiveCurrencies, false);
    assert.deepEqual(emptyEngine.scanText('$100 and 50 EUR and ₩5000'), []);
    assert.equal(emptyEngine.resolveToken('$'), null);
    assert.equal(emptyEngine.resolveHeader('Price (USD)'), null);
  });

  it('enforces minimumAmount (default 0) in target currency across explicit, sibling, and table matches while keeping bare-number guards', () => {
    const defaultMinEngine = Converter.compile({
      settings: { targetCurrency: 'RUB', minimumAmount: 0, enabledCurrencies: ['USD'] },
      rates: MOCK_RATES
    });
    // $0.50 converts out of the box when minimumAmount is 0
    assert.equal(defaultMinEngine.scanText('$0.50').length, 1);

    // Table header context skips <100, stop-words, and years 1900..2100
    const tableCtx = { tableCurrency: () => 'USD' };
    assert.deepEqual(defaultMinEngine.scanText('50', tableCtx), []);
    assert.deepEqual(defaultMinEngine.scanText('2025', tableCtx), []);
    assert.deepEqual(defaultMinEngine.scanText('Season 250', tableCtx), []);
    assert.equal(defaultMinEngine.scanText('250', tableCtx).length, 1);

    // Raising minimumAmount to 900 RUB skips $5 (450 RUB) and $8 (720 RUB), converts $15 (1350 RUB)
    const min900Engine = defaultMinEngine.withPatch({ settings: { minimumAmount: 900 } });
    assert.deepEqual(min900Engine.scanText('$5'), []);
    assert.deepEqual(
      min900Engine.scanText('8', { siblingBefore: () => ({ code: 'USD', symbol: '$' }) }),
      []
    );
    assert.equal(min900Engine.scanText('$15').length, 1);
  });

  it('honors assumeDollarIsUSD=false across inline, sibling, and table headers while keeping US$', () => {
    const noBareDollar = Converter.compile({
      settings: { targetCurrency: 'RUB', assumeDollarIsUSD: false, enabledCurrencies: ['USD'] },
      rates: MOCK_RATES
    });
    assert.deepEqual(noBareDollar.scanText('$100'), []);
    assert.equal(noBareDollar.resolveToken('$'), null);
    assert.equal(noBareDollar.resolveHeader('Price ($)'), null);
    assert.equal(noBareDollar.scanText('US$100').length, 1);
    assert.equal(noBareDollar.resolveHeader('Price (USD)'), 'USD');
  });

  it('maps bare "$" to dollarCurrency (CAD, AUD, none) across inline and table headers', () => {
    const cadEngine = Converter.compile({
      settings: { targetCurrency: 'RUB', dollarCurrency: 'CAD', enabledCurrencies: ['USD', 'CAD'] },
      rates: MOCK_RATES
    });
    assert.equal(cadEngine.scanText('$100')[0]?.from, 'CAD');
    assert.equal(cadEngine.resolveToken('$')?.code, 'CAD');
    assert.equal(cadEngine.resolveHeader('Price ($)'), 'CAD');
    assert.equal(cadEngine.resolveHeader('Price (USD)'), 'USD');
    assert.equal(cadEngine.scanText('US$100')[0]?.from, 'USD');

    const audEngine = Converter.compile({
      settings: { targetCurrency: 'RUB', dollarCurrency: 'AUD', enabledCurrencies: ['AUD'] },
      rates: MOCK_RATES
    });
    assert.equal(audEngine.scanText('$50')[0]?.from, 'AUD');
    assert.equal(audEngine.resolveHeader('Price ($)'), 'AUD');

    for (const code of ['NZD', 'SGD', 'HKD']) {
      const dollarEngine = Converter.compile({
        settings: { targetCurrency: 'RUB', dollarCurrency: code, enabledCurrencies: [code] },
        rates: MOCK_RATES
      });
      assert.equal(dollarEngine.scanText('$50')[0]?.from, code);
      assert.equal(dollarEngine.resolveHeader('Price ($)'), code);
    }

    const noneEngine = Converter.compile({
      settings: {
        targetCurrency: 'RUB',
        dollarCurrency: 'none',
        assumeDollarIsUSD: true,
        enabledCurrencies: ['USD', 'CAD']
      },
      rates: MOCK_RATES
    });
    assert.deepEqual(noneEngine.scanText('$100'), []);
    assert.equal(noneEngine.resolveHeader('Price ($)'), null);
  });
});

describe('CurrencyExt.converter - Formatting, Rounding & Tooltips', () => {
  it('supports rounding modes ("0", "2", "smart", "none"), directions ("round", "up", "down"), and EN/RU smart styles', () => {
    const smartRu = Converter.compile({
      settings: {
        targetCurrency: 'RUB',
        rounding: 'smart',
        smartThreshold: 100000,
        smartStyle: 'classic',
        decimalSeparator: ',',
        thousandSeparator: ' ',
        language: 'ru'
      },
      rates: MOCK_RATES
    });
    assert.equal(smartRu.formatAmount(25000), '25 000 ₽');
    assert.equal(smartRu.formatAmount(150000), '150 тыс. ₽');
    assert.equal(smartRu.formatAmount(1500000), '1,5 млн ₽');
    assert.equal(smartRu.formatAmount(2500000000), '2,5 млрд ₽');
    assert.equal(smartRu.formatAmount(1200000000000), '1,2 трлн ₽');

    const smartSlang = smartRu.withPatch({ settings: { smartStyle: 'slang' } });
    assert.equal(smartSlang.formatAmount(250000), '250к ₽');
    assert.equal(smartSlang.formatAmount(1500000), '1,5кк ₽');
    assert.equal(smartSlang.formatAmount(2000000000), '2ккк ₽');
    assert.equal(smartSlang.formatAmount(3000000000000), '3кккк ₽');

    const smartEn = smartRu.withPatch({
      settings: {
        language: 'en',
        targetCurrency: 'USD',
        decimalSeparator: '.',
        thousandSeparator: ','
      }
    });
    assert.equal(smartEn.formatAmount(1500000, 'USD'), '$1.5 M');

    const roundDown = smartRu.withPatch({ settings: { rounding: '0', roundingDirection: 'down' } });
    const roundUp = smartRu.withPatch({ settings: { rounding: '0', roundingDirection: 'up' } });
    const roundNearest = smartRu.withPatch({
      settings: { rounding: '0', roundingDirection: 'round' }
    });
    assert.equal(roundDown.formatAmount(99.9), '99 ₽');
    assert.equal(roundUp.formatAmount(99.1), '100 ₽');
    assert.equal(roundNearest.formatAmount(99.4), '99 ₽');
    assert.equal(roundNearest.formatAmount(99.5), '100 ₽');

    const exact = smartRu.withPatch({ settings: { rounding: 'none', decimalSeparator: '.' } });
    assert.equal(exact.formatAmount(12.3456), '12.3456 ₽');
    assert.equal(exact.formatAmount(12.34), '12.34 ₽');
    assert.equal(exact.formatAmount(12.3), '12.3 ₽');
    assert.equal(exact.formatAmount(12), '12 ₽');
    assert.equal(exact.formatAmount(10), '10 ₽');
    assert.equal(exact.formatAmount(0), '0 ₽');

    const twoDec = smartRu.withPatch({ settings: { rounding: '2', decimalSeparator: '.' } });
    assert.equal(twoDec.formatAmount(1.1), '1.10 ₽');
    assert.equal(twoDec.formatAmount(0.29), '0.29 ₽');
    assert.equal(twoDec.formatAmount(1.005), '1.01 ₽');
    assert.equal(twoDec.formatAmount(-0.0001), '0.00 ₽');
  });

  it('applies gentle auto rounding steps, explicit step cascade, compact direction rounding, conversion fees, and separator healing', () => {
    const base = Converter.compile({
      settings: {
        targetCurrency: 'RUB',
        rounding: '0',
        roundingStep: 'auto',
        roundingDirection: 'round',
        thousandSeparator: ' ',
        decimalSeparator: ',',
        language: 'ru'
      },
      rates: MOCK_RATES
    });
    const up = base.withPatch({ settings: { roundingDirection: 'up' } });
    const down = base.withPatch({ settings: { roundingDirection: 'down' } });

    // Gentle auto ladder: <100 -> 1, 100..999 -> 10, 1000..9999 -> 50, 10000..99999 -> 100, >=100000 -> 1000
    assert.equal(base.formatAmount(45.6), '46 ₽');
    assert.equal(up.formatAmount(45.1), '46 ₽');
    assert.equal(down.formatAmount(45.9), '45 ₽');
    assert.equal(base.formatAmount(329.27), '330 ₽');
    assert.equal(up.formatAmount(321), '330 ₽');
    assert.equal(down.formatAmount(329), '320 ₽');
    assert.equal(base.formatAmount(1234), '1 250 ₽');
    assert.equal(up.formatAmount(1201), '1 250 ₽');
    assert.equal(down.formatAmount(1249), '1 200 ₽');
    assert.equal(base.formatAmount(12440), '12 400 ₽');
    assert.equal(up.formatAmount(12401), '12 500 ₽');
    assert.equal(down.formatAmount(12499), '12 400 ₽');
    assert.equal(base.formatAmount(154320), '154 000 ₽');
    assert.equal(up.formatAmount(154001), '155 000 ₽');
    assert.equal(down.formatAmount(154999), '154 000 ₽');

    // Explicit step cascade prevents small prices from collapsing to 0
    const step100 = base.withPatch({ settings: { roundingStep: '100', roundingDirection: 'up' } });
    const step100Down = base.withPatch({
      settings: { roundingStep: '100', roundingDirection: 'down' }
    });
    assert.equal(step100.formatAmount(45), '50 ₽');
    assert.equal(step100Down.formatAmount(45), '40 ₽');
    assert.equal(step100.formatAmount(7.4), '8 ₽');
    assert.equal(step100Down.formatAmount(7.4), '7 ₽');
    assert.equal(step100.formatAmount(1201), '1 300 ₽');

    // Compact mode obeys step + direction both below and above threshold
    const smartUp = base.withPatch({
      settings: { rounding: 'smart', roundingDirection: 'up', smartThreshold: 100000 }
    });
    const smartDown = base.withPatch({
      settings: { rounding: 'smart', roundingDirection: 'down', smartThreshold: 100000 }
    });
    assert.equal(smartUp.formatAmount(154320), '155 тыс. ₽');
    assert.equal(smartDown.formatAmount(154999), '154 тыс. ₽');
    assert.equal(smartUp.formatAmount(1234), '1 250 ₽');
    assert.equal(smartDown.formatAmount(1234), '1 200 ₽');
    assert.equal(smartUp.formatAmount(1234567), '1,24 млн ₽');
    assert.equal(smartDown.formatAmount(1234567), '1,23 млн ₽');

    // Conversion fee applies before rounding and minimumAmount
    const withFee = base.withPatch({
      settings: { conversionFeePercent: 3, roundingStep: '1', minimumAmount: 92 }
    });
    const match = withFee.scanText('$1');
    assert.equal(match.length, 1);
    assert.equal(match[0].formatted, '93 ₽');
    assert.equal(withFee.formatRateTooltip('$1', 'USD', 'RUB'), '$1 (92,70 ₽ · +3%)');
    const evalFee = withFee.evaluate('$100', { ignoreEnabledFilter: true });
    assert.equal(evalFee.ok, true);
    assert.equal(evalFee.formatted, '9 270 ₽');

    const withFracFee = base.withPatch({ settings: { conversionFeePercent: 2.5 } });
    assert.equal(withFracFee.formatRateTooltip('$1', 'USD', 'RUB'), '$1 (92,25 ₽ · +2,5%)');

    // Separator validation, base-ui healing, and conflict guard
    const healed = base.withPatch({
      settings: { thousandSeparator: 'base-ui-_r_99_', decimalSeparator: '.' }
    });
    assert.equal(healed.formatAmount(12345), '12300 ₽');
    const healedExact = healed.withPatch({ settings: { roundingStep: '1' } });
    assert.equal(healedExact.formatAmount(12345), '12345 ₽');
    const conflict = base.withPatch({
      settings: { thousandSeparator: '.', decimalSeparator: '.', rounding: '2' }
    });
    assert.equal(conflict.formatAmount(1234.56), '1.234,56 ₽');
    const invalidSep = base.withPatch({
      settings: { thousandSeparator: 'X', decimalSeparator: 'Y', rounding: '2', language: 'en' }
    });
    assert.equal(invalidSep.formatAmount(1234.56), '1,234.56 ₽');
  });

  it('formats tooltips for rates >= 1 (2 decimals) and < 1 (4 decimals)', () => {
    const engine = Converter.compile({
      settings: { targetCurrency: 'RUB', decimalSeparator: ',' },
      rates: MOCK_RATES
    });
    assert.equal(engine.formatRateTooltip('$100', 'USD', 'RUB'), '$100 (90,00 ₽)');
    assert.equal(engine.formatRateTooltip('1000 ₽', 'RUB', 'USD'), '1000 ₽ ($0,0111)');
  });
});

describe('CurrencyExt.converter - evaluate() for Quick Calculator & Live Sandbox', () => {
  const restrictedEngine = Converter.compile({
    settings: {
      targetCurrency: 'RUB',
      displayMode: 'append',
      rounding: '0',
      roundingDirection: 'round',
      thousandSeparator: ' ',
      decimalSeparator: ',',
      minimumAmount: 10,
      enabledCurrencies: ['USD'] // EUR disabled for webpage scanning
    },
    rates: MOCK_RATES
  });

  it('evaluates multipliers and swap mode in Quick Calculator (ignoreEnabledFilter: true)', () => {
    const res1 = restrictedEngine.evaluate('$1.5k', { ignoreEnabledFilter: true });
    assert.equal(res1.ok, true);
    assert.equal(res1.amount, 1500);
    assert.equal(res1.from, 'USD');
    assert.equal(res1.to, 'RUB');
    assert.equal(res1.formatted, '135 000 ₽');

    // Even though EUR is excluded from webpage enabledCurrencies, standalone Quick Calc converts 50 EUR!
    const resEur = restrictedEngine.evaluate('50 EUR', { ignoreEnabledFilter: true });
    assert.equal(resEur.ok, true);
    assert.equal(resEur.from, 'EUR');

    // Swapped mode: RUB -> USD
    const swapped = restrictedEngine.evaluate('9000', {
      swapped: true,
      ignoreEnabledFilter: true
    });
    assert.equal(swapped.ok, true);
    assert.equal(swapped.from, 'RUB');
    assert.equal(swapped.to, 'USD');
    assert.equal(swapped.fromSymbol, '₽');
    assert.equal(swapped.directionLabel, 'RUB → USD');
    assert.equal(swapped.formatted, '$100');
  });

  it('reports disabled_currency, same_currency, and target-currency filteredByMinimum accurately in Live Preview (ignoreEnabledFilter: false)', () => {
    const disabledEur = restrictedEngine.evaluate('50 EUR', { ignoreEnabledFilter: false });
    assert.equal(disabledEur.ok, false);
    assert.equal(disabledEur.reason, 'disabled_currency');
    assert.equal(disabledEur.from, 'EUR');

    // Same-currency input (RUB -> RUB) reports same_currency to match webpage behavior
    const sameCurr = restrictedEngine.evaluate('500 ₽', { ignoreEnabledFilter: false });
    assert.equal(sameCurr.ok, false);
    assert.equal(sameCurr.reason, 'same_currency');
    assert.equal(sameCurr.from, 'RUB');

    // minimumAmount=1000 RUB skips $5 (450 RUB), converts $20 (1800 RUB)
    const minRubEngine = restrictedEngine.withPatch({ settings: { minimumAmount: 1000 } });
    const belowMin = minRubEngine.evaluate('$5', { ignoreEnabledFilter: false });
    assert.equal(belowMin.ok, true);
    assert.equal(belowMin.filteredByMinimum, true);
    assert.equal(belowMin.formatted, '450 ₽');
    assert.equal(belowMin.preview, '$5');

    const aboveMin = minRubEngine.evaluate('$20', { ignoreEnabledFilter: false });
    assert.equal(aboveMin.ok, true);
    assert.equal(aboveMin.filteredByMinimum, false);
    assert.equal(aboveMin.preview, '$20 (1 800 ₽)');
  });

  it('uses defaultSource for bare numbers in evaluate() while letting explicit tokens override', () => {
    const bareEur = restrictedEngine.evaluate('100', {
      ignoreEnabledFilter: true,
      defaultSource: 'EUR'
    });
    assert.equal(bareEur.ok, true);
    assert.equal(bareEur.from, 'EUR');
    assert.equal(bareEur.fromSymbol, '€');

    const explicitOverride = restrictedEngine.evaluate('50 GBP', {
      ignoreEnabledFilter: true,
      defaultSource: 'EUR'
    });
    assert.equal(explicitOverride.ok, true);
    assert.equal(explicitOverride.from, 'GBP');
    assert.equal(explicitOverride.fromSymbol, '£');
  });
});

describe('CurrencyExt.converter - Price Ranges & Manual Rate Overrides', () => {
  const rangeEngine = Converter.compile({
    settings: {
      targetCurrency: 'RUB',
      rounding: '0',
      roundingStep: '1',
      thousandSeparator: ' ',
      decimalSeparator: ',',
      enabledCurrencies: ['USD', 'EUR', 'AMD']
    },
    rates: MOCK_RATES
  });

  it('converts both bounds in prefix and suffix price ranges', () => {
    const cases = [
      ['$10–20', [900, 1800], 'USD'],
      ['$10 - 20', [900, 1800], 'USD'],
      ['$1.5k - 2.5k', [135000, 225000], 'USD'],
      ['50 - 100 EUR', [Math.round((50 / 0.92) * 90), Math.round((100 / 0.92) * 90)], 'EUR'],
      ['100—200 €', [Math.round((100 / 0.92) * 90), Math.round((200 / 0.92) * 90)], 'EUR'],
      ['500,- - 600,- €', [Math.round((500 / 0.92) * 90), Math.round((600 / 0.92) * 90)], 'EUR']
    ];
    for (const [input, expected, from] of cases) {
      const matches = rangeEngine.scanText(/** @type {string} */ (input));
      assert.equal(matches.length, 2, `Expected 2 matches for "${input}"`);
      assert.equal(matches[0].from, from);
      assert.equal(matches[1].from, from);
      assert.equal(Math.round(matches[0].converted), /** @type {number[]} */ (expected)[0]);
      assert.equal(Math.round(matches[1].converted), /** @type {number[]} */ (expected)[1]);
    }
  });

  it('does not propagate range tokens across units, dates, stop words, or hardware tokens', () => {
    assert.equal(rangeEngine.scanText('$10 - 30%').length, 1);
    assert.equal(rangeEngine.scanText('Pro $10 - 2 seats').length, 1);
    assert.equal(rangeEngine.scanText('2026-10-20 USD').length, 1);
    assert.equal(rangeEngine.scanText('Order 4281 - 19.99 USD').length, 1);
    assert.equal(rangeEngine.scanText('500 AMD Ryzen - 700 AMD').length, 1);
    assert.equal(rangeEngine.scanText('$50 - 20').length, 1);
    assert.equal(rangeEngine.scanText('$10 - 20 - 30').length, 1);
    // Sibling text node barrier check
    assert.equal(rangeEngine.scanText('$10–20', { textAfterNode: '%' }).length, 1);
    // Disabled currency endpoint must remain excluded instead of inheriting USD
    const usdOnly = Converter.compile({
      settings: { targetCurrency: 'RUB', enabledCurrencies: ['USD'] },
      rates: MOCK_RATES
    });
    assert.equal(usdOnly.scanText('$10–20 €').length, 1);
    assert.equal(usdOnly.scanText('$10–20', { textAfterNode: ' USD' }).length, 2);
    assert.equal(usdOnly.scanText('$10–20').length, 2);
    // Different enabled trailing currency must block forward USD propagation
    const mixedTrailing = rangeEngine.scanText('$10–20', { textAfterNode: ' EUR' });
    assert.equal(mixedTrailing.length, 1);
    assert.equal(mixedTrailing[0].from, 'USD');
    assert.equal(rangeEngine.scanText('$10–20', { textAfterNode: ' USD' }).length, 2);
    // Disabled leading currency must block backward EUR propagation
    const eurOnly = Converter.compile({
      settings: { targetCurrency: 'RUB', enabledCurrencies: ['EUR'] },
      rates: MOCK_RATES
    });
    const disabledLeading = eurOnly.scanText('$10–20 €');
    assert.equal(disabledLeading.length, 1);
    assert.equal(disabledLeading[0].from, 'EUR');
    // Tokens owned by adjacent candidates must not block propagation
    assert.deepEqual(
      rangeEngine.scanText('5 USD 10–20 EUR').map((m) => m.from),
      ['USD', 'EUR', 'EUR']
    );
    assert.deepEqual(
      rangeEngine.scanText('$10–20, €30').map((m) => m.from),
      ['USD', 'USD', 'EUR']
    );
  });

  it('applies direct and inverse manual rate overrides without affecting unrelated pairs', () => {
    const manual = Converter.compile({
      settings: {
        targetCurrency: 'RUB',
        rounding: '0',
        roundingStep: '1',
        conversionFeePercent: 2,
        manualRates: {
          'USD->RUB': 100,
          'BAD->PAIR': -5,
          'RUB->RUB': 2,
          __proto__: 999
        }
      },
      rates: MOCK_RATES
    });

    assert.equal(manual.getUnitRate('USD', 'RUB'), 100);
    assert.equal(manual.getUnitRate('RUB', 'USD'), 0.01);
    assert.equal(manual.getUnitRate('EUR', 'RUB'), MOCK_RATES.RUB / MOCK_RATES.EUR);
    assert.equal(manual.formatRateTooltip('$1', 'USD', 'RUB'), '$1 (102,00 ₽ · +2%)');

    const match = manual.scanText('$10');
    assert.equal(match.length, 1);
    assert.equal(match[0].formatted, '1 020 ₽');

    const inverseEval = manual.evaluate('1000 RUB', {
      ignoreEnabledFilter: true,
      swapped: false
    });
    assert.equal(inverseEval.ok, true);
    const invManual = manual.withPatch({ settings: { targetCurrency: 'USD' } });
    const back = invManual.evaluate('1000 RUB', { ignoreEnabledFilter: true });
    assert.equal(back.ok, true);
    assert.equal(Math.round(back.converted * 100) / 100, 10.2);

    assert.equal(Converter.convert(5, 'USD', 'RUB', MOCK_RATES, { 'USD->RUB': 95 }), 475);
    assert.equal(Converter.convert(190, 'RUB', 'USD', MOCK_RATES, { 'USD->RUB': 95 }), 2);
  });
});
