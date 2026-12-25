const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const Converter = require('../src/shared/converter.js');
const SelectionChip = require('../src/content/selection_chip.js');

const RATES = { USD: 1, EUR: 0.9, RUB: 90 };

/**
 * @param {any} view
 * @param {string} text
 * @param {any} anchorNode
 * @param {{ width?: number, height?: number, top?: number, left?: number, bottom?: number }} [rect]
 */
function mockSelection(view, text, anchorNode, rect) {
  const collapsed = !text;
  view.getSelection = () => ({
    isCollapsed: collapsed,
    rangeCount: collapsed ? 0 : 1,
    anchorNode,
    focusNode: anchorNode,
    toString: () => text,
    getRangeAt: () => ({
      getBoundingClientRect: () =>
        rect || { width: 60, height: 18, top: 100, left: 120, bottom: 118, right: 180 }
    })
  });
}

describe('CurrencyExt.selectionChip', () => {
  it('shows chip for single price and price range, copies on click, and hides on Escape or stop', async () => {
    const dom = new JSDOM('<!doctype html><html><body><p id="p">$10–20</p></body></html>');
    const { document } = dom.window;
    const p = document.getElementById('p');
    /** @type {string[]} */
    const copied = [];
    const engine = Converter.compile({
      settings: { targetCurrency: 'RUB', rounding: '0', roundingStep: '1' },
      rates: RATES
    });
    const chipCtrl = SelectionChip.create({
      document,
      engine,
      copyLabel: 'Copy',
      copiedLabel: 'Copied',
      clipboard: {
        async writeText(val) {
          copied.push(val);
        }
      }
    });
    chipCtrl.start();

    mockSelection(dom.window, '$10–20', p?.firstChild);
    p?.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    const chip = document.getElementById('cur-conv-selection-chip');
    assert.ok(chip);
    assert.equal(chip.getAttribute('data-visible'), 'true');
    assert.equal(chip.textContent, '900 ₽ – 1 800 ₽');

    chip.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    chip.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(copied, ['900 ₽ – 1 800 ₽']);
    assert.equal(chip.getAttribute('data-copied'), 'true');
    assert.match(chip.textContent || '', /Copied/);

    document.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    document.dispatchEvent(new dom.window.KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
    assert.equal(chip.getAttribute('data-visible'), null);

    // Earlier pending clipboard completion must not affect a newer selection
    /** @type {() => void} */
    let resolveFirst = () => {};
    const slowChip = SelectionChip.create({
      document,
      engine,
      copiedLabel: 'Copied',
      clipboard: {
        writeText() {
          return new Promise((resolve) => {
            resolveFirst = resolve;
          });
        }
      }
    });
    chipCtrl.stop();
    slowChip.start();
    mockSelection(dom.window, '$10', p?.firstChild);
    p?.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    const chip2 = document.getElementById('cur-conv-selection-chip');
    assert.ok(chip2);
    chip2.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    mockSelection(dom.window, '$20', p?.firstChild);
    p?.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(chip2.textContent, '1 800 ₽');
    resolveFirst();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(chip2.getAttribute('data-copied'), null);
    assert.equal(chip2.getAttribute('data-visible'), 'true');
    assert.equal(chip2.textContent, '1 800 ₽');
    slowChip.stop();

    // Restart chipCtrl for the zero-rect positioning check
    chipCtrl.start();
    mockSelection(dom.window, '$100', p?.firstChild, {
      width: 0,
      height: 0,
      top: 0,
      left: 0,
      bottom: 0
    });
    p?.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    const chip3 = document.getElementById('cur-conv-selection-chip');
    assert.ok(chip3);
    assert.equal(chip3.getAttribute('data-visible'), 'true');
    assert.equal(chip3.textContent, '9 000 ₽');
    assert.equal(chip3.style.left, '12px');

    chipCtrl.stop();
    assert.equal(document.getElementById('cur-conv-selection-chip'), null);
  });

  it('ignores inputs, converted wraps, overly long selections, and non-price text', () => {
    const dom = new JSDOM(
      '<!doctype html><html><body><input id="inp" value="$10"><span class="cur-conv-wrap" data-cur-converted="true" id="wrap">$20</span><p id="p">hello</p></body></html>'
    );
    const { document } = dom.window;
    const engine = Converter.compile({
      settings: { targetCurrency: 'RUB', rounding: '0', roundingStep: '1' },
      rates: RATES
    });
    const chipCtrl = SelectionChip.create({ document, engine });
    chipCtrl.start();

    mockSelection(dom.window, '$10', document.getElementById('inp'));
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(document.getElementById('cur-conv-selection-chip'), null);

    mockSelection(dom.window, '$20', document.getElementById('wrap'));
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(document.getElementById('cur-conv-selection-chip'), null);

    mockSelection(dom.window, `$10 ${'x'.repeat(90)}`, document.getElementById('p'));
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(document.getElementById('cur-conv-selection-chip'), null);

    mockSelection(dom.window, 'hello world', document.getElementById('p'));
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(document.getElementById('cur-conv-selection-chip'), null);

    chipCtrl.update({ engine, copyLabel: 'Копировать', copiedLabel: 'Скопировано' });
    chipCtrl.stop();
  });

  it('handles multi-line prices, bare-number double-click expansion, selectionchange, and scoped scroll', async () => {
    const dom = new JSDOM(
      '<!doctype html><html><body>' +
        '<p id="dec">$19.99</p>' +
        '<div id="split"><span>$</span><span>49</span></div>' +
        '<div id="blockSplit"><div>$</div><span>49</span></div>' +
        '<div id="brSplit"><span>$</span><br><span>49</span></div>' +
        '<p id="suf">100 USD</p>' +
        '<p id="year">Year 2026</p>' +
        '<div id="otherScroll">scroll box</div>' +
        '</body></html>'
    );
    const { document } = dom.window;
    const engine = Converter.compile({
      settings: { targetCurrency: 'RUB', rounding: '0', roundingStep: '1' },
      rates: RATES
    });
    const chipCtrl = SelectionChip.create({ document, engine });
    chipCtrl.start();

    /** @param {any} range @param {string} text @param {any} anchor */
    const setRangeSelection = (range, text, anchor) => {
      /** @type {any} */ (dom.window).getSelection = () => ({
        isCollapsed: !text,
        rangeCount: text ? 1 : 0,
        anchorNode: anchor,
        focusNode: anchor,
        toString: () => text,
        getRangeAt: () => range
      });
    };

    const rect = { width: 40, height: 18, top: 100, left: 120, bottom: 118, right: 160 };

    // Multi-line split-DOM text normalized before scan
    const decNode = document.getElementById('dec')?.firstChild;
    setRangeSelection(
      {
        startContainer: decNode,
        startOffset: 0,
        endContainer: decNode,
        endOffset: 6,
        getBoundingClientRect: () => rect
      },
      '$\n19\n.\n99',
      decNode
    );
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    const chip = document.getElementById('cur-conv-selection-chip');
    assert.ok(chip);
    assert.equal(chip.getAttribute('data-visible'), 'true');
    assert.equal(chip.textContent, '1 799 ₽');

    // Bare number double-click inside "$19.99" expands prefix "$" and decimal ".99"
    setRangeSelection(
      {
        startContainer: decNode,
        startOffset: 1,
        endContainer: decNode,
        endOffset: 3,
        getBoundingClientRect: () => rect
      },
      '19',
      decNode
    );
    document.dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(chip.getAttribute('data-visible'), 'true');
    assert.equal(chip.textContent, '1 799 ₽');

    // Bare number inside split <span>$</span><span>49</span> expands inline sibling "$"
    const splitNum = document.getElementById('split')?.lastChild?.firstChild;
    setRangeSelection(
      {
        startContainer: splitNum,
        startOffset: 0,
        endContainer: splitNum,
        endOffset: 2,
        getBoundingClientRect: () => rect
      },
      '49',
      splitNum
    );
    document.dispatchEvent(new dom.window.Event('selectionchange', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(chip.getAttribute('data-visible'), 'true');
    assert.equal(chip.textContent, '4 410 ₽');

    // Bare number inside "100 USD" expands trailing " USD"
    const sufNode = document.getElementById('suf')?.firstChild;
    setRangeSelection(
      {
        startContainer: sufNode,
        startOffset: 0,
        endContainer: sufNode,
        endOffset: 3,
        getBoundingClientRect: () => rect
      },
      '100',
      sufNode
    );
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(chip.getAttribute('data-visible'), 'true');
    assert.equal(chip.textContent, '9 000 ₽');

    // Unrelated container scroll does NOT hide visible chip; document scroll DOES hide it
    document
      .getElementById('otherScroll')
      ?.dispatchEvent(new dom.window.Event('scroll', { bubbles: false }));
    assert.equal(chip.getAttribute('data-visible'), 'true');
    document.dispatchEvent(new dom.window.Event('scroll', { bubbles: false }));
    assert.equal(chip.getAttribute('data-visible'), null);

    // Non-price bare number "2026" inside "Year 2026" stays hidden
    const yearNode = document.getElementById('year')?.firstChild;
    setRangeSelection(
      {
        startContainer: yearNode,
        startOffset: 5,
        endContainer: yearNode,
        endOffset: 9,
        getBoundingClientRect: () => rect
      },
      '2026',
      yearNode
    );
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(chip.getAttribute('data-visible'), null);

    // Multi-line suffix code "19.99\nUSD"
    setRangeSelection(
      {
        startContainer: sufNode,
        startOffset: 0,
        endContainer: sufNode,
        endOffset: 7,
        getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0, bottom: 0 }),
        getClientRects: () => [rect]
      },
      '19.99\nUSD',
      sufNode
    );
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(chip.getAttribute('data-visible'), 'true');
    assert.equal(chip.textContent, '1 799 ₽');
    assert.notEqual(chip.style.left, '12px');

    // Selection spanning into a scrolling container (anchor outside, focus inside) hides chip
    const otherScroll = document.getElementById('otherScroll');
    /** @type {any} */ (dom.window).getSelection = () => ({
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: sufNode,
      focusNode: otherScroll?.firstChild,
      toString: () => '$100',
      getRangeAt: () => ({
        startContainer: sufNode,
        startOffset: 0,
        endContainer: otherScroll?.firstChild,
        endOffset: 4,
        commonAncestorContainer: document.body,
        getBoundingClientRect: () => rect
      })
    });
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    assert.equal(chip.getAttribute('data-visible'), 'true');
    otherScroll?.dispatchEvent(new dom.window.Event('scroll', { bubbles: false }));
    assert.equal(chip.getAttribute('data-visible'), null);

    // Block sibling and <br> boundaries must stop bare-number expansion
    const blockNum = document.getElementById('blockSplit')?.lastChild?.firstChild;
    setRangeSelection(
      {
        startContainer: blockNum,
        startOffset: 0,
        endContainer: blockNum,
        endOffset: 2,
        getBoundingClientRect: () => rect
      },
      '49',
      blockNum
    );
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(chip.getAttribute('data-visible'), null);

    const brNum = document.getElementById('brSplit')?.lastChild?.firstChild;
    setRangeSelection(
      {
        startContainer: brNum,
        startOffset: 0,
        endContainer: brNum,
        endOffset: 2,
        getBoundingClientRect: () => rect
      },
      '49',
      brNum
    );
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(chip.getAttribute('data-visible'), null);

    chipCtrl.stop();
  });
});
