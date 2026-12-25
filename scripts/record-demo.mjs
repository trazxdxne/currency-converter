import { execFileSync } from 'node:child_process';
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
const OUTPUT_GIF = path.join(REPO_ROOT, 'assets', 'demo.gif');

const VIEWPORT = { width: 1100, height: 700 };
const FPS = 10;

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

const DEMO_STORE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Nordic Tech Store — Currency Converter Demo</title>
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
        radial-gradient(900px 420px at 85% -10%, rgba(16, 185, 129, 0.14), transparent 60%),
        var(--bg);
      color: var(--text);
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      height: 56px;
      padding: 0 28px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(13, 17, 23, 0.86);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 600;
      font-size: 15px;
      letter-spacing: -0.01em;
    }
    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 999px;
      background: var(--accent);
      box-shadow: 0 0 12px rgba(16, 185, 129, 0.7);
    }
    .url-pill {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 12px;
      color: var(--muted);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 6px 14px;
    }
    .main {
      padding: 28px 36px;
      max-width: 1060px;
      width: 100%;
      margin: 0 auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 20px;
    }
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .hero h1 {
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .hero p {
      color: var(--muted);
      font-size: 14px;
      margin-top: 4px;
    }
    .tag {
      font-size: 12px;
      color: #6ee7b7;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.35);
      border-radius: 999px;
      padding: 5px 12px;
      font-weight: 500;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .card-kicker {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      font-weight: 600;
    }
    .card-title {
      font-size: 16px;
      font-weight: 600;
    }
    .price {
      font-size: 19px;
      font-weight: 700;
      margin-top: 4px;
      min-height: 28px;
    }
    .card-note {
      font-size: 12px;
      color: var(--muted);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      font-size: 14px;
    }
    th, td {
      text-align: left;
      padding: 12px 18px;
      border-bottom: 1px solid var(--border);
    }
    th {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      background: var(--surface-2);
    }
    tr:last-child td { border-bottom: none; }
    .right { text-align: right; }
    .badge-guard {
      font-size: 11px;
      color: #a5b4fc;
      background: rgba(99, 102, 241, 0.12);
      border: 1px solid rgba(99, 102, 241, 0.3);
      padding: 2px 8px;
      border-radius: 999px;
      margin-left: 8px;
    }
    .cur-conv-rub {
      color: #34d399 !important;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span>Nordic Hardware &amp; SaaS</span>
    </div>
    <div class="url-pill">https://store.example.test/pricing</div>
    <div class="tag">Manifest V3 Live Extension</div>
  </header>
  <main class="main">
    <div class="hero">
      <div>
        <h1>Global pricing, converted in place</h1>
        <p>Automatic detection across symbols, ISO codes, shorthand multipliers, and split DOM nodes.</p>
      </div>
      <div class="tag" id="demoStepBadge">Step 1 / 5 — Inline conversion</div>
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
  </main>
</body>
</html>`;

async function saveFrames(page, framesDir, counter, count, options = {}) {
  if (count <= 0) return;
  counter.value += 1;
  const firstFile = path.join(framesDir, `frame_${String(counter.value).padStart(4, '0')}.png`);
  await page.screenshot({ path: firstFile, animations: 'allow', ...options });
  for (let i = 1; i < count; i += 1) {
    counter.value += 1;
    const file = path.join(framesDir, `frame_${String(counter.value).padStart(4, '0')}.png`);
    fs.copyFileSync(firstFile, file);
  }
}

async function captureScrollableTab(page, framesDir, counter, options = {}) {
  const { topFrames = 12, holdFrames = 14, scrollSteps = 6 } = options;
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(100);
  await saveFrames(page, framesDir, counter, topFrames);

  const maxScroll = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  );
  if (maxScroll > 20) {
    const stopCount = Math.max(1, Math.ceil(maxScroll / (VIEWPORT.height * 0.8)));
    let prevY = 0;
    for (let s = 1; s <= stopCount; s += 1) {
      const fromY = prevY;
      const toY = Math.round((maxScroll * s) / stopCount);
      for (let step = 1; step <= scrollSteps; step += 1) {
        const t = step / scrollSteps;
        const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const y = Math.round(fromY + (toY - fromY) * eased);
        await page.evaluate((pos) => window.scrollTo({ top: pos, behavior: 'instant' }), y);
        await page.waitForTimeout(40);
        await saveFrames(page, framesDir, counter, 1);
      }
      await saveFrames(page, framesDir, counter, holdFrames);
      prevY = toY;
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(100);
  }
}

async function main() {
  if (!fs.existsSync(path.join(EXTENSION_PATH, 'manifest.json'))) {
    throw new Error(`Missing built extension at ${EXTENSION_PATH}. Run npm run build first.`);
  }

  fs.mkdirSync(path.dirname(OUTPUT_GIF), { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cur-conv-demo-'));
  const framesDir = path.join(tempRoot, 'frames');
  const userDataDir = path.join(tempRoot, 'profile');
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(userDataDir, { recursive: true });

  const server = http.createServer((req, res) => {
    if (req.url?.startsWith('/demo')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(DEMO_STORE_HTML);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let context;
  const counter = { value: 0 };

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      viewport: VIEWPORT,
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
            date: '2026-12-24',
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
              .map(([quote, rate]) => ({ date: '2026-12-24', base: 'USD', quote, rate }))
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
            date: '2026-12-24',
            usd: Object.fromEntries(Object.entries(rates).map(([k, v]) => [k.toLowerCase(), v]))
          };
        } else if (url.includes('api.frankfurter.dev')) {
          body = Object.entries(rates)
            .filter(([k]) => k !== 'USD')
            .map(([quote, rate]) => ({ date: '2026-12-24', base: 'USD', quote, rate }));
        }
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      };
      if (typeof service !== 'undefined' && typeof service.refresh === 'function') {
        await service.refresh();
      }
      await ext.storage.runMigrations();
      await chrome.storage.sync.set({ language: 'en', theme: 'dark', targetCurrency: 'RUB' });
      await ext.storage.saveRates(rates, 'open_er_api');
    }, DETERMINISTIC_RATES);

    // 1. Storefront conversion (including price range) + hover tooltip
    const shopPage = await context.newPage();
    await shopPage.setViewportSize(VIEWPORT);
    await shopPage.goto(`${baseUrl}/demo`);
    await shopPage.waitForSelector('#priceUsd .cur-conv-rub');
    await shopPage.waitForSelector('#priceRange .cur-conv-rub');
    await shopPage.waitForTimeout(300);
    await saveFrames(shopPage, framesDir, counter, 18); // 1.8s

    await shopPage.evaluate(() => {
      const badge = document.getElementById('demoStepBadge');
      if (badge) badge.textContent = 'Step 2 / 5 — Original rate tooltip';
    });
    await shopPage.locator('#priceUsd .cur-conv-rub').hover();
    await shopPage.waitForSelector('#cur-conv-tooltip[data-visible="true"]');
    await shopPage.waitForTimeout(200);
    await saveFrames(shopPage, framesDir, counter, 20); // 2.0s

    // 2. Selection chip on paused site
    await shopPage.mouse.move(10, 10);
    await shopPage.waitForFunction(
      () => document.getElementById('cur-conv-tooltip')?.getAttribute('data-visible') !== 'true'
    );
    await sw.evaluate(() => chrome.storage.sync.set({ ignoredSites: ['127.0.0.1'] }));
    await shopPage.waitForFunction(() => document.querySelectorAll('.cur-conv-wrap').length === 0);
    await shopPage.evaluate(() => {
      const badge = document.getElementById('demoStepBadge');
      if (badge) badge.textContent = 'Step 3 / 5 — Selection chip on paused site';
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
    await saveFrames(shopPage, framesDir, counter, 20); // 2.0s

    await shopPage.evaluate(() => {
      window.getSelection()?.removeAllRanges();
    });
    await shopPage.keyboard.press('Escape');
    await shopPage.waitForFunction(
      () =>
        document.getElementById('cur-conv-selection-chip')?.getAttribute('data-visible') !== 'true'
    );
    await sw.evaluate(() => chrome.storage.sync.set({ ignoredSites: [] }));
    await shopPage.waitForSelector('#priceUsd .cur-conv-rub');

    // 3. Capture real popup overlaid on storefront (like clicking the toolbar icon)
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 380, height: 472 });
    await popupPage.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
    await shopPage.bringToFront();
    await popupPage.reload();
    await popupPage.waitForSelector('#currentSiteDomain');
    await popupPage.waitForTimeout(300);
    const popupShotPath = path.join(tempRoot, 'popup.png');
    await popupPage.screenshot({ path: popupShotPath, animations: 'allow' });
    const popupBase64 = fs.readFileSync(popupShotPath).toString('base64');

    await shopPage.mouse.move(10, 10);
    await shopPage.waitForTimeout(350);
    await shopPage.evaluate((b64) => {
      const badge = document.getElementById('demoStepBadge');
      if (badge) badge.textContent = 'Step 4 / 5 — Popup & quick calc';
      const frame = document.createElement('div');
      frame.id = 'demoPopupOverlay';
      frame.style.cssText = [
        'position:fixed',
        'top:62px',
        'right:28px',
        'width:360px',
        'border-radius:14px',
        'overflow:hidden',
        'border:1px solid rgba(148,163,184,0.35)',
        'box-shadow:0 24px 64px rgba(0,0,0,0.65)',
        'z-index:999999',
        'background:#0f172a'
      ].join(';');
      const img = document.createElement('img');
      img.src = `data:image/png;base64,${b64}`;
      img.style.cssText = 'display:block;width:100%;height:auto;';
      frame.appendChild(img);
      document.body.appendChild(frame);
    }, popupBase64);
    await saveFrames(shopPage, framesDir, counter, 22); // 2.2s

    // 3. Options page showcase (General -> Currencies -> Format -> Sites -> Rates)
    const optionsPage = await context.newPage();
    await optionsPage.setViewportSize(VIEWPORT);
    await optionsPage.goto(`chrome-extension://${extensionId}/src/options/options.html`);
    await optionsPage.waitForSelector('#tab-general');
    await optionsPage.waitForTimeout(350);
    await captureScrollableTab(optionsPage, framesDir, counter, {
      topFrames: 12,
      holdFrames: 14,
      scrollSteps: 6
    });

    await optionsPage.locator('#tab-currencies').click();
    await optionsPage.waitForTimeout(350);
    await captureScrollableTab(optionsPage, framesDir, counter, {
      topFrames: 12,
      holdFrames: 14,
      scrollSteps: 6
    });

    await optionsPage.locator('#tab-format').click();
    await optionsPage.waitForTimeout(350);
    await captureScrollableTab(optionsPage, framesDir, counter, {
      topFrames: 14,
      holdFrames: 14,
      scrollSteps: 6
    });

    await optionsPage.locator('#tab-sites').click();
    await optionsPage.waitForTimeout(350);
    await saveFrames(optionsPage, framesDir, counter, 12);
    await optionsPage.getByRole('button', { name: 'Allowlist' }).click();
    await optionsPage.waitForTimeout(300);
    await captureScrollableTab(optionsPage, framesDir, counter, {
      topFrames: 14,
      holdFrames: 14,
      scrollSteps: 6
    });

    await optionsPage.locator('#tab-rates').click();
    await optionsPage.waitForTimeout(350);
    await captureScrollableTab(optionsPage, framesDir, counter, {
      topFrames: 12,
      holdFrames: 14,
      scrollSteps: 6
    });

    console.log(`Captured ${counter.value} frames. Encoding GIF with ffmpeg...`);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-framerate',
        String(FPS),
        '-i',
        path.join(framesDir, 'frame_%04d.png'),
        '-vf',
        'split[s0][s1];[s0]palettegen=max_colors=128:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3',
        '-loop',
        '0',
        OUTPUT_GIF
      ],
      { stdio: 'inherit' }
    );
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
