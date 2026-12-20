const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const I18n = require('../src/shared/i18n.js');

describe('CurrencyExt.i18n - Dictionary Parity & Neutral Copy', () => {
  it('maintains 100% RU/EN key parity with non-empty string values', () => {
    const ruKeys = Object.keys(I18n.DICTIONARIES.ru).sort();
    const enKeys = Object.keys(I18n.DICTIONARIES.en).sort();
    assert.deepEqual(ruKeys, enKeys);
    assert.ok(ruKeys.length >= 85);

    for (const key of ruKeys) {
      assert.equal(typeof I18n.DICTIONARIES.ru[key], 'string', `RU ${key}`);
      assert.equal(typeof I18n.DICTIONARIES.en[key], 'string', `EN ${key}`);
      assert.ok(I18n.DICTIONARIES.ru[key].length > 0, `Empty RU ${key}`);
      assert.ok(I18n.DICTIONARIES.en[key].length > 0, `Empty EN ${key}`);
    }
  });

  it('uses target-currency-neutral header titles and integer rounding labels', () => {
    assert.equal(/рубл/i.test(I18n.DICTIONARIES.ru.title), false);
    assert.equal(/рубл/i.test(I18n.DICTIONARIES.ru.nearest), false);
    assert.match(I18n.t('en', 'removeItemAria', { item: 'ebay.com' }), /Remove ebay\.com/);
  });

  it('formats localized relative timestamps and rate sources without hardcoded UI strings', () => {
    const now = 1_700_000_000_000;
    assert.equal(I18n.formatRelativeTime(0, 'en', now), I18n.t('en', 'neverUpdated'));
    assert.match(I18n.formatRelativeTime(now - 15_000, 'en', now), /just now/i);
    assert.match(I18n.formatRelativeTime(now - 5 * 60_000, 'ru', now), /5/);
    assert.match(I18n.formatRelativeTime(now - 3 * 3_600_000, 'en', now), /3h/);

    assert.match(I18n.formatRateSource('openexchangerates', 'en'), /OpenExchangeRates/);
    assert.match(I18n.formatRateSource('public_api', 'ru'), /Open\.er-api/);
    assert.match(I18n.formatRateSource('cache', 'ru'), /Кэш/i);
  });
});

describe('CurrencyExt.i18n - Safe DOM Binding, Selects & Theme Sync', () => {
  it('syncs <html lang>, translates text/attributes/empty-states, and ignores innerHTML', () => {
    const { document } = parseHTML(`<!doctype html><html lang="ru"><body>
      <h1 data-i18n="title"></h1>
      <input id="inp" data-i18n-placeholder="domainPlaceholder">
      <button id="btn" data-i18n-title="options" data-i18n-aria-label="options"></button>
      <div id="chips" data-i18n-empty="noCurrenciesSelected"></div>
    </body></html>`);

    I18n.applyI18n('en', document);

    assert.equal(document.documentElement.getAttribute('lang'), 'en');
    assert.equal(document.querySelector('h1').textContent, 'Currency Converter');
    assert.match(document.getElementById('inp').getAttribute('placeholder'), /ebay\.com/);
    assert.equal(document.getElementById('btn').getAttribute('title'), 'Settings');
    assert.equal(document.getElementById('btn').getAttribute('aria-label'), 'Settings');
    assert.equal(
      document.getElementById('chips').getAttribute('data-empty-text'),
      'No currencies selected'
    );
  });

  it('populates localized target currency <select> options while preserving value', () => {
    const { document } = parseHTML('<!doctype html><html><body><select id="t"></select></body></html>');
    const select = document.getElementById('t');

    I18n.populateTargetCurrencySelect(select, 'en', 'EUR');
    assert.equal(select.querySelectorAll('option').length, 16);
    assert.equal(select.value, 'EUR');
    assert.match(select.querySelector('option[value="RUB"]').textContent, /Russian Ruble/);

    I18n.populateTargetCurrencySelect(select, 'ru', 'EUR');
    assert.equal(select.value, 'EUR');
    assert.match(select.querySelector('option[value="RUB"]').textContent, /Российский рубль/);
  });

  it('applies dark, light, and system themes using document.defaultView.matchMedia', () => {
    const { document, window } = parseHTML('<!doctype html><html><body></body></html>');
    let darkMatches = true;
    let changeHandler = null;
    window.matchMedia = () => ({
      get matches() {
        return darkMatches;
      },
      addEventListener(_evt, fn) {
        changeHandler = fn;
      },
      removeEventListener() {
        changeHandler = null;
      }
    });

    I18n.applyTheme('system', document);
    assert.equal(document.body.classList.contains('dark-theme'), true);

    darkMatches = false;
    changeHandler();
    assert.equal(document.body.classList.contains('dark-theme'), false);

    I18n.applyTheme('light', document);
    assert.equal(document.body.classList.contains('light-theme'), true);
    assert.equal(changeHandler, null);
  });
});
