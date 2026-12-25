// @ts-check
/** Service worker entry: wires Chrome events to CurrencyExt.rateService. */
importScripts(
  '../shared/currencies.js',
  '../shared/providers.js',
  '../shared/storage.js',
  'rate_service.js',
  'command_handler.js'
);

const swExt = /** @type {any} */ (globalThis).CurrencyExt;
const service = swExt.rateService.create({
  fetch: (/** @type {string} */ url, /** @type {RequestInit | undefined} */ init) =>
    fetch(url, init),
  storage: swExt.storage,
  alarms: chrome.alarms,
  providers: swExt.providers,
  permissions: chrome.permissions,
  logger: console
});
const commands = swExt.commandHandler.create({
  storage: swExt.storage,
  tabs: chrome.tabs,
  logger: console
});

chrome.runtime.onInstalled.addListener(() => {
  service.onInstalled().catch((/** @type {unknown} */ error) => {
    console.warn('onInstalled failed', error);
  });
});

chrome.runtime.onStartup.addListener(() => {
  swExt.storage
    .getSettings()
    .then((/** @type {any} */ settings) => service.setupAlarm(settings.refreshInterval))
    .catch((/** @type {unknown} */ error) => console.warn('onStartup failed', error));
});

chrome.alarms.onAlarm.addListener((alarm) => {
  Promise.resolve(service.onAlarm(alarm)).catch((/** @type {unknown} */ error) =>
    console.warn('alarm failed', error)
  );
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  const pending = service.handleMessage(request);
  if (!pending) return false;
  pending.then(sendResponse).catch((/** @type {unknown} */ error) => {
    console.warn('message failed', error);
    sendResponse({ success: false });
  });
  return true;
});

chrome.commands?.onCommand?.addListener((command, tab) => {
  commands.handleCommand(command, tab).catch((/** @type {unknown} */ error) => {
    console.warn('command failed', error);
  });
});
