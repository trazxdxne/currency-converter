# Currency Converter

[![GitHub Release](https://img.shields.io/github/v/release/trazxdxne/currency-converter?style=flat-square&color=10b981)](https://github.com/trazxdxne/currency-converter/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-059669?style=flat-square)](manifest.json)
[![Platform](https://img.shields.io/badge/Browser-Chromium%20%7C%20Firefox-lightgrey?style=flat-square)](https://github.com/trazxdxne/currency-converter/releases)

<p align="center">
  <kbd><b>Русский</b></kbd>&nbsp;•&nbsp;<a href="README.en.md"><kbd>English</kbd></a>
</p>

Расширение Manifest V3 для браузеров на базе Chromium и Firefox. Автоматически находит цены в иностранной валюте на веб-страницах и переводит их в выбранную валюту, по умолчанию в `RUB`.

<p align="center">
  <img src="assets/demo.gif" alt="Currency Converter demo" width="100%">
</p>

> Только права `storage`, `alarms` и `activeTab`, без доступа к списку вкладок. Сетевые запросы по умолчанию идут только на четыре открытых источника курсов, шрифты встроены в пакет, а API-ключи хранятся локально в `storage.local` и не синхронизируются.

## Возможности

- **Открытые курсы без ключа**: автоматическая резервная цепочка из `open.er-api.com`, `Frankfurter v2` и двух зеркал `fawazahmed0` на 200+ валют, включая `RUB`, с локальным кэшем и обновлением по расписанию.
- **Точное распознавание цен**: читает суммы в таблицах с валютой в заголовке, цены из нескольких HTML-элементов, диапазоны вроде `$10–20` и `50 - 100 EUR`, а также сокращения вроде `$1.5k`, `2 млн €` и `500 тыс. zł`. При включенной валюте `AMD` не путает армянский драм с комплектующими `AMD Ryzen` и `Radeon`. Для одиночного знака `$` можно выбрать `USD`, `CAD`, `AUD`, `NZD`, `SGD`, `HKD` или отключить пересчет.
- **Режимы отображения, плашка выделения и клавиши**: показывает пересчитанную сумму рядом с ценой или заменяет исходную, с подсказкой курса при наведении. Выделение цены открывает плавающую плашку с копированием даже на сайтах на паузе. Сочетания `Alt+Shift+C` и `Alt+Shift+X` ставят сайт на паузу и переключают режим отображения без открытия окна расширения.
- **Списки сайтов, ручные курсы и свои API**: поддержка черного и белого списка доменов, фиксированных курсов для выбранных пар валют, ЦБ РФ, FloatRates и шести сервисов по API-ключу, а также конструктор любого HTTPS JSON API с проверкой соединения.
- **Калькулятор, настройки и бэкап**: быстрый калькулятор в окне расширения, 16 целевых валют и предпросмотр формата в настройках. Поддерживаются экспорт и импорт настроек в JSON без API-ключей, светлая, темная и системная темы, русский и английский интерфейс.

## Установка

Подходит любой браузер на базе Chromium — Chrome, Edge, Brave, Vivaldi, Opera, Arc или Яндекс Браузер — а также Firefox 142 и новее.

**Chromium из релиза:**
1. Скачайте последний архив `currency-converter-chromium-*.zip` со страницы [Releases](https://github.com/trazxdxne/currency-converter/releases/latest) и распакуйте его.
2. Откройте `chrome://extensions`, `edge://extensions` или `brave://extensions`.
3. Включите **Режим разработчика** и нажмите **Загрузить распакованное расширение**.
4. Выберите папку с файлом `manifest.json`.

**Firefox из релиза:**
1. Скачайте последний пакет `currency-converter-firefox-*.xpi` со страницы [Releases](https://github.com/trazxdxne/currency-converter/releases/latest).
2. Для временной установки в обычном Firefox откройте `about:debugging#/runtime/this-firefox`, нажмите **Загрузить временное дополнение** и выберите скачанный файл `.xpi` или `dist-firefox/manifest.json` после сборки.
3. Пакет `.xpi` не подписан AMO; в Firefox Developer Edition, Nightly, Waterfox и LibreWolf его можно установить постоянно с отключенной проверкой подписи `xpinstall.signatures.required`.

**Из исходников:**
```bash
git clone https://github.com/trazxdxne/currency-converter.git
cd currency-converter
npm install
npm run build   # собирает dist/, dist-firefox/ и архивы в dist-packages/
```
Загрузите папку `dist/` в браузер на базе Chromium, файл `dist-firefox/manifest.json` в Firefox или готовые архивы `.zip` и `.xpi` из `dist-packages/`.

## Источники курсов

Реестр источников и парсер находятся в [src/shared/providers.js](src/shared/providers.js). Если выбранный источник недоступен, расширение переключается на резервную цепочку `auto` или локальный кэш.

| ID | Провайдер | Тип | Авторизация | Доступ к домену |
| :--- | :--- | :--- | :--- | :--- |
| `fawazahmed0` | fawazahmed0 jsDelivr | открытый | нет | встроенный |
| `fawazahmed0_pages` | fawazahmed0 Pages | открытый | нет | встроенный |
| `open_er_api` | ExchangeRate-API Open | открытый | нет | встроенный |
| `frankfurter_v2` | Frankfurter v2 | открытый | нет | встроенный |
| `cbr_daily` | CBR Daily JSON | открытый | нет | по запросу |
| `floatrates` | FloatRates | открытый | нет | по запросу |
| `openexchangerates` | OpenExchangeRates | API-ключ | параметр `app_id` | по запросу |
| `exchangerate_api_v6` | ExchangeRate-API v6 | API-ключ | заголовок `Bearer` | по запросу |
| `currencyfreaks` | CurrencyFreaks | API-ключ | параметр `apikey` | по запросу |
| `currencyapi` | CurrencyAPI.com | API-ключ | заголовок `apikey` | по запросу |
| `fxratesapi` | FXRatesAPI | API-ключ | параметр `api_key` | по запросу |
| `freecurrencyapi` | FreeCurrencyAPI.com | API-ключ | заголовок `apikey` | по запросу |
| `custom` | Свой HTTPS JSON API | свой | нет, параметр, Bearer или заголовок | по запросу |

Доступ к дополнительным и пользовательским API запрашивается через `optional_host_permissions` только для нужного домена при нажатии кнопки «Проверить и обновить» или «Сохранить и проверить». При переключении со своего API на другой источник это разрешение отзывается автоматически.

## Разработка и проверки

Окно расширения в `src/popup/` и страница настроек в `src/options/` собраны на React 19, Tailwind CSS v4, Motion и [SmoothUI](https://smoothui.dev/). Фоновый скрипт `src/background/`, контент-скрипт `src/content/` и общие модули `src/shared/` написаны на vanilla JS и сгруппированы под `globalThis.CurrencyExt`.

```bash
npm install
npm run build          # сборка dist/, dist-firefox/ и архивов в dist-packages/
npm run lint:firefox   # проверка пакета Firefox .xpi через addons-linter
npm test               # модульные и DOM-тесты ядра на node:test и jsdom
npm run test:coverage  # пороги покрытия: 85% lines и functions, 80% branches
npm run test:ui        # компонентные тесты интерфейса на Vitest и RTL
npm run typecheck      # проверка типов TypeScript
npm run lint           # проверка стиля и форматирования через Biome
npm run lint:fix       # автоисправление Biome
npm run test:e2e       # сквозные тесты в Chromium через Playwright
npm run verify         # полный прогон всех проверок
```
