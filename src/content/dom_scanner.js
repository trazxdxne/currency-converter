// @ts-check
/**
 * CurrencyExt.domScanner - converts prices in a DOM subtree and keeps them
 * in sync with page mutations. The engine, scheduler and observer factory are
 * injected so the whole lifecycle is testable without a browser.
 *
 * Markup hooks (kept stable for CSS and external consumers):
 *   .cur-conv-wrap[data-cur-converted][data-original-text]
 *     .cur-conv-orig / .cur-conv-rub
 *   [data-cur-sibling-hidden][data-cur-prev-text | data-cur-prev-display]
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt || (root.CurrencyExt = {}));
  ns.domScanner = api;
})(
  /** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this),
  function () {
    'use strict';

    const ELEMENT = 1;
    const TEXT = 3;
    const COMMENT = 8;
    const IGNORED_TAGS = new Set([
      'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT', 'SELECT', 'OPTION',
      'BUTTON', 'SUP', 'HEAD', 'META', 'SVG', 'CANVAS', 'KBD', 'AUDIO', 'VIDEO'
    ]);
    const BLOCK_CONTAINERS = new Set(['BODY', 'HTML', 'TABLE', 'THEAD', 'TBODY', 'TR', 'FORM', 'UL', 'OL']);
    const WRAP_SELECTOR = '[data-cur-converted="true"]';
    const HIDDEN_SELECTOR = '[data-cur-sibling-hidden="true"]';
    const OBSERVE_OPTIONS = { childList: true, subtree: true, characterData: true };
    const BLANK = /[\s\u00A0\u202F]/g;

    /** @param {any} node */
    function tagOf(node) {
      return node && node.tagName ? String(node.tagName).toUpperCase() : '';
    }

    /** @param {any} el */
    function isEditable(el) {
      const attr = el.getAttribute && el.getAttribute('contenteditable');
      return attr === '' || attr === 'true' || attr === 'plaintext-only';
    }

    /** @param {any} el */
    function isExcludedElement(el) {
      return IGNORED_TAGS.has(tagOf(el)) || isEditable(el);
    }

    /** True when the node lives inside an ignored, editable, or already converted region. */
    /** @param {any} node */
    function isInsideExcluded(node) {
      for (let cur = node.nodeType === ELEMENT ? node : node.parentNode; cur; cur = cur.parentNode) {
        if (cur.nodeType !== ELEMENT) continue;
        if (isExcludedElement(cur) || cur.getAttribute('data-cur-converted') === 'true') return true;
      }
      return false;
    }

    /** @param {any} node */
    function isBlank(node) {
      if (!node) return false;
      if (node.nodeType === COMMENT) return true;
      if (node.nodeType === TEXT) return String(node.nodeValue).replace(BLANK, '') === '';
      if (node.nodeType !== ELEMENT) return false;
      if (tagOf(node) === 'BR') return true;
      return nodeText(node).replace(BLANK, '') === '';
    }

    /** @param {any} node */
    function nodeText(node) {
      if (!node) return '';
      if (node.nodeType === ELEMENT && node.getAttribute('data-cur-sibling-hidden') === 'true') {
        const prev = node.getAttribute('data-cur-prev-text');
        if (prev !== null) return prev.trim();
      }
      return String(node.textContent || '').trim();
    }

    /** @param {any} curr @param {'previousSibling' | 'nextSibling'} prop */
    function hasContentOnSide(curr, prop) {
      for (let n = curr[prop]; n; n = n[prop]) if (!isBlank(n)) return true;
      return false;
    }

    /**
     * Nearest non-blank neighbour, ascending at most two levels through inline parents.
     * @param {any} node @param {'previousSibling' | 'nextSibling'} prop
     */
    function adjacent(node, prop) {
      let curr = node;
      /** @type {any[]} */
      const between = [];
      for (let level = 0; curr && level <= 2; level++) {
        for (let sib = curr[prop]; sib; sib = sib[prop]) {
          if (!isBlank(sib)) return { node: sib, between };
          between.push(sib);
        }
        const parent = curr.parentNode;
        if (!parent || parent.nodeType !== ELEMENT || BLOCK_CONTAINERS.has(tagOf(parent))) break;
        if (isEditable(parent) || hasContentOnSide(curr, prop)) break;
        curr = parent;
      }
      return null;
    }

    /** @param {any} document */
    function defaultObserverFactory(document) {
      const View = document && document.defaultView;
      if (!View || typeof View.MutationObserver !== 'function') return null;
      return (/** @type {Function} */ cb) => new View.MutationObserver(cb);
    }

    /**
     * @param {{
     *   document: any,
     *   engine: any,
     *   throttleMs?: number,
     *   scheduler?: { setTimeout: (fn: () => void, ms: number) => any, clearTimeout: (id: any) => void },
     *   observerFactory?: ((cb: (records: any[]) => void) => { observe: Function, disconnect: Function }) | null
     * }} options
     */
    function create(options) {
      const { document } = options;
      let engine = options.engine;
      let throttleMs = Number.isFinite(options.throttleMs) ? Number(options.throttleMs) : 150;
      const scheduler = options.scheduler || {
        setTimeout: (/** @type {() => void} */ fn, /** @type {number} */ ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (/** @type {any} */ id) => globalThis.clearTimeout(id)
      };
      const observerFactory =
        options.observerFactory !== undefined ? options.observerFactory : defaultObserverFactory(document);

      let running = false;
      /** @type {any} */
      let observer = null;
      /** @type {any} */
      let timer = null;
      let fullRescan = false;
      /** @type {Set<any>} */
      let pending = new Set();
      let processed = new WeakMap();

      function observe() {
        if (observer && document.body) observer.observe(document.body, OBSERVE_OPTIONS);
      }

      /** @param {() => void} fn */
      function paused(fn) {
        if (observer) observer.disconnect();
        try {
          fn();
        } finally {
          if (running) observe();
        }
      }

      function cancelTimer() {
        if (timer !== null) scheduler.clearTimeout(timer);
        timer = null;
      }

      /** @param {any} textNode */
      function siblingCurrency(textNode) {
        for (const [prop, ahead] of /** @type {const} */ ([['previousSibling', false], ['nextSibling', true]])) {
          for (let hit = adjacent(textNode, prop); hit; hit = adjacent(hit.node, prop)) {
            const txt = nodeText(hit.node);
            const token = txt && txt.length <= 8 && !/\d/.test(txt) ? engine.resolveToken(txt) : null;
            if (token) return { token, node: hit.node, between: hit.between, ahead };
            if (/[a-zA-Z\u0400-\u04FF\d]/.test(txt)) break;
          }
        }
        return null;
      }

      /** @param {any} textNode */
      function tableCurrency(textNode) {
        const td = closestTag(textNode.parentNode, 'TD');
        const tr = td && td.parentNode;
        const table = tr && closestTag(tr, 'TABLE');
        if (!td || !tr || !table) return null;
        const row = table.querySelector('thead tr') || table.querySelector('tr');
        if (!row) return null;
        const cells = Array.from(tr.children);
        const headers = Array.from(row.children);
        const index = cells.indexOf(td);
        const headerIndex =
          cells.length === headers.length ? index : headers.length - (cells.length - index);
        const header = headers[headerIndex];
        return header ? engine.resolveHeader(header.textContent || '') : null;
      }

      /** @param {any} node @param {string} tag */
      function closestTag(node, tag) {
        for (let cur = node; cur; cur = cur.parentNode) if (tagOf(cur) === tag) return cur;
        return null;
      }

      /** @param {any} node */
      function processTextNode(textNode) {
        const value = textNode.nodeValue;
        if (!value || !value.trim() || processed.get(textNode) === value) return;
        processed.set(textNode, value);
        if (isInsideExcluded(textNode) || !textNode.parentNode) return;
        /** @type {ReturnType<typeof siblingCurrency>} */
        let sibling = null;
        let tableCode;
        const next = adjacent(textNode, 'nextSibling');
        const matches = engine.scanText(value, {
          textAfterNode: next ? nodeText(next.node) : '',
          siblingBefore: () => {
            sibling = siblingCurrency(textNode);
            return sibling && sibling.token;
          },
          tableCurrency: () => (tableCode !== undefined ? tableCode : (tableCode = tableCurrency(textNode)))
        });
        if (!matches.length) return;
        replaceWithWraps(textNode, value, matches, sibling);
      }

      /** @param {any} match @param {ReturnType<typeof siblingCurrency>} sibling */
      function buildWrap(match, sibling) {
        const wrap = document.createElement('span');
        wrap.className = 'cur-conv-wrap';
        wrap.setAttribute('data-cur-converted', 'true');
        wrap.setAttribute('data-original-text', match.text);
        let shown = match.text.trim();
        if (match.source === 'sibling' && sibling) {
          const sym = sibling.token.symbol;
          shown = sibling.ahead ? shown + ' ' + sym : sym + ' ' + shown;
        }
        const orig = document.createElement('span');
        orig.className = 'cur-conv-orig';
        orig.textContent = match.text;
        const rub = document.createElement('span');
        rub.className = 'cur-conv-rub';
        rub.setAttribute('title', engine.formatRateTooltip(shown, match.from, match.to));
        if (engine.settings.displayMode === 'replace') {
          wrap.classList.add('cur-conv-replace');
          orig.style.display = 'none';
          rub.textContent = match.formatted;
        } else {
          rub.textContent = ' (' + match.formatted + ')';
        }
        wrap.append(orig, rub);
        return wrap;
      }

      /** @param {any} textNode @param {string} value @param {any[]} matches @param {ReturnType<typeof siblingCurrency>} sibling */
      function replaceWithWraps(textNode, value, matches, sibling) {
        const fragment = document.createDocumentFragment();
        let last = 0;
        for (const match of matches) {
          if (match.start > last) fragment.append(document.createTextNode(value.slice(last, match.start)));
          fragment.append(buildWrap(match, sibling));
          last = match.end;
        }
        if (last < value.length) fragment.append(document.createTextNode(value.slice(last)));
        textNode.parentNode.replaceChild(fragment, textNode);
        const usesSibling = matches.some((/** @type {any} */ m) => m.source === 'sibling');
        if (usesSibling && sibling && engine.settings.displayMode === 'replace') {
          [sibling.node, ...sibling.between].forEach(hideSibling);
        }
      }

      /** @param {any} node */
      function hideSibling(node) {
        if (!node || !node.parentNode) return;
        if (node.nodeType === TEXT) {
          const span = document.createElement('span');
          span.setAttribute('data-cur-sibling-hidden', 'true');
          span.setAttribute('data-cur-prev-text', node.nodeValue);
          span.style.display = 'none';
          node.parentNode.replaceChild(span, node);
        } else if (node.nodeType === ELEMENT && node.getAttribute('data-cur-sibling-hidden') !== 'true') {
          node.setAttribute('data-cur-sibling-hidden', 'true');
          node.setAttribute('data-cur-prev-display', node.style.display || '');
          node.style.display = 'none';
        }
      }

      /** @param {any} start */
      function scanSubtree(start) {
        if (!start) return;
        const stack = [start];
        while (stack.length) {
          const node = stack.pop();
          if (node.nodeType === TEXT) {
            processTextNode(node);
          } else if (node.nodeType === ELEMENT) {
            if (isExcludedElement(node) || node.getAttribute('data-cur-converted') === 'true') continue;
            const kids = node.childNodes;
            for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
          }
        }
      }

      function scan() {
        if (!document.body) return;
        paused(() => scanSubtree(document.body));
      }

      function revert() {
        /** @type {Set<any>} */
        const parents = new Set();
        paused(() => {
          for (const el of Array.from(document.querySelectorAll(HIDDEN_SELECTOR))) restoreHidden(el, parents);
          for (const wrap of Array.from(document.querySelectorAll(WRAP_SELECTOR))) {
            const parent = wrap.parentNode;
            if (!parent) continue;
            const text = wrap.getAttribute('data-original-text') || '';
            parent.replaceChild(document.createTextNode(text), wrap);
            parents.add(parent);
          }
          parents.forEach((p) => p.normalize());
        });
      }

      /** @param {any} el @param {Set<any>} parents */
      function restoreHidden(el, parents) {
        const prevText = el.getAttribute('data-cur-prev-text');
        if (prevText !== null && el.parentNode) {
          el.parentNode.replaceChild(document.createTextNode(prevText), el);
          parents.add(el.parentNode);
          return;
        }
        el.style.display = el.getAttribute('data-cur-prev-display') || '';
        if (!el.getAttribute('style')) el.removeAttribute('style');
        el.removeAttribute('data-cur-prev-display');
        el.removeAttribute('data-cur-sibling-hidden');
      }

      function flush() {
        cancelTimer();
        if (!running) return;
        const nodes = Array.from(pending);
        const everything = fullRescan;
        pending = new Set();
        fullRescan = false;
        paused(() => {
          if (everything) return scanSubtree(document.body);
          for (const node of nodes) {
            if (document.documentElement.contains(node) && !isInsideExcluded(node)) scanSubtree(node);
          }
        });
      }

      function scheduleFlush() {
        if (!running || timer !== null) return;
        timer = scheduler.setTimeout(() => {
          timer = null;
          flush();
        }, throttleMs);
      }

      function requestRescan() {
        fullRescan = true;
        scheduleFlush();
      }

      /** @param {any[]} records */
      function onMutations(records) {
        let queued = false;
        for (const record of records) {
          const added = record.type === 'childList' ? Array.from(record.addedNodes || []) : [record.target];
          for (const node of added) {
            if ((node.nodeType === ELEMENT || node.nodeType === TEXT) && !isInsideExcluded(node)) {
              pending.add(node);
              queued = true;
            }
          }
        }
        if (queued) scheduleFlush();
      }

      function start() {
        running = true;
        processed = new WeakMap();
        observer = observerFactory ? observerFactory(onMutations) : null;
        scan();
      }

      function stop() {
        running = false;
        cancelTimer();
        pending = new Set();
        fullRescan = false;
        if (observer) observer.disconnect();
        revert();
        observer = null;
      }

      /** @param {{ engine?: any, throttleMs?: number }} patch */
      function update(patch) {
        cancelTimer();
        pending = new Set();
        fullRescan = false;
        revert();
        if (patch.engine) engine = patch.engine;
        if (Number.isFinite(patch.throttleMs)) throttleMs = Number(patch.throttleMs);
        processed = new WeakMap();
        if (running) scan();
      }

      return Object.freeze({ start, stop, update, scan, flush, requestRescan, revert });
    }

    return { create };
  }
);
