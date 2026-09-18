/**
 * Content Script - Currency Scanner & DOM Converter
 */
(function() {
  'use strict';

  const IGNORED_TAGS = new Set([
    "SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE",
    "NOSCRIPT", "SELECT", "OPTION", "BUTTON", "SUP", "HEAD",
    "META", "SVG", "CANVAS", "KBD", "AUDIO", "VIDEO"
  ]);

  let settings = {};
  let rates = null;
  let symbolMap = {};
  let matchRegexes = null;
  let observer = null;
  let pendingNodes = new Set();
  let processTimer = null;
  const processedNodes = new WeakMap();

  function applyDomReplacements(callback) {
    if (observer) {
      observer.disconnect();
    }
    try {
      callback();
    } finally {
      if (observer && document.body) {
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
    }
  }

  function revertAllConversions() {
    applyDomReplacements(() => {
      // Revert hidden siblings
      const hiddenSiblings = document.querySelectorAll('[data-cur-sibling-hidden="true"]');
      hiddenSiblings.forEach(el => {
        if (el.dataset.curPrevText !== undefined && el.parentNode) {
          const txtNode = document.createTextNode(el.dataset.curPrevText);
          el.parentNode.replaceChild(txtNode, el);
        } else if (el.dataset.curPrevDisplay !== undefined) {
          el.style.display = el.dataset.curPrevDisplay;
          delete el.dataset.curPrevDisplay;
          el.removeAttribute('data-cur-sibling-hidden');
        }
      });

      // Revert wrap elements
      const wraps = document.querySelectorAll('[data-cur-converted="true"]');
      wraps.forEach(wrap => {
        const parent = wrap.parentNode;
        if (!parent) return;
        const origText = wrap.getAttribute('data-original-text') ||
          wrap.querySelector('.cur-conv-orig')?.textContent ||
          '';
        const textNode = document.createTextNode(origText);
        parent.replaceChild(textNode, wrap);
        parent.normalize();
      });
    });
  }

  async function init() {
    // Disconnect any existing observer and timers
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (processTimer) {
      clearTimeout(processTimer);
      processTimer = null;
    }
    pendingNodes.clear();

    // Revert existing conversions on settings reload
    revertAllConversions();

    const syncData = await chrome.storage.sync.get(null);
    const localData = await chrome.storage.local.get(["rates"]);

    settings = {
      enabled: true,
      targetCurrency: "RUB",
      displayMode: "append",
      rounding: "0",
      roundingDirection: "up",
      thousandSeparator: " ",
      decimalSeparator: ",",
      smartThreshold: 100000,
      smartStyle: "classic",
      minimumAmount: 1,
      assumeDollarIsUSD: true,
      ignoredSites: [],
      customCurrencies: [],
      enabledCurrencies: null,
      language: "ru",
      ...syncData
    };

    // Migrate legacy 'separator' if needed
    if (syncData.thousandSeparator === undefined && syncData.separator !== undefined) {
      if (syncData.separator === ".") {
        settings.thousandSeparator = ".";
        settings.decimalSeparator = ",";
      } else if (syncData.separator === ",") {
        settings.thousandSeparator = ",";
        settings.decimalSeparator = ".";
      } else {
        settings.thousandSeparator = " ";
        settings.decimalSeparator = ",";
      }
    }

    // Check if current site is ignored
    const hostname = window.location.hostname || '';
    if (settings.ignoredSites && settings.ignoredSites.some(site => site && hostname.includes(site.trim()))) {
      return;
    }

    if (!settings.enabled) {
      return;
    }

    rates = localData.rates || { "USD": 1, "EUR": 0.92, "RUB": 90, "CZK": 23.5 };
    if (!rates["RUB"]) rates["RUB"] = 90;
    if (!rates["CZK"]) rates["CZK"] = 23.5;

    symbolMap = window.CurrencyEngine.buildSymbolMap(settings.customCurrencies, settings.enabledCurrencies);
    matchRegexes = window.CurrencyEngine.buildMatchRegexes(symbolMap);

    // Initial page scan
    scanDocument();

    // Start MutationObserver for dynamically loaded content
    observer = new MutationObserver((mutations) => {
      if (!settings.enabled) return;
      let hasNewNodes = false;

      for (const m of mutations) {
        if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
              if (node.parentElement && IGNORED_TAGS.has(node.parentElement.tagName)) {
                continue;
              }
              const convertedParent = node.parentElement ? node.parentElement.closest('[data-cur-converted="true"]') : null;
              if (convertedParent && !convertedParent.querySelector('.cur-conv-rub')) {
                convertedParent.removeAttribute('data-cur-converted');
              } else if (convertedParent) {
                continue;
              }
              pendingNodes.add(node);
              hasNewNodes = true;
            }
          }
        } else if (m.type === 'characterData') {
          if (m.target.parentElement && !IGNORED_TAGS.has(m.target.parentElement.tagName)) {
            const convertedParent = m.target.parentElement.closest('[data-cur-converted="true"]');
            if (convertedParent && !convertedParent.querySelector('.cur-conv-rub')) {
              convertedParent.removeAttribute('data-cur-converted');
            } else if (convertedParent) {
              continue;
            }
            pendingNodes.add(m.target);
            hasNewNodes = true;
          }
        }
      }

      if (hasNewNodes) {
        scheduleBatchProcessing();
      }
    });

    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }

  function scheduleBatchProcessing() {
    if (processTimer) return;
    processTimer = setTimeout(() => {
      processTimer = null;
      if (!settings.enabled || pendingNodes.size === 0) return;

      const batch = Array.from(pendingNodes);
      pendingNodes.clear();

      applyDomReplacements(() => {
        for (const node of batch) {
          if (node.isConnected) {
            traverseAndConvert(node);
          }
        }
      });
    }, 150);
  }

  function scanDocument() {
    if (!document.body) return;
    applyDomReplacements(() => {
      traverseAndConvert(document.body);
    });
  }

  function traverseAndConvert(rootNode) {
    if (!rootNode || !rootNode.isConnected) return;
    if (rootNode.nodeType === Node.TEXT_NODE) {
      processTextNode(rootNode);
      return;
    }

    if (IGNORED_TAGS.has(rootNode.tagName) || rootNode.isContentEditable) {
      return;
    }
    const rootWrap = rootNode.closest('[data-cur-converted="true"]');
    if (rootWrap) {
      if (!rootWrap.querySelector('.cur-conv-rub')) {
        rootWrap.removeAttribute('data-cur-converted');
      } else {
        return;
      }
    }

    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (IGNORED_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-cur-converted="true"]')) {
          const wrap = parent.closest('[data-cur-converted="true"]');
          if (!wrap.querySelector('.cur-conv-rub')) {
            wrap.removeAttribute('data-cur-converted');
          } else {
            return NodeFilter.FILTER_REJECT;
          }
        }
        if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
        if (processedNodes.get(node) === node.nodeValue) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) {
      nodes.push(walker.currentNode);
    }

    for (const node of nodes) {
      processTextNode(node);
    }
  }

  function processTextNode(textNode) {
    if (!textNode || !textNode.isConnected || !textNode.nodeValue) return;
    if (processedNodes.get(textNode) === textNode.nodeValue) return;
    if (textNode.parentElement) {
      const wrap = textNode.parentElement.closest('[data-cur-converted="true"]');
      if (wrap) {
        if (!wrap.querySelector('.cur-conv-rub')) {
          wrap.removeAttribute('data-cur-converted');
        } else {
          return;
        }
      }
      if (IGNORED_TAGS.has(textNode.parentElement.tagName) || textNode.parentElement.isContentEditable) {
        return;
      }
    }

    const text = textNode.nodeValue;
    if (!text || text.trim().length < 1) return;
    processedNodes.set(textNode, text);

    const regex = new RegExp(matchRegexes.mainRegex.source, "gi");
    let match;
    const newNodes = [];
    let lastIndex = 0;
    let hasMatch = false;
    let cachedTableCurrency = undefined;
    const nodesToHide = [];

    const targetCurrency = settings.targetCurrency || "RUB";

    while ((match = regex.exec(text)) !== null) {
      const fullMatchStr = match[0];
      const prefix = match[1] || "";
      const numberStr = match[2];
      const multiplierStr = match[3] || "";
      const suffix = match[4] || "";

      const textBefore = text.slice(0, match.index);
      const textAfter = text.slice(match.index + fullMatchStr.length);

      let currencyCode = window.CurrencyEngine.detectCurrency(prefix, suffix, symbolMap, settings.assumeDollarIsUSD);
      let foundInSibling = false;
      let foundAhead = false;
      let siblingToHide = null;
      let siblingCurrencySymbol = null;
      let intermediateNodesToHide = [];

      // Check sibling tokens if no currency symbol in current match
      if (!currencyCode && !prefix.trim() && !suffix.trim()) {
        if (!/[a-zA-Zа-яА-ЯёЁ\d]/.test(textBefore)) {
          const resultBehind = lookBehindCurrency(textNode);
          if (resultBehind) {
            currencyCode = resultBehind.code;
            siblingToHide = resultBehind.node;
            intermediateNodesToHide = resultBehind.intermediateNodes || [];
            siblingCurrencySymbol = resultBehind.symbol;
            foundInSibling = true;
          }
        }
      }

      if (!currencyCode && !prefix.trim() && !suffix.trim() && !foundInSibling) {
        if (!/[a-zA-Zа-яА-ЯёЁ\d]/.test(textAfter)) {
          const resultAhead = lookAheadCurrency(textNode);
          if (resultAhead) {
            currencyCode = resultAhead.code;
            siblingToHide = resultAhead.node;
            intermediateNodesToHide = resultAhead.intermediateNodes || [];
            siblingCurrencySymbol = resultAhead.symbol;
            foundInSibling = true;
            foundAhead = true;
          }
        }
      }

      // Check table header context
      if (!currencyCode && !prefix.trim() && !suffix.trim()) {
        if (cachedTableCurrency === undefined) {
          cachedTableCurrency = checkTableContext(textNode);
        }
        currencyCode = cachedTableCurrency;
      }

      // Skip if currency not detected or already matches target currency
      if (!currencyCode || currencyCode === targetCurrency) continue;

      let amount = window.CurrencyEngine.parseNumber(numberStr, currencyCode);
      if (isNaN(amount)) continue;

      if (multiplierStr) {
        amount *= window.CurrencyEngine.parseMultiplier(multiplierStr);
      }

      const hasExplicitSymbol = (window.CurrencyEngine.detectCurrency(prefix, suffix, symbolMap, settings.assumeDollarIsUSD) !== null) || foundInSibling;

      if (window.CurrencyEngine.shouldSkipMatch(textBefore, textAfter, amount, hasExplicitSymbol, settings.minimumAmount || 1)) {
        continue;
      }

      const convertedValue = window.CurrencyEngine.convert(amount, currencyCode, targetCurrency, rates);
      if (isNaN(convertedValue)) continue;

      hasMatch = true;
      if (siblingToHide) nodesToHide.push(siblingToHide);
      if (intermediateNodesToHide && intermediateNodesToHide.length) {
        nodesToHide.push(...intermediateNodesToHide);
      }

      // Slice preceding text
      if (match.index > lastIndex) {
        newNodes.push(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const formattedVal = window.CurrencyEngine.formatCurrency(convertedValue, targetCurrency, {
        rounding: settings.rounding,
        roundingDirection: settings.roundingDirection,
        thousandSeparator: settings.thousandSeparator,
        decimalSeparator: settings.decimalSeparator,
        smartThreshold: settings.smartThreshold,
        smartStyle: settings.smartStyle,
        language: settings.language
      });

      // Build wrapper container marked with data-cur-converted
      const wrapSpan = document.createElement('span');
      wrapSpan.className = "cur-conv-wrap";
      wrapSpan.setAttribute('data-cur-converted', 'true');
      wrapSpan.setAttribute('data-original-text', fullMatchStr);

      let originalDisplay = fullMatchStr.trim();
      if (foundInSibling && siblingCurrencySymbol) {
        originalDisplay = foundAhead ? `${originalDisplay} ${siblingCurrencySymbol}` : `${siblingCurrencySymbol} ${originalDisplay}`;
      }

      const tooltipText = window.CurrencyEngine.formatTooltip(
        originalDisplay,
        currencyCode,
        targetCurrency,
        rates,
        { decimalSeparator: settings.decimalSeparator, language: settings.language }
      );

      const origSpan = document.createElement('span');
      origSpan.className = "cur-conv-orig";
      origSpan.textContent = fullMatchStr;

      const rubSpan = document.createElement('span');
      rubSpan.className = "cur-conv-rub";
      rubSpan.title = tooltipText;

      if (settings.displayMode === "replace") {
        wrapSpan.classList.add("cur-conv-replace");
        origSpan.style.display = "none";
        rubSpan.textContent = formattedVal;
        wrapSpan.appendChild(origSpan);
        wrapSpan.appendChild(rubSpan);
      } else {
        // Append mode
        rubSpan.textContent = " (" + formattedVal + ")";
        wrapSpan.appendChild(origSpan);
        wrapSpan.appendChild(rubSpan);
      }

      newNodes.push(wrapSpan);
      lastIndex = regex.lastIndex;
    }

    if (hasMatch && textNode.parentNode) {
      if (lastIndex < text.length) {
        newNodes.push(document.createTextNode(text.slice(lastIndex)));
      }

      const fragment = document.createDocumentFragment();
      for (const n of newNodes) {
        fragment.appendChild(n);
      }

      textNode.parentNode.replaceChild(fragment, textNode);

      if (settings.displayMode === "replace") {
        for (const targetNode of nodesToHide) {
          if (!targetNode) continue;
          if (targetNode.nodeType === Node.ELEMENT_NODE && targetNode.getAttribute('data-cur-sibling-hidden') === 'true') {
            continue;
          }
          if (targetNode.nodeType === Node.TEXT_NODE && targetNode.parentNode) {
            const hideSpan = document.createElement('span');
            hideSpan.setAttribute('data-cur-sibling-hidden', 'true');
            hideSpan.dataset.curPrevText = targetNode.nodeValue;
            hideSpan.style.display = 'none';
            targetNode.parentNode.replaceChild(hideSpan, targetNode);
          } else if (targetNode.nodeType === Node.ELEMENT_NODE) {
            targetNode.setAttribute('data-cur-sibling-hidden', 'true');
            targetNode.dataset.curPrevDisplay = targetNode.style.display || "";
            targetNode.style.display = 'none';
          }
        }
      }
    }
  }

  const BLOCK_CONTAINERS = new Set([
    'BODY', 'HTML', 'TABLE', 'THEAD', 'TBODY', 'TR', 'FORM', 'UL', 'OL'
  ]);

  function isWhitespaceNode(node) {
    if (!node) return false;
    if (node.nodeType === Node.COMMENT_NODE) return true;
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue.replace(/[\s\u00A0\u202F]/g, '').length === 0;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'BR') return true;
      if (node.getAttribute('data-cur-sibling-hidden') === 'true') {
        if (node.dataset && node.dataset.curPrevText !== undefined) {
          return node.dataset.curPrevText.replace(/[\s\u00A0\u202F]/g, '').length === 0;
        }
      }
      return (node.textContent || '').replace(/[\s\u00A0\u202F]/g, '').length === 0;
    }
    return false;
  }

  function getAdjacentSibling(node, direction) {
    const siblingProp = direction === 'previous' ? 'previousSibling' : 'nextSibling';
    let curr = node;
    let levelsUp = 0;
    const intermediateNodes = [];

    while (curr && levelsUp <= 2) {
      let sibling = curr[siblingProp];
      while (sibling) {
        if (isWhitespaceNode(sibling)) {
          intermediateNodes.push(sibling);
          sibling = sibling[siblingProp];
          continue;
        }
        return { node: sibling, intermediateNodes };
      }

      // Check if we can ascend to parent
      const parent = curr.parentElement;
      if (!parent || BLOCK_CONTAINERS.has(parent.tagName) || parent.isContentEditable) {
        break;
      }

      // Only ascend if curr is at the boundary of parent
      if (direction === 'previous') {
        let p = curr.previousSibling;
        let hasPrecedingContent = false;
        while (p) {
          if (!isWhitespaceNode(p)) { hasPrecedingContent = true; break; }
          p = p.previousSibling;
        }
        if (hasPrecedingContent) break;
      } else {
        let n = curr.nextSibling;
        let hasFollowingContent = false;
        while (n) {
          if (!isWhitespaceNode(n)) { hasFollowingContent = true; break; }
          n = n.nextSibling;
        }
        if (hasFollowingContent) break;
      }

      curr = parent;
      levelsUp++;
    }

    return null;
  }

  function getNodeText(node) {
    if (!node) return "";
    if (node.nodeType === Node.ELEMENT_NODE && node.getAttribute('data-cur-sibling-hidden') === 'true') {
      return (node.dataset?.curPrevText !== undefined ? node.dataset.curPrevText : (node.textContent || "")).trim();
    }
    return (node.textContent || "").trim();
  }

  function lookBehindCurrency(node) {
    let result = getAdjacentSibling(node, 'previous');
    while (result && result.node) {
      const txt = getNodeText(result.node);
      if (txt && matchRegexes.isOnlyCurrencyRegex.test(txt)) {
        const code = window.CurrencyEngine.detectCurrency(txt, "", symbolMap, settings.assumeDollarIsUSD);
        if (code) return { code, node: result.node, intermediateNodes: result.intermediateNodes, symbol: txt };
      }
      if (/[a-zA-Zа-яА-ЯёЁ\d]/.test(txt)) return null;
      result = getAdjacentSibling(result.node, 'previous');
    }
    return null;
  }

  function lookAheadCurrency(node) {
    let result = getAdjacentSibling(node, 'next');
    while (result && result.node) {
      const txt = getNodeText(result.node);
      if (txt && matchRegexes.isOnlyCurrencyRegex.test(txt)) {
        const code = window.CurrencyEngine.detectCurrency("", txt, symbolMap, settings.assumeDollarIsUSD);
        if (code) return { code, node: result.node, intermediateNodes: result.intermediateNodes, symbol: txt };
      }
      if (/[a-zA-Zа-яА-ЯёЁ\d]/.test(txt)) return null;
      result = getAdjacentSibling(result.node, 'next');
    }
    return null;
  }

  function checkTableContext(node) {
    const parent = node.parentElement;
    if (!parent) return null;
    const td = parent.closest('td');
    if (!td) return null;
    const tr = td.parentElement;
    if (!tr) return null;
    const table = tr.closest('table');
    if (!table) return null;

    const cellIndex = Array.from(tr.children).indexOf(td);
    const cellsCount = tr.children.length;

    let headerRow = table.querySelector('thead tr') || table.querySelector('tr');
    if (!headerRow) return null;

    const headers = Array.from(headerRow.children);
    const headersCount = headers.length;

    if (cellsCount === headersCount && headers[cellIndex]) {
      const code = window.CurrencyEngine.checkHeaderForCurrency(headers[cellIndex].textContent);
      if (code) return code;
    } else if (cellsCount < headersCount) {
      const reverseIndex = cellsCount - 1 - cellIndex;
      const targetHeaderIndex = headersCount - 1 - reverseIndex;
      if (headers[targetHeaderIndex]) {
        const code = window.CurrencyEngine.checkHeaderForCurrency(headers[targetHeaderIndex].textContent);
        if (code) return code;
      }
    }

    return null;
  }

  // Listen for storage / settings changes and update cleanly without reload
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' || area === 'local') {
      init();
    }
  });

  // SPA navigation handling (YouTube, Twitter/X, etc.)
  function handleSpaNavigation() {
    if (!settings.enabled) return;
    setTimeout(scanDocument, 300);
    setTimeout(scanDocument, 1000);
  }

  window.addEventListener('yt-navigate-finish', handleSpaNavigation);
  window.addEventListener('popstate', handleSpaNavigation);

  // Interactive UI listeners for sliders, tariff tabs, and quantity buttons
  function handleControlInteraction() {
    if (!settings.enabled) return;
    setTimeout(scanDocument, 50);
    setTimeout(scanDocument, 250);
  }

  document.addEventListener('input', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
      handleControlInteraction();
    }
  }, true);

  document.addEventListener('change', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
      handleControlInteraction();
    }
  }, true);

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest('button, [role="button"], a, input[type="button"], input[type="submit"]');
    if (btn) {
      setTimeout(scanDocument, 100);
      setTimeout(scanDocument, 400);
    }
  }, true);

  // Message listener for popup to get domain accurately
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request && request.action === 'getPageDomain') {
      const hostname = (window.location && window.location.hostname)
        ? window.location.hostname.replace(/^www\./, '').toLowerCase()
        : '';
      sendResponse({ domain: hostname });
      return true;
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

