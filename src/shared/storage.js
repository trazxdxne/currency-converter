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

  const DEFAULT_ENABLED_CURRENCIES = [
    "USD", "EUR", "GBP", "CNY", "KZT", "BYN", "TRY", "UAH",
    "PLN", "CZK", "JPY", "CAD", "AUD", "CHF", "GEL"
  ];

  const DEFAULT_SETTINGS = {
    appId: "",
    enabled: true,
    targetCurrency: "RUB", // "RUB" | "USD" | "EUR" | ...
    displayMode: "append", // "append" | "replace"
    rounding: "0",         // "smart" | "0" | "2" | "none"
    roundingDirection: "up", // "up" | "down" | "round"
    thousandSeparator: " ", // " " | "." | "," | ""
    decimalSeparator: ",",  // "," | "."
    smartThreshold: 100000, // 1000 | 10000 | 100000 | 1000000
    smartStyle: "classic",  // "classic" | "slang"
    minimumAmount: 1,
    throttleMs: 500,
    refreshInterval: 60,   // in minutes
    assumeDollarIsUSD: true,
    ignoredSites: [],
    theme: "system",       // "system" | "light" | "dark"
    language: "ru",        // "ru" | "en"
    customCurrencies: [],  // [{ code: "KZT", symbol: "₸" }]
    enabledCurrencies: [...DEFAULT_ENABLED_CURRENCIES]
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
   * Get sync settings with default fallback values and legacy migrations
   */
  async function getSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) {
      return { ...DEFAULT_SETTINGS };
    }
    const data = await chrome.storage.sync.get(null);
    const settings = { ...DEFAULT_SETTINGS, ...data };

    // Migrate legacy 'separator' if thousandSeparator was not yet set
    if (data.thousandSeparator === undefined && data.separator !== undefined) {
      if (data.separator === ".") {
        settings.thousandSeparator = ".";
        settings.decimalSeparator = ",";
      } else if (data.separator === ",") {
        settings.thousandSeparator = ",";
        settings.decimalSeparator = ".";
      } else {
        settings.thousandSeparator = " ";
        settings.decimalSeparator = ",";
      }
    }

    // Ensure enabledCurrencies fallback if not set in storage
    if (!data.enabledCurrencies || !Array.isArray(data.enabledCurrencies)) {
      settings.enabledCurrencies = [...DEFAULT_ENABLED_CURRENCIES];
    }

    return settings;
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
    DEFAULT_ENABLED_CURRENCIES,
    FALLBACK_RATES,
    getSettings,
    saveSettings,
    getRates,
    saveRates
  };
});
