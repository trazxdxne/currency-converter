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
});
