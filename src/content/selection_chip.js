// @ts-check
/**
 * CurrencyExt.selectionChip - floating pill showing converted value when the user
 * selects a price or price range, with one-click copy.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  ns.selectionChip = api;
})(/** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this), () => {
  const CHIP_ID = 'cur-conv-selection-chip';
  const CHIP_ATTR = 'data-cur-selection-chip';
  const ELEMENT = 1;
  const TEXT = 3;
  const MAX_SELECTION_LEN = 80;
  const BARE_NUMBER_RE = /^\d[\d\s.,\u00A0\u202F]*(?:\s*[kKmMbBtTкК])?$/;
  const INLINE_BLOCK_TAGS = new Set([
    'BODY',
    'HTML',
    'DIV',
    'P',
    'LI',
    'UL',
    'OL',
    'TD',
    'TH',
    'TR',
    'TABLE',
    'SECTION',
    'ARTICLE',
    'HEADER',
    'FOOTER',
    'MAIN',
    'NAV',
    'ASIDE',
    'FORM',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6'
  ]);

  /** @param {string} raw */
  function normalizeSelectedText(raw) {
    return String(raw || '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/(\d)\s*([.,])\s*(\d)/g, '$1$2$3')
      .trim();
  }

  /** @param {any} node */
  function isBlockBoundary(node) {
    if (!node || node.nodeType !== ELEMENT) return false;
    const tag = String(node.tagName || '').toUpperCase();
    return tag === 'BR' || INLINE_BLOCK_TAGS.has(tag);
  }

  /**
   * Walks up to two levels through inline siblings to find adjacent text on one side.
   * @param {any} node
   * @param {'previousSibling' | 'nextSibling'} prop
   * @returns {string}
   */
  function readAdjacentInlineText(node, prop) {
    let cur = node;
    for (let level = 0; cur && level <= 2; level++) {
      for (let sib = cur[prop]; sib; sib = sib[prop]) {
        if (isBlockBoundary(sib)) return '';
        const text = String(sib.textContent || '');
        if (text.trim()) return text;
      }
      const parent = cur.parentNode;
      if (!parent || parent.nodeType !== ELEMENT) break;
      const tag = String(parent.tagName || '').toUpperCase();
      if (INLINE_BLOCK_TAGS.has(tag)) break;
      cur = parent;
    }
    return '';
  }

  /**
   * Reads immediately touching text before the start of a range (up to 8 chars).
   * @param {any} range
   * @returns {string}
   */
  function readTextBeforeRange(range) {
    const sc = range?.startContainer;
    if (!sc) return '';
    if (sc.nodeType === TEXT) {
      const offset = Math.max(0, Number(range.startOffset) || 0);
      const val = String(sc.nodeValue || '');
      if (offset > 0) return val.slice(Math.max(0, offset - 8), offset);
      return readAdjacentInlineText(sc, 'previousSibling').slice(-8);
    }
    if (sc.nodeType === ELEMENT && sc.childNodes?.length) {
      const idx = Number(range.startOffset) || 0;
      const ref = idx > 0 ? sc.childNodes[idx - 1] : sc;
      if (isBlockBoundary(ref)) return '';
      if (idx > 0 && ref) {
        const t = String(ref.textContent || '');
        if (t.trim()) return t.slice(-8);
      }
      return readAdjacentInlineText(ref || sc, 'previousSibling').slice(-8);
    }
    return '';
  }

  /**
   * Reads immediately touching text after the end of a range (up to 12 chars).
   * @param {any} range
   * @returns {string}
   */
  function readTextAfterRange(range) {
    const ec = range?.endContainer;
    if (!ec) return '';
    if (ec.nodeType === TEXT) {
      const offset = Math.max(0, Number(range.endOffset) || 0);
      const val = String(ec.nodeValue || '');
      if (offset < val.length) return val.slice(offset, offset + 12);
      return readAdjacentInlineText(ec, 'nextSibling').slice(0, 12);
    }
    if (ec.nodeType === ELEMENT && ec.childNodes?.length) {
      const idx = Number(range.endOffset) || 0;
      const ref = idx < ec.childNodes.length ? ec.childNodes[idx] : ec;
      if (isBlockBoundary(ref)) return '';
      if (idx < ec.childNodes.length && ref) {
        const t = String(ref.textContent || '');
        if (t.trim()) return t.slice(0, 12);
      }
      return readAdjacentInlineText(ref || ec, 'nextSibling').slice(0, 12);
    }
    return '';
  }

  /**
   * Expands a bare-number selection using immediately touching currency symbols/codes
   * (for example, double-clicking `19` in `$19.99` or `49` in `<span>$</span><span>49</span>`).
   * @param {any} range
   * @param {string} normalized
   * @param {any} engine
   * @returns {any[]}
   */
  function expandBareNumberSelection(range, normalized, engine) {
    if (!BARE_NUMBER_RE.test(normalized)) return [];
    const beforeRaw = readTextBeforeRange(range);
    const afterRaw = readTextAfterRange(range);
    const prefixMatch = /([^\d\r\n]{1,8})$/.exec(beforeRaw);
    const prefix = prefixMatch ? prefixMatch[1] : '';
    let decimalTail = '';
    let afterRest = afterRaw;
    const decMatch = /^([.,]\d{1,2})(?!\d)/.exec(afterRaw);
    if (decMatch) {
      decimalTail = decMatch[1];
      afterRest = afterRaw.slice(decMatch[0].length);
    }
    const suffixMatch = /^([^\d\r\n]{1,8})/.exec(afterRest);
    const suffix = suffixMatch ? suffixMatch[1] : '';
    if (!prefix && !suffix) return [];
    const expanded = normalizeSelectedText(`${prefix}${normalized}${decimalTail}${suffix}`);
    const matches = engine.scanText(expanded);
    return matches.length === 1 ? matches : [];
  }

  /** @param {any} node */
  function isInsideBlockedNode(node) {
    let cur = node?.nodeType === ELEMENT ? node : node?.parentNode;
    while (cur) {
      if (cur.nodeType === ELEMENT) {
        const tag = String(cur.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
        const ce = cur.getAttribute?.('contenteditable');
        if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
        if (
          cur.getAttribute?.('data-cur-converted') === 'true' ||
          cur.getAttribute?.(CHIP_ATTR) === 'true'
        ) {
          return true;
        }
      }
      cur = cur.parentNode;
    }
    return false;
  }

  /** @param {any} target */
  function isChipTarget(target) {
    const el = target?.nodeType === ELEMENT ? target : target?.parentElement;
    return Boolean(el?.closest?.(`#${CHIP_ID}`));
  }

  /**
   * @param {{
   *   document: any,
   *   engine: any,
   *   copyLabel?: string,
   *   copiedLabel?: string,
   *   clipboard?: { writeText?: (text: string) => Promise<void> } | null
   * }} options
   */
  function create(options) {
    const { document } = options;
    const view = document?.defaultView;
    let engine = options.engine;
    let copyLabel = options.copyLabel || 'Copy';
    let copiedLabel = options.copiedLabel || 'Copied';
    const clipboard = options.clipboard;

    /** @type {any} */
    let chip = null;
    /** @type {any} */
    let copiedTimer = null;
    /** @type {any} */
    let evalTimer = null;
    let currentValue = '';
    let attached = false;
    let pointerDown = false;
    let revision = 0;

    function clearCopiedTimer() {
      if (copiedTimer !== null) {
        globalThis.clearTimeout(copiedTimer);
        copiedTimer = null;
      }
    }

    function clearEvalTimer() {
      if (evalTimer !== null) {
        globalThis.clearTimeout(evalTimer);
        evalTimer = null;
      }
    }

    /** @param {number} delayMs */
    function scheduleEval(delayMs) {
      clearEvalTimer();
      evalTimer = globalThis.setTimeout(() => {
        evalTimer = null;
        evaluateSelection();
      }, delayMs);
    }

    function ensureChip() {
      if (chip?.parentNode) return chip;
      const host = document.documentElement || document.body;
      if (!host) return null;
      chip = document.createElement('button');
      chip.type = 'button';
      chip.id = CHIP_ID;
      chip.className = 'cur-conv-selection-chip';
      chip.setAttribute(CHIP_ATTR, 'true');
      chip.addEventListener('mousedown', onChipMouseDown);
      chip.addEventListener('click', onChipClick);
      host.appendChild(chip);
      return chip;
    }

    function hide() {
      revision += 1;
      clearCopiedTimer();
      clearEvalTimer();
      currentValue = '';
      if (chip) {
        chip.removeAttribute('data-visible');
        chip.removeAttribute('data-copied');
      }
    }

    /** @param {any} event */
    function onChipMouseDown(event) {
      event.preventDefault();
      event.stopPropagation();
    }

    /** @param {any} event */
    async function onChipClick(event) {
      event.preventDefault();
      event.stopPropagation();
      if (!currentValue || !chip) return;
      const customWrite = clipboard?.writeText;
      const writer = customWrite
        ? (/** @type {string} */ t) => customWrite.call(clipboard, t)
        : view?.navigator?.clipboard?.writeText
          ? (/** @type {string} */ t) => view.navigator.clipboard.writeText(t)
          : null;
      if (!writer) return;
      const myRevision = revision;
      try {
        await writer(currentValue);
        if (!chip || myRevision !== revision) return;
        chip.textContent = `\u2713 ${copiedLabel}`;
        chip.setAttribute('data-copied', 'true');
        clearCopiedTimer();
        copiedTimer = globalThis.setTimeout(() => {
          if (myRevision === revision) hide();
        }, 900);
      } catch {
        if (myRevision === revision) hide();
      }
    }

    /** @param {any} range @param {any} el */
    function position(range, el) {
      let rect = range?.getBoundingClientRect?.();
      const empty =
        !rect || (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0);
      if (empty) {
        const firstClientRect = range?.getClientRects?.()?.[0];
        if (firstClientRect) rect = firstClientRect;
      }
      const tipRect = el.getBoundingClientRect?.() || { width: 80, height: 28 };
      const vw = document.documentElement?.clientWidth || view?.innerWidth || 0;
      const vh = document.documentElement?.clientHeight || view?.innerHeight || 0;
      if (!rect || (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0)) {
        el.style.left = '12px';
        el.style.top = '12px';
        return;
      }
      const gap = 8;
      const pad = 8;
      const aboveTop = rect.top - tipRect.height - gap;
      const belowTop = rect.bottom + gap;
      let top = aboveTop;
      if (aboveTop < pad && belowTop + tipRect.height <= vh - pad) {
        top = belowTop;
      }
      top = Math.min(Math.max(pad, top), Math.max(pad, vh - tipRect.height - pad));
      const centered = rect.left + rect.width / 2 - tipRect.width / 2;
      const left = Math.min(Math.max(pad, centered), Math.max(pad, vw - tipRect.width - pad));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
    }

    /** @param {any} [event] */
    function evaluateSelection(event) {
      if (isChipTarget(event?.target)) return;
      const sel = view?.getSelection?.();
      if (!sel || sel.isCollapsed || !sel.rangeCount) {
        hide();
        return;
      }
      if (isInsideBlockedNode(sel.anchorNode) || isInsideBlockedNode(sel.focusNode)) {
        hide();
        return;
      }
      const rawText = String(sel.toString() || '');
      const text = normalizeSelectedText(rawText);
      if (!text || text.length > MAX_SELECTION_LEN) {
        hide();
        return;
      }
      const range = sel.getRangeAt(0);
      let matches = engine.scanText(text);
      if (matches.length === 0) {
        matches = expandBareNumberSelection(range, text, engine);
      }
      if (matches.length !== 1 && matches.length !== 2) {
        hide();
        return;
      }
      const value =
        matches.length === 1
          ? matches[0].formatted
          : `${matches[0].formatted} \u2013 ${matches[1].formatted}`;
      const el = ensureChip();
      if (!el) return;
      revision += 1;
      clearCopiedTimer();
      clearEvalTimer();
      currentValue = value;
      el.textContent = value;
      el.setAttribute('aria-label', `${copyLabel} ${value}`);
      el.removeAttribute('data-copied');
      position(range, el);
      el.setAttribute('data-visible', 'true');
    }

    /** @param {any} event */
    function onMouseDown(event) {
      if (isChipTarget(event?.target)) return;
      pointerDown = true;
      hide();
    }

    /** @param {any} event */
    function onMouseUp(event) {
      pointerDown = false;
      evaluateSelection(event);
      if (!currentValue) scheduleEval(0);
    }

    function onWindowMouseUp() {
      pointerDown = false;
    }

    function onDoubleClick() {
      scheduleEval(0);
    }

    function onSelectionChange() {
      const sel = view?.getSelection?.();
      if (!sel || sel.isCollapsed) {
        hide();
        return;
      }
      scheduleEval(pointerDown ? 220 : 60);
    }

    /** @param {any} event */
    function onScroll(event) {
      const target = event?.target;
      if (
        !target ||
        target === document ||
        target === document.documentElement ||
        target === document.body ||
        target === view
      ) {
        hide();
        return;
      }
      const sel = view?.getSelection?.();
      if (!sel || sel.isCollapsed) return;
      const range = sel.rangeCount ? sel.getRangeAt(0) : null;
      if (
        (sel.anchorNode && target.contains?.(sel.anchorNode)) ||
        (sel.focusNode && target.contains?.(sel.focusNode)) ||
        (range?.commonAncestorContainer && target.contains?.(range.commonAncestorContainer)) ||
        range?.intersectsNode?.(target)
      ) {
        hide();
      }
    }

    function onWindowBlur() {
      pointerDown = false;
      hide();
    }

    /** @param {any} event */
    function onKeyUp(event) {
      if (event?.key === 'Escape') return;
      evaluateSelection(event);
    }

    /** @param {any} event */
    function onKeyDown(event) {
      if (event.key === 'Escape') hide();
    }

    function start() {
      if (attached) return;
      attached = true;
      document.addEventListener('mouseup', onMouseUp, true);
      document.addEventListener('dblclick', onDoubleClick, true);
      document.addEventListener('keyup', onKeyUp, true);
      document.addEventListener('mousedown', onMouseDown, true);
      document.addEventListener('selectionchange', onSelectionChange, true);
      document.addEventListener('scroll', onScroll, { capture: true, passive: true });
      document.addEventListener('keydown', onKeyDown, true);
      view?.addEventListener('mouseup', onWindowMouseUp, { passive: true });
      view?.addEventListener('resize', hide, { passive: true });
      view?.addEventListener('blur', onWindowBlur, { passive: true });
    }

    function stop() {
      pointerDown = false;
      hide();
      if (attached) {
        attached = false;
        document.removeEventListener('mouseup', onMouseUp, true);
        document.removeEventListener('dblclick', onDoubleClick, true);
        document.removeEventListener('keyup', onKeyUp, true);
        document.removeEventListener('mousedown', onMouseDown, true);
        document.removeEventListener('selectionchange', onSelectionChange, true);
        document.removeEventListener('scroll', onScroll, true);
        document.removeEventListener('keydown', onKeyDown, true);
        view?.removeEventListener('mouseup', onWindowMouseUp);
        view?.removeEventListener('resize', hide);
        view?.removeEventListener('blur', onWindowBlur);
      }
      if (chip) {
        chip.removeEventListener('mousedown', onChipMouseDown);
        chip.removeEventListener('click', onChipClick);
        chip.remove();
        chip = null;
      }
    }

    /** @param {{ engine?: any, copyLabel?: string, copiedLabel?: string }} patch */
    function update(patch = {}) {
      if (patch.engine) engine = patch.engine;
      if (patch.copyLabel) copyLabel = patch.copyLabel;
      if (patch.copiedLabel) copiedLabel = patch.copiedLabel;
      hide();
    }

    return Object.freeze({ start, stop, update, hide });
  }

  return Object.freeze({ create });
});
