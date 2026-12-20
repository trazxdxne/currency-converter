const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const Currencies = require('../src/shared/currencies.js');
const Storage = require('../src/shared/storage.js');
const Converter = require('../src/shared/converter.js');
const I18n = require('../src/shared/i18n.js');

const OPTIONS_HTML_PATH = path.join(__dirname, '..', 'src', 'options', 'options.html');

/**
 * @param {Record<string, any>} [initialSync]
 * @param {Record<string, any>} [initialLocal]
 * @param {boolean} [failSave]
 */
function createFakeStorage(initialSync = {}, initialLocal = {}, failSave = false) {
  /** @type {{ sync: Record<string, any>, local: Record<string, any> }} */
  const state = {
    sync: { ...initialSync },
    local: {
      rates: { ...Currencies.FALLBACK_RATES, USD: 1, RUB: 90, EUR: 0.9 },
      lastUpdated: Date.now(),
      rateSource: 'public_api',
      ...initialLocal
    }
  };
  /** @param {'sync' | 'local'} area */
  const makeArea = (area) => ({
    /** @param {string | string[] | null} [keys] */
    async get(keys) {
      if (keys === null || keys === undefined) return { ...state[area] };
      const list = Array.isArray(keys) ? keys : [keys];
      /** @type {Record<string, any>} */
      const out = {};
      for (const k of list) {
        if (k in state[area]) out[k] = state[area][k];
      }
      return out;
    },
    /** @param {Record<string, any>} patch */
    async set(patch) {
      if (failSave && area === 'sync') throw new Error('QUOTA_BYTES_PER_ITEM exceeded');
      Object.assign(state[area], patch);
    },
    /** @param {string | string[]} keys */
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete state[area][k];
    }
  });
  return {
    rawState: state,
    adapter: Storage.createStorage({
      sync: makeArea('sync'),
      local: makeArea('local'),
      onChanged: { addListener() {}, removeListener() {} }
    })
  };
}

/** @param {{ sync?: Record<string, any>, local?: Record<string, any>, failSave?: boolean, failSendMessage?: boolean }} [opts] */
function mountOptions({
  sync = { language: 'en' },
  local = {},
  failSave = false,
  failSendMessage = false
} = {}) {
  const Options = require('../src/options/options.js');
  const html = fs.readFileSync(OPTIONS_HTML_PATH, 'utf8');
  const { document, window } = /** @type {any} */ (parseHTML(html));
  if (!window.location) window.location = { hash: '' };
  const selectProto = Object.getPrototypeOf(document.createElement('select'));
  const origSelectDesc = Object.getOwnPropertyDescriptor(selectProto, 'value');
  if (origSelectDesc?.get && !origSelectDesc.set) {
    const getOrig = origSelectDesc.get;
    Object.defineProperty(selectProto, 'value', {
      configurable: true,
      get() {
        return getOrig.call(this) ?? this.querySelector('option')?.getAttribute('value') ?? '';
      },
      set(v) {
        I18n.setSelectValue(this, v);
      }
    });
  }
  const { rawState, adapter: storage } = createFakeStorage(sync, local, failSave);
  /** @type {any[]} */
  const messages = [];

  const runtime = {
    sendMessage(/** @type {any} */ msg, /** @type {any} */ cb) {
      messages.push(msg);
      if (failSendMessage) {
        return Promise.reject(new Error('Receiving end does not exist'));
      }
      if (cb) cb({ success: true });
      return Promise.resolve({ success: true });
    }
  };

  return {
    html,
    document,
    window,
    storage,
    rawState,
    messages,
    init: () =>
      Options.initOptions({
        document,
        window,
        storage,
        converter: Converter,
        i18n: I18n,
        currencies: Currencies,
        runtime,
        saveDebounceMs: 10
      })
  };
}

describe('CurrencyExt.options - HTML Hardening, Scanner Controls & Presets', () => {
  it('eliminates data-i18n-html sinks, secures external links, and renders password appId', async () => {
    const ctx = mountOptions({ local: { appId: 'local-secret-123' } });
    assert.equal(ctx.html.includes('data-i18n-html'), false);

    await ctx.init();

    const extLink = ctx.document.querySelector('a[target="_blank"]');
    assert.ok(extLink);
    assert.match(extLink.getAttribute('rel') || '', /noopener/);
    assert.match(extLink.getAttribute('rel') || '', /noreferrer/);

    const appId = ctx.document.getElementById('appId');
    assert.equal(appId.getAttribute('type'), 'password');
    assert.equal(appId.value, 'local-secret-123');

    const toggleBtn = ctx.document.getElementById('toggleAppIdBtn');
    toggleBtn.click();
    assert.equal(appId.getAttribute('type'), 'text');
    assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
    toggleBtn.click();
    assert.equal(appId.getAttribute('type'), 'password');
    assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  });

  it('refreshes rates ONLY when appId actually changes, storing appId in local storage', async () => {
    const ctx = mountOptions({ local: { appId: 'existing-key' } });
    await ctx.init();

    // Toggling rounding must NOT send refreshRates even when appId is populated
    const rounding = ctx.document.getElementById('rounding');
    rounding.value = '2';
    rounding.dispatchEvent(new ctx.window.Event('change'));
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(ctx.rawState.sync.appId, undefined);
    assert.equal(
      ctx.messages.some((m) => m.action === 'refreshRates'),
      false
    );

    // Changing appId saves to local storage and triggers refreshRates once
    const appId = ctx.document.getElementById('appId');
    appId.value = 'new-key-456';
    appId.dispatchEvent(new ctx.window.Event('input'));
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(ctx.rawState.local.appId, 'new-key-456');
    assert.equal(ctx.rawState.sync.appId, undefined);
    assert.equal(ctx.messages.filter((m) => m.action === 'refreshRates').length, 1);
  });

  it('separates Reset (15 default currencies) from Clear ([] converts nothing)', async () => {
    const ctx = mountOptions({ sync: { language: 'en', enabledCurrencies: ['USD'] } });
    await ctx.init();

    ctx.document.getElementById('presetClearBtn').click();
    await new Promise((r) => setTimeout(r, 30));

    let saved = await ctx.storage.getSettings();
    assert.deepEqual(saved.enabledCurrencies, []);
    assert.equal(ctx.document.querySelectorAll('#sourceCurrenciesChipsContainer .chip').length, 0);

    ctx.document.getElementById('presetResetBtn').click();
    await new Promise((r) => setTimeout(r, 30));

    saved = await ctx.storage.getSettings();
    assert.equal(saved.enabledCurrencies.length, 15);
    assert.deepEqual(saved.enabledCurrencies, [...Currencies.DEFAULT_ENABLED_CURRENCIES]);
  });

  it('persists minimumAmount and throttleMs and honors minimumAmount + multipliers in Live Sandbox', async () => {
    const ctx = mountOptions({
      sync: {
        language: 'en',
        targetCurrency: 'RUB',
        rounding: '0',
        minimumAmount: 0,
        throttleMs: 150
      }
    });
    await ctx.init();

    const liveInput = ctx.document.getElementById('liveTestInput');
    liveInput.value = '$1.5k';
    liveInput.dispatchEvent(new ctx.window.Event('input'));
    assert.equal(ctx.document.getElementById('livePreviewTarget').textContent, '135 000 ₽');

    const minInput = ctx.document.getElementById('minimumAmount');
    const throttleSelect = ctx.document.getElementById('throttleMs');
    minInput.value = '25';
    minInput.dispatchEvent(new ctx.window.Event('input'));
    throttleSelect.value = '300';
    throttleSelect.dispatchEvent(new ctx.window.Event('change'));

    liveInput.value = '$10';
    liveInput.dispatchEvent(new ctx.window.Event('input'));

    // $10 is below minimumAmount=25: inline preview stays unconverted ('$10')
    assert.equal(ctx.document.getElementById('livePriceSpan').textContent, '$10');

    await new Promise((r) => setTimeout(r, 30));
    const saved = await ctx.storage.getSettings();
    assert.equal(saved.minimumAmount, 25);
    assert.equal(saved.throttleMs, 300);
  });
});

describe('CurrencyExt.options - WAI-ARIA Keyboard Tabs & Autosave Error Recovery', () => {
  it('supports ArrowRight, ArrowLeft, Home, and End keyboard navigation on the tablist', async () => {
    const ctx = mountOptions();
    await ctx.init();

    const tabGeneral = ctx.document.getElementById('tab-general');
    const tabFormatting = ctx.document.getElementById('tab-formatting');
    const tabSites = ctx.document.getElementById('tab-sites');

    const press = (/** @type {any} */ el, /** @type {string} */ key) => {
      const evt = new ctx.window.Event('keydown', { bubbles: true, cancelable: true });
      evt.key = key;
      el.dispatchEvent(evt);
    };

    press(tabGeneral, 'ArrowRight');
    assert.equal(tabFormatting.getAttribute('aria-selected'), 'true');
    assert.equal(tabFormatting.getAttribute('tabindex'), '0');
    assert.equal(tabGeneral.getAttribute('tabindex'), '-1');
    assert.equal(
      ctx.document.getElementById('panel-formatting').classList.contains('active'),
      true
    );

    press(tabFormatting, 'End');
    assert.equal(tabSites.getAttribute('aria-selected'), 'true');

    press(tabSites, 'Home');
    assert.equal(tabGeneral.getAttribute('aria-selected'), 'true');

    press(tabGeneral, 'ArrowLeft');
    assert.equal(tabSites.getAttribute('aria-selected'), 'true');
  });

  it('surfaces saveFailed state when storage.saveSettings throws instead of hanging on Saving', async () => {
    const ctx = mountOptions({ sync: { language: 'en' }, failSave: true });
    await ctx.init();

    const rounding = ctx.document.getElementById('rounding');
    rounding.value = '2';
    rounding.dispatchEvent(new ctx.window.Event('change'));
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(ctx.document.getElementById('saveStatusText').textContent, 'Failed to save');
    assert.equal(ctx.document.getElementById('optionsSaveIndicator').dataset.state, 'error');
  });

  it('catches runtime.sendMessage rejections on updateAlarm and refreshRates and reports error state', async () => {
    const ctx = mountOptions({
      sync: { language: 'en', refreshInterval: 60 },
      local: { appId: 'old-key' },
      failSendMessage: true
    });
    await ctx.init();

    const interval = ctx.document.getElementById('refreshInterval');
    interval.value = '15';
    interval.dispatchEvent(new ctx.window.Event('change'));
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(ctx.document.getElementById('optionsSaveIndicator').dataset.state, 'error');
    assert.equal(ctx.document.getElementById('saveStatusText').textContent, 'Failed to save');

    const appId = ctx.document.getElementById('appId');
    appId.value = 'new-key';
    appId.dispatchEvent(new ctx.window.Event('input'));
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(ctx.document.getElementById('optionsSaveIndicator').dataset.state, 'error');
    assert.equal(ctx.document.getElementById('saveStatusText').textContent, 'Failed to save');
  });

  it('manages domain chips, custom currencies, presets, separator conflict guards, and language/theme switches', async () => {
    const ctx = mountOptions({
      sync: {
        language: 'ru',
        ignoredSites: ['initial.org'],
        customCurrencies: [{ code: 'RSD', symbol: 'дин' }]
      },
      local: { targetOptionsTab: 'sites' }
    });
    await ctx.init();

    // Consumed transient tab opened Tab 3
    assert.equal(ctx.document.getElementById('tab-sites').getAttribute('aria-selected'), 'true');

    // Domain chip add (click + Enter) and remove
    const domainInput = ctx.document.getElementById('newDomainInput');
    domainInput.value = 'https://www.amazon.de/gp/goldbox';
    ctx.document.getElementById('addDomainBtn').click();
    domainInput.value = 'booking.com';
    const enterEvt = new ctx.window.Event('keydown', { bubbles: true, cancelable: true });
    enterEvt.key = 'Enter';
    domainInput.dispatchEvent(enterEvt);
    assert.equal(ctx.document.querySelectorAll('#domainChipsContainer .chip').length, 3);
    ctx.document.querySelector('#domainChipsContainer .chip-remove').click();
    assert.equal(ctx.document.querySelectorAll('#domainChipsContainer .chip').length, 2);

    // Custom currency add, edit, and remove
    ctx.document.getElementById('addCurrencyBtn').click();
    const rows = ctx.document.querySelectorAll('#customCurrenciesList .currency-row');
    assert.equal(rows.length, 2);
    rows[1].querySelector('.curr-code').value = 'VND';
    rows[1].querySelector('.curr-sym').value = '₫';
    rows[1].querySelector('.curr-sym').dispatchEvent(new ctx.window.Event('input'));
    rows[0].querySelector('.btn-remove-curr').click();
    assert.equal(ctx.document.querySelectorAll('#customCurrenciesList .currency-row').length, 1);

    // Source currency dropdown, manual input, presets (Popular + All), and chip remove
    ctx.document.getElementById('presetPopularBtn').click();
    assert.equal(ctx.document.querySelectorAll('#sourceCurrenciesChipsContainer .chip').length, 4);
    const srcSelect = ctx.document.getElementById('sourceCurrenciesSelect');
    srcSelect.value = 'KZT';
    srcSelect.dispatchEvent(new ctx.window.Event('change'));
    const manualInput = ctx.document.getElementById('manualCurrencyInput');
    manualInput.value = 'VND';
    ctx.document.getElementById('addSourceCurrencyBtn').click();
    assert.equal(ctx.document.querySelectorAll('#sourceCurrenciesChipsContainer .chip').length, 6);
    ctx.document.querySelector('#sourceCurrenciesChipsContainer .chip-remove').click();
    ctx.document.getElementById('presetAllBtn').click();
    assert.ok(ctx.document.querySelectorAll('#sourceCurrenciesChipsContainer .chip').length >= 25);

    // Separator conflict prevention ('.' with '.' flips the other to ',')
    const tSep = ctx.document.getElementById('thousandSeparator');
    const dSep = ctx.document.getElementById('decimalSeparator');
    dSep.value = '.';
    dSep.dispatchEvent(new ctx.window.Event('change'));
    tSep.value = '.';
    tSep.dispatchEvent(new ctx.window.Event('change'));
    assert.equal(dSep.value, ',');
    dSep.value = ',';
    tSep.value = ',';
    tSep.dispatchEvent(new ctx.window.Event('change'));
    assert.equal(dSep.value, '.');

    // Display mode replace, theme, language, targetCurrency, refreshInterval, and sandbox edge cases
    const modeReplace = ctx.document.getElementById('modeReplace');
    modeReplace.checked = true;
    ctx.document.getElementById('modeAppend').checked = false;
    modeReplace.dispatchEvent(new ctx.window.Event('change'));

    const theme = ctx.document.getElementById('theme');
    theme.value = 'dark';
    theme.dispatchEvent(new ctx.window.Event('change'));
    assert.equal(ctx.document.body.classList.contains('dark-theme'), true);

    const lang = ctx.document.getElementById('language');
    lang.value = 'en';
    lang.dispatchEvent(new ctx.window.Event('change'));
    assert.equal(ctx.document.documentElement.getAttribute('lang'), 'en');

    const interval = ctx.document.getElementById('refreshInterval');
    interval.value = '15';
    interval.dispatchEvent(new ctx.window.Event('change'));

    const liveInput = ctx.document.getElementById('liveTestInput');
    liveInput.value = '';
    liveInput.dispatchEvent(new ctx.window.Event('input'));
    assert.equal(ctx.document.getElementById('livePriceSpan').textContent, '—');

    liveInput.value = '500';
    liveInput.dispatchEvent(new ctx.window.Event('input'));
    assert.match(ctx.document.getElementById('livePreviewSrc').textContent, /Include a currency/);

    // Disabled currency & invalid input branches in Live Sandbox
    ctx.document.getElementById('presetPopularBtn').click();
    liveInput.value = '500 KZT';
    liveInput.dispatchEvent(new ctx.window.Event('input'));
    assert.match(ctx.document.getElementById('livePreviewSrc').textContent, /KZT is disabled/);

    liveInput.value = 'not-a-price';
    liveInput.dispatchEvent(new ctx.window.Event('input'));
    assert.match(ctx.document.getElementById('livePreviewSrc').textContent, /Invalid amount/);

    // Manual currency Enter key & decimalSeparator conflict check & hashchange
    manualInput.value = 'SEK';
    const manualEnter = new ctx.window.Event('keydown', { bubbles: true, cancelable: true });
    manualEnter.key = 'Enter';
    manualInput.dispatchEvent(manualEnter);

    tSep.value = '.';
    dSep.value = '.';
    dSep.dispatchEvent(new ctx.window.Event('change'));
    assert.equal(tSep.value, ',');
    tSep.value = ',';
    dSep.value = ',';
    dSep.dispatchEvent(new ctx.window.Event('change'));
    assert.equal(tSep.value, '.');

    ctx.window.location.hash = '#formatting';
    ctx.window.dispatchEvent(new ctx.window.Event('hashchange'));
    assert.equal(
      ctx.document.getElementById('tab-formatting').getAttribute('aria-selected'),
      'true'
    );

    await new Promise((r) => setTimeout(r, 30));
    assert.equal(
      ctx.messages.some((m) => m.action === 'updateAlarm' && m.interval === 15),
      true
    );
  });
});
