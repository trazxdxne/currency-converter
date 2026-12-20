// @ts-check
/** Service worker entry: wires Chrome events to CurrencyExt.rateService. */
importScripts('../shared/currencies.js', '../shared/storage.js', 'rate_service.js');

const service = globalThis.CurrencyExt.rateService.create({
  fetch: (url, init) => fetch(url, init),
  storage: globalThis.CurrencyExt.storage,
  alarms: chrome.alarms,
  logger: console
});

chrome.runtime.onInstalled.addListener(() => {
  service.onInstalled().catch((error) => console.warn('onInstalled failed', error));
});

chrome.runtime.onStartup.addListener(() => {
  globalThis.CurrencyExt.storage
    .getSettings()
    .then((settings) => service.setupAlarm(settings.refreshInterval))
    .catch((error) => console.warn('onStartup failed', error));
});

chrome.alarms.onAlarm.addListener((alarm) => {
  service.onAlarm(alarm);
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  const pending = service.handleMessage(request);
  if (!pending) return false;
  pending.then(sendResponse);
  return true;
});
