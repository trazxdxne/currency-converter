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

function createFakeStorage(initialSync = {}, initialLocal = {}) {
  const state = {
    sync: { ...initialSync },
    local: {
      rates: { ...Currencies.FALLBACK_RATES, USD: 1, RUB: 90, EUR: 0.9 },
      lastUpdated: Date.now() - 120_000,
      rateSource: 'public_api',
      ...initialLocal
    }
  };
  const listeners = new Set();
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
      const changes = {};
      for (const [k, v] of Object.entries(patch)) {
        changes[k] = { oldValue: state[area][k], newValue: v };
        state[area][k] = v;
      }
      for (const fn of listeners) fn(changes, area);
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete state[area][k];
    }
  });
  return Storage.createStorage({
    sync: makeArea('sync'),
    local: makeArea('local'),
    onChanged: {
      addListener: (fn) => listeners.add(fn),
      removeListener: (fn) => listeners.delete(fn)
    }
  });
}

function mountPopup({
  sync = { language: 'en' },
  local = {},
  activeTabs = [{ id: 7, url: 'https://www.ebay.com/itm/42' }],
  pageDomainReply = null,
  clipboardWrite = async () => {},
  clipboardRead = async () => '',
  refreshResponse = { success: true }
} = {}) {
  const Popup = require('../src/popup/popup.js');
  const html = fs.readFileSync(POPUP_HTML_PATH, 'utf8');
  const { document, window } = parseHTML(html);
  const storage = createFakeStorage(sync, local);
  let openedOptions = 0;
  let lastError = null;

  const runtime = {
    get lastError() {
      return lastError;
    },
    openOptionsPage() {
      openedOptions += 1;
    },
    sendMessage(msg, cb) {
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
    sendMessage(_tabId, msg, cb) {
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
  it('syncs Current Website Pause/Resume card two-way with settings.ignoredSites and version v2.5', async () => {
    const ctx = mountPopup({
      sync: { language: 'en', ignoredSites: [] },
      activeTabs: [{ id: 10, url: 'https://shop.ebay.com/deals' }]
    });
    await ctx.init();

    assert.equal(ctx.document.querySelector('.version-badge').textContent.trim(), 'v2.5');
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
    assert.equal(fallbackCtx.document.getElementById('currentSiteDomain').textContent, 'smile.amazon.com');
    assert.equal(fallbackCtx.document.getElementById('currentSiteBadge').textContent, 'Paused');

    const sysCtx = mountPopup({
      sync: { language: 'en' },
      activeTabs: [{ id: 1, url: 'chrome://extensions/' }]
    });
    await sysCtx.init();
    assert.equal(sysCtx.document.getElementById('currentSiteBadge').textContent, 'Not Supported');
    assert.equal(sysCtx.document.getElementById('toggleSiteBtn').disabled, true);
  });

  it('opens Options via runtime.openOptionsPage() after storing transient tab key', async () => {
    const ctx = mountPopup();
    await ctx.init();

    ctx.document.getElementById('optionsBtn').click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(ctx.getOpenedOptions(), 1);
    assert.equal(await ctx.storage.consumeTargetOptionsTab(), 'general');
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
      clipboardWrite: async (text) => {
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
    assert.equal(failCtx.document.getElementById('lastUpdated').textContent, 'Failed to update rates');
  });
});
