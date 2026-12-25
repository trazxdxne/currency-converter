import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const EXTENSION_PATH = path.join(REPO_ROOT, 'dist');
const OUTPUT_DIR = path.join(REPO_ROOT, 'assets', 'amo');

const VIEWPORT = { width: 1280, height: 800 };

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

const STORE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Nordic Hardware &amp; SaaS — Currency Converter</title>
  <style>
    :root {
      --bg: #0d1117;
      --surface: #161b22;
      --surface-2: #1c2330;
      --border: #2a3240;
      --text: #e6edf3;
      --muted: #8b949e;
      --accent: #10b981;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background:
        radial-gradient(1080px 520px at 86% -12%, rgba(16, 185, 129, 0.16), transparent 60%),
        radial-gradient(720px 360px at 8% 105%, rgba(59, 130, 246, 0.08), transparent 65%),
        var(--bg);
      color: var(--text);
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      height: 64px;
      padding: 0 40px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(13, 17, 23, 0.88);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font-weight: 600;
      font-size: 16px;
      letter-spacing: -0.01em;
    }
    .brand-dot {
      width: 11px;
      height: 11px;
      border-radius: 999px;
      background: var(--accent);
      box-shadow: 0 0 14px rgba(16, 185, 129, 0.75);
    }
    .url-pill {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 13px;
      color: var(--muted);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 7px 18px;
    }
    .tag {
      font-size: 12px;
      color: #6ee7b7;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.35);
      border-radius: 999px;
      padding: 6px 14px;
      font-weight: 500;
    }
    .main {
      padding: 40px 48px;
      max-width: 1200px;
      width: 100%;
      margin: 0 auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 28px;
    }
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
    }
    .hero h1 {
      font-size: 32px;
      font-weight: 700;
      letter-spacing: -0.025em;
    }
    .hero p {
      color: var(--muted);
      font-size: 15px;
      margin-top: 8px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .card-kicker {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      font-weight: 600;
    }
    .card-title {
      font-size: 18px;
      font-weight: 600;
    }
    .price {
      font-size: 22px;
      font-weight: 700;
      margin-top: 18px;
      min-height: 32px;
    }
    .card-note {
      font-size: 13px;
      color: var(--muted);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow: hidden;
      font-size: 15px;
    }
    th, td {
      text-align: left;
      padding: 16px 22px;
      border-bottom: 1px solid var(--border);
    }
    th {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--muted);
      background: var(--surface-2);
    }
    tr:last-child td { border-bottom: none; }
    .right { text-align: right; }
    .badge-guard {
      font-size: 11px;
      color: #a5b4fc;
      background: rgba(99, 102, 241, 0.14);
      border: 1px solid rgba(99, 102, 241, 0.35);
      padding: 2px 9px;
      border-radius: 999px;
      margin-left: 8px;
    }
    .cur-conv-rub {
      color: #34d399 !important;
    }
    .footer-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: var(--muted);
      font-size: 13px;
      padding: 0 4px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span>Nordic Hardware &amp; SaaS</span>
    </div>
    <div class="url-pill">https://store.example.com/pricing</div>
    <div class="tag">Manifest V3 Extension</div>
  </header>
  <main class="main">
    <div class="hero">
      <div>
        <h1>Global pricing, converted in place</h1>
        <p>Automatic detection across symbols, ISO codes, shorthand multipliers, ranges, and split DOM nodes.</p>
      </div>
      <div class="tag" id="demoStepBadge">Live Inline Conversion</div>
    </div>

    <section class="grid">
      <article class="card">
        <div class="card-kicker">Cloud Plan</div>
        <div class="card-title">Pro Subscription</div>
        <div class="price" id="priceUsd">$19.99 USD</div>
        <div class="card-note">Hover converted value for rate tooltip</div>
      </article>
      <article class="card">
        <div class="card-kicker">Enterprise</div>
        <div class="card-title">Annual Team Seat</div>
        <div class="price" id="priceMult">$1.5k</div>
        <div class="card-note">Shorthand k / M multiplier support</div>
      </article>
      <article class="card">
        <div class="card-kicker">EU Hardware</div>
        <div class="card-title">4K Studio Display</div>
        <div class="price" id="priceEur">500,- €</div>
        <div class="card-note">European dash format supported</div>
      </article>
    </section>

    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th>Category</th>
          <th>Detection rule</th>
          <th class="right">Price</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Mechanical Keyboard</td>
          <td>Accessories</td>
          <td>Split HTML nodes</td>
          <td class="right" id="priceSplit"><span>$</span><span>120</span></td>
        </tr>
        <tr>
          <td>Studio Headphones</td>
          <td>Audio</td>
          <td>British Pound symbol</td>
          <td class="right" id="priceGbp">£79.99</td>
        </tr>
        <tr>
          <td>Regional Shipping</td>
          <td>Logistics</td>
          <td>Price range</td>
          <td class="right" id="priceRange">50 - 100 EUR</td>
        </tr>
        <tr>
          <td>AMD Ryzen 7 7800X3D <span class="badge-guard">guarded</span></td>
          <td>CPU</td>
          <td>Skips hardware names</td>
          <td class="right" id="priceAmdCpu">500 AMD Ryzen 7 7800X3D</td>
        </tr>
      </tbody>
    </table>

    <div class="footer-meta">
      <span>Zero data collection &bull; Local rate caching &bull; Open rate providers</span>
      <span>Shortcuts: Alt+Shift+C pause site &bull; Alt+Shift+X toggle mode</span>
    </div>
  </main>
</body>
</html>`;

async function main() {
  if (!fs.existsSync(path.join(EXTENSION_PATH, 'manifest.json'))) {
    throw new Error(`Missing built extension at ${EXTENSION_PATH}. Run npm run build first.`);
  }

  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cur-conv-amo-'));
  const userDataDir = path.join(tempRoot, 'profile');
  fs.mkdirSync(userDataDir, { recursive: true });

  const server = http.createServer((req, res) => {
    if (req.url?.startsWith('/demo')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(STORE_HTML);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--force-dark-mode'
      ]
    });

    await context.route('https://**/*', (route) => {
      const url = route.request().url();
      if (url.includes('cdn.jsdelivr.net') || url.includes('currency-api.pages.dev')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            date: '2026-12-25',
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
              .map(([quote, rate]) => ({ date: '2026-12-25', base: 'USD', quote, rate }))
          )
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ rates: DETERMINISTIC_RATES })
      });
    });

    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker');
    }
    const extensionId = new URL(sw.url()).host;

    await sw.evaluate(async (rates) => {
      const ext = globalThis.CurrencyExt;
      globalThis.fetch = async (input) => {
        const url = String(input);
        let body = { rates };
        if (url.includes('cdn.jsdelivr.net') || url.includes('currency-api.pages.dev')) {
          body = {
            date: '2026-12-25',
            usd: Object.fromEntries(Object.entries(rates).map(([k, v]) => [k.toLowerCase(), v]))
          };
        } else if (url.includes('api.frankfurter.dev')) {
          body = Object.entries(rates)
            .filter(([k]) => k !== 'USD')
            .map(([quote, rate]) => ({ date: '2026-12-25', base: 'USD', quote, rate }));
        }
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      };
      await ext.storage.runMigrations();
      await chrome.storage.sync.set({ language: 'en', theme: 'dark', targetCurrency: 'RUB' });
      await ext.storage.saveRates(rates, 'open_er_api');
    }, DETERMINISTIC_RATES);

    // 1. Inline conversion with hover rate tooltip
    const shopPage = await context.newPage();
    await shopPage.setViewportSize(VIEWPORT);
    await shopPage.goto(`${baseUrl}/demo`);
    await shopPage.waitForSelector('#priceUsd .cur-conv-rub');
    await shopPage.waitForSelector('#priceRange .cur-conv-rub');
    await shopPage.evaluate(() => {
      const badge = document.getElementById('demoStepBadge');
      if (badge) badge.textContent = 'Live Inline Conversion';
    });
    await shopPage.locator('#priceUsd .cur-conv-rub').hover();
    await shopPage.waitForSelector('#cur-conv-tooltip[data-visible="true"]');
    await shopPage.waitForTimeout(250);
    await shopPage.screenshot({
      path: path.join(OUTPUT_DIR, '01-inline-conversion.png'),
      animations: 'disabled'
    });

    // 2. Popup & Quick Calculator overlaid on storefront
    await shopPage.mouse.move(10, 10);
    await shopPage.waitForFunction(
      () => document.getElementById('cur-conv-tooltip')?.getAttribute('data-visible') !== 'true'
    );

    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 380, height: 420 });
    await popupPage.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
    await shopPage.bringToFront();
    await popupPage.reload();
    await popupPage.waitForSelector('#currentSiteDomain');
    await popupPage.locator('#calcInput').fill('149.99');
    await popupPage.locator('#calcInput').blur();
    await popupPage.waitForTimeout(300);

    const popupHeight = await popupPage.evaluate(() => {
      const root = document.getElementById('root') || document.body;
      return Math.ceil(root.getBoundingClientRect().height);
    });
    await popupPage.setViewportSize({ width: 380, height: Math.max(400, popupHeight) });
    await popupPage.waitForTimeout(200);

    const popupShotPath = path.join(tempRoot, 'popup.png');
    await popupPage.screenshot({
      path: popupShotPath,
      fullPage: true,
      animations: 'disabled'
    });
    const popupBase64 = fs.readFileSync(popupShotPath).toString('base64');

    await shopPage.bringToFront();
    await shopPage.evaluate((b64) => {
      const badge = document.getElementById('demoStepBadge');
      if (badge) badge.textContent = 'Popup & Quick Calculator';
      const frame = document.createElement('div');
      frame.id = 'amoPopupOverlay';
      frame.style.cssText = [
        'position:fixed',
        'top:72px',
        'right:40px',
        'width:380px',
        'border-radius:16px',
        'overflow:hidden',
        'border:1px solid rgba(148,163,184,0.38)',
        'box-shadow:0 28px 72px rgba(0,0,0,0.72)',
        'z-index:999999',
        'background:#0f172a'
      ].join(';');
      const img = document.createElement('img');
      img.src = `data:image/png;base64,${b64}`;
      img.style.cssText = 'display:block;width:100%;height:auto;';
      frame.appendChild(img);
      document.body.appendChild(frame);
    }, popupBase64);
    await shopPage.waitForTimeout(200);
    await shopPage.screenshot({
      path: path.join(OUTPUT_DIR, '02-popup-calculator.png'),
      animations: 'disabled'
    });

    // 3. Selection chip on paused site
    await shopPage.evaluate(() => {
      document.getElementById('amoPopupOverlay')?.remove();
    });
    await sw.evaluate(() => chrome.storage.sync.set({ ignoredSites: ['127.0.0.1'] }));
    await shopPage.waitForFunction(() => document.querySelectorAll('.cur-conv-wrap').length === 0);
    await shopPage.evaluate(() => {
      const badge = document.getElementById('demoStepBadge');
      if (badge) badge.textContent = 'Selection Chip on Paused Site';
      const el = document.getElementById('priceGbp');
      const textNode = el?.firstChild;
      if (textNode && textNode.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.selectNodeContents(textNode);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      }
    });
    await shopPage.waitForSelector('#cur-conv-selection-chip[data-visible="true"]');
    const chipText = await shopPage.locator('#cur-conv-selection-chip').textContent();
    if (!chipText?.trim()) {
      throw new Error('Selection chip rendered with empty text.');
    }
    await shopPage.waitForTimeout(200);
    await shopPage.screenshot({
      path: path.join(OUTPUT_DIR, '03-selection-chip.png'),
      animations: 'disabled'
    });

    // 4. Options — Formatting tab
    const optionsPage = await context.newPage();
    await optionsPage.setViewportSize(VIEWPORT);
    await optionsPage.goto(`chrome-extension://${extensionId}/src/options/options.html`);
    await optionsPage.waitForSelector('#tab-format');
    await optionsPage.locator('#tab-format').click();
    await optionsPage.waitForTimeout(450);
    await optionsPage.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await optionsPage.waitForTimeout(150);
    await optionsPage.screenshot({
      path: path.join(OUTPUT_DIR, '04-options-format.png'),
      animations: 'disabled'
    });

    // 5. Options — Rates tab
    await optionsPage.locator('#tab-rates').click();
    await optionsPage.waitForTimeout(450);
    await optionsPage.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await optionsPage.waitForTimeout(150);
    await optionsPage.screenshot({
      path: path.join(OUTPUT_DIR, '05-options-rates.png'),
      animations: 'disabled'
    });

    const files = fs.readdirSync(OUTPUT_DIR).sort();
    for (const file of files) {
      const full = path.join(OUTPUT_DIR, file);
      const buf = fs.readFileSync(full);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      console.log(`${file}: ${w}x${h} (${buf.length} bytes)`);
    }
  } finally {
    if (context) await context.close();
    await new Promise((resolve) => server.close(() => resolve(undefined)));
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
