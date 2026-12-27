import '../../shared/currencies.js';
import '../../shared/settings_schema.js';
import '../../shared/domain_rules.js';
import '../../shared/secret_vault.js';
import '../../shared/provider_url.js';
import '../../shared/provider_extract.js';
import '../../shared/providers.js';
import '../../shared/storage.js';
import '../../shared/converter_format.js';
import '../../shared/converter.js';
import '../../shared/i18n.js';

export type DollarCurrency = 'USD' | 'CAD' | 'AUD' | 'NZD' | 'SGD' | 'HKD' | 'none';
export type DisplayMode = 'append' | 'replace';
export type SiteListMode = 'denylist' | 'allowlist';
export type RoundingMode = 'smart' | '0' | '2' | 'none';
export type RoundingDirection = 'round' | 'up' | 'down';
export type RoundingStep = 'auto' | '1' | '10' | '100' | '1000';
export type SmartStyle = 'classic' | 'slang';
export type ThemeMode = 'system' | 'light' | 'dark';
export type LanguageCode = 'ru' | 'en';
export type AuthMode = 'none' | 'query' | 'header_bearer' | 'header_custom';
export type ResponseFormat = 'map' | 'array';

export interface CustomCurrency {
  code: string;
  symbol: string;
}

export interface CustomApiConfig {
  name: string;
  url: string;
  authMode: AuthMode;
  authParamOrHeader: string;
  format: ResponseFormat;
  ratesPath: string;
  valueField: string;
  codeField: string;
  arrayRateField: string;
  scaleField: string;
  keyPrefixToStrip: string;
  baseCurrency: string;
  basePath: string;
  invertedRates: boolean;
}

export interface ExtensionSettings {
  schemaVersion: number;
  enabled: boolean;
  targetCurrency: string;
  displayMode: DisplayMode;
  selectionChip: boolean;
  rounding: RoundingMode;
  roundingDirection: RoundingDirection;
  roundingStep: RoundingStep;
  conversionFeePercent: number;
  thousandSeparator: string;
  decimalSeparator: string;
  smartThreshold: number;
  smartStyle: SmartStyle;
  minimumAmount: number;
  throttleMs: number;
  refreshInterval: number;
  dollarCurrency: DollarCurrency;
  assumeDollarIsUSD: boolean;
  siteListMode: SiteListMode;
  ignoredSites: string[];
  allowedSites: string[];
  manualRates: Record<string, number>;
  theme: ThemeMode;
  language: LanguageCode;
  rateProvider: string;
  customApiConfig: CustomApiConfig;
  customCurrencies: CustomCurrency[];
  enabledCurrencies: string[];
}

export interface RateErrorInfo {
  code: string;
  provider?: string;
  status?: number;
  at?: number;
}

export interface RatesRecord {
  rates: Record<string, number>;
  lastUpdated: number;
  source: string;
  lastError: RateErrorInfo | null;
}

export interface CurrencyItem {
  code: string;
  symbol: string;
  name: string;
  label: string;
}

export interface ProviderMeta {
  id: string;
  label: string;
  tier: 'open' | 'keyed';
  defaultChain: boolean;
  requiresKey: boolean;
  url: string;
  authMode: AuthMode;
  authParamOrHeader?: string;
  docsUrl?: string;
  signupUrl?: string;
  attributionUrl?: string;
  attributionLabel?: string;
  coverage: string;
  cadence: string;
}

export interface CustomPresetTemplate {
  id: string;
  label: string;
  config: Partial<CustomApiConfig>;
}

export type EvaluationResult =
  | {
      ok: true;
      amount: number;
      from: string;
      to: string;
      fromSymbol: string;
      toSymbol: string;
      converted: number;
      formatted: string;
      directionLabel: string;
      filteredByMinimum: boolean;
      preview: string;
    }
  | {
      ok: false;
      reason: string;
      from?: string;
      to?: string;
    };

export interface CompiledEngine {
  settings: ExtensionSettings;
  rates: Record<string, number>;
  hasActiveCurrencies: boolean;
  evaluate: (
    input: string,
    opts?: { ignoreEnabledFilter?: boolean; swapped?: boolean; defaultSource?: string }
  ) => EvaluationResult;
  formatAmount: (value: number, to?: string) => string;
  formatRateTooltip: (original: string, from: string, to: string) => string;
  getUnitRate: (from: string, to: string) => number;
}

export interface ActiveSiteState {
  kind: 'web' | 'system';
  domain: string | null;
}

export interface PermissionsPort {
  request: (query: { origins: string[] }) => Promise<boolean>;
  contains: (query: { origins: string[] }) => Promise<boolean>;
  remove: (query: { origins: string[] }) => Promise<boolean>;
}

export interface CommandInfo {
  name?: string;
  description?: string;
  shortcut?: string;
}

export interface CommandsPort {
  getAll?: () => Promise<CommandInfo[]>;
  openShortcutSettings?: () => Promise<void>;
}

export interface TabsPort {
  create?: (createProperties: { url: string }) => Promise<unknown> | undefined;
  query?: (queryInfo: { active: boolean; currentWindow: boolean }) => Promise<chrome.tabs.Tab[]>;
  sendMessage?: (
    tabId: number,
    message: Record<string, unknown>,
    options?: { frameId?: number }
  ) => Promise<{ domain?: string } | undefined> | undefined;
}

export interface RuntimePort {
  lastError?: { message?: string } | null;
  getManifest?: () => { version?: string };
  getURL?: (path: string) => string;
  openOptionsPage?: () => Promise<void> | undefined;
  sendMessage?: (
    message: Record<string, unknown>,
    callback?: (response?: Record<string, unknown>) => void
  ) => Promise<Record<string, unknown> | undefined> | undefined;
}

export interface ClipboardPort {
  readText?: () => Promise<string>;
  writeText?: (text: string) => Promise<void>;
}

export interface CurrenciesApi {
  DEFAULT_ENABLED_CURRENCIES: readonly string[];
  TARGET_CURRENCY_CODES: readonly string[];
  FALLBACK_RATES: Readonly<Record<string, number>>;
  CURRENCY_SYMBOLS: Readonly<Record<string, string>>;
  DEFAULT_SYMBOL_MAP: Readonly<Record<string, string>>;
  normalizeCurrencyCode: (raw: unknown) => string | null;
  getSymbol: (code: string) => string;
  getCurrencyName: (code: string, lang?: string) => string;
  listTargetCurrencies: (lang?: string) => CurrencyItem[];
  listSelectableCurrencies: (lang?: string) => CurrencyItem[];
  listAllCatalogCodes: () => string[];
}

export interface ProvidersApi {
  CATALOG: readonly ProviderMeta[];
  DEFAULT_CUSTOM_CONFIG: Readonly<CustomApiConfig>;
  CUSTOM_TEMPLATES: readonly CustomPresetTemplate[];
  toOriginPattern: (rawUrl: unknown) => string | null;
  isBuiltinHost: (origin: string | null) => boolean;
  getProvider: (id: unknown) => ProviderMeta | null;
  isValidProviderId: (id: unknown) => boolean;
  sanitizeCustomConfig: (raw: unknown) => CustomApiConfig;
  validateCustomConfig: (
    raw: unknown
  ) => { ok: true; config: CustomApiConfig; origin: string } | { ok: false; error: string };
}

export interface StorageApi {
  SCHEMA_VERSION: number;
  DEFAULT_SETTINGS: Readonly<ExtensionSettings>;
  DEFAULT_ENABLED_CURRENCIES: readonly string[];
  FALLBACK_RATES: Readonly<Record<string, number>>;
  normalizeDomain: (raw: unknown) => string | null;
  isDomainIgnored: (hostname: unknown, ignoredSites: unknown) => boolean;
  toggleIgnoredDomain: (
    rawUrlOrHost: unknown,
    ignoredSites?: readonly string[]
  ) => { domain: string | null; isIgnored: boolean; ignoredSites: string[] };
  isSiteActive: (
    hostname: unknown,
    settings: Partial<ExtensionSettings> | null | undefined
  ) => boolean;
  toggleSiteForMode: (
    rawUrlOrHost: unknown,
    settings: Partial<ExtensionSettings> | null | undefined
  ) => { domain: string | null; isActive: boolean; patch: Partial<ExtensionSettings> };
  normalizeSettingsRecord: (raw?: Record<string, unknown>) => ExtensionSettings;
  getSettings: () => Promise<ExtensionSettings>;
  saveSettings: (partial: Partial<ExtensionSettings>) => Promise<void>;
  getAppId: () => Promise<string>;
  saveAppId: (rawAppId: string) => Promise<void>;
  getProviderSecrets: () => Promise<Record<string, string>>;
  getProviderSecret: (providerId: string) => Promise<string>;
  saveProviderSecret: (providerId: string, rawSecret: string) => Promise<void>;
  getRates: () => Promise<RatesRecord>;
  saveRates: (rates: Record<string, number>, source?: string) => Promise<void>;
  setTargetOptionsTab: (tabName: string) => Promise<void>;
  consumeTargetOptionsTab: () => Promise<string | null>;
  onContentRelevantChange: (
    listener: (event: { area: string; keys: string[] }) => void
  ) => () => void;
}

export interface ConverterApi {
  compile: (config?: {
    settings?: Partial<ExtensionSettings>;
    rates?: Record<string, number>;
  }) => CompiledEngine;
  convert: (
    amount: number,
    from: string,
    to: string,
    rates?: Record<string, number>,
    manualRates?: Record<string, number>
  ) => number;
}

export interface I18nApi {
  DICTIONARIES: Record<LanguageCode, Record<string, string>>;
  t: (lang: string, key: string, params?: Record<string, string | number>) => string;
  applyTheme: (theme?: string, rootDoc?: Document | null) => void;
  formatRelativeTime: (timestamp: number, lang?: string, nowMs?: number) => string;
  formatRateSource: (source: string, lang?: string) => string;
  formatSyncError: (code: string, lang?: string, status?: number) => string;
  formatCadence: (cadence: string, lang?: string) => string;
}

export interface CurrencyExtNamespace {
  currencies: CurrenciesApi;
  providers: ProvidersApi;
  storage: StorageApi;
  converter: ConverterApi;
  i18n: I18nApi;
}

export function getCurrencyExt(): CurrencyExtNamespace {
  const ns = (globalThis as unknown as { CurrencyExt?: CurrencyExtNamespace }).CurrencyExt;
  if (!ns) {
    throw new Error('CurrencyExt namespace is not initialized');
  }
  return ns;
}

export async function resolveActiveSite(
  tabs: TabsPort | null | undefined,
  _runtime: RuntimePort | null | undefined,
  storage: StorageApi
): Promise<ActiveSiteState> {
  if (!tabs || typeof tabs.query !== 'function') {
    return { kind: 'system', domain: null };
  }
  try {
    const list = await tabs.query({ active: true, currentWindow: true });
    const tab = Array.isArray(list) ? list[0] : null;
    if (!tab) return { kind: 'system', domain: null };

    if (typeof tab.url === 'string' && tab.url.length > 0) {
      const domain = storage.normalizeDomain(tab.url);
      return domain ? { kind: 'web', domain } : { kind: 'system', domain: null };
    }

    if (typeof tab.id === 'number' && typeof tabs.sendMessage === 'function') {
      const reply = await Promise.resolve(
        tabs.sendMessage(tab.id, { action: 'getPageDomain' }, { frameId: 0 })
      );
      const domain = reply?.domain ? storage.normalizeDomain(reply.domain) : null;
      if (domain) return { kind: 'web', domain };
    }
  } catch {
    // Restricted or closed tab
  }
  return { kind: 'system', domain: null };
}

export async function sendRuntimePromise(
  runtime: RuntimePort | null | undefined,
  payload: Record<string, unknown>
): Promise<Record<string, unknown> | undefined> {
  if (!runtime || typeof runtime.sendMessage !== 'function') return undefined;
  const result = await Promise.resolve(runtime.sendMessage(payload));
  return result ?? undefined;
}

const runtimeCache = new WeakMap<object, RuntimePort>();
const tabsCache = new WeakMap<object, TabsPort>();
const commandsCache = new WeakMap<object, CommandsPort>();
const permissionsCache = new WeakMap<object, PermissionsPort>();

function getExtensionApi(): typeof chrome | null {
  const g = globalThis as unknown as { browser?: typeof chrome; chrome?: typeof chrome };
  return g.browser ?? g.chrome ?? null;
}

export function isFirefoxRuntime(runtime?: RuntimePort | null): boolean {
  return Boolean(runtime?.getURL?.('').startsWith('moz-extension://'));
}

export function getChromeRuntime(): RuntimePort | null {
  const rt = getExtensionApi()?.runtime;
  if (!rt) return null;
  const cached = runtimeCache.get(rt);
  if (cached) return cached;
  const port: RuntimePort = {
    get lastError() {
      return rt.lastError ?? null;
    },
    getManifest: () => rt.getManifest(),
    getURL: (path: string) => rt.getURL(path),
    openOptionsPage:
      typeof rt.openOptionsPage === 'function'
        ? () => Promise.resolve(rt.openOptionsPage())
        : undefined,
    sendMessage: (message: Record<string, unknown>) =>
      Promise.resolve(rt.sendMessage(message) as Promise<Record<string, unknown> | undefined>)
  };
  runtimeCache.set(rt, port);
  return port;
}

export function getChromeTabs(): TabsPort | null {
  const tabsApi = getExtensionApi()?.tabs;
  if (!tabsApi) return null;
  const cached = tabsCache.get(tabsApi);
  if (cached) return cached;
  const port: TabsPort = {
    create:
      typeof tabsApi.create === 'function'
        ? (props: { url: string }) => Promise.resolve(tabsApi.create(props))
        : undefined,
    query:
      typeof tabsApi.query === 'function'
        ? (queryInfo: { active: boolean; currentWindow: boolean }) =>
            Promise.resolve(tabsApi.query(queryInfo))
        : undefined,
    sendMessage:
      typeof tabsApi.sendMessage === 'function'
        ? (tabId: number, message: Record<string, unknown>, options?: { frameId?: number }) =>
            Promise.resolve(
              (options
                ? tabsApi.sendMessage(tabId, message, options)
                : tabsApi.sendMessage(tabId, message)) as Promise<{ domain?: string } | undefined>
            )
        : undefined
  };
  tabsCache.set(tabsApi, port);
  return port;
}

export function getChromeCommands(): CommandsPort | null {
  const cmds = getExtensionApi()?.commands as
    | (typeof chrome.commands & { openShortcutSettings?: () => Promise<void> })
    | undefined;
  if (!cmds) return null;
  const cached = commandsCache.get(cmds);
  if (cached) return cached;
  const port: CommandsPort = {
    getAll: typeof cmds.getAll === 'function' ? () => Promise.resolve(cmds.getAll()) : undefined,
    openShortcutSettings:
      typeof cmds.openShortcutSettings === 'function'
        ? () => Promise.resolve(cmds.openShortcutSettings?.())
        : undefined
  };
  commandsCache.set(cmds, port);
  return port;
}

export async function loadCommandShortcuts(
  commands: CommandsPort | null | undefined
): Promise<Record<string, string>> {
  if (!commands || typeof commands.getAll !== 'function') return {};
  try {
    const list = await Promise.resolve(commands.getAll());
    if (!Array.isArray(list)) return {};
    const out: Record<string, string> = {};
    for (const item of list) {
      if (item && typeof item.name === 'string' && item.name.length > 0) {
        out[item.name] = typeof item.shortcut === 'string' ? item.shortcut.trim() : '';
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function getChromePermissions(): PermissionsPort | null {
  const perms = getExtensionApi()?.permissions;
  if (!perms) return null;
  const cached = permissionsCache.get(perms);
  if (cached) return cached;
  const port: PermissionsPort = {
    request: (query: { origins: string[] }) => Promise.resolve(perms.request(query)),
    contains: (query: { origins: string[] }) => Promise.resolve(perms.contains(query)),
    remove: (query: { origins: string[] }) => Promise.resolve(perms.remove(query))
  };
  permissionsCache.set(perms, port);
  return port;
}

export function getBrowserClipboard(): ClipboardPort | null {
  return typeof navigator !== 'undefined' && navigator.clipboard ? navigator.clipboard : null;
}
