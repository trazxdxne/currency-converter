// @ts-check
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test, expect, chromium } = require('@playwright/test');

const EXTENSION_PATH = path.resolve(__dirname, '..', '..', 'dist');
const MANIFEST_VERSION = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', '..', 'manifest.json'), 'utf8')
).version;

const DETERMINISTIC_RATES = Object.freeze({
  USD: 1,
  EUR: 0.9,
  RUB: 90,
  GBP: 0.78,
  CNY: 7.25,
  KZT: 475,
  BYN: 3.28,
  TRY: 33.5,
  UAH: 41.2,
  PLN: 3.95,
  CZK: 23.5,
  JPY: 155,
  CAD: 1.37,
  AUD: 1.52,
  CHF: 0.89,
  GEL: 2.7,
  AMD: 390
});

const SHOP_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Test Storefront</title></head>
<body>
  <main>
    <p id="usdItem">Starter plan: $100</p>
    <p id="rangeItem">Shipping: $10–20</p>
    <p id="multItem">Enterprise tier: $1.5k</p>
    <p id="eurDashItem">European deal: 500,- €</p>
    <p id="bareDashItem">Catalog code: 1 200,-</p>
    <p id="bynLowerItem">Minsk coffee: 12 br</p>
    <p id="amdValidItem">Yerevan transfer: 3900 AMD</p>
    <p id="amdCpuItem">Processor bundle: 500 AMD Ryzen 7 7800X3D</p>
    <div id="siblingItem"><span>$</span><span>60</span></div>
    <div id="splitPausedPrice" style="display:inline-flex"><span>$</span><span>25</span></div>
    <div id="steamUsdItem" style="text-align:right">$19.99 USD</div>
    <button id="loadMoreBtn" type="button">Load flash deal</button>
    <div id="dynamicHost"></div>
  </main>
  <script>
    document.getElementById('loadMoreBtn').addEventListener('click', () => {
      const p = document.createElement('p');
      p.id = 'dynamicDeal';
      p.textContent = 'Flash addon: $20';
      document.getElementById('dynamicHost').appendChild(p);
    });
  </script>
</body>
</html>`;

test.describe('Unpacked MV3 Extension E2E', () => {
  /** @type {http.Server} */
  let server;
  let baseUrl = '';
  /** @type {string} */
  let userDataDir;
  /** @type {import('@playwright/test').BrowserContext} */
  let context;
  let extensionId = '';

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url?.startsWith('/shop')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(SHOP_HTML);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve(undefined));
    });
    const addr = /** @type {import('node:net').AddressInfo} */ (server.address());
    baseUrl = `http://127.0.0.1:${addr.port}`;

    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cur-conv-mv3-'));
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`]
    });

    await context.route('https://**/*', (route) => {
      const url = route.request().url();
      if (url.includes('cdn.jsdelivr.net') || url.includes('currency-api.pages.dev')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            date: '2026-12-20',
            usd: Object.fromEntries(
              Object.entries(DETERMINISTIC_RATES).map(([k, v]) => [k.toLowerCase(), v])
            )
          })
        });
      }
      if (url.includes('api.frankfurter.dev')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(
            Object.entries(DETERMINISTIC_RATES)
              .filter(([k]) => k !== 'USD')
              .map(([quote, rate]) => ({ date: '2026-12-20', base: 'USD', quote, rate }))
          )
        });
      }
      if (
        url.includes('openexchangerates.org') ||
        url.includes('open.er-api.com') ||
        url.includes('exchangerate-api.com')
      ) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ rates: DETERMINISTIC_RATES })
        });
      }
      return route.abort();
    });

    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker');
    }
    extensionId = new URL(sw.url()).host;

    await sw.evaluate(async (rates) => {
      const ext = /** @type {any} */ (globalThis).CurrencyExt;
      // Keep E2E deterministic by intercepting SW fetch regardless of onInstalled race timing.
      globalThis.fetch = async (/** @type {any} */ input) => {
        const url = String(input);
        let body = {};
        if (url.includes('cdn.jsdelivr.net') || url.includes('currency-api.pages.dev')) {
          body = {
            date: '2026-12-20',
            usd: Object.fromEntries(Object.entries(rates).map(([k, v]) => [k.toLowerCase(), v]))
          };
        } else if (url.includes('api.frankfurter.dev')) {
          body = Object.entries(rates)
            .filter(([k]) => k !== 'USD')
            .map(([quote, rate]) => ({ date: '2026-12-20', base: 'USD', quote, rate }));
        } else {
          body = { rates };
        }
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      };
      await ext.storage.runMigrations();
      await ext.storage.saveRates(rates, 'fawazahmed0');
    }, DETERMINISTIC_RATES);
  });

  test.afterAll(async () => {
    if (context) await context.close();
    if (server) {
      await new Promise((resolve) => server.close(() => resolve(undefined)));
    }
    if (userDataDir) {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('converts webpage prices, enforces dash/AMD guards, syncs Popup per-site pause, and applies Options live', async () => {
    const shopPage = await context.newPage();
    await shopPage.goto(`${baseUrl}/shop`);

    // 1. Verify initial DOM conversion and audited false-positive guards
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9 000 ₽');
    await expect(shopPage.locator('#rangeItem .cur-conv-rub').nth(0)).toContainText('900 ₽');
    await expect(shopPage.locator('#rangeItem .cur-conv-rub').nth(1)).toContainText('1 800 ₽');
    await expect(shopPage.locator('#multItem .cur-conv-rub')).toContainText('135 000 ₽');
    await expect(shopPage.locator('#eurDashItem .cur-conv-rub')).toContainText('50 000 ₽');
    await expect(shopPage.locator('#bynLowerItem .cur-conv-rub')).toContainText('330 ₽');
    await expect(shopPage.locator('#siblingItem .cur-conv-rub')).toContainText('5 400 ₽');
    await expect(shopPage.locator('#steamUsdItem .cur-conv-rub')).toContainText('1 800 ₽');
    await expect(shopPage.locator('#steamUsdItem .cur-conv-wrap')).toHaveAttribute(
      'data-original-text',
      '$19.99 USD'
    );
    await expect(shopPage.locator('#steamUsdItem')).toHaveText('$19.99 USD (1 800 ₽)');
    await expect(shopPage.locator('#steamUsdItem .cur-conv-rub')).not.toHaveAttribute('title');

    await shopPage.locator('#steamUsdItem .cur-conv-rub').hover();
    const tooltip = shopPage.locator('#cur-conv-tooltip');
    await expect(tooltip).toHaveAttribute('data-visible', 'true');
    await expect(tooltip).toContainText('$19.99 USD');
    const tipBox = await tooltip.boundingBox();
    const viewport = shopPage.viewportSize();
    expect(tipBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (tipBox && viewport) {
      expect(tipBox.x).toBeGreaterThanOrEqual(0);
      expect(tipBox.x + tipBox.width).toBeLessThanOrEqual(viewport.width);
    }
    await shopPage.locator('#loadMoreBtn').hover();
    await expect(tooltip).not.toHaveAttribute('data-visible', 'true');

    await expect(shopPage.locator('#bareDashItem .cur-conv-wrap')).toHaveCount(0);
    await expect(shopPage.locator('#amdValidItem .cur-conv-wrap')).toHaveCount(0);
    await expect(shopPage.locator('#amdCpuItem .cur-conv-wrap')).toHaveCount(0);

    // Dynamic MutationObserver conversion
    await shopPage.click('#loadMoreBtn');
    await expect(shopPage.locator('#dynamicDeal .cur-conv-rub')).toContainText('1 800 ₽');

    // 2. Popup Current Website Pause / Resume without "tabs" permission
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
    await shopPage.bringToFront();
    await popupPage.reload();

    await expect(popupPage.locator('#currentSiteDomain')).toHaveText('127.0.0.1');
    await expect(popupPage.locator('#toggleSiteBtn')).toBeEnabled();

    // Pause current site -> shopPage immediately reverts all conversions
    await popupPage.locator('#toggleSiteBtn').click();
    await expect(shopPage.locator('.cur-conv-wrap')).toHaveCount(0);

    // Resume current site -> shopPage immediately re-converts
    await popupPage.locator('#toggleSiteBtn').click();
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9 000 ₽');
    await expect(shopPage.locator('#dynamicDeal .cur-conv-rub')).toContainText('1 800 ₽');

    // 3. Options Currencies & Detection Rules (bare "$" selector + target-currency minimumAmount)
    const optionsPage = await context.newPage();
    await optionsPage.goto(`chrome-extension://${extensionId}/src/options/options.html`);

    await optionsPage.locator('#tab-currencies').click();
    await expect(optionsPage.locator('#minimumAmountUnit')).toHaveText('₽');
    await optionsPage.locator('#dollarCurrencySelect').click();
    await optionsPage.getByRole('option', { name: /^(Off|Откл\.)$/ }).click();
    await expect(shopPage.locator('#usdItem .cur-conv-wrap')).toHaveCount(0);

    await optionsPage.locator('#dollarCurrencySelect').click();
    await optionsPage.getByRole('option', { name: 'CAD (C$)' }).click();
    await expect(optionsPage.locator('#dollarCurrencySelect')).toContainText('CAD (C$)');
    await optionsPage.locator('#dollarCurrencySelect').click();
    await optionsPage.getByRole('option', { name: 'USD ($)' }).click();
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9 000 ₽');

    // minimumAmount=5000 RUB skips $20 (1 800 RUB) and keeps $100 (9 000 RUB)
    const minInput = optionsPage.locator('#minimumAmount');
    await minInput.fill('5000');
    await minInput.blur();
    await expect(optionsPage.locator('#optionsSaveIndicator')).toHaveAttribute(
      'data-state',
      'saved'
    );

    await expect(shopPage.locator('#dynamicDeal .cur-conv-wrap')).toHaveCount(0);
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9 000 ₽');

    // Masked local-only API key secret under a keyed provider preset (Tab 5: Rates)
    await optionsPage.locator('#tab-rates').click();
    await optionsPage.locator('#rateProvider').click();
    await optionsPage.getByRole('option', { name: 'OpenExchangeRates' }).click();
    const appIdInput = optionsPage.locator('#appId');
    await expect(appIdInput).toHaveAttribute('type', 'password');
    await appIdInput.fill('e2e-local-app-id');
    await optionsPage.locator('#toggleAppIdBtn').click();
    await expect(appIdInput).toHaveAttribute('type', 'text');
    await expect(optionsPage.locator('#optionsSaveIndicator')).toHaveAttribute(
      'data-state',
      'saved'
    );

    const storageSnapshot = await optionsPage.evaluate(async () => {
      const syncRaw = await chrome.storage.sync.get(null);
      const localRaw = await chrome.storage.local.get(['appId', 'providerSecrets']);
      const ext = /** @type {any} */ (globalThis).CurrencyExt;
      return {
        syncHasAppId: Object.hasOwn(syncRaw, 'appId'),
        localHasAppId: Object.hasOwn(localRaw, 'appId'),
        localHasSecrets: Object.hasOwn(localRaw, 'providerSecrets'),
        vaultOxr: await ext.storage.getProviderSecret('openexchangerates')
      };
    });
    expect(storageSnapshot.syncHasAppId).toBe(false);
    expect(storageSnapshot.localHasAppId).toBe(false);
    expect(storageSnapshot.localHasSecrets).toBe(false);
    expect(storageSnapshot.vaultOxr).toBe('e2e-local-app-id');

    const [activeSw] = context.serviceWorkers();
    const swVaultOxr = await activeSw.evaluate(async () => {
      const ext = /** @type {any} */ (globalThis).CurrencyExt;
      return ext.storage.getProviderSecret('openexchangerates');
    });
    expect(swVaultOxr).toBe('e2e-local-app-id');

    // Custom API builder toggles cleanly with single Test action
    await optionsPage.locator('#rateProvider').click();
    await optionsPage
      .getByRole('option', { name: /Custom HTTPS JSON API|Свой HTTPS JSON API/ })
      .click();
    await expect(optionsPage.locator('#customApiBuilder')).toBeVisible();
    await expect(optionsPage.locator('#testProviderBtn')).toHaveCount(0);
    await optionsPage.locator('#rateProvider').click();
    await optionsPage.getByRole('option', { name: /Auto chain|Автовыбор/ }).click();
    await expect(optionsPage.locator('#customApiBuilder')).toBeHidden();

    // Dynamic version badge matches manifest version
    await expect(optionsPage.locator('#optionsVersionBadge')).toHaveText(`v${MANIFEST_VERSION}`);
    await expect(popupPage.locator('#versionBadge')).toHaveText(`v${MANIFEST_VERSION}`);

    // Tab 2 Currencies: lower minimumAmount back to 0, then All (enables AMD with hardware filter), Clear ([]), and Reset (15 defaults)
    await optionsPage.locator('#tab-currencies').click();
    await optionsPage.locator('#minimumAmount').fill('0');
    await optionsPage.locator('#minimumAmount').blur();
    await optionsPage.locator('#presetAllBtn').click();
    await expect(shopPage.locator('#amdValidItem .cur-conv-rub')).toContainText('900 ₽');
    await expect(shopPage.locator('#amdCpuItem .cur-conv-wrap')).toHaveCount(0);

    await optionsPage.locator('#presetClearBtn').click();
    await expect(shopPage.locator('.cur-conv-wrap')).toHaveCount(0);

    await optionsPage.locator('#presetResetBtn').click();
    await expect(optionsPage.locator('#sourceCurrenciesChipsContainer .chip')).toHaveCount(15);
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9 000 ₽');

    // Tab 3 Format: Thousands separator "None" must save "" and avoid base-ui- artifacts
    await optionsPage.locator('#tab-format').click();
    await optionsPage.getByRole('button', { name: /^(None|Нет)$/ }).click();
    await expect(optionsPage.locator('#optionsSaveIndicator')).toHaveAttribute(
      'data-state',
      'saved'
    );
    const savedSep = await optionsPage.evaluate(async () => {
      const s = await chrome.storage.sync.get(['thousandSeparator']);
      return s.thousandSeparator;
    });
    expect(savedSep).toBe('');
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9000 ₽');
    await expect(optionsPage.locator('#formatLiveSample')).not.toContainText('base-ui-');

    // Tab 5 Rates: Conversion fee 5% applies before rounding on live webpage
    await optionsPage.locator('#tab-rates').click();
    await optionsPage.locator('[data-fee-preset="5"]').click();
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('9450 ₽');

    // Tab 1 General: Live shortcuts card matches chrome.commands.getAll() and shows configure button
    await optionsPage.locator('#tab-general').click();
    await expect(optionsPage.locator('#shortcutsCard')).toBeVisible();
    await expect(optionsPage.locator('#openShortcutsBtn')).toBeVisible();
    const liveToggleSiteShortcut = await optionsPage.evaluate(async () => {
      const list = await chrome.commands.getAll();
      return (list.find((item) => item.name === 'toggle-site')?.shortcut || '').trim();
    });
    if (liveToggleSiteShortcut) {
      await expect(optionsPage.locator('[data-shortcut-command="toggle-site"]')).toHaveText(
        liveToggleSiteShortcut
      );
    } else {
      await expect(optionsPage.locator('[data-shortcut-command="toggle-site"]')).toHaveText(
        /^(Not set|Не назначено)$/
      );
    }

    // Tab 1 General: Replace mode removes duplicate trailing USD and still shows custom tooltip
    await optionsPage.locator('label:has(#modeReplace)').click();
    await expect(shopPage.locator('#steamUsdItem .cur-conv-wrap')).toHaveClass(/cur-conv-replace/);
    await expect(shopPage.locator('#steamUsdItem .cur-conv-rub')).toHaveText('1900 ₽');
    const visibleSteamText = await shopPage.locator('#steamUsdItem').evaluate((el) => {
      const rub = el.querySelector('.cur-conv-rub');
      return rub?.textContent || '';
    });
    expect(visibleSteamText).not.toContain('USD');
    const trailingAfterWrap = await shopPage
      .locator('#steamUsdItem .cur-conv-wrap')
      .evaluate((el) => el.nextSibling?.textContent || '');
    expect(trailingAfterWrap).toBe('');
    await shopPage.bringToFront();
    await shopPage.locator('#steamUsdItem .cur-conv-rub').hover();
    await expect(tooltip).toHaveAttribute('data-visible', 'true');
    await expect(tooltip).toContainText('$19.99 USD');

    // Selection conversion chip works even on a paused site
    await popupPage.bringToFront();
    await popupPage.locator('#toggleSiteBtn').click();
    await expect(shopPage.locator('.cur-conv-wrap')).toHaveCount(0);
    await shopPage.bringToFront();
    await shopPage.evaluate(() => {
      const target = document.getElementById('usdItem')?.firstChild;
      if (!target) return;
      const range = document.createRange();
      range.setStart(target, 14);
      range.setEnd(target, 18);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await expect(shopPage.locator('#cur-conv-selection-chip')).toHaveAttribute(
      'data-visible',
      'true'
    );
    await expect(shopPage.locator('#cur-conv-selection-chip')).toContainText('9450 ₽');

    // Reload the paused page and verify selection chip works with real dblclick and drag on split price
    await shopPage.reload({ waitUntil: 'domcontentloaded' });
    await expect(shopPage.locator('.cur-conv-wrap')).toHaveCount(0);
    await shopPage.locator('#splitPausedPrice span').nth(1).dblclick();
    await expect(shopPage.locator('#cur-conv-selection-chip')).toHaveAttribute(
      'data-visible',
      'true'
    );
    await expect(shopPage.locator('#cur-conv-selection-chip')).toContainText('2350 ₽');
    await shopPage.keyboard.press('Escape');
    await expect(shopPage.locator('#cur-conv-selection-chip')).not.toHaveAttribute(
      'data-visible',
      'true'
    );
    const splitBox = await shopPage.locator('#splitPausedPrice').boundingBox();
    if (!splitBox) throw new Error('Missing #splitPausedPrice boundingBox');
    await shopPage.mouse.move(splitBox.x - 2, splitBox.y + splitBox.height / 2);
    await shopPage.mouse.down();
    await shopPage.mouse.move(splitBox.x + splitBox.width + 4, splitBox.y + splitBox.height / 2);
    await shopPage.mouse.up();
    await expect(shopPage.locator('#cur-conv-selection-chip')).toHaveAttribute(
      'data-visible',
      'true'
    );
    await expect(shopPage.locator('#cur-conv-selection-chip')).toContainText('2350 ₽');

    // Manual rate override + allowlist mode apply live
    await optionsPage.bringToFront();
    await optionsPage.locator('#tab-rates').click();
    await optionsPage.locator('#manualRateValue').fill('100');
    await optionsPage.locator('#addManualRateBtn').click();
    await expect(
      optionsPage.locator('#manualRatesList [data-manual-pair="USD->RUB"]')
    ).toBeVisible();
    await optionsPage.locator('#tab-sites').click();
    await optionsPage.getByRole('button', { name: /^(Allowlist|Белый список)$/ }).click();
    await optionsPage.locator('#newDomainInput').fill('127.0.0.1');
    await optionsPage.locator('#addDomainBtn').click();
    await expect(shopPage.locator('#usdItem .cur-conv-rub')).toContainText('10500 ₽');
  });
});
