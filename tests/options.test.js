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

function createFakeStorage(initialSync = {}, initialLocal = {}, failSave = false) {
  const state = {
    sync: { ...initialSync },
    local: {
      rates: { ...Currencies.FALLBACK_RATES, USD: 1, RUB: 90, EUR: 0.9 },
      lastUpdated: Date.now(),
      rateSource: 'public_api',
      ...initialLocal
    }
  };
  const makeArea = (area) => ({
    async get(keys) {
      if (keys === null || keys === undefined) return { ...state[area] };
      const list = Array.isArray(keys) ? keys : [keys];
      const out = {};
      for (const k of list) {
        if (k in state[area]) out[k] = state[area][k];
      }
      return out;
    },
    async set(patch) {
      if (failSave && area === 'sync') throw new Error('QUOTA_BYTES_PER_ITEM exceeded');
      Object.assign(state[area], patch);
    },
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

function mountOptions({ sync = { language: 'en' }, local = {}, failSave = false } = {}) {
  const Options = require('../src/options/options.js');
  const html = fs.readFileSync(OPTIONS_HTML_PATH, 'utf8');
  const { document, window } = parseHTML(html);
  const { rawState, adapter: storage } = createFakeStorage(sync, local, failSave);
  const messages = [];

  const runtime = {
    sendMessage(msg, cb) {
      messages.push(msg);
      if (cb) cb({ success: true });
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
    assert.equal(
      ctx.messages.filter((m) => m.action === 'refreshRates').length,
      1
    );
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
      sync: { language: 'en', targetCurrency: 'RUB', rounding: '0', minimumAmount: 0, throttleMs: 150 }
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

    const press = (el, key) => {
      const evt = new ctx.window.Event('keydown', { bubbles: true, cancelable: true });
      evt.key = key;
      el.dispatchEvent(evt);
    };

    press(tabGeneral, 'ArrowRight');
    assert.equal(tabFormatting.getAttribute('aria-selected'), 'true');
    assert.equal(tabFormatting.getAttribute('tabindex'), '0');
    assert.equal(tabGeneral.getAttribute('tabindex'), '-1');
    assert.equal(ctx.document.getElementById('panel-formatting').classList.contains('active'), true);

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
});
