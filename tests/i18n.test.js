const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const I18n = require('../src/shared/i18n.js');

/** @param {string} html @returns {{ window: any, document: any }} */
function parseHTML(html) {
  const { window } = new JSDOM(html);
  return { window, document: window.document };
}

describe('CurrencyExt.i18n - Dictionary Parity & Neutral Copy', () => {
  it('maintains 100% RU/EN key parity with non-empty string values', () => {
    const ruKeys = Object.keys(I18n.DICTIONARIES.ru).sort();
    const enKeys = Object.keys(I18n.DICTIONARIES.en).sort();
    assert.deepEqual(ruKeys, enKeys);
    assert.ok(ruKeys.length >= 85);

    const ruDict = /** @type {Record<string, string>} */ (I18n.DICTIONARIES.ru);
    const enDict = /** @type {Record<string, string>} */ (I18n.DICTIONARIES.en);
    for (const key of ruKeys) {
      assert.equal(typeof ruDict[key], 'string', `RU ${key}`);
      assert.equal(typeof enDict[key], 'string', `EN ${key}`);
      assert.ok(ruDict[key].length > 0, `Empty RU ${key}`);
      assert.ok(enDict[key].length > 0, `Empty EN ${key}`);
    }
  });

  it('uses target-currency-neutral header titles, Sentence case badges, and no trailing colons on core labels', () => {
    assert.equal(/рубл/i.test(I18n.DICTIONARIES.ru.title), false);
    assert.equal(/рубл/i.test(I18n.DICTIONARIES.ru.nearest), false);
    assert.equal(/автоперевод/i.test(I18n.DICTIONARIES.ru.autoInPage), false);
    assert.equal(I18n.DICTIONARIES.en.providerBadgeAuto, 'Auto');
    assert.equal(I18n.DICTIONARIES.ru.providerBadgeAuto, 'Авто');
    assert.equal(I18n.DICTIONARIES.en.targetCurrencyLabel.endsWith(':'), false);
    assert.equal(I18n.DICTIONARIES.ru.targetCurrencyLabel.endsWith(':'), false);
    assert.match(I18n.t('en', 'removeItemAria', { item: 'ebay.com' }), /Remove ebay\.com/);
  });

  it('formats localized relative timestamps and rate sources without hardcoded UI strings', () => {
    const now = 1_700_000_000_000;
    assert.equal(I18n.formatRelativeTime(0, 'en', now), I18n.t('en', 'neverUpdated'));
    assert.match(I18n.formatRelativeTime(now - 15_000, 'en', now), /just now/i);
    assert.match(I18n.formatRelativeTime(now - 5 * 60_000, 'ru', now), /5/);
    assert.match(I18n.formatRelativeTime(now - 3 * 3_600_000, 'en', now), /3h/);
    assert.ok(I18n.formatRelativeTime(now - 48 * 3_600_000, 'ru', now).length > 5);

    assert.match(I18n.formatRateSource('openexchangerates', 'en'), /OpenExchangeRates/);
    assert.match(I18n.formatRateSource('fawazahmed0', 'en'), /fawazahmed0/);
    assert.match(I18n.formatRateSource('frankfurter_v2', 'ru'), /Frankfurter v2/);
    assert.match(I18n.formatRateSource('cbr_daily', 'ru'), /ЦБ РФ/);
    assert.match(I18n.formatRateSource('currencyapi', 'en'), /CurrencyAPI/);
    assert.match(I18n.formatRateSource('custom', 'en'), /Custom API/);
    assert.match(I18n.formatRateSource('public_api', 'ru'), /Open\.er-api/);
    assert.match(I18n.formatRateSource('backup_api', 'en'), /ExchangeRate-API/);
    assert.match(I18n.formatRateSource('cache', 'ru'), /Кэш/i);
    assert.match(I18n.formatRateSource('unknown_provider', 'en'), /fallback/i);
    assert.match(I18n.formatSyncError('http_401', 'en'), /API key/);
    assert.match(I18n.formatSyncError('http_error', 'en', 502), /502/);
    assert.match(I18n.formatSyncError('permission_required', 'ru'), /доступ/i);
    assert.match(I18n.formatSyncError('disallowed_host', 'en'), /private network/i);
    assert.match(I18n.formatSyncError('invalid_auth_header', 'en'), /header/i);
    assert.equal(I18n.formatCadence('24h', 'ru'), '24 ч');
    assert.equal(I18n.formatCadence('24h / 5m', 'ru'), '24 ч / 5 мин');
    assert.equal(I18n.formatCadence('24h / 5m', 'en'), '24h / 5m');
    assert.equal(I18n.formatCadence('', 'ru'), '');
    assert.equal(I18n.t('ru', 'nonExistentKey'), 'nonExistentKey');
    assert.equal(/** @type {any} */ (I18n).getTranslation, undefined);
    assert.equal(/** @type {any} */ (globalThis).CurrencyI18n, undefined);
  });
});

describe('CurrencyExt.i18n - Safe DOM Binding, Selects & Theme Sync', () => {
  it('syncs <html lang>, translates text/attributes/empty-states, and ignores innerHTML', () => {
    const { document } = /** @type {any} */ (
      parseHTML(`<!doctype html><html lang="ru"><body>
      <h1 data-i18n="title"></h1>
      <input id="inp" data-i18n-placeholder="domainPlaceholder">
      <button id="btn" data-i18n-title="options" data-i18n-aria-label="options"></button>
      <div id="chips" data-i18n-empty="noCurrenciesSelected"></div>
    </body></html>`)
    );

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
    const { document } = /** @type {any} */ (
      parseHTML('<!doctype html><html><body><select id="t"></select></body></html>')
    );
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
    const { document, window } = /** @type {any} */ (
      parseHTML('<!doctype html><html><body></body></html>')
    );
    let darkMatches = true;
    /** @type {any} */
    let changeHandler = null;
    window.matchMedia = () => ({
      get matches() {
        return darkMatches;
      },
      addEventListener(/** @type {string} */ _evt, /** @type {any} */ fn) {
        changeHandler = fn;
      },
      removeEventListener() {
        changeHandler = null;
      }
    });

    I18n.applyTheme('system', document);
    assert.equal(document.body.classList.contains('dark-theme'), true);
    assert.equal(document.documentElement.classList.contains('dark'), true);
    assert.equal(document.documentElement.style.colorScheme, 'dark');

    darkMatches = false;
    changeHandler();
    assert.equal(document.body.classList.contains('dark-theme'), false);
    assert.equal(document.documentElement.classList.contains('dark'), false);
    assert.equal(document.documentElement.style.colorScheme, 'light');

    I18n.applyTheme('light', document);
    assert.equal(document.body.classList.contains('light-theme'), true);
    assert.equal(document.documentElement.classList.contains('dark'), false);
    assert.equal(changeHandler, null);

    I18n.applyTheme('dark', document);
    assert.equal(document.body.classList.contains('dark-theme'), true);
    assert.equal(document.documentElement.classList.contains('dark'), true);
    assert.equal(document.body.classList.contains('light-theme'), false);

    const btnInput = document.createElement('input');
    btnInput.type = 'button';
    btnInput.setAttribute('data-i18n', 'copy');
    document.body.appendChild(btnInput);
    I18n.applyI18n('en', document);
    assert.equal(btnInput.value, 'Copy');

    // Null/missing root guards
    I18n.applyI18n('en', null);
    I18n.applyTheme('dark', null);
    I18n.setSelectValue(null, 'RUB');
    I18n.populateTargetCurrencySelect(null, 'en', 'RUB');
  });
});
