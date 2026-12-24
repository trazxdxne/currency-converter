const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const Converter = require('../src/shared/converter.js');
const DomScanner = require('../src/content/dom_scanner.js');

const RATES = { USD: 1, EUR: 0.92, RUB: 90, CZK: 23.5, KZT: 475 };

/** @param {Record<string, any>} [settings] */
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

/** @param {string} body @returns {any} */
function makeDom(body) {
  return new JSDOM(`<!doctype html><html><body>${body}</body></html>`).window.document;
}

function fakeScheduler() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    /** @param {() => void} fn @param {number} ms */
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, at: now + ms });
      return id;
    },
    /** @param {number} id */
    clearTimeout(id) {
      timers.delete(id);
    },
    /** @param {number} ms */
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
  /** @type {{ observing: boolean, callback: any, observes: number, factory?: any }} */
  const state = { observing: false, callback: null, observes: 0 };
  state.factory = (/** @type {any} */ callback) => {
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

/** @param {string} body @param {Record<string, any>} [settings] @param {Record<string, any>} [extra] */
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
    const { document, scanner } = setup('<p id="p">Price $100 today</p>', {
      displayMode: 'append'
    });
    const before = document.body.innerHTML;
    scanner.start();
    const wrap = document.querySelector('.cur-conv-wrap');
    assert.ok(wrap);
    assert.equal(wrap.getAttribute('data-cur-converted'), 'true');
    assert.equal(wrap.getAttribute('data-original-text'), '$100');
    assert.equal(wrap.querySelector('.cur-conv-orig').textContent, '$100');
    assert.equal(wrap.querySelector('.cur-conv-rub').textContent, ' (9 000 ₽)');
    assert.equal(wrap.querySelector('.cur-conv-rub').getAttribute('title'), null);
    assert.match(
      wrap.querySelector('.cur-conv-rub').getAttribute('data-cur-tooltip'),
      /\$100 \(90,00 ₽\)/
    );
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
    assert.equal(wrap.querySelector('.cur-conv-rub').textContent, '4 900 ₽');
  });

  it('is idempotent across repeated scans', () => {
    const { document, scanner } = setup('<p>$10 and $20</p>');
    scanner.start();
    scanner.scan();
    scanner.scan();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 2);
  });

  it('converts a symbol held in a sibling element or text node (behind & ahead) and reverts cleanly', () => {
    const { document, scanner } = setup('<div>$<!-- c --><br><span>100</span></div>', {
      displayMode: 'replace'
    });
    scanner.start();
    const wrap = document.querySelector('.cur-conv-wrap');
    assert.ok(wrap);
    assert.equal(wrap.querySelector('.cur-conv-rub').textContent, '9 000 ₽');
    const hidden = document.querySelector('[data-cur-sibling-hidden="true"]');
    assert.ok(hidden);
    assert.equal(hidden.getAttribute('data-cur-prev-text'), '$');
    scanner.stop();
    assert.equal(document.querySelector('[data-cur-sibling-hidden]'), null);
    assert.equal(document.querySelector('div').textContent, '$100');

    const ahead = setup('<div><span>100</span> <span>EUR</span></div>', { displayMode: 'append' });
    ahead.scanner.start();
    const aheadRub = ahead.document.querySelector('.cur-conv-rub');
    assert.ok(aheadRub);
    assert.equal(aheadRub.getAttribute('title'), null);
    assert.match(aheadRub.getAttribute('data-cur-tooltip'), /100 EUR/);
  });

  it('converts Steam approvetxn dual-token prices without leaving duplicate USD in replace or append mode', () => {
    const html =
      '<div class="approvetxn_lineitem_price">$19.99 USD</div>' +
      '<div id="review_total_value" class="price">$19.99 USD</div>';

    const replaced = setup(html, { displayMode: 'replace' });
    replaced.scanner.start();
    const repLine = replaced.document.querySelector('.approvetxn_lineitem_price');
    const repTotal = replaced.document.querySelector('#review_total_value');
    assert.equal(repLine.querySelector('.cur-conv-rub').textContent, '1 800 ₽');
    assert.equal(repTotal.querySelector('.cur-conv-rub').textContent, '1 800 ₽');
    assert.equal(
      repLine.querySelector('.cur-conv-wrap').getAttribute('data-original-text'),
      '$19.99 USD'
    );
    assert.match(
      repLine.querySelector('.cur-conv-rub').getAttribute('data-cur-tooltip'),
      /\$19\.99 USD/
    );
    assert.equal(repLine.querySelector('.cur-conv-rub').getAttribute('title'), null);
    assert.ok(!repLine.querySelector('.cur-conv-wrap').nextSibling);
    replaced.scanner.stop();
    assert.equal(repLine.textContent, '$19.99 USD');
    assert.equal(repTotal.textContent, '$19.99 USD');

    const appended = setup(html, { displayMode: 'append' });
    appended.scanner.start();
    const appLine = appended.document.querySelector('.approvetxn_lineitem_price');
    assert.equal(appLine.textContent, '$19.99 USD (1 800 ₽)');
    appended.scanner.stop();
  });

  it('hides split-node trailing duplicate ISO codes only across inline wrappers in replace mode', () => {
    const inlineSpan = setup('<div><span>$19.99</span> USD</div>', { displayMode: 'replace' });
    inlineSpan.scanner.start();
    const wrap1 = inlineSpan.document.querySelector('.cur-conv-wrap');
    assert.equal(wrap1.querySelector('.cur-conv-rub').textContent, '1 800 ₽');
    assert.match(
      wrap1.querySelector('.cur-conv-rub').getAttribute('data-cur-tooltip'),
      /\$19\.99 USD/
    );
    const hidden1 = inlineSpan.document.querySelector('[data-cur-sibling-hidden="true"]');
    assert.ok(hidden1);
    assert.equal(hidden1.getAttribute('data-cur-prev-text'), ' USD');
    inlineSpan.scanner.stop();
    assert.equal(inlineSpan.document.querySelector('div').textContent, '$19.99 USD');

    const splitDollar = setup('<div>$<span>19.99</span> USD</div>', { displayMode: 'replace' });
    splitDollar.scanner.start();
    const wrap2 = splitDollar.document.querySelector('.cur-conv-wrap');
    assert.equal(wrap2.querySelector('.cur-conv-rub').textContent, '1 800 ₽');
    assert.match(
      wrap2.querySelector('.cur-conv-rub').getAttribute('data-cur-tooltip'),
      /\$ 19\.99 USD/
    );
    assert.equal(
      splitDollar.document.querySelectorAll('[data-cur-sibling-hidden="true"]').length,
      2
    );
    splitDollar.scanner.stop();
    assert.equal(splitDollar.document.querySelector('div').textContent, '$19.99 USD');

    const elemTrail = setup('<div><span>$19.99</span> <span>USD</span></div>', {
      displayMode: 'replace'
    });
    elemTrail.scanner.start();
    assert.equal(elemTrail.document.querySelectorAll('[data-cur-sibling-hidden="true"]').length, 2);
    elemTrail.scanner.stop();
    assert.equal(elemTrail.document.querySelector('div').textContent, '$19.99 USD');

    const nextNum = setup('<div><span>$19.99</span> USD 10</div>', { displayMode: 'replace' });
    nextNum.scanner.start();
    assert.equal(nextNum.document.querySelector('[data-cur-sibling-hidden="true"]'), null);
    nextNum.scanner.stop();

    const diffCode = setup('<div><span>$19.99</span> EUR</div>', { displayMode: 'replace' });
    diffCode.scanner.start();
    assert.equal(diffCode.document.querySelector('[data-cur-sibling-hidden="true"]'), null);
    diffCode.scanner.stop();

    const tableCells = setup('<table><tr><td>$19.99</td><td>USD</td></tr></table>', {
      displayMode: 'replace'
    });
    tableCells.scanner.start();
    assert.equal(tableCells.document.querySelector('[data-cur-sibling-hidden="true"]'), null);
    assert.equal(tableCells.document.querySelectorAll('td')[1].textContent, 'USD');
    tableCells.scanner.stop();

    const siblingAhead = setup('<div><span>100</span> <span>EUR</span></div>', {
      displayMode: 'replace'
    });
    siblingAhead.scanner.start();
    const sibWrap = siblingAhead.document.querySelector('.cur-conv-wrap');
    assert.match(
      sibWrap.querySelector('.cur-conv-rub').getAttribute('data-cur-tooltip'),
      /100 EUR/
    );
    siblingAhead.scanner.stop();

    const alreadyHidden = setup(
      '<div><span>$19.99</span> <span data-cur-sibling-hidden="true">USD</span></div>',
      { displayMode: 'replace' }
    );
    alreadyHidden.scanner.start();
    assert.equal(
      alreadyHidden.document.querySelectorAll('[data-cur-sibling-hidden="true"]').length,
      1
    );
    alreadyHidden.scanner.stop();
  });

  it('infers the currency from a table header including shorter colspan rows and handles characterData mutations', () => {
    const { document, scheduler, observer, scanner } = setup(
      '<table><thead><tr><th>Rank</th><th>Team</th><th>Prize ($)</th></tr></thead>' +
        '<tbody><tr><td>Total</td><td>5000</td></tr><tr><td>1</td><td>Beta</td><td>50</td></tr></tbody></table>' +
        '<p id="dyn">wait</p>'
    );
    scanner.start();
    const wraps = document.querySelectorAll('.cur-conv-wrap');
    assert.equal(wraps.length, 1);
    assert.equal(wraps[0].getAttribute('data-original-text'), '5000');

    const dynText = document.getElementById('dyn').firstChild;
    dynText.nodeValue = '$40';
    observer.callback([{ type: 'characterData', target: dynText }]);
    scheduler.advance(150);
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 2);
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
    const scanner = DomScanner.create({
      document,
      engine: engineFor(),
      scheduler: fakeScheduler()
    });
    scanner.start();
    assert.equal(document.querySelectorAll('.cur-conv-wrap').length, 1);
    scanner.stop();
  });

  it('shows, positions, hides, and cleans up the custom floating tooltip without self-conversion', () => {
    const { document, scanner } = setup('<p id="a">$19.99 USD</p><p id="b">€50</p>', {
      displayMode: 'replace'
    });
    const view = document.defaultView;
    Object.defineProperty(document.documentElement, 'clientWidth', {
      value: 300,
      configurable: true
    });
    Object.defineProperty(document.documentElement, 'clientHeight', {
      value: 200,
      configurable: true
    });

    scanner.start();
    const rubA = document.querySelector('#a .cur-conv-rub');
    const rubB = document.querySelector('#b .cur-conv-rub');

    // Near top-right corner: should flip to bottom and clamp left inside viewport
    rubA.getBoundingClientRect = () => ({
      left: 250,
      top: 4,
      right: 295,
      bottom: 20,
      width: 45,
      height: 16
    });
    // Room above: should place on top
    rubB.getBoundingClientRect = () => ({
      left: 100,
      top: 120,
      right: 150,
      bottom: 136,
      width: 50,
      height: 16
    });

    rubA.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    const tip = document.getElementById('cur-conv-tooltip');
    assert.ok(tip);
    tip.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 160,
      bottom: 28,
      width: 160,
      height: 28
    });

    assert.equal(tip.getAttribute('data-visible'), 'true');
    assert.equal(tip.getAttribute('data-cur-tooltip-el'), 'true');
    assert.match(tip.textContent, /\$19\.99 USD/);
    assert.equal(rubA.getAttribute('aria-describedby'), 'cur-conv-tooltip');

    // Re-trigger via rubB then rubA so tip dimensions are measured during position()
    rubB.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    assert.equal(tip.getAttribute('data-placement'), 'top');
    assert.equal(rubA.getAttribute('aria-describedby'), null);
    assert.equal(rubB.getAttribute('aria-describedby'), 'cur-conv-tooltip');
    assert.equal(tip.style.left, '45px');
    assert.equal(tip.style.top, '84px');

    rubA.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    assert.equal(tip.getAttribute('data-placement'), 'bottom');
    assert.equal(tip.style.left, '132px');
    assert.equal(tip.style.top, '28px');

    // Tooltip text containing "$19.99 USD" must never be converted on rescan
    scanner.scan();
    assert.equal(tip.querySelectorAll('.cur-conv-wrap').length, 0);

    // Moving to a child text node of rubA counts as staying on activeTarget
    rubA.dispatchEvent(new view.MouseEvent('mouseout', { bubbles: true, relatedTarget: rubA }));
    assert.equal(tip.getAttribute('data-visible'), 'true');

    // Moving outside hides tooltip
    rubA.dispatchEvent(
      new view.MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })
    );
    assert.equal(tip.getAttribute('data-visible'), null);
    assert.equal(rubA.getAttribute('aria-describedby'), null);

    // Show via text node inside rubA, verify non-Escape key keeps visible, Escape hides
    rubA.firstChild.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    assert.equal(tip.getAttribute('data-visible'), 'true');
    document.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    assert.equal(tip.getAttribute('data-visible'), 'true');
    document.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(tip.getAttribute('data-visible'), null);

    // Scroll, resize, blur, and empty tooltip attribute
    rubA.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new view.Event('scroll', { bubbles: true }));
    assert.equal(tip.getAttribute('data-visible'), null);

    rubA.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    view.dispatchEvent(new view.Event('resize'));
    assert.equal(tip.getAttribute('data-visible'), null);

    rubA.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    view.dispatchEvent(new view.Event('blur'));
    assert.equal(tip.getAttribute('data-visible'), null);

    rubB.setAttribute('data-cur-tooltip', '');
    rubB.dispatchEvent(new view.MouseEvent('mouseover', { bubbles: true }));
    assert.equal(tip.getAttribute('data-visible'), null);

    // Stop removes tooltip element cleanly
    scanner.stop();
    assert.equal(document.getElementById('cur-conv-tooltip'), null);
  });
});
