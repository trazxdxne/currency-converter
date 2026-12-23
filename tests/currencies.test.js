const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Currencies = require('../src/shared/currencies.js');

describe('CurrencyExt.currencies - Catalog & Metadata', () => {
  it('exposes immutable DEFAULT_ENABLED_CURRENCIES with 15 core ISO codes', () => {
    assert.equal(Currencies.DEFAULT_ENABLED_CURRENCIES.length, 15);
    assert.ok(Currencies.DEFAULT_ENABLED_CURRENCIES.includes('USD'));
    assert.ok(Currencies.DEFAULT_ENABLED_CURRENCIES.includes('EUR'));
    assert.ok(Currencies.DEFAULT_ENABLED_CURRENCIES.includes('CZK'));
    assert.equal(Object.isFrozen(Currencies.DEFAULT_ENABLED_CURRENCIES), true);
  });

  it('exposes immutable 16-currency FALLBACK_RATES anchored at USD = 1', () => {
    assert.equal(Currencies.FALLBACK_RATES.USD, 1);
    assert.ok(Currencies.FALLBACK_RATES.RUB > 0);
    assert.ok(Currencies.FALLBACK_RATES.GBP > 0);
    assert.ok(Currencies.FALLBACK_RATES.KZT > 0);
    assert.equal(Object.keys(Currencies.FALLBACK_RATES).length >= 16, true);
    assert.equal(Object.isFrozen(Currencies.FALLBACK_RATES), true);
  });

  it('does NOT map bare ",-" as a currency alias in DEFAULT_SYMBOL_MAP', () => {
    assert.equal(Currencies.DEFAULT_SYMBOL_MAP[',-'], undefined);
    assert.equal(Currencies.DEFAULT_SYMBOL_MAP.Kč, 'CZK');
    assert.equal(Currencies.DEFAULT_SYMBOL_MAP.$, 'USD');
    assert.equal(Currencies.DEFAULT_SYMBOL_MAP.AMD, 'AMD');
  });

  it('resolves display symbols and prefix placement consistently', () => {
    assert.equal(Currencies.getSymbol('RUB'), '₽');
    assert.equal(Currencies.getSymbol('USD'), '$');
    assert.equal(Currencies.getSymbol('PLN'), 'zł');
    assert.equal(Currencies.getSymbol('UAH'), '₴');
    assert.equal(Currencies.getSymbol('AZN'), '₼');
    assert.equal(Currencies.getSymbol('PHP'), '₱');
    assert.equal(Currencies.getSymbol('BRL'), 'R$');
    assert.equal(Currencies.getSymbol('NZD'), 'NZ$');
    assert.equal(Currencies.getSymbol('SGD'), 'S$');
    assert.equal(Currencies.getSymbol('HKD'), 'HK$');
    assert.equal(Currencies.getSymbol('XYZ'), 'XYZ');

    assert.equal(Currencies.DEFAULT_SYMBOL_MAP['₼'], 'AZN');
    assert.equal(Currencies.DEFAULT_SYMBOL_MAP['₱'], 'PHP');
    assert.equal(Currencies.DEFAULT_SYMBOL_MAP.грн, 'UAH');

    assert.equal(Currencies.isPrefixSymbol('USD'), true);
    assert.equal(Currencies.isPrefixSymbol('GBP'), true);
    assert.equal(Currencies.isPrefixSymbol('CAD'), true);
    assert.equal(Currencies.isPrefixSymbol('AUD'), true);
    assert.equal(Currencies.isPrefixSymbol('NZD'), true);
    assert.equal(Currencies.isPrefixSymbol('RUB'), false);
    assert.equal(Currencies.isPrefixSymbol('EUR'), false);
  });

  it('returns localized currency names and target/source option lists in RU and EN', () => {
    assert.match(Currencies.getCurrencyName('USD', 'ru'), /Доллар/i);
    assert.match(Currencies.getCurrencyName('USD', 'en'), /Dollar/i);
    assert.match(Currencies.getCurrencyName('RUB', 'en'), /Ruble/i);

    const targetsRu = Currencies.listTargetCurrencies('ru');
    const targetsEn = Currencies.listTargetCurrencies('en');
    assert.equal(targetsRu.length, 16);
    assert.equal(targetsEn.length, 16);
    assert.equal(targetsRu[0].code, 'RUB');
    assert.match(targetsRu[0].label, /RUB \(₽\) · /);
    assert.match(targetsEn[0].label, /Russian Ruble/i);

    const sourcesEn = Currencies.listSelectableCurrencies('en');
    assert.ok(sourcesEn.length >= 25);
    const jpy = sourcesEn.find((c) => c.code === 'JPY');
    assert.ok(jpy);
    assert.match(jpy.name, /Yen/i);
  });

  it('validates ISO currency codes strictly (2 to 5 uppercase ASCII letters)', () => {
    assert.equal(Currencies.normalizeCurrencyCode(' usd '), 'USD');
    assert.equal(Currencies.normalizeCurrencyCode('USDT'), 'USDT');
    assert.equal(Currencies.normalizeCurrencyCode('123'), null);
    assert.equal(Currencies.normalizeCurrencyCode('A'), null);
    assert.equal(Currencies.normalizeCurrencyCode('TOOLONG'), null);
    assert.equal(Currencies.normalizeCurrencyCode(''), null);
  });

  it('freezes PREFIX_SYMBOL_CURRENCIES and module exports across core modules', () => {
    const Converter = require('../src/shared/converter.js');
    const DomScanner = require('../src/content/dom_scanner.js');
    assert.equal(Object.isFrozen(Currencies), true);
    assert.equal(Object.isFrozen(Currencies.PREFIX_SYMBOL_CURRENCIES), true);
    assert.equal(Object.isFrozen(Converter), true);
    assert.equal(Object.isFrozen(DomScanner), true);
  });
});
