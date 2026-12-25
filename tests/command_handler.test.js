const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const CommandHandler = require('../src/background/command_handler.js');
const StorageModule = require('../src/shared/storage.js');

/**
 * @param {Record<string, any>} initialSettings
 */
function createFakeStorage(initialSettings = {}) {
  let state = StorageModule.normalizeSettingsRecord(initialSettings);
  return {
    get state() {
      return state;
    },
    api: {
      async getSettings() {
        return state;
      },
      /** @param {Record<string, any>} patch */
      async saveSettings(patch) {
        state = StorageModule.normalizeSettingsRecord({ ...state, ...patch });
      },
      normalizeDomain: StorageModule.normalizeDomain,
      toggleSiteForMode: StorageModule.toggleSiteForMode
    }
  };
}

describe('CurrencyExt.commandHandler', () => {
  it('toggles displayMode between append and replace', async () => {
    const fake = createFakeStorage({ displayMode: 'append' });
    const handler = CommandHandler.create({ storage: fake.api });

    const r1 = await handler.handleCommand('toggle-display-mode');
    assert.deepEqual(r1, { handled: true, displayMode: 'replace' });
    assert.equal(fake.state.displayMode, 'replace');

    const r2 = await handler.handleCommand('toggle-display-mode');
    assert.deepEqual(r2, { handled: true, displayMode: 'append' });
    assert.equal(fake.state.displayMode, 'append');
  });

  it('toggles current site in denylist and allowlist modes via tab.url or getPageDomain fallback', async () => {
    const denyFake = createFakeStorage({ siteListMode: 'denylist', ignoredSites: [] });
    const denyHandler = CommandHandler.create({
      storage: denyFake.api,
      tabs: {
        async query() {
          return [{ id: 1, url: 'https://www.ebay.com/itm/1' }];
        }
      }
    });
    const paused = await denyHandler.handleCommand('toggle-site');
    assert.deepEqual(paused, { handled: true, domain: 'ebay.com', isActive: false });
    assert.deepEqual(denyFake.state.ignoredSites, ['ebay.com']);

    const allowFake = createFakeStorage({ siteListMode: 'allowlist', allowedSites: [] });
    /** @type {any[]} */
    const sentArgs = [];
    const allowHandler = CommandHandler.create({
      storage: allowFake.api,
      tabs: {
        async sendMessage(tabId, msg, options) {
          sentArgs.push({ tabId, msg, options });
          return { domain: 'store.example.test' };
        }
      }
    });
    const allowed = await allowHandler.handleCommand('toggle-site', { id: 5 });
    assert.deepEqual(allowed, { handled: true, domain: 'store.example.test', isActive: true });
    assert.deepEqual(sentArgs, [
      { tabId: 5, msg: { action: 'getPageDomain' }, options: { frameId: 0 } }
    ]);
    assert.deepEqual(allowFake.state.allowedSites, ['store.example.test']);
  });

  it('ignores system tabs, tab query failures, and unknown commands', async () => {
    const fake = createFakeStorage();
    const handler = CommandHandler.create({
      storage: fake.api,
      tabs: {
        async query() {
          throw new Error('no window');
        }
      },
      logger: { warn() {} }
    });

    assert.deepEqual(await handler.handleCommand('toggle-site'), {
      handled: false,
      reason: 'no_domain'
    });
    assert.deepEqual(await handler.handleCommand('toggle-site', { url: 'chrome://settings' }), {
      handled: false,
      reason: 'no_domain'
    });
    assert.deepEqual(await handler.handleCommand('toggle-site', { url: 'about:addons' }), {
      handled: false,
      reason: 'no_domain'
    });
    assert.deepEqual(
      await handler.handleCommand('toggle-site', {
        url: 'moz-extension://1234/src/options/options.html'
      }),
      {
        handled: false,
        reason: 'no_domain'
      }
    );
    assert.deepEqual(await handler.handleCommand('unknown-cmd'), {
      handled: false,
      reason: 'unknown_command'
    });
  });

  it('serializes concurrent read-modify-write commands and survives a rejected save', async () => {
    let failOnce = true;
    let state = StorageModule.normalizeSettingsRecord({ displayMode: 'append' });
    const handler = CommandHandler.create({
      storage: {
        async getSettings() {
          await new Promise((r) => setTimeout(r, 10));
          return state;
        },
        async saveSettings(patch) {
          if (failOnce) {
            failOnce = false;
            throw new Error('transient');
          }
          state = StorageModule.normalizeSettingsRecord({ ...state, ...patch });
        },
        normalizeDomain: StorageModule.normalizeDomain,
        toggleSiteForMode: StorageModule.toggleSiteForMode
      }
    });

    const p1 = handler.handleCommand('toggle-display-mode');
    const p2 = handler.handleCommand('toggle-display-mode');
    const p3 = handler.handleCommand('toggle-display-mode');
    const results = await Promise.allSettled([p1, p2, p3]);
    assert.equal(results[0].status, 'rejected');
    assert.equal(results[1].status, 'fulfilled');
    assert.equal(results[2].status, 'fulfilled');
    // Second call flipped append -> replace; third flipped replace -> append.
    assert.equal(state.displayMode, 'append');
  });
});
