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

  async function init() {
    // Disconnect any existing observer
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (processTimer) {
      clearTimeout(processTimer);
      processTimer = null;
    }
    pendingNodes.clear();

    const syncData = await chrome.storage.sync.get(null);
    const localData = await chrome.storage.local.get(["rates"]);

    settings = {
      enabled: true,
      displayMode: "append",
      rounding: "0",
      roundingDirection: "up",
      separator: " ",
      minimumAmount: 1,
      assumeDollarIsUSD: true,
      ignoredSites: [],
      customCurrencies: [],
      ...syncData
    };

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

    symbolMap = window.CurrencyEngine.buildSymbolMap(settings.customCurrencies);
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
              if (node.parentElement && (node.parentElement.closest('[data-cur-converted="true"]') || IGNORED_TAGS.has(node.parentElement.tagName))) {
                continue;
              }
              pendingNodes.add(node);
              hasNewNodes = true;
            }
          }
        } else if (m.type === 'characterData') {
          if (m.target.parentElement && !m.target.parentElement.closest('[data-cur-converted="true"]')) {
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

      for (const node of batch) {
        if (node.isConnected) {
          traverseAndConvert(node);
        }
      }
    }, 150);
  }

  function scanDocument() {
    if (!document.body) return;
    traverseAndConvert(document.body);
  }

  function traverseAndConvert(rootNode) {
    if (!rootNode || !rootNode.isConnected) return;
    if (rootNode.nodeType === Node.TEXT_NODE) {
      processTextNode(rootNode);
      return;
    }

    if (rootNode.nodeType !== Node.ELEMENT_NODE) return;
    if (IGNORED_TAGS.has(rootNode.tagName) || rootNode.closest('[data-cur-converted="true"]') || rootNode.isContentEditable) {
      return;
    }

    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (IGNORED_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-cur-converted="true"]')) return NodeFilter.FILTER_REJECT;
        if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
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
    const text = textNode.nodeValue;
    if (!text || text.trim().length < 1) return;

    const regex = new RegExp(matchRegexes.mainRegex.source, "gi");
    let match;
    const newNodes = [];
    let lastIndex = 0;
    let hasMatch = false;
    let cachedTableCurrency = undefined;

    let siblingToHide = null;
    let siblingCurrencySymbol = null;
    let foundAhead = false;

    while ((match = regex.exec(text)) !== null) {
      const fullMatchStr = match[0];
      const prefix = match[1] || "";
      const numberStr = match[2];
      const multiplierStr = match[3] || "";
      const suffix = match[4] || "";

      const textBefore = text.slice(0, match.index) + prefix;
      const textAfter = text.slice(match.index + fullMatchStr.length);

      let currencyCode = window.CurrencyEngine.detectCurrency(prefix, suffix, symbolMap, settings.assumeDollarIsUSD);
      let foundInSibling = false;
      foundAhead = false;
      siblingToHide = null;
      siblingCurrencySymbol = null;

      // Check sibling tokens if no currency symbol in current match
      if (!currencyCode && !prefix.trim() && !suffix.trim()) {
        if (!/[a-zA-Zа-яА-ЯёЁ\d]/.test(textBefore)) {
          const resultBehind = lookBehindCurrency(textNode);
          if (resultBehind) {
            currencyCode = resultBehind.code;
            siblingToHide = resultBehind.node;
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

      if (!currencyCode || currencyCode === "RUB") continue;

      let amount = window.CurrencyEngine.parseNumber(numberStr);
      if (isNaN(amount)) continue;

      if (multiplierStr) {
        amount *= window.CurrencyEngine.parseMultiplier(multiplierStr);
      }

      const hasExplicitSymbol = (window.CurrencyEngine.detectCurrency(prefix, suffix, symbolMap, settings.assumeDollarIsUSD) !== null) || foundInSibling;

      if (window.CurrencyEngine.shouldSkipMatch(textBefore, textAfter, amount, hasExplicitSymbol, settings.minimumAmount || 1)) {
        continue;
      }

      const convertedValue = window.CurrencyEngine.convert(amount, currencyCode, "RUB", rates);
      if (isNaN(convertedValue)) continue;

      hasMatch = true;

      // Slice preceding text
      if (match.index > lastIndex) {
        newNodes.push(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const formattedRub = window.CurrencyEngine.formatRUB(convertedValue, {
        rounding: settings.rounding,
        roundingDirection: settings.roundingDirection,
        separator: settings.separator
      });

      // Build wrapper container marked with data-cur-converted
      const wrapSpan = document.createElement('span');
      wrapSpan.className = "cur-conv-wrap";
      wrapSpan.setAttribute('data-cur-converted', 'true');

      let originalDisplay = fullMatchStr.trim();
      if (foundInSibling && siblingCurrencySymbol) {
        originalDisplay = foundAhead ? `${originalDisplay} ${siblingCurrencySymbol}` : `${siblingCurrencySymbol} ${originalDisplay}`;
      }

      if (settings.displayMode === "replace") {
        wrapSpan.classList.add("cur-conv-replace");
        const rubSpan = document.createElement('span');
        rubSpan.className = "cur-conv-rub";
        rubSpan.title = `Оригинал: ${originalDisplay} (${currencyCode})`;
        rubSpan.textContent = " " + formattedRub;
        wrapSpan.appendChild(rubSpan);
      } else {
        // Append mode
        const origSpan = document.createElement('span');
        origSpan.className = "cur-conv-orig";
        origSpan.textContent = fullMatchStr;

        const rubSpan = document.createElement('span');
        rubSpan.className = "cur-conv-rub";
        rubSpan.title = `${originalDisplay} = ${formattedRub}`;
        rubSpan.textContent = ` (${formattedRub})`;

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

      if (siblingToHide && settings.displayMode === "replace") {
        if (siblingToHide.nodeType === Node.TEXT_NODE) {
          siblingToHide.nodeValue = "";
        } else if (siblingToHide.nodeType === Node.ELEMENT_NODE) {
          siblingToHide.style.display = 'none';
        }
      }
    }
  }

  function lookBehindCurrency(node) {
    let prev = node.previousSibling;
    while (prev) {
      const txt = prev.textContent || "";
      if (matchRegexes.isOnlyCurrencyRegex.test(txt)) {
        const code = window.CurrencyEngine.detectCurrency(txt, "", symbolMap, settings.assumeDollarIsUSD);
        if (code) return { code, node: prev, symbol: txt.trim() };
      }
      if (/[a-zA-Zа-яА-ЯёЁ\d]/.test(txt)) return null;
      prev = prev.previousSibling;
    }
    return null;
  }

  function lookAheadCurrency(node) {
    let next = node.nextSibling;
    while (next) {
      const txt = next.textContent || "";
      if (matchRegexes.isOnlyCurrencyRegex.test(txt)) {
        const code = window.CurrencyEngine.detectCurrency("", txt, symbolMap, settings.assumeDollarIsUSD);
        if (code) return { code, node: next, symbol: txt.trim() };
      }
      if (/[a-zA-Zа-яА-ЯёЁ\d]/.test(txt)) return null;
      next = next.nextSibling;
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

  // Listen for storage / settings changes and update cleanly
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' || area === 'local') {
      init();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
