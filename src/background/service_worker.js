// @ts-check
/** Background entry: wires browser/chrome events to CurrencyExt.rateService. */
if (typeof importScripts === 'function') {
  importScripts(
    '../shared/currencies.js',
    '../shared/settings_schema.js',
    '../shared/domain_rules.js',
    '../shared/secret_vault.js',
    '../shared/provider_url.js',
    '../shared/provider_extract.js',
    '../shared/providers.js',
    '../shared/storage.js',
    'rate_service.js',
    'command_handler.js'
  );
}

const extApi = /** @type {any} */ (globalThis).browser ?? /** @type {any} */ (globalThis).chrome;
const swExt = /** @type {any} */ (globalThis).CurrencyExt;
const service = swExt.rateService.create({
  fetch: (/** @type {string} */ url, /** @type {RequestInit | undefined} */ init) =>
    fetch(url, init),
  storage: swExt.storage,
  alarms: extApi.alarms,
  providers: swExt.providers,
  permissions: extApi.permissions,
  runtime: extApi.runtime,
  logger: console
});
const commands = swExt.commandHandler.create({
  storage: swExt.storage,
  tabs: extApi.tabs,
  logger: console
});

extApi.runtime.onInstalled.addListener(() => {
  service.onInstalled().catch((/** @type {unknown} */ error) => {
    console.warn('onInstalled failed', error);
  });
});

extApi.runtime.onStartup.addListener(() => {
  swExt.storage
    .getSettings()
    .then((/** @type {any} */ settings) => service.setupAlarm(settings.refreshInterval))
    .catch((/** @type {unknown} */ error) => console.warn('onStartup failed', error));
});

extApi.alarms.onAlarm.addListener((/** @type {any} */ alarm) => {
  Promise.resolve(service.onAlarm(alarm)).catch((/** @type {unknown} */ error) =>
    console.warn('alarm failed', error)
  );
});

extApi.runtime.onMessage.addListener(
  (
    /** @type {any} */ request,
    /** @type {any} */ sender,
    /** @type {(response: any) => void} */ sendResponse
  ) => {
    if (!swExt.rateService.isTrustedSender(sender, extApi.runtime)) {
      return false;
    }
    const pending = service.handleMessage(request, sender);
    if (!pending) return false;
    pending.then(sendResponse).catch((/** @type {unknown} */ error) => {
      console.warn('message failed', error);
      sendResponse({ success: false });
    });
    return true;
  }
);

extApi.commands?.onCommand?.addListener((/** @type {string} */ command, /** @type {any} */ tab) => {
  commands.handleCommand(command, tab).catch((/** @type {unknown} */ error) => {
    console.warn('command failed', error);
  });
});
