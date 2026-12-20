# Currency Converter

Расширение для браузеров на базе Chromium Manifest V3. Находит цены на веб-страницах и переводит их в выбранную валюту, по умолчанию в `RUB`. Собирать проект не нужно, браузер загружает исходники напрямую.

Версия `3.0.0`, лицензия MIT. Готовый архив лежит на странице релиза [v3.0.0](https://github.com/trazxdxne/currency-converter/releases/tag/v3.0.0).

## Установка

Подходит любой Chromium-браузер: Google Chrome, Microsoft Edge, Brave, Vivaldi, Opera, Arc, Яндекс Браузер, Chromium.

1. Скачайте `currency-converter-v3.0.0.zip` из [релизов GitHub](https://github.com/trazxdxne/currency-converter/releases/tag/v3.0.0) и распакуйте его.
2. Откройте `chrome://extensions`, `edge://extensions` или `brave://extensions`.
3. Включите режим разработчика.
4. Нажмите загрузку распакованного расширения и выберите папку, в которой лежит `manifest.json`.

Для разработки вместо архива можно клонировать репозиторий:

```bash
git clone https://github.com/trazxdxne/currency-converter.git
```

## Как работает конвертация

Конвертер умеет дописывать сумму рядом с исходной ценой, например `$99.99 (8 353 ₽)`, или заменять ее на `8 353 ₽`. В режиме замены исходная цена и курс остаются в подсказке при наведении.

- Понимает множители `$1.5k`, `2 млн €`, `2.5B USD`, `500 тыс. zł` и `5кк`.
- Читает валюту из префиксов, суффиксов, соседних DOM-узлов и заголовков таблиц вроде `Price (USD)` или `Призовые ($)`.
- Не зависит от регистра обозначений вроде `12 br` и `50 kč`.
- Считает `,-` и `.--` нулевыми копейками: `500,- €` конвертируется, а голое `1 200,-` без валюты пропускается.
- Поддерживает `AMD`, но отсекает названия железа `Ryzen`, `Radeon`, `EPYC`, `Threadripper`, `Athlon` и `Instinct`.
- На карточке текущего сайта в popup ставится пауза на конкретный домен. Переключатель синхронизируется со списком исключений `ignoredSites`.
- Встроенный калькулятор в popup принимает те же множители, меняет направление перевода, показывает базовый курс пары, выводит код ошибки при сбое обновления и читает версию из `manifest.json`. Клик по названию источника открывает вкладку API в настройках.

## Настройки и разрешения

В настройках доступны 16 целевых валют, фильтр исходных валют с пресетами и ручным вводом кодов, пользовательские символы, четыре режима округления (`smart`, целое, два знака, точное), направление округления, разделители, порог минимальной суммы `minimumAmount`, задержка сканера `throttleMs`, три темы на CSS `light-dark()` и два языка интерфейса: русский и английский. Изменения сразу видны в блоке живого предпросмотра.

Конфигурация экспортируется и импортируется в JSON. Локальные API-ключи в экспорт не попадают. Сброс настроек защищен встроенным подтверждением на самой странице.

В `manifest.json` указаны только `storage`, `alarms` и `activeTab`. Права `"tabs"` и шаблон `"<all_urls>"` в `host_permissions` не используются. Для стандартной цепочки курсов разрешены четыре хоста: `cdn.jsdelivr.net`, `latest.currency-api.pages.dev`, `open.er-api.com` и `api.frankfurter.dev`. Шрифты `Plus Jakarta Sans` и `JetBrains Mono` лежат локально в `src/assets/fonts/`.

Остальные провайдеры и собственные адреса запрашиваются через `optional_host_permissions: ["https://*/*"]` только по клику на проверку или сохранение конкретного origin. При переключении с кастомного API старый origin отзывается через `chrome.permissions.remove()`. Секреты лежат отдельно в `chrome.storage.local` внутри карты `providerSecrets` со схемой версии 3, вводятся через поле `password` и не пишутся в `chrome.storage.sync` или логи.

## Источники курсов

Реестр источников и парсер находятся в [src/shared/providers.js](src/shared/providers.js). По умолчанию работает режим `auto`: он по очереди опрашивает открытые шлюзы `fawazahmed0`, `fawazahmed0_pages`, `open_er_api` и `frankfurter_v2`. Если выбран платный или свой API, эта же цепочка остается резервной.

| ID | Провайдер | Тип | Авторизация | Хост-разрешение |
| --- | --- | --- | --- | --- |
| `fawazahmed0` | fawazahmed0 via jsDelivr | открытый | нет | встроенное |
| `fawazahmed0_pages` | fawazahmed0 via Cloudflare Pages | открытый | нет | встроенное |
| `open_er_api` | ExchangeRate-API Open | открытый | нет | встроенное |
| `frankfurter_v2` | Frankfurter v2 | открытый | нет | встроенное |
| `cbr_daily` | CBR Daily JSON | открытый | нет | по запросу |
| `floatrates` | FloatRates | открытый | нет | по запросу |
| `openexchangerates` | OpenExchangeRates | API-ключ | query `app_id` | по запросу |
| `exchangerate_api_v6` | ExchangeRate-API v6 | API-ключ | header `Bearer` | по запросу |
| `currencyfreaks` | CurrencyFreaks | API-ключ | query `apikey` | по запросу |
| `currencyapi` | CurrencyAPI.com | API-ключ | header `apikey` | по запросу |
| `fxratesapi` | FXRatesAPI | API-ключ | query `api_key` | по запросу |
| `freecurrencyapi` | FreeCurrencyAPI.com | API-ключ | header `apikey` | по запросу |
| `custom` | Свой HTTPS JSON API | пользовательский | нет, query, Bearer или header | по запросу |

Свой API настраивается без `eval` и `new Function`, что совместимо с CSP в Manifest V3. Парсер поддерживает пути с точками и скобками, объекты и массивы, вложенные поля значений, делители номинала, снятие префиксов ключей, строковые числа, обратные курсы и пересчет базы в `USD`. На вкладке настроек есть пять готовых шаблонов. Когда активен `open_er_api`, в интерфейсе отображается обязательная ссылка атрибуции на ExchangeRate-API.

Сравнение API с ссылками на официальную документацию лежит в [docs/research-v3-apis.md](docs/research-v3-apis.md). Архитектурный план версии 3.0.0 записан в [docs/ROADMAP-v3.md](docs/ROADMAP-v3.md).

## Структура

```text
manifest.json                 манифест Chromium MV3
package.json                  скрипты проверок и dev-зависимости
tsconfig.json                 проверка JSDoc-типов с checkJs и strict
biome.json                    конфигурация линтера и форматтера
playwright.config.js          настройки E2E в Chromium
CHANGELOG.md                  история релизов 2.4.0-3.0.0
icons/                        иконки 16, 48 и 128 px
docs/
  research-v3-apis.md         разбор открытых, платных и BYO API
  ROADMAP-v3.md               архитектура и этапы 3.0.0
src/
  assets/fonts/               локальные шрифты WOFF2
  shared/
    currencies.js             каталог валют, символы и названия RU/EN
    providers.js              провайдеры, запросы и JSON-экстрактор
    converter.js              парсинг, множители, пересчет и округление
    storage.js                схема хранения v3, миграции и домены
    i18n.js                   словари RU/EN, темы и коды ошибок
    ui.css                    токены light-dark(), бейджи и контролы
  background/
    rate_service.js           опрос провайдеров, проверка прав и алармы
    service_worker.js         подключение событий Chrome к rate_service
  content/
    dom_scanner.js            обратимое сканирование DOM и MutationObserver
    content.js                инициализация и реакция на изменения настроек
    content.css               стили встроенных цен
  popup/
    popup.html, .css, .js     пауза сайта, калькулятор и статус курсов
  options/
    options.html, .css, .js   вкладки настроек, конструктор API и бэкап
tests/
  *.test.js                   юнит- и DOM-тесты на node:test и linkedom
  e2e/extension.spec.js       проверка распакованного расширения в Playwright
```

## Проверки

Установите dev-зависимости через `npm install`, затем запускайте нужный скрипт:

```bash
npm test               # юнит- и DOM-тесты
npm run test:coverage  # пороги 85% lines/functions, 80% branches
npm run typecheck      # tsc --noEmit
npm run lint           # biome check src tests manifest.json package.json
npm run lint:fix       # автоформатирование Biome
npm run test:e2e       # Playwright MV3 E2E
npm run verify         # typecheck, lint, test:coverage и test:e2e
```

Последний прогон на `3.0.0`: `tsc --noEmit` без ошибок, `biome check` без замечаний по 27 файлам, 87 из 87 тестов пройдены с покрытием 97.82% lines, 80.07% branches и 96.87% functions, Playwright E2E пройден.

## Лицензия

MIT.
