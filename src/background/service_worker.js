/**
 * Service Worker - Background rate fetching and scheduling
 */
try {
  importScripts('../shared/storage.js');
} catch (e) {
  console.warn('Failed to import storage in service worker:', e);
}

const ALARM_NAME = "refresh_rates";
const OPEN_EXCHANGE_BASE = "https://openexchangerates.org/api/latest.json";
const PUBLIC_API_BASE = "https://open.er-api.com/v6/latest/USD";
const BACKUP_PUBLIC_API = "https://api.exchangerate-api.com/v4/latest/USD";

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await chrome.storage.sync.get(null);
  const defaults = {
    appId: "",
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
    throttleMs: 500,
    refreshInterval: 60,
    assumeDollarIsUSD: true,
    ignoredSites: [],
    theme: "system",
    language: "ru",
    customCurrencies: []
  };

  await chrome.storage.sync.set({ ...defaults, ...settings });
  setupAlarm(settings.refreshInterval || 60);
  await fetchRates();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    fetchRates();
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "refreshRates") {
    fetchRates().then(result => {
      sendResponse({ success: result.success, rates: result.rates, source: result.source });
    }).catch(() => {
      sendResponse({ success: false });
    });
    return true; // Keep message channel open for async response
  }

  if (request.action === "updateAlarm") {
    setupAlarm(request.interval || 60);
    sendResponse({ success: true });
  }
});

function setupAlarm(intervalMinutes) {
  const period = Math.max(1, parseInt(intervalMinutes, 10) || 60);
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: period
  });
}

/**
 * Fetch rates with fallback mechanisms
 */
async function fetchRates() {
  const syncSettings = await chrome.storage.sync.get(["appId"]);
  const appId = (syncSettings.appId || "").trim();

  // 1. Try OpenExchangeRates if appId is provided
  if (appId) {
    try {
      const response = await fetch(`${OPEN_EXCHANGE_BASE}?app_id=${appId}`);
      if (response.ok) {
        const data = await response.json();
        if (data && data.rates && typeof data.rates === 'object') {
          await saveRatesToStorage(data.rates, "openexchangerates");
          return { success: true, rates: data.rates, source: "openexchangerates" };
        }
      }
    } catch (e) {
      console.warn("OpenExchangeRates API failed, falling back to public endpoint", e);
    }
  }

  // 2. Try primary public endpoint (no key required)
  try {
    const response = await fetch(PUBLIC_API_BASE);
    if (response.ok) {
      const data = await response.json();
      if (data && data.rates && typeof data.rates === 'object') {
        await saveRatesToStorage(data.rates, "public_api");
        return { success: true, rates: data.rates, source: "public_api" };
      }
    }
  } catch (e) {
    console.warn("Primary public rate API failed, trying backup", e);
  }

  // 3. Try backup public endpoint
  try {
    const response = await fetch(BACKUP_PUBLIC_API);
    if (response.ok) {
      const data = await response.json();
      if (data && data.rates && typeof data.rates === 'object') {
        await saveRatesToStorage(data.rates, "backup_api");
        return { success: true, rates: data.rates, source: "backup_api" };
      }
    }
  } catch (e) {
    console.warn("Backup public rate API failed", e);
  }

  // 4. Return existing cached rates or fallback
  const localData = await chrome.storage.local.get(["rates"]);
  if (localData && localData.rates) {
    return { success: true, rates: localData.rates, source: "cache" };
  }

  return { success: false };
}

async function saveRatesToStorage(rates, source) {
  await chrome.storage.local.set({
    rates: rates,
    lastUpdated: Date.now(),
    rateSource: source
  });
}
