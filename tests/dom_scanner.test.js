const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const Converter = require('../src/shared/converter.js');
const DomScanner = require('../src/content/dom_scanner.js');

const RATES = { USD: 1, EUR: 0.92, RUB: 90, CZK: 23.5, KZT: 475 };

function engineFor(settings = {}) {
  return Converter.compile({
    settings: {
      targetCurrency: 'RUB',
      rounding: '0',
      thousandSeparator: ' ',
      decimalSeparator: ',',
      enabledCurrencies: ['USD', 'EUR', 'CZK'],
      ...settings
    },
    rates: RATES
  });
}

function makeDom(body) {
  return parseHTML(`<!doctype html><html><body>${body}</body></html>`).document;
}

function fakeScheduler() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...timers]) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
    },
    pending: () => timers.size
  };
}

function fakeObserverFactory() {
  const state = { observing: false, callback: null, observes: 0 };
  state.factory = (callback) => {
    state.callback = callback;
    return {
      observe() {
        state.observing = true;
        state.observes += 1;
      },
      disconnect() {
        state.observing = false;
      }
    };
  };
  return state;
}

function setup(body, settings, extra = {}) {
  const document = makeDom(body);
  const scheduler = fakeScheduler();
  const observer = fakeObserverFactory();
  const scanner = DomScanner.create({
    document,
    engine: engineFor(settings),
    throttleMs: 150,
    scheduler,
    observerFactory: observer.factory,
    ...extra
  });
  return { document, scheduler, observer, scanner };
}

describe('CurrencyExt.domScanner - conversion and revert', () => {
  it('wraps an inline price in append mode and reverts to the exact original DOM', () => {
    const { document, scanner } = setup('<p id="p">Price $100 today</p>', { displayMode: 'append' });
    const before = document.body.innerHTML;
    scanner.start();
    const wrap = document.querySelector('.cur-conv-wrap');
    assert.ok(wrap);
    assert.equal(wrap.getAttribute('data-cur-converted'), 'true');
    assert.equal(wrap.getAttribute('data-original-text'), '$100');
    assert.equal(wrap.querySelector('.cur-conv-orig').textContent, '$100');
    assert.equal(wrap.querySelector('.cur-conv-rub').textContent, ' (9 000 ₽)');
    assert.match(wrap.querySelector('.cur-conv-rub').getAttribute('title'), /\$100 \(90,00 ₽\)/);
    scanner.stop();
    assert.equal(document.body.innerHTML, before);
    assert.equal(document.getElementById('p').childNodes.length, 1);
  });

  it('hides the original in replace mode', () => {
    const { document, scanner } = setup('<p>Only 50 EUR</p>', { displayMode: 'replace' });
    scanner.start();
    const wrap = document.querySelector('.cur-conv-wrap');
    assert.ok(wrap.classList.contains('cur-conv-replace'));
    assert.equal(wrap.querySelector('.cur-conv-orig').style.display, 'none');
    assert.equal(wrap.querySelector('.cur-conv-rub').textContent, '5 435 ₽');
  });

  it('is idempotent across repeated scans', () => {
    const { document, scanner } = setup('<p>$10 and $20</p>');
    scanner.start();
    scanner.scan();
    scanner.scan();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 2);
  });

  it('converts a symbol held in a sibling element and hides it in replace mode', () => {
    const { document, scanner } = setup('<div><span>$</span><span>100</span></div>', {
      displayMode: 'replace'
    });
    scanner.start();
    const wrap = document.querySelector('.cur-conv-wrap');
    assert.ok(wrap);
    assert.equal(wrap.querySelector('.cur-conv-rub').textContent, '9 000 ₽');
    const hidden = document.querySelector('[data-cur-sibling-hidden="true"]');
    assert.ok(hidden);
    scanner.stop();
    assert.equal(document.querySelector('[data-cur-sibling-hidden]'), null);
    assert.equal(document.querySelector('div').textContent, '$100');
  });

  it('infers the currency from a table header', () => {
    const { document, scanner } = setup(
      '<table><thead><tr><th>Team</th><th>Prize ($)</th></tr></thead>' +
        '<tbody><tr><td>Alpha</td><td>5000</td></tr><tr><td>Beta</td><td>50</td></tr></tbody></table>'
    );
    scanner.start();
    const wraps = document.querySelectorAll('.cur-conv-wrap');
    assert.equal(wraps.length, 1);
    assert.equal(wraps[0].getAttribute('data-original-text'), '5000');
  });

  it('skips script, textarea, code and contenteditable regions', () => {
    const { document, scanner } = setup(
      '<script>var p="$5";</script><textarea>$5</textarea><code>$5</code>' +
        '<div contenteditable="true">$5</div><p>ok $5</p>'
    );
    scanner.start();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 1);
    assert.match(document.querySelector('p').innerHTML, /cur-conv-wrap/);
  });

  it('converts nothing when no source currencies are enabled', () => {
    const { document, scanner } = setup('<p>$100</p>', { enabledCurrencies: [] });
    scanner.start();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 0);
  });

  it('does not convert when the source equals the target currency', () => {
    const { document, scanner } = setup('<p>$100</p>', { targetCurrency: 'USD' });
    scanner.start();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 0);
  });
});

describe('CurrencyExt.domScanner - scheduling and lifecycle', () => {
  it('coalesces mutation bursts into one throttled flush with observer bracketing', () => {
    const { document, scheduler, observer, scanner } = setup('<div id="host"></div>');
    scanner.start();
    assert.equal(observer.observing, true);
    const host = document.getElementById('host');
    const a = document.createElement('p');
    a.textContent = '$1';
    const b = document.createElement('p');
    b.textContent = '$2';
    host.append(a, b);
    observer.callback([{ type: 'childList', addedNodes: [a] }]);
    observer.callback([{ type: 'childList', addedNodes: [b] }]);
    assert.equal(scheduler.pending(), 1);
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 0);
    scheduler.advance(149);
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 0);
    scheduler.advance(1);
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 2);
    assert.equal(observer.observing, true);
  });

  it('requestRescan shares the same coalesced timer', () => {
    const { document, scheduler, scanner } = setup('<p>nothing</p>');
    scanner.start();
    document.querySelector('p').textContent = '$7';
    scanner.requestRescan();
    scanner.requestRescan();
    assert.equal(scheduler.pending(), 1);
    scheduler.advance(150);
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 1);
  });

  it('update() reverts old conversions and applies the new engine without stacking', () => {
    const { document, scanner } = setup('<p>$100</p>', { displayMode: 'append' });
    scanner.start();
    scanner.update({ engine: engineFor({ displayMode: 'replace', targetCurrency: 'EUR' }) });
    const wraps = document.querySelectorAll('.cur-conv-wrap');
    assert.equal(wraps.length, 1);
    assert.equal(wraps[0].querySelector('.cur-conv-rub').textContent, '92 €');
    assert.equal(document.querySelectorAll('.cur-conv-wrap .cur-conv-wrap').length, 0);
  });

  it('stop() cancels pending timers, disconnects, and reverts', () => {
    const { document, scheduler, observer, scanner } = setup('<p>$100</p>');
    scanner.start();
    scanner.requestRescan();
    scanner.stop();
    assert.equal(scheduler.pending(), 0);
    assert.equal(observer.observing, false);
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 0);
    assert.equal(document.querySelector('p').textContent, '$100');
  });

  it('survives a missing MutationObserver and still performs the initial scan', () => {
    const document = makeDom('<p>$100</p>');
    const scanner = DomScanner.create({ document, engine: engineFor(), scheduler: fakeScheduler() });
    scanner.start();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 1);
    scanner.stop();
  });
});
