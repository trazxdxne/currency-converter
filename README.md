# 💱 Currency Converter (Chromium MV3)

**Версия:** `3.0.0` · **Манифест:** Chromium Manifest V3 · **Лицензия:** MIT · **Релиз:** [v3.0.0](https://github.com/trazxdxne/currency-converter/releases/tag/v3.0.0)

Расширение для браузеров на движке **Chromium** (Manifest V3), которое автоматически находит суммы в иностранных валютах на веб-страницах и конвертирует их в выбранную целевую валюту (по умолчанию **RUB**) по актуальному курсу. Работает напрямую из исходников без сборки.

---

## ✨ Возможности

- 🚀 **Работает «из коробки»**: не требует обязательных ключей API — каскад открытых источников (`fawazahmed0` jsDelivr CDN → Cloudflare Pages → `open.er-api.com` → `Frankfurter v2`) с поддержкой 200+ валют, резервированием и кешированием.
- 🔌 **Открытые, платные и собственные API**: встроенные пресеты `CBR Daily`, `FloatRates`, `OpenExchangeRates`, `ExchangeRate-API v6`, `CurrencyFreaks`, `CurrencyAPI.com`, `FXRatesAPI`, `FreeCurrencyAPI.com`, а также **конструктор своего HTTPS JSON API** без `eval` с шаблонами и живой проверкой соединения.
- 🔒 **Минимальные разрешения и приватность**:
  - Без `"tabs"` в `permissions` и без `"<all_urls>"` в `host_permissions` (`storage`, `alarms`, `activeTab`).
  - В `host_permissions` указаны только 4 хоста цепочки по умолчанию; платные пресеты, опциональные шлюзы и пользовательские API используют `optional_host_permissions: ["https://*/*"]` с запросом конкретного origin по клику (`chrome.permissions.request()`) и автоматическим отзывом при смене кастомного источника (`chrome.permissions.remove()`).
  - Локальные шрифты WOFF2 (`Plus Jakarta Sans`, `JetBrains Mono`) без внешних запросов к Google Fonts CDN.
  - Все API-ключи хранятся только локально в `chrome.storage.local` (`providerSecrets`, `schemaVersion: 3`) в маскированном поле `password`, никогда не попадают в `chrome.storage.sync`, экспорт настроек и логи.
- 💾 **Резервная копия настроек**: экспорт и импорт конфигурации в JSON (локальные API-ключи строго исключены) и сброс к значениям по умолчанию со встроенным двухэтапным подтверждением без `window.confirm()`.
- ⏸️ **Пауза для текущего сайта в 1 клик**: карточка **Текущий сайт** в Popup мгновенно включает или отключает конвертацию на активном домене и синхронизируется со списком исключений.
- ⚡ **Два режима отображения с адаптивным контрастом**:
  - **Добавлять рядом**: `$99.99 (8 353 ₽)`
  - **Заменять оригинал**: `8 353 ₽` (оригинал и курс видны во всплывающей подсказке при наведении).
- 🧠 **Точное распознавание без ложных срабатываний**:
  - Множители: `$1.5k`, `2 млн €`, `2.5B USD`, `500 тыс. zł`, `5кк`.
  - Префиксы, суффиксы, соседние DOM-узлы и заголовки таблиц (`Price (USD)`, `Призовые ($)`).
  - Нечувствительность к регистру символов (`12 br`, `50 kč`) и корректная обработка нулевых копеек (`500,- €` конвертируется, голое `1 200,-` без валюты игнорируется).
  - Поддержка армянского драма (`AMD`) с фильтрацией названий оборудования (`AMD Ryzen`, `Radeon`, `EPYC`, `Threadripper`, `Athlon`, `Instinct`).
- ⚙️ **Гибкая настройка и интерактивная песочница**:
  - 16 целевых валют, настраиваемый список исходных валют с пресетами (**Основные (4)**, **По умолчанию (15)**, **Все**, **Очистить**), а также пользовательские коды и символы.
  - Округление (`smart`, до целого, 2 знака, точное), направление (`round`, `ceil`, `floor`), разделители тысяч и дробной части.
  - Минимальный порог суммы (`minimumAmount`) и задержка сканера динамического DOM (`throttleMs`).
- 🧮 **Быстрый калькулятор и статус в Popup**:
  - Поддержка множителей (`$1.5k`), смена направления в 1 клик, пресеты, вставка и копирование результата.
  - Живая подсказка курса (`1 USD = 83.53 RUB`), кликабельный источник с переходом сразу в настройки API, структурированный баннер ошибок синхронизации (`401/403`, `429`, таймаут, нехватка прав), ссылка атрибуции для `open.er-api.com` и динамическая версия из `manifest.json`.
- 🎨 **Темы и языки**: светлая, темная и системная темы (`light-dark()`); интерфейс на русском и английском языках; `tabular-nums` для числовых значений.

---

## 🌐 Источники курсов (`src/shared/providers.js`)

| Режим / Провайдер | ID | Тип | Авторизация | Права хоста | Примечания |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Автовыбор (по умолчанию)** | `auto` | Каскад открытых API | Нет | Встроенные | `fawazahmed0` → `fawazahmed0_pages` → `open_er_api` → `frankfurter_v2` |
| fawazahmed0 (jsDelivr CDN) | `fawazahmed0` | Открытый | Нет | Встроенные | 200+ валют, статический CDN без лимитов |
| fawazahmed0 (Cloudflare Pages) | `fawazahmed0_pages` | Открытый | Нет | Встроенные | Зеркало `fawazahmed0` |
| ExchangeRate-API (Open) | `open_er_api` | Открытый | Нет | Встроенные | 160+ валют, отображается атрибуция |
| Frankfurter v2 (Central Banks) | `frankfurter_v2` | Открытый | Нет | Встроенные | 219 валют включая `RUB` (JSON-массив) |
| CBR Daily JSON (ЦБ РФ) | `cbr_daily` | Открытый | Нет | По запросу | 43 валюты, пересчет базы `RUB` → `USD` |
| FloatRates | `floatrates` | Открытый | Нет | По запросу | 80+ валют, обновление каждые 12 ч |
| OpenExchangeRates | `openexchangerates` | API-ключ | Query `app_id` | По запросу | 200+ валют, ежечасные обновления |
| ExchangeRate-API v6 | `exchangerate_api_v6` | API-ключ | Header `Bearer` | По запросу | 160+ валют, поле `conversion_rates` |
| CurrencyFreaks | `currencyfreaks` | API-ключ | Query `apikey` | По запросу | 1000+ валют, строковые значения курсов |
| CurrencyAPI.com | `currencyapi` | API-ключ | Header `apikey` | По запросу | 170+ валют, вложенное `data.{CODE}.value` |
| FXRatesAPI | `fxratesapi` | API-ключ | Query `api_key` | По запросу | 185+ валют |
| FreeCurrencyAPI.com | `freecurrencyapi` | API-ключ | Header `apikey` | По запросу | 33 валюты включая `RUB` |
| **Свой HTTPS JSON API** | `custom` | Пользовательский | Нет / Query / Bearer / Header | По запросу | Конструктор без `eval`, 5 встроенных шаблонов |

При выборе любого платного или пользовательского источника встроенная открытая цепочка остается резервной. Подробное сравнение источников и первичные ссылки: [docs/research-v3-apis.md](docs/research-v3-apis.md). План релиза: [docs/ROADMAP-v3.md](docs/ROADMAP-v3.md).

---

## 📦 Установка (Load Unpacked — без сборки)

Расширение работает во всех браузерах на базе Chromium (Google Chrome, Microsoft Edge, Brave, Vivaldi, Opera, Arc, Яндекс Браузер, Chromium).

### Вариант 1: Готовый архив из GitHub Releases

1. Скачайте `currency-converter-v3.0.0.zip` на странице [релизов](https://github.com/trazxdxne/currency-converter/releases/tag/v3.0.0).
2. Распакуйте архив в удобную папку.
3. Откройте страницу расширений (`chrome://extensions`, `edge://extensions` или `brave://extensions`).
4. Включите **Режим разработчика** (**Developer mode**).
5. Нажмите **Загрузить распакованное расширение** (**Load unpacked**) и выберите папку с `manifest.json`.

### Вариант 2: Клонирование репозитория

```bash
git clone https://github.com/trazxdxne/currency-converter.git
```

Далее выполните шаги 3–5 выше, указав корневую папку репозитория.

---

## 🏗️ Архитектура проекта (v3.0.0)

Кодовая база построена на изолированных глубоких модулях (`globalThis.CurrencyExt` в браузере/воркере и CommonJS `module.exports` в тестах):

```text
currency-converter/
├── manifest.json                 # Манифест Chromium Manifest V3 (version 3.0.0)
├── package.json                  # Dev-инструменты и скрипты верификации
├── tsconfig.json                 # Строгая проверка типов JSDoc (checkJs + strict)
├── biome.json                    # Линтер и форматтер JS / CSS / JSON
├── playwright.config.js          # Конфигурация E2E-тестов распакованного MV3
├── CHANGELOG.md                  # История изменений (2.4.0 – 3.0.0)
├── icons/                        # Иконки расширения (16, 48, 128 px)
├── docs/
│   ├── research-v3-apis.md       # Исследование открытых, платных и BYO API
│   └── ROADMAP-v3.md             # Архитектура и план релиза v3.0.0
├── src/
│   ├── assets/fonts/             # Локальные WOFF2-подмножества шрифтов
│   ├── shared/
│   │   ├── currencies.js         # Единый каталог валют, символов и RU/EN названий
│   │   ├── providers.js          # Каталог провайдеров, сборка запросов и JSON-экстрактор без eval
│   │   ├── converter.js          # Компилируемое ядро парсинга, конвертации и форматирования
│   │   ├── storage.js            # Адаптер хранилища, schemaVersion 3 и локальные секреты
│   │   ├── i18n.js               # Словари RU/EN, безопасный DOM-биндинг, темы и коды ошибок
│   │   └── ui.css                # Общие дизайн-токены light-dark(), статусы и компоненты
│   ├── background/
│   │   ├── rate_service.js       # Каскад провайдеров, проверка прав, testProvider и алармы
│   │   └── service_worker.js     # Тонкая MV3-обвязка событий Chrome
│   ├── content/
│   │   ├── dom_scanner.js        # Обратимый DOM-сканер и коалесцированный MutationObserver
│   │   ├── content.js            # Жизненный цикл контент-скрипта и синхронизация настроек
│   │   └── content.css           # Стили бейджей цен с адаптивным контрастом
│   ├── popup/
│   │   ├── popup.html            # Разметка Popup (сайт, калькулятор, ошибки, атрибуция)
│   │   ├── popup.css             # Стили Popup
│   │   └── popup.js              # Контроллер Popup
│   └── options/
│       ├── options.html          # Настройки (3 вкладки, конструктор API, бэкап, Live Sandbox)
│       ├── options.css           # Стили страницы настроек
│       └── options.js            # Контроллер настроек, прав хоста и автосохранения
└── tests/
    ├── *.test.js                 # Юнит- и DOM-тесты (node:test + linkedom)
    └── e2e/extension.spec.js     # E2E-тест распакованного расширения в Chromium (Playwright)
```

---

## 🧪 Разработка и проверка качества

Для запуска проверок установите dev-зависимости (`npm install`):

```bash
npm test               # Модульные и DOM-тесты (node:test + linkedom)
npm run test:coverage  # Тесты с порогами покрытия (>=85% lines/functions, >=80% branches)
npm run typecheck      # Статическая проверка типов (tsc --noEmit, checkJs + strict)
npm run lint           # Проверка кода и CSS через Biome
npm run lint:fix       # Автоформатирование и безопасные фиксы Biome
npm run test:e2e       # Playwright E2E-тест распакованного MV3-расширения
npm run verify         # Полный конвейер: typecheck && lint && test:coverage && test:e2e
```

Текущий результат на `v3.0.0`: `tsc --noEmit` без ошибок, `biome check` без замечаний, **87/87** юнит- и DOM-тестов (**97.82%** lines, **80.07%** branches, **96.87%** functions), **1/1** Playwright MV3 E2E.

---

## 📄 Лицензия

MIT License.
