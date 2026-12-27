const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const {
  GECKO_ID,
  GECKO_MIN_VERSION,
  FIREFOX_BACKGROUND_SCRIPTS,
  buildFirefoxManifest
} = require('../scripts/firefox-manifest.js');
const {
  crc32,
  toPosixEntryPath,
  createZipBuffer,
  collectDirectoryEntries,
  collectSourceEntries,
  packageExtensions
} = require('../scripts/package-extension.js');

const ROOT = path.resolve(__dirname, '..');
const CHROMIUM_MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

/**
 * Creates a minimal in-memory `browser.storage` stub for VM sandbox tests.
 */
function createBrowserStorageStub() {
  /** @type {{ sync: Record<string, any>, local: Record<string, any> }} */
  const data = { sync: {}, local: {} };
  /** @type {Array<(changes: Record<string, any>, area: string) => void>} */
  const listeners = [];

  /** @param {'sync' | 'local'} area */
  function makeArea(area) {
    return {
      /** @param {string | string[] | null} [keys] */
      async get(keys) {
        if (keys === null || keys === undefined) return structuredClone(data[area]);
        const list = Array.isArray(keys) ? keys : [keys];
        /** @type {Record<string, any>} */
        const out = {};
        for (const k of list) {
          if (Object.hasOwn(data[area], k)) out[k] = structuredClone(data[area][k]);
        }
        return out;
      },
      /** @param {Record<string, any>} items */
      async set(items) {
        /** @type {Record<string, any>} */
        const changes = {};
        for (const [k, v] of Object.entries(items)) {
          changes[k] = { oldValue: data[area][k], newValue: structuredClone(v) };
          data[area][k] = structuredClone(v);
        }
        for (const fn of listeners) fn(changes, area);
      },
      /** @param {string | string[]} keys */
      async remove(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) delete data[area][k];
      }
    };
  }

  return {
    data,
    storage: {
      sync: makeArea('sync'),
      local: makeArea('local'),
      onChanged: {
        /** @param {any} fn */
        addListener(fn) {
          listeners.push(fn);
        },
        /** @param {any} fn */
        removeListener(fn) {
          const idx = listeners.indexOf(fn);
          if (idx !== -1) listeners.splice(idx, 1);
        }
      }
    }
  };
}

describe('Firefox Manifest V3 generator', () => {
  it('derives a valid Firefox MV3 manifest without mutating Chromium manifest.json', () => {
    const snapshot = structuredClone(CHROMIUM_MANIFEST);
    const fx = buildFirefoxManifest(CHROMIUM_MANIFEST);

    assert.deepEqual(CHROMIUM_MANIFEST, snapshot);
    assert.equal(fx.manifest_version, 3);
    assert.equal(fx.version, CHROMIUM_MANIFEST.version);
    assert.equal(fx.name, CHROMIUM_MANIFEST.name);
    assert.equal(fx.author, CHROMIUM_MANIFEST.author);
    assert.equal(fx.homepage_url, CHROMIUM_MANIFEST.homepage_url);
    assert.equal(fx.options_page, undefined);
    assert.deepEqual(fx.options_ui, {
      page: 'src/options/options.html',
      open_in_tab: true
    });
    assert.equal(fx.background.service_worker, undefined);
    assert.deepEqual(fx.background.scripts, [...FIREFOX_BACKGROUND_SCRIPTS]);
    assert.deepEqual(fx.browser_specific_settings, {
      gecko: {
        id: GECKO_ID,
        strict_min_version: GECKO_MIN_VERSION,
        data_collection_permissions: {
          required: ['none']
        }
      }
    });
    assert.deepEqual(fx.permissions, CHROMIUM_MANIFEST.permissions);
    assert.deepEqual(fx.host_permissions, CHROMIUM_MANIFEST.host_permissions);
    assert.deepEqual(fx.optional_host_permissions, CHROMIUM_MANIFEST.optional_host_permissions);
    assert.deepEqual(fx.content_security_policy, CHROMIUM_MANIFEST.content_security_policy);
    assert.equal(
      fx.host_permissions.includes(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/*'
      ),
      true
    );
    assert.equal(fx.host_permissions.includes('https://cdn.jsdelivr.net/*'), false);
    assert.deepEqual(fx.content_scripts[0].matches, ['http://*/*', 'https://*/*']);
    assert.deepEqual(fx.commands, CHROMIUM_MANIFEST.commands);
  });

  it('references only existing source files in icons, background, content_scripts, action, and options_ui', () => {
    const fx = buildFirefoxManifest(CHROMIUM_MANIFEST);
    const paths = [
      ...Object.values(fx.icons),
      ...fx.background.scripts,
      ...fx.content_scripts.flatMap((/** @type {any} */ cs) => [
        ...(cs.js || []),
        ...(cs.css || [])
      ]),
      fx.action.default_popup,
      ...Object.values(fx.action.default_icon),
      fx.options_ui.page
    ];
    for (const rel of paths) {
      assert.equal(
        fs.existsSync(path.join(ROOT, rel)),
        true,
        `Missing file referenced by Firefox manifest: ${rel}`
      );
    }
  });
});

describe('Firefox browser.* runtime compatibility', () => {
  it('runs background scripts in a Window-like event page without importScripts or chrome', async () => {
    const storageStub = createBrowserStorageStub();
    /** @type {Array<() => void>} */
    const installedListeners = [];
    /** @type {Array<() => void>} */
    const startupListeners = [];
    /** @type {Array<(alarm: any) => void>} */
    const alarmListeners = [];
    /** @type {Array<(req: any, sender: any, sendResponse: (res: any) => void) => boolean>} */
    const messageListeners = [];
    /** @type {Array<(cmd: string, tab: any) => void>} */
    const commandListeners = [];
    /** @type {Array<{ name: string, info: any }>} */
    const createdAlarms = [];

    const sandbox = vm.createContext({
      console: { warn() {}, log() {}, error() {} },
      location: { protocol: 'moz-extension:' },
      URL,
      AbortSignal,
      setTimeout,
      clearTimeout,
      fetch: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            usd: { rub: 90, eur: 0.9 }
          };
        }
      }),
      browser: {
        storage: storageStub.storage,
        alarms: {
          /** @param {string} name @param {any} info */
          create(name, info) {
            createdAlarms.push({ name, info });
          },
          onAlarm: {
            /** @param {any} fn */
            addListener(fn) {
              alarmListeners.push(fn);
            }
          }
        },
        permissions: {
          async contains() {
            return true;
          }
        },
        tabs: {
          async query() {
            return [{ id: 1, url: 'https://shop.example.com' }];
          },
          async sendMessage() {
            return undefined;
          }
        },
        runtime: {
          id: 'currency-converter@trazxdxne.github.io',
          getURL: (/** @type {string} */ p) => `moz-extension://test-uuid/${p}`,
          onInstalled: {
            /** @param {any} fn */
            addListener(fn) {
              installedListeners.push(fn);
            }
          },
          onStartup: {
            /** @param {any} fn */
            addListener(fn) {
              startupListeners.push(fn);
            }
          },
          onMessage: {
            /** @param {any} fn */
            addListener(fn) {
              messageListeners.push(fn);
            }
          }
        },
        commands: {
          onCommand: {
            /** @param {any} fn */
            addListener(fn) {
              commandListeners.push(fn);
            }
          }
        }
      }
    });
    sandbox.globalThis = sandbox;

    for (const rel of FIREFOX_BACKGROUND_SCRIPTS) {
      const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      vm.runInContext(code, sandbox, { filename: rel });
    }

    assert.equal(installedListeners.length, 1);
    assert.equal(startupListeners.length, 1);
    assert.equal(alarmListeners.length, 1);
    assert.equal(messageListeners.length, 1);
    assert.equal(commandListeners.length, 1);

    installedListeners[0]();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(createdAlarms.length >= 1, true);
    assert.equal(storageStub.data.local.rates.RUB, 90);

    startupListeners[0]();
    alarmListeners[0]({ name: 'refresh_rates' });
    await new Promise((r) => setTimeout(r, 20));

    // Untrusted webpage content script and external senders must be rejected
    assert.equal(
      messageListeners[0](
        { action: 'refreshRates' },
        {
          id: 'currency-converter@trazxdxne.github.io',
          url: 'https://evil.example/',
          tab: { id: 1, url: 'https://evil.example/' },
          frameId: 0
        },
        () => {}
      ),
      false
    );
    assert.equal(
      messageListeners[0]({ action: 'refreshRates' }, {}, () => {}),
      false
    );

    const refreshReply = await new Promise((resolve) => {
      const handled = messageListeners[0](
        { action: 'refreshRates' },
        {
          id: 'currency-converter@trazxdxne.github.io',
          url: 'moz-extension://test-uuid/src/popup/popup.html',
          frameId: 0
        },
        resolve
      );
      assert.equal(handled, true);
    });
    assert.equal(/** @type {any} */ (refreshReply).success, true);

    commandListeners[0]('toggle-display-mode', { id: 1, url: 'https://shop.example.com' });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(storageStub.data.sync.displayMode, 'replace');
  });

  it('uses globalThis.browser.storage and globalThis.browser.runtime in content context without chrome', async () => {
    const storageStub = createBrowserStorageStub();
    /** @type {Array<(req: any, sender: any, sendResponse: (res: any) => void) => boolean>} */
    const msgListeners = [];

    const sandbox = vm.createContext({
      console: { warn() {}, log() {}, error() {} },
      URL,
      location: { protocol: 'https:', hostname: 'www.shop.example.com' },
      window: {
        location: { protocol: 'https:', hostname: 'www.shop.example.com' },
        addEventListener() {}
      },
      document: {
        readyState: 'loading',
        addEventListener() {}
      },
      browser: {
        storage: storageStub.storage,
        runtime: {
          id: 'currency-converter@trazxdxne.github.io',
          onMessage: {
            /** @param {any} fn */
            addListener(fn) {
              msgListeners.push(fn);
            }
          }
        }
      }
    });
    sandbox.window.top = sandbox.window;
    sandbox.globalThis = sandbox;

    const files = [
      'src/shared/currencies.js',
      'src/shared/settings_schema.js',
      'src/shared/domain_rules.js',
      'src/shared/secret_vault.js',
      'src/shared/provider_url.js',
      'src/shared/provider_extract.js',
      'src/shared/providers.js',
      'src/shared/storage.js',
      'src/shared/converter_format.js',
      'src/shared/converter.js',
      'src/content/dom_scanner.js',
      'src/content/selection_chip.js',
      'src/content/content.js'
    ];
    for (const rel of files) {
      vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
    }

    await sandbox.CurrencyExt.storage.saveSettings({ targetCurrency: 'EUR' });
    const loaded = await sandbox.CurrencyExt.storage.getSettings();
    assert.equal(loaded.targetCurrency, 'EUR');

    assert.equal(msgListeners.length, 1);
    /** @type {any} */
    let reply = null;
    msgListeners[0](
      { action: 'getPageDomain' },
      { id: 'currency-converter@trazxdxne.github.io' },
      (res) => {
        reply = res;
      }
    );
    assert.equal(reply?.domain, 'shop.example.com');

    // Cross-origin subframe must not answer getPageDomain
    sandbox.window.top = {};
    let iframeReply = null;
    msgListeners[0](
      { action: 'getPageDomain' },
      { id: 'currency-converter@trazxdxne.github.io' },
      (res) => {
        iframeReply = res;
      }
    );
    assert.equal(iframeReply, null);

    // Content script context must never access provider secrets
    await sandbox.CurrencyExt.storage.saveProviderSecret('custom', 'should-not-write');
    assert.deepEqual(Object.keys(await sandbox.CurrencyExt.storage.getProviderSecrets()), []);
    assert.equal(await sandbox.CurrencyExt.storage.getAppId(), '');
  });
});

describe('POSIX ZIP/XPI packager', () => {
  it('writes valid POSIX ZIP headers, normalizes backslashes, and round-trips entries with CRC-32', () => {
    const repeatedText = 'Currency Converter '.repeat(40);
    const tiny = Buffer.from('ok', 'utf8');
    const zip = createZipBuffer([
      { name: 'src\\nested\\file.txt', data: Buffer.from(repeatedText, 'utf8') },
      { name: '/tiny.bin', data: tiny }
    ]);

    assert.equal(toPosixEntryPath('\\src\\a\\b.js'), 'src/a/b.js');
    assert.equal(zip.readUInt32LE(0), 0x04034b50);

    const eocdOffset = zip.length - 22;
    assert.equal(zip.readUInt32LE(eocdOffset), 0x06054b50);
    assert.equal(zip.readUInt16LE(eocdOffset + 10), 2);

    const cdSize = zip.readUInt32LE(eocdOffset + 12);
    const cdOffset = zip.readUInt32LE(eocdOffset + 16);
    assert.equal(cdOffset + cdSize, eocdOffset);

    /** @type {Record<string, Buffer>} */
    const extracted = {};
    let cursor = cdOffset;
    for (let i = 0; i < 2; i++) {
      assert.equal(zip.readUInt32LE(cursor), 0x02014b50);
      const flags = zip.readUInt16LE(cursor + 8);
      const method = zip.readUInt16LE(cursor + 10);
      const expectedCrc = zip.readUInt32LE(cursor + 16);
      const compSize = zip.readUInt32LE(cursor + 20);
      const nameLen = zip.readUInt16LE(cursor + 28);
      const extraLen = zip.readUInt16LE(cursor + 30);
      const commentLen = zip.readUInt16LE(cursor + 32);
      const extAttr = zip.readUInt32LE(cursor + 38);
      const localOffset = zip.readUInt32LE(cursor + 42);
      const name = zip.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');

      assert.equal(flags, 0x0800);
      assert.equal(name.includes('\\'), false);
      assert.equal(extAttr >>> 16, 0o100644);
      assert.equal(zip.readUInt32LE(localOffset), 0x04034b50);

      const localNameLen = zip.readUInt16LE(localOffset + 26);
      const localExtraLen = zip.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const rawPayload = zip.subarray(dataStart, dataStart + compSize);
      const decoded = method === 8 ? zlib.inflateRawSync(rawPayload) : rawPayload;
      assert.equal(crc32(decoded), expectedCrc);
      extracted[name] = decoded;
      cursor += 46 + nameLen + extraLen + commentLen;
    }

    assert.equal(extracted['src/nested/file.txt'].toString('utf8'), repeatedText);
    assert.deepEqual(extracted['tiny.bin'], tiny);
  });

  it('excludes build/temp/node_modules directories from source archive and packages all three artifacts', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cur-conv-pkg-'));
    try {
      const write = (/** @type {string} */ rel, /** @type {string} */ content) => {
        const full = path.join(tmp, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf8');
      };

      write('manifest.json', JSON.stringify({ version: '1.2.3', name: 'Test' }));
      write('src/app.js', 'console.log(1);');
      write('.github/workflows/ci.yml', 'name: CI\n');
      write('.env', 'SECRET=1');
      write('.env.local', 'SECRET=2');
      write('private.key', 'SECRET=3');
      write('.vscode/settings.json', '{}');
      write('debug.log', 'skip');
      write('node_modules/pkg/index.js', 'skip');
      write('.git/HEAD', 'skip');
      write('dist/manifest.json', JSON.stringify({ version: '1.2.3', name: 'Chromium' }));
      write('dist-firefox/manifest.json', JSON.stringify({ version: '1.2.3', name: 'Firefox' }));
      write('dist-packages/stale.zip', 'stale');

      const sourceNames = collectSourceEntries(tmp)
        .map((e) => e.name)
        .sort();
      assert.deepEqual(sourceNames, ['.github/workflows/ci.yml', 'manifest.json', 'src/app.js']);

      const distNames = collectDirectoryEntries(path.join(tmp, 'dist')).map((e) => e.name);
      assert.deepEqual(distNames, ['manifest.json']);

      const out = packageExtensions(tmp);
      assert.equal(out.version, '1.2.3');
      assert.equal(fs.existsSync(out.chromiumZip), true);
      assert.equal(fs.existsSync(out.firefoxXpi), true);
      assert.equal(fs.existsSync(out.sourceZip), true);
      assert.equal(fs.existsSync(path.join(tmp, 'dist-packages', 'stale.zip')), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('uses git ls-files in a git repository so untracked local files never enter source archives', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cur-conv-git-pkg-'));
    try {
      execFileSync('git', ['init'], { cwd: tmp, stdio: 'ignore' });
      fs.writeFileSync(path.join(tmp, 'manifest.json'), '{"version":"1.0.0"}', 'utf8');
      fs.writeFileSync(path.join(tmp, 'untracked-secret.txt'), 'do-not-bundle', 'utf8');
      fs.writeFileSync(path.join(tmp, '.env'), 'TOKEN=abc', 'utf8');
      execFileSync('git', ['add', 'manifest.json'], { cwd: tmp, stdio: 'ignore' });

      const names = collectSourceEntries(tmp).map((e) => e.name);
      assert.deepEqual(names, ['manifest.json']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
