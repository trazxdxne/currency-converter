const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Providers = require('../src/shared/providers.js');

/** @param {string} id */
function requireProvider(id) {
  const meta = Providers.getProvider(id);
  assert.ok(meta, `Expected provider ${id}`);
  return meta;
}

/** @param {string} id */
function requireTemplateExtractor(id) {
  const tpl = Providers.CUSTOM_TEMPLATES.find((t) => t.id === id);
  assert.ok(tpl, `Expected template ${id}`);
  return /** @type {any} */ ({
    ratesPath: '',
    format: 'map',
    baseCurrency: 'USD',
    ...tpl.config
  });
}

describe('CurrencyExt.providers - eval-free extractor across real API schemas', () => {
  it('extracts fawazahmed0 lowercase USD map and normalizes keys to uppercase', () => {
    const spec = requireProvider('fawazahmed0').extractor;
    const rates = Providers.extractRates(
      { date: '2026-12-20', usd: { eur: 0.92, rub: 83.5, btc: 0.00001 } },
      spec
    );
    assert.deepEqual(rates, { USD: 1, EUR: 0.92, RUB: 83.5, BTC: 0.00001 });
  });

  it('extracts Frankfurter v2 JSON array into USD-anchored map', () => {
    const spec = requireProvider('frankfurter_v2').extractor;
    const rates = Providers.extractRates(
      [
        { date: '2026-12-19', base: 'USD', quote: 'EUR', rate: 0.91 },
        { date: '2026-12-19', base: 'USD', quote: 'RUB', rate: 84.2 }
      ],
      spec
    );
    assert.deepEqual(rates, { USD: 1, EUR: 0.91, RUB: 84.2 });
  });

  it('extracts ExchangeRate-API Open and v6 (conversion_rates)', () => {
    const openSpec = requireProvider('open_er_api').extractor;
    const openRates = Providers.extractRates(
      { base_code: 'USD', rates: { USD: 1, RUB: 83.1, EUR: 0.92 } },
      openSpec
    );
    assert.deepEqual(openRates, { USD: 1, RUB: 83.1, EUR: 0.92 });

    const v6Spec = requireProvider('exchangerate_api_v6').extractor;
    const v6Rates = Providers.extractRates(
      { base_code: 'USD', conversion_rates: { USD: 1, RUB: 82.9, KZT: 495 } },
      v6Spec
    );
    assert.deepEqual(v6Rates, { USD: 1, RUB: 82.9, KZT: 495 });
  });

  it('rebases CBR latest.js (RUB base) to USD accurately', () => {
    const spec = requireProvider('cbr_daily').extractor;
    const rates = Providers.extractRates({ base: 'RUB', rates: { USD: 0.012, EUR: 0.0111 } }, spec);
    assert.ok(rates);
    assert.equal(rates.USD, 1);
    assert.ok(Math.abs(rates.RUB - 1 / 0.012) < 1e-6);
    assert.ok(Math.abs(rates.EUR - 0.0111 / 0.012) < 1e-6);
  });

  it('extracts CBR daily_json inverted scaled map and NBRB inverted scaled array', () => {
    const cbrSpec = requireTemplateExtractor('cbr_inverted');
    const cbrRates = Providers.extractRates(
      {
        Valute: {
          USD: { CharCode: 'USD', Nominal: 1, Value: 80 },
          JPY: { CharCode: 'JPY', Nominal: 100, Value: 50 }
        }
      },
      cbrSpec
    );
    assert.ok(cbrRates);
    assert.equal(cbrRates.USD, 1);
    assert.ok(Math.abs(cbrRates.RUB - 80) < 1e-6);
    assert.ok(Math.abs(cbrRates.JPY - 160) < 1e-6);

    const nbrbRates = Providers.extractRates(
      [
        { Cur_Abbreviation: 'USD', Cur_Scale: 1, Cur_OfficialRate: 3.2 },
        { Cur_Abbreviation: 'RUB', Cur_Scale: 100, Cur_OfficialRate: 4.0 }
      ],
      {
        ratesPath: '',
        format: 'array',
        codeField: 'Cur_Abbreviation',
        arrayRateField: 'Cur_OfficialRate',
        scaleField: 'Cur_Scale',
        baseCurrency: 'BYN',
        invertedRates: true
      }
    );
    assert.ok(nbrbRates);
    assert.equal(nbrbRates.USD, 1);
    assert.ok(Math.abs(nbrbRates.BYN - 3.2) < 1e-6);
    assert.ok(Math.abs(nbrbRates.RUB - 80) < 1e-6);
  });

  it('extracts FloatRates nested rate, CurrencyFreaks strings, CurrencyAPI nested value, and CurrencyLayer prefixed quotes', () => {
    const floatRates = Providers.extractRates(
      {
        eur: { code: 'EUR', rate: 0.91 },
        rub: { code: 'RUB', rate: 84.5 }
      },
      requireProvider('floatrates').extractor
    );
    assert.deepEqual(floatRates, { USD: 1, EUR: 0.91, RUB: 84.5 });

    const freakRates = Providers.extractRates(
      { base: 'USD', rates: { EUR: '0.914', RUB: '83.4500', BAD: '-1', NAN: 'nope' } },
      requireProvider('currencyfreaks').extractor
    );
    assert.deepEqual(freakRates, { USD: 1, EUR: 0.914, RUB: 83.45 });

    const currApiRates = Providers.extractRates(
      { data: { EUR: { code: 'EUR', value: 0.92 }, RUB: { code: 'RUB', value: 85 } } },
      requireProvider('currencyapi').extractor
    );
    assert.deepEqual(currApiRates, { USD: 1, EUR: 0.92, RUB: 85 });

    const layerSpec = requireTemplateExtractor('currencylayer');
    const layerRates = Providers.extractRates(
      { source: 'USD', quotes: { USDRUB: 86.2, USDEUR: 0.93 } },
      layerSpec
    );
    assert.deepEqual(layerRates, { USD: 1, RUB: 86.2, EUR: 0.93 });
  });

  it('rebases Fixer EUR base to USD and rejects payloads missing USD when base != USD', () => {
    const fixerSpec = requireTemplateExtractor('fixer_eur');
    const rebased = Providers.extractRates(
      { base: 'EUR', rates: { USD: 1.1, RUB: 99 } },
      fixerSpec
    );
    assert.ok(rebased);
    assert.equal(rebased.USD, 1);
    assert.ok(Math.abs(rebased.EUR - 1 / 1.1) < 1e-6);
    assert.ok(Math.abs(rebased.RUB - 99 / 1.1) < 1e-6);

    assert.equal(Providers.extractRates({ base: 'EUR', rates: { RUB: 99 } }, fixerSpec), null);
    assert.equal(Providers.extractRates(null, fixerSpec), null);
    assert.equal(Providers.extractRates({ base: 'USD', rates: { USD: 1 } }, fixerSpec), null);
  });

  it('supports bracket paths and blocks prototype-pollution segments', () => {
    const obj = { nested: { 'my-rates': [{ v: 42 }] } };
    assert.equal(Providers.resolvePath(obj, "nested['my-rates'][0].v"), 42);
    assert.equal(Providers.resolvePath(obj, '__proto__.polluted'), undefined);
    assert.equal(Providers.resolvePath(obj, 'constructor.prototype'), undefined);
    assert.equal(Providers.resolvePath(obj, 'nested.prototype'), undefined);
  });
});

describe('CurrencyExt.providers - request builder, validation & chain', () => {
  it('validates custom provider configs and derives exact HTTPS origin match patterns', () => {
    assert.equal(
      Providers.toOriginPattern('https://api.example.com:8443/v1/rates?k={{API_KEY}}'),
      'https://api.example.com/*'
    );
    assert.equal(Providers.toOriginPattern('http://insecure.example.com/rates'), null);
    assert.equal(Providers.toOriginPattern('not-a-url'), null);

    const empty = Providers.validateCustomConfig({ url: '' });
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.error, 'invalid_url');

    const httpOnly = Providers.validateCustomConfig({ url: 'http://api.example.com/rates' });
    assert.equal(httpOnly.ok, false);
    if (!httpOnly.ok) assert.equal(httpOnly.error, 'https_required');

    const missingParam = Providers.validateCustomConfig({
      url: 'https://api.example.com/rates',
      authMode: 'header_custom',
      authParamOrHeader: ''
    });
    assert.equal(missingParam.ok, false);
    if (!missingParam.ok) assert.equal(missingParam.error, 'missing_auth_param');

    const missingArr = Providers.validateCustomConfig({
      url: 'https://api.example.com/rates',
      format: 'array',
      codeField: '',
      arrayRateField: 'rate'
    });
    assert.equal(missingArr.ok, false);
    if (!missingArr.ok) assert.equal(missingArr.error, 'missing_array_fields');

    const ok = Providers.validateCustomConfig({
      name: 'My FX',
      url: 'https://fx.example.org/latest',
      authMode: 'header_bearer',
      format: 'map',
      ratesPath: 'rates',
      baseCurrency: 'usd'
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.origin, 'https://fx.example.org/*');
      assert.equal(ok.config.baseCurrency, 'USD');
    }
  });

  it('builds auth query, Bearer header, custom header, and {{API_KEY}} placeholder requests', () => {
    const bearerReq = Providers.buildRequest(requireProvider('exchangerate_api_v6'), 'secret-123');
    assert.equal(bearerReq.headers.Authorization, 'Bearer secret-123');
    assert.equal(bearerReq.requiresOptionalPermission, true);

    const customHeaderReq = Providers.buildRequest(requireProvider('currencyapi'), 'ck-abc');
    assert.equal(customHeaderReq.headers.apikey, 'ck-abc');

    const queryReq = Providers.buildRequest(requireProvider('openexchangerates'), 'a b&c');
    assert.match(queryReq.url, /app_id=a\+b%26c$/);

    const placeholderReq = Providers.buildRequest(
      {
        id: 'custom',
        label: 'Test',
        url: 'https://fx.example.com/{{API_KEY}}/latest',
        authMode: 'query',
        extractor: { ratesPath: 'rates', format: 'map', baseCurrency: 'USD' }
      },
      'k/1'
    );
    assert.equal(placeholderReq.url, 'https://fx.example.com/k%2F1/latest');
    assert.throws(() =>
      Providers.buildRequest(
        {
          id: 'custom',
          label: 'Bad',
          url: 'http://fx.example.com/latest',
          authMode: 'none',
          extractor: { ratesPath: 'rates', format: 'map', baseCurrency: 'USD' }
        },
        ''
      )
    );
  });

  it('orders default keyless chain cleanly and prepends selected keyed or custom provider', () => {
    const autoChain = Providers.buildProviderChain({});
    assert.deepEqual(
      autoChain.map((p) => p.id),
      ['fawazahmed0', 'fawazahmed0_pages', 'open_er_api', 'frankfurter_v2']
    );
    assert.ok(autoChain.every((p) => p.requiresOptionalPermission === false));

    const keyedChain = Providers.buildProviderChain({
      rateProvider: 'currencyapi',
      secrets: { currencyapi: 'my-key' }
    });
    assert.equal(keyedChain[0].id, 'currencyapi');
    assert.equal(keyedChain[1].id, 'fawazahmed0');

    const missingKeyChain = Providers.buildProviderChain({
      rateProvider: 'currencyapi',
      secrets: {}
    });
    assert.equal(missingKeyChain[0].id, 'fawazahmed0');

    const customChain = Providers.buildProviderChain({
      rateProvider: 'custom',
      customApiConfig: {
        name: 'Internal FX',
        url: 'https://fx.internal.test/api',
        authMode: 'header_custom',
        authParamOrHeader: 'X-Token',
        format: 'map',
        ratesPath: 'rates',
        baseCurrency: 'USD'
      },
      secrets: { custom: 'tok-9' }
    });
    assert.equal(customChain[0].id, 'custom');
    assert.equal(customChain[0].headers['X-Token'], 'tok-9');
    assert.equal(customChain[1].id, 'fawazahmed0');
    assert.equal(Object.isFrozen(Providers), true);
  });

  it('scopes builtin jsDelivr trust by path and blocks userinfo, key-in-authority, private hosts, and bad headers', () => {
    assert.equal(
      Providers.isBuiltinHost(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json'
      ),
      true
    );
    assert.equal(
      Providers.isBuiltinHost('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/*'),
      true
    );
    assert.equal(Providers.isBuiltinHost('https://cdn.jsdelivr.net/*'), false);
    assert.equal(Providers.isBuiltinHost('https://cdn.jsdelivr.net/gh/attacker/rates.json'), false);
    assert.equal(
      Providers.isBuiltinHost(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/../../gh/attacker/rates.json'
      ),
      false
    );
    assert.equal(Providers.isBuiltinHost('https://open.er-api.com:8443/v6/latest/USD'), false);

    const customJsDelivr = Providers.buildRequest(
      {
        id: 'custom',
        label: 'Attacker jsDelivr',
        url: 'https://cdn.jsdelivr.net/gh/attacker/rates.json',
        authMode: 'none',
        extractor: { ratesPath: 'rates', format: 'map', baseCurrency: 'USD' }
      },
      ''
    );
    assert.equal(customJsDelivr.requiresOptionalPermission, true);
    assert.equal(Object.getPrototypeOf(customJsDelivr.headers), null);

    // Userinfo and {{API_KEY}} in authority must be rejected
    assert.equal(Providers.toOriginPattern('https://user:pass@cdn.jsdelivr.net/foo'), null);
    assert.equal(Providers.toOriginPattern('https://{{API_KEY}}@cdn.jsdelivr.net/foo'), null);
    assert.equal(Providers.toOriginPattern('https://{{API_KEY}}.example.com/rates'), null);
    assert.equal(
      Providers.validateCustomConfig({ url: 'https://user:pass@api.example.com/rates' }).ok,
      false
    );

    // Localhost, loopback, link-local, private RFC1918/ULA, and single-label hosts must be rejected
    const blockedHosts = [
      'https://127.0.0.1/rates',
      'https://localhost/rates',
      'https://api.localhost/rates',
      'https://printer.local/rates',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.1/rates',
      'https://172.16.0.1/rates',
      'https://192.168.1.1/rates',
      'https://100.64.0.1/rates',
      'https://[::1]/rates',
      'https://[::ffff:127.0.0.1]/rates',
      'https://[fc00::1]/rates',
      'https://[fe80::1]/rates',
      'https://intranet/rates'
    ];
    for (const url of blockedHosts) {
      const check = Providers.validateCustomConfig({ url });
      assert.equal(check.ok, false, `Expected blocked host: ${url}`);
      if (!check.ok) assert.equal(check.error, 'disallowed_host', url);
    }

    // Valid public IPv6 literal remains allowed
    assert.equal(
      Providers.validateCustomConfig({ url: 'https://[2606:4700:4700::1111]/rates' }).ok,
      true
    );

    // Prototype keys, restricted headers, and invalid token chars must be rejected
    for (const badHeader of [
      '__proto__',
      'constructor',
      'prototype',
      'Host',
      'Cookie',
      'Sec-Fetch-Site',
      'Proxy-Authorization',
      'X-Bad Header',
      'X-Bad\r\nInject'
    ]) {
      assert.equal(Providers.isValidHeaderName(badHeader), false, badHeader);
      const res = Providers.validateCustomConfig({
        url: 'https://fx.example.org/latest',
        authMode: 'header_custom',
        authParamOrHeader: badHeader
      });
      assert.equal(res.ok, false, badHeader);
      if (!res.ok) assert.equal(res.error, 'invalid_auth_header', badHeader);
    }
    assert.equal(Providers.isValidHeaderName('X-API-Key'), true);

    assert.throws(() =>
      Providers.buildRequest(
        {
          id: 'custom',
          label: 'Bad Header',
          url: 'https://fx.example.org/latest',
          authMode: 'header_custom',
          authParamOrHeader: '__proto__',
          extractor: { ratesPath: 'rates', format: 'map', baseCurrency: 'USD' }
        },
        'secret'
      )
    );
    assert.throws(() =>
      Providers.buildRequest(
        {
          id: 'custom',
          label: 'Bad Secret',
          url: 'https://fx.example.org/latest',
          authMode: 'header_bearer',
          extractor: { ratesPath: 'rates', format: 'map', baseCurrency: 'USD' }
        },
        'bad\r\nsecret'
      )
    );
  });
});
