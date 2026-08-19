/**
 * StorageAdapter - Deep module for managing extension settings and cached rates.
 */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CurrencyStorage = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const DEFAULT_SETTINGS = {
    appId: "",
    enabled: true,
    displayMode: "append", // "append" | "replace"
    rounding: "0",         // "smart" | "0" | "2" | "none"
    roundingDirection: "up", // "up" | "down" | "round"
    separator: " ",        // " " | "." | ","
    minimumAmount: 1,
    throttleMs: 500,
    refreshInterval: 60,   // in minutes
    assumeDollarIsUSD: true,
    ignoredSites: [],
    theme: "system",       // "system" | "light" | "dark"
    language: "ru",        // "ru" | "en"
    customCurrencies: []   // [{ code: "KZT", symbol: "₸" }]
  };

  const FALLBACK_RATES = {
    USD: 1,
    EUR: 0.92,
    RUB: 90,
    CZK: 23.5,
    GBP: 0.78,
    PLN: 3.95,
    UAH: 41.2,
    KZT: 475,
    BYN: 3.28,
    GEL: 2.7,
    TRY: 33.5,
    CNY: 7.25,
    JPY: 155,
    CAD: 1.37,
    AUD: 1.52,
    CHF: 0.89
  };

  /**
   * Get sync settings with default fallback values
   */
  async function getSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) {
      return { ...DEFAULT_SETTINGS };
    }
    const data = await chrome.storage.sync.get(null);
    return { ...DEFAULT_SETTINGS, ...data };
  }

  /**
   * Set sync settings
   */
  async function saveSettings(settings) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) {
      return;
    }
    await chrome.storage.sync.set(settings);
  }

  /**
   * Get cached rates from local storage
   */
  async function getRates() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return { rates: FALLBACK_RATES, lastUpdated: 0, source: 'default' };
    }
    const localData = await chrome.storage.local.get(['rates', 'lastUpdated', 'rateSource']);
    const rates = localData.rates || FALLBACK_RATES;
    return {
      rates,
      lastUpdated: localData.lastUpdated || 0,
      source: localData.rateSource || 'default'
    };
  }

  /**
   * Save rates to local storage
   */
  async function saveRates(rates, source = 'api') {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return;
    }
    await chrome.storage.local.set({
      rates,
      lastUpdated: Date.now(),
      rateSource: source
    });
  }

  return {
    DEFAULT_SETTINGS,
    FALLBACK_RATES,
    getSettings,
    saveSettings,
    getRates,
    saveRates
  };
});
