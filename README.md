# Currency Converter

[![GitHub Release](https://img.shields.io/github/v/release/trazxdxne/currency-converter?style=flat-square&color=10b981)](https://github.com/trazxdxne/currency-converter/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-059669?style=flat-square)](manifest.json)
[![Platform](https://img.shields.io/badge/Browser-Chromium-lightgrey?style=flat-square)](https://github.com/trazxdxne/currency-converter/releases)

<p align="center">
  <kbd><b>Русский</b></kbd>&nbsp;•&nbsp;<a href="README.en.md"><kbd>English</kbd></a>
</p>

Расширение для Chromium (Manifest V3), которое автоматически находит цены на веб-страницах и переводит их в выбранную валюту (по умолчанию `RUB`). Интерфейс Popup и Options построен на React 19, Tailwind CSS v4, Motion и компонентах [SmoothUI](https://smoothui.dev/), а фоновые и контент-скрипты остаются на легком vanilla JS без лишнего веса.

> Минимальные права (`storage`, `alarms`, `activeTab`) без `"tabs"` и `"<all_urls>"`. Шрифты WOFF2 встроены локально, все API-ключи хранятся только в `chrome.storage.local` и не синхронизируются. См. [CHANGELOG.md](CHANGELOG.md).

## Возможности

- **Открытые курсы без ключа**: По умолчанию работает каскад `fawazahmed0` (jsDelivr CDN + Cloudflare Pages) → `open.er-api.com` → `Frankfurter v2` на 200+ валют включая `RUB`, с кэшированием и автообновлением.
- **Точное распознавание**: Понимает множители (`$1.5k`, `2 млн €`, `2.5B USD`, `500 тыс. zł`, `5кк`), соседние DOM-узлы, заголовки таблиц (`Price (USD)`), регистр (`12 br`, `50 kč`), нулевые копейки (`500,- €`, но не голое `1 200,-`), отсекает железо `AMD` (`Ryzen`, `Radeon`, `EPYC`) и позволяет задать валюту для голого `$` (`USD`, `CAD`, `AUD` или `Откл.`).
- **Два режима и пауза на сайт**: Добавляет сумму рядом (`$99.99 (8 353 ₽)`) или заменяет оригинал с подсказкой при наведении. Карточка текущего сайта в Popup ставит паузу на домен в 1 клик.
- **Платные и собственные API**: Встроенные пресеты (`CBR Daily`, `FloatRates`, `OpenExchangeRates`, `ExchangeRate-API v6`, `CurrencyFreaks`, `CurrencyAPI.com`, `FXRatesAPI`, `FreeCurrencyAPI.com`) и конструктор любого HTTPS JSON API без `eval` с проверкой соединения.
- **Popup, темы и бэкап**: Калькулятор с множителями, подсказкой курса и баннером ошибок, 16 целевых валют, живой предпросмотр, экспорт/импорт JSON без ключей, темы `light-dark()` и интерфейс RU/EN.

## Установка

Подходит любой браузер на базе Chromium (Chrome, Edge, Brave, Vivaldi, Opera, Arc, Яндекс Браузер).

**Из релиза (без сборки):**
1. Скачайте `currency-converter-v3.0.0.zip` со страницы [Releases](https://github.com/trazxdxne/currency-converter/releases/tag/v3.0.0) и распакуйте архив.
2. Откройте `chrome://extensions`, `edge://extensions` или `brave://extensions`.
3. Включите **Режим разработчика** и нажмите **Загрузить распакованное расширение**.
4. Выберите папку с файлом `manifest.json`.

**Из исходников:**
```bash
git clone https://github.com/trazxdxne/currency-converter.git
cd currency-converter
npm install
npm run build   # собирает готовое MV3-расширение в dist/
```
Затем загрузите распакованную папку `dist/` в браузере.

## Источники курсов

Реестр и единый парсер находятся в [src/shared/providers.js](src/shared/providers.js). При выборе платного или своего источника цепочка `auto` остается резервной.

| ID | Провайдер | Тип | Авторизация | Хост-права |
| :--- | :--- | :--- | :--- | :--- |
| `fawazahmed0` | fawazahmed0 (jsDelivr) | открытый | нет | встроенные |
| `fawazahmed0_pages` | fawazahmed0 (Pages) | открытый | нет | встроенные |
| `open_er_api` | ExchangeRate-API Open | открытый | нет | встроенные |
| `frankfurter_v2` | Frankfurter v2 | открытый | нет | встроенные |
| `cbr_daily` | CBR Daily JSON | открытый | нет | по запросу |
| `floatrates` | FloatRates | открытый | нет | по запросу |
| `openexchangerates` | OpenExchangeRates | API-ключ | query `app_id` | по запросу |
| `exchangerate_api_v6` | ExchangeRate-API v6 | API-ключ | header `Bearer` | по запросу |
| `currencyfreaks` | CurrencyFreaks | API-ключ | query `apikey` | по запросу |
| `currencyapi` | CurrencyAPI.com | API-ключ | header `apikey` | по запросу |
| `fxratesapi` | FXRatesAPI | API-ключ | query `api_key` | по запросу |
| `freecurrencyapi` | FreeCurrencyAPI.com | API-ключ | header `apikey` | по запросу |
| `custom` | Свой HTTPS JSON API | свой | нет / query / Bearer / header | по запросу |

Опциональные и свои хосты запрашиваются через `optional_host_permissions: ["https://*/*"]` только по клику на конкретный origin и отзываются при смене провайдера. Подробности: [docs/research-v3-apis.md](docs/research-v3-apis.md) и [docs/ROADMAP-v3.md](docs/ROADMAP-v3.md).

## Разработка и проверки

Модули построены вокруг `globalThis.CurrencyExt` (`src/shared/`: `currencies`, `providers`, `converter`, `storage`, `i18n`; `src/background/`: `rate_service`, `service_worker`; `src/content/`: `dom_scanner`, `content`; `src/popup/`; `src/options/`).

```bash
npm install
npm run build          # сборка Popup/Options (Vite + React + SmoothUI) в dist/
npm test               # юнит- и DOM-тесты ядра (node:test + linkedom)
npm run test:coverage  # пороги: 85% lines/functions, 80% branches
npm run test:ui        # компонентные тесты SmoothUI UI (Vitest + RTL)
npm run typecheck      # tsc --noEmit (tsconfig.json + tsconfig.ui.json)
npm run lint           # biome check src tests manifest.json package.json
npm run lint:fix       # автоформатирование Biome
npm run test:e2e       # Playwright MV3 E2E в Chromium против dist/
npm run verify         # полный прогон всех проверок
```
