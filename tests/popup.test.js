const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const Currencies = require('../src/shared/currencies.js');
const Storage = require('../src/shared/storage.js');
const Converter = require('../src/shared/converter.js');
const I18n = require('../src/shared/i18n.js');

const POPUP_HTML_PATH = path.join(__dirname, '..', 'src', 'popup', 'popup.html');

/** @param {Record<string, any>} [initialSync] @param {Record<string, any>} [initialLocal] */
function createFakeStorage(initialSync = {}, initialLocal = {}) {
  /** @type {{ sync: Record<string, any>, local: Record<string, any> }} */
  const state = {
    sync: { ...initialSync },
    local: {
      rates: { ...Currencies.FALLBACK_RATES, USD: 1, RUB: 90, EUR: 0.9 },
      lastUpdated: Date.now() - 120_000,
      rateSource: 'public_api',
      ...initialLocal
    }
  };
  /** @type {Set<any>} */
  const listeners = new Set();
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
      /** @type {Record<string, any>} */
      const changes = {};
      for (const [k, v] of Object.entries(patch)) {
        changes[k] = { oldValue: state[area][k], newValue: v };
        state[area][k] = v;
      }
      for (const fn of listeners) fn(changes, area);
    },
    /** @param {string | string[]} keys */
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete state[area][k];
    }
  });
  return Storage.createStorage({
    sync: makeArea('sync'),
    local: makeArea('local'),
    onChanged: {
      addListener: (/** @type {any} */ fn) => listeners.add(fn),
      removeListener: (/** @type {any} */ fn) => listeners.delete(fn)
    }
  });
}

/** @param {Record<string, any>} [opts] */
function mountPopup({
  sync = { language: 'en' },
  local = {},
  activeTabs = [{ id: 7, url: 'https://www.ebay.com/itm/42' }],
  pageDomainReply = null,
  clipboardWrite = async (/** @type {string} */ _text) => {},
  clipboardRead = async () => '',
  refreshResponse = { success: true },
  manifestVersion = '3.0.0'
} = {}) {
  const Popup = require('../src/popup/popup.js');
  const html = fs.readFileSync(POPUP_HTML_PATH, 'utf8');
  const { document, window } = /** @type {any} */ (parseHTML(html));
  const storage = createFakeStorage(sync, local);
  let openedOptions = 0;
  /** @type {{ message: string } | null} */
  let lastError = null;

  const runtime = {
    get lastError() {
      return lastError;
    },
    getManifest() {
      return { version: manifestVersion };
    },
    openOptionsPage() {
      openedOptions += 1;
    },
    sendMessage(/** @type {any} */ msg, /** @type {any} */ cb) {
      if (msg.action === 'refreshRates') {
        if (refreshResponse instanceof Error) {
          lastError = { message: refreshResponse.message };
          cb(undefined);
          lastError = null;
        } else {
          cb(refreshResponse);
        }
      }
    }
  };

  const tabs = {
    async query() {
      return activeTabs;
    },
    sendMessage(/** @type {number} */ _tabId, /** @type {any} */ msg, /** @type {any} */ cb) {
      if (msg.action === 'getPageDomain') {
        if (pageDomainReply instanceof Error || pageDomainReply === null) {
          lastError = { message: 'No receiving end' };
          cb(undefined);
          lastError = null;
        } else {
          cb({ domain: pageDomainReply });
        }
      }
    }
  };

  const clipboard = {
    writeText: clipboardWrite,
    readText: clipboardRead
  };

  return {
    Popup,
    document,
    window,
    storage,
    getOpenedOptions: () => openedOptions,
    init: () =>
      Popup.initPopup({
        document,
        window,
        storage,
        converter: Converter,
        i18n: I18n,
        currencies: Currencies,
        runtime,
        tabs,
        clipboard
      })
  };
}

describe('CurrencyExt.popup - Per-Site Pause Card & Permission-Trimmed Navigation', () => {
  it('syncs Current Website Pause/Resume card two-way with settings.ignoredSites and dynamic manifest version', async () => {
    const ctx = mountPopup({
      sync: { language: 'en', ignoredSites: [] },
      activeTabs: [{ id: 10, url: 'https://shop.ebay.com/deals' }],
      manifestVersion: '3.0.0'
    });
    await ctx.init();

    assert.equal(ctx.document.querySelector('.version-badge').textContent.trim(), 'v3.0.0');
    assert.equal(ctx.document.getElementById('rateAttributionLink').hidden, false);
    assert.equal(ctx.document.getElementById('currentSiteDomain').textContent, 'shop.ebay.com');
    assert.equal(ctx.document.getElementById('currentSiteBadge').textContent, 'Active');
    assert.equal(ctx.document.getElementById('toggleSiteBtn').textContent.trim(), 'Pause');

    // Click Pause -> adds shop.ebay.com to ignoredSites
    ctx.document.getElementById('toggleSiteBtn').click();
    await new Promise((r) => setTimeout(r, 15));

    let saved = await ctx.storage.getSettings();
    assert.deepEqual(saved.ignoredSites, ['shop.ebay.com']);
    assert.equal(ctx.document.getElementById('currentSiteBadge').textContent, 'Paused');
    assert.equal(ctx.document.getElementById('toggleSiteBtn').textContent.trim(), 'Resume');

    // Click Resume -> removes shop.ebay.com
    ctx.document.getElementById('toggleSiteBtn').click();
    await new Promise((r) => setTimeout(r, 15));

    saved = await ctx.storage.getSettings();
    assert.deepEqual(saved.ignoredSites, []);
    assert.equal(ctx.document.getElementById('currentSiteBadge').textContent, 'Active');
  });

  it('falls back to content-script getPageDomain when tab.url is omitted and marks system tabs unsupported', async () => {
    const fallbackCtx = mountPopup({
      sync: { language: 'en', ignoredSites: ['amazon.com'] },
      activeTabs: [{ id: 12 }],
      pageDomainReply: 'smile.amazon.com'
    });
    await fallbackCtx.init();
    assert.equal(
      fallbackCtx.document.getElementById('currentSiteDomain').textContent,
      'smile.amazon.com'
    );
    assert.equal(fallbackCtx.document.getElementById('currentSiteBadge').textContent, 'Paused');

    const sysCtx = mountPopup({
      sync: { language: 'en' },
      activeTabs: [{ id: 1, url: 'chrome://extensions/' }]
    });
    await sysCtx.init();
    assert.equal(sysCtx.document.getElementById('currentSiteBadge').textContent, 'Not Supported');
    assert.equal(sysCtx.document.getElementById('toggleSiteBtn').disabled, true);

    const noReceiverCtx = mountPopup({
      sync: { language: 'en' },
      activeTabs: [{ id: 99 }],
      pageDomainReply: null
    });
    await noReceiverCtx.init();
    assert.equal(
      noReceiverCtx.document.getElementById('currentSiteBadge').textContent,
      'Not Supported'
    );
    assert.deepEqual(await sysCtx.Popup.resolveActiveSite(null, null, sysCtx.storage), {
      kind: 'system',
      domain: null
    });
  });

  it('opens Options via runtime.openOptionsPage() after storing transient tab key', async () => {
    const ctx = mountPopup();
    await ctx.init();

    ctx.document.getElementById('optionsBtn').click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(ctx.getOpenedOptions(), 1);
    assert.equal(await ctx.storage.consumeTargetOptionsTab(), 'general');

    ctx.document.getElementById('rateSource').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctx.getOpenedOptions(), 2);
    assert.equal(await ctx.storage.consumeTargetOptionsTab(), 'sites');
  });
});

describe('CurrencyExt.popup - Quick Calculator Multipliers, Awaited Copy & Error Handling', () => {
  it('evaluates multipliers ($1.5k) and swap direction via CurrencyExt.converter', async () => {
    const ctx = mountPopup({ sync: { language: 'en', targetCurrency: 'RUB', rounding: '0' } });
    await ctx.init();

    const input = ctx.document.getElementById('calcInput');
    input.value = '$1.5k';
    input.dispatchEvent(new ctx.window.Event('input'));

    assert.equal(ctx.document.getElementById('calcResult').textContent, '135 000 ₽');
    assert.equal(ctx.document.getElementById('calcRateHint').textContent, '1 USD = 90.00 RUB');

    ctx.document.getElementById('calcSwapBtn').click();
    input.value = '9000';
    input.dispatchEvent(new ctx.window.Event('input'));
    assert.equal(ctx.document.getElementById('calcSwapText').textContent, 'RUB → USD');
    assert.equal(ctx.document.getElementById('calcResult').textContent, '$100');
  });

  it('awaits clipboard writes and shows error state when clipboard rejects or refresh fails', async () => {
    let copiedText = null;
    const okCtx = mountPopup({
      sync: { language: 'en' },
      clipboardWrite: async (/** @type {string} */ text) => {
        copiedText = text;
      }
    });
    await okCtx.init();
    okCtx.document.getElementById('calcCopyBtn').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(copiedText, '9 000 ₽');
    assert.equal(okCtx.document.getElementById('copyBtnText').textContent, 'Copied!');

    const failCtx = mountPopup({
      sync: { language: 'en' },
      clipboardWrite: async () => {
        throw new Error('Clipboard blocked');
      },
      refreshResponse: new Error('Service worker unreachable')
    });
    await failCtx.init();
    failCtx.document.getElementById('calcCopyBtn').click();
    failCtx.document.getElementById('refreshBtn').click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(failCtx.document.getElementById('copyBtnText').textContent, 'Failed');
    assert.equal(
      failCtx.document.getElementById('lastUpdated').textContent,
      'Failed to update rates'
    );
  });

  it('handles global toggle, target currency switch, presets, paste, and successful rate refresh', async () => {
    const ctx = mountPopup({
      sync: { language: 'en', targetCurrency: 'RUB', enabled: true },
      local: { lastUpdated: 0 },
      clipboardRead: async () => '  250 EUR  ',
      refreshResponse: { success: true }
    });
    const selectProto = Object.getPrototypeOf(ctx.document.createElement('select'));
    if (!Object.getOwnPropertyDescriptor(selectProto, 'value')?.set) {
      Object.defineProperty(selectProto, 'value', {
        configurable: true,
        get() {
          return this.querySelector('option[selected]')?.getAttribute('value') ?? '';
        },
        set(v) {
          I18n.setSelectValue(this, v);
        }
      });
    }

    await ctx.init();
    assert.equal(ctx.document.getElementById('lastUpdated').textContent, 'Never updated');

    // Global toggle off updates site badge to Disabled globally
    const toggle = ctx.document.getElementById('toggleEnabled');
    toggle.checked = false;
    toggle.dispatchEvent(new ctx.window.Event('change'));
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctx.document.getElementById('currentSiteBadge').textContent, 'Disabled globally');

    // Target currency switch updates brand badge and recalculates
    const targetSelect = ctx.document.getElementById('popupTargetCurrency');
    targetSelect.value = 'USD';
    targetSelect.dispatchEvent(new ctx.window.Event('change'));
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctx.document.getElementById('brandBadge').textContent, '$');

    // Preset pill and paste button
    ctx.document.querySelector('.preset-pill[data-preset="25"]').click();
    assert.equal(ctx.document.getElementById('calcInput').value, '25');

    ctx.document.getElementById('calcPasteBtn').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctx.document.getElementById('calcInput').value, '250 EUR');

    // Empty input resets result to dash
    ctx.document.getElementById('calcInput').value = '';
    ctx.document.getElementById('calcInput').dispatchEvent(new ctx.window.Event('input'));
    assert.equal(ctx.document.getElementById('calcResult').textContent, '—');

    // Refresh rates success path
    await ctx.storage.saveRates({ ...Currencies.FALLBACK_RATES, USD: 1, RUB: 95 }, 'fawazahmed0');
    ctx.document.getElementById('refreshBtn').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.match(ctx.document.getElementById('lastUpdated').textContent, /just now/i);
    assert.equal(ctx.document.getElementById('rateAttributionLink').hidden, true);
    assert.equal(ctx.document.getElementById('syncErrorBanner').hidden, true);

    // Warning banner rendered when lastRateError is stored or refresh returns fallback warning
    const warnCtx = mountPopup({
      sync: { language: 'en' },
      local: { lastRateError: { code: 'http_429', provider: 'currencyapi' } },
      refreshResponse: { success: true, source: 'cache', error: 'http_429' }
    });
    await warnCtx.init();
    assert.equal(warnCtx.document.getElementById('syncErrorBanner').hidden, false);
    assert.match(warnCtx.document.getElementById('syncErrorText').textContent, /429/);

    // Trigger refresh returning fallback warning and verify banner stays visible
    warnCtx.document.getElementById('refreshBtn').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(warnCtx.document.getElementById('syncErrorBanner').hidden, false);

    // Refresh returning structured failure shows error dot and message
    const failStatusCtx = mountPopup({
      sync: { language: 'en' },
      refreshResponse: { success: false, error: 'timeout' }
    });
    await failStatusCtx.init();
    failStatusCtx.document.getElementById('refreshBtn').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(
      failStatusCtx.document.getElementById('syncStatusDot').className,
      'status-dot status-dot-error'
    );
    assert.match(failStatusCtx.document.getElementById('syncErrorText').textContent, /timed out/i);

    // Empty clipboard / throwing clipboard read handled cleanly
    const noClipCtx = mountPopup({
      sync: { language: 'en' },
      clipboardRead: async () => {
        throw new Error('denied');
      }
    });
    await noClipCtx.init();
    noClipCtx.document.getElementById('calcPasteBtn').click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(noClipCtx.document.getElementById('calcInput').value, '100');
  });
});
