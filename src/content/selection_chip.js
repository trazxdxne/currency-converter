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
  const MAX_SELECTION_LEN = 80;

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
    let currentValue = '';
    let attached = false;
    let revision = 0;

    function clearCopiedTimer() {
      if (copiedTimer !== null) {
        globalThis.clearTimeout(copiedTimer);
        copiedTimer = null;
      }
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
      const rect = range?.getBoundingClientRect?.();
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

    /** @param {any} event */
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
      const text = String(sel.toString() || '').trim();
      if (!text || text.length > MAX_SELECTION_LEN) {
        hide();
        return;
      }
      const matches = engine.scanText(text);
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
      currentValue = value;
      el.textContent = value;
      el.setAttribute('aria-label', `${copyLabel} ${value}`);
      el.removeAttribute('data-copied');
      position(sel.getRangeAt(0), el);
      el.setAttribute('data-visible', 'true');
    }

    /** @param {any} event */
    function onMouseDown(event) {
      if (!isChipTarget(event?.target)) hide();
    }

    function onSelectionChange() {
      const sel = view?.getSelection?.();
      if (!sel || sel.isCollapsed) hide();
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
      document.addEventListener('mouseup', evaluateSelection, true);
      document.addEventListener('keyup', onKeyUp, true);
      document.addEventListener('mousedown', onMouseDown, true);
      document.addEventListener('selectionchange', onSelectionChange, true);
      document.addEventListener('scroll', hide, { capture: true, passive: true });
      document.addEventListener('keydown', onKeyDown, true);
      view?.addEventListener('resize', hide, { passive: true });
      view?.addEventListener('blur', hide, { passive: true });
    }

    function stop() {
      hide();
      if (attached) {
        attached = false;
        document.removeEventListener('mouseup', evaluateSelection, true);
        document.removeEventListener('keyup', onKeyUp, true);
        document.removeEventListener('mousedown', onMouseDown, true);
        document.removeEventListener('selectionchange', onSelectionChange, true);
        document.removeEventListener('scroll', hide, true);
        document.removeEventListener('keydown', onKeyDown, true);
        view?.removeEventListener('resize', hide);
        view?.removeEventListener('blur', hide);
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
