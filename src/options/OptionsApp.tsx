import { AlertCircle, Check, LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Badge from '@/components/smoothui/badge';
import MotionSwitch from '@/components/smoothui/motion-switch';
import { TabsIndicator, TabsList, TabsPanel, TabsRoot, TabsTab } from '@/components/smoothui/tabs';
import { BrandMark } from '@/ui/components/BrandMark';
import type { CurrencyComboboxOption } from '@/ui/components/CurrencyCombobox';
import {
  type CommandsPort,
  type ExtensionSettings,
  getChromeCommands,
  getChromePermissions,
  getChromeRuntime,
  getChromeTabs,
  getCurrencyExt,
  isFirefoxRuntime,
  loadCommandShortcuts,
  type PermissionsPort,
  type RatesRecord,
  type RuntimePort,
  type StorageApi,
  sendRuntimePromise,
  type TabsPort
} from '@/ui/lib/ext';
import { LiveSandbox } from './components/LiveSandbox';
import { CurrenciesTab } from './tabs/CurrenciesTab';
import { FormattingTab } from './tabs/FormattingTab';
import { GeneralTab } from './tabs/GeneralTab';
import { RatesTab } from './tabs/RatesTab';
import { SitesTab } from './tabs/SitesTab';

const TAB_IDS = ['general', 'currencies', 'format', 'sites', 'rates'] as const;
const MAX_IMPORT_BYTES = 128 * 1024;
type TabId = (typeof TAB_IDS)[number];
type SaveState = 'saved' | 'saving' | 'error';

function normalizeTab(raw: string | null | undefined): TabId | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^#/, '').trim();
  if (cleaned === 'formatting') return 'format';
  if (cleaned === 'advanced') return 'rates';
  return (TAB_IDS as readonly string[]).includes(cleaned) ? (cleaned as TabId) : null;
}

export interface OptionsAppProps {
  storage?: StorageApi;
  runtime?: RuntimePort | null;
  permissions?: PermissionsPort | null;
  commands?: CommandsPort | null;
  tabs?: TabsPort | null;
  saveDebounceMs?: number;
}

export function OptionsApp({
  storage: storageProp,
  runtime: runtimeProp,
  permissions: permissionsProp,
  commands: commandsProp,
  tabs: tabsProp,
  saveDebounceMs = 250
}: OptionsAppProps) {
  const ext = useMemo(() => getCurrencyExt(), []);
  const { currencies, providers, converter, i18n } = ext;
  const storage = storageProp ?? ext.storage;
  const runtime = runtimeProp === undefined ? getChromeRuntime() : runtimeProp;
  const permissions = permissionsProp === undefined ? getChromePermissions() : permissionsProp;
  const commands = commandsProp === undefined ? getChromeCommands() : commandsProp;
  const tabs = tabsProp === undefined ? getChromeTabs() : tabsProp;

  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const [settings, setSettings] = useState<ExtensionSettings>(() =>
    storage.normalizeSettingsRecord({})
  );
  const [ratesData, setRatesData] = useState<RatesRecord>(() => ({
    rates: { ...currencies.FALLBACK_RATES },
    lastUpdated: 0,
    source: 'default',
    lastError: null
  }));
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [liveInput, setLiveInput] = useState('$149.99');
  const [liveTouched, setLiveTouched] = useState(false);
  const [testStatus, setTestStatus] = useState<{
    state: 'hidden' | 'testing' | 'ok' | 'error';
    text: string;
  }>({ state: 'hidden', text: '' });
  const [backupStatus, setBackupStatus] = useState<{
    state: 'hidden' | 'ok' | 'error';
    text: string;
  }>({ state: 'hidden', text: '' });
  const [shortcuts, setShortcuts] = useState<Record<string, string>>({});

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsRef = useRef<ExtensionSettings>(settings);
  const secretsRef = useRef<Record<string, string>>(secrets);
  const lastSavedRef = useRef<{
    provider: string;
    activeOptionalOrigin: string | null;
    secret: string;
    interval: number;
  }>({
    provider: 'auto',
    activeOptionalOrigin: null,
    secret: '',
    interval: 60
  });
  const sessionGrantedOriginsRef = useRef<Set<string>>(new Set());

  const resolveOptionalOrigin = useCallback(
    (providerId: string, customUrl?: string): string | null => {
      const rawUrl =
        providerId === 'custom' ? customUrl || '' : providers.getProvider(providerId)?.url || '';
      if (!rawUrl || providers.isBuiltinHost(rawUrl)) return null;
      return providers.toOriginPattern(rawUrl);
    },
    [providers]
  );

  settingsRef.current = settings;
  secretsRef.current = secrets;

  const lang = settings.language || 'ru';
  const manifestVersion = runtime?.getManifest?.()?.version || '3.0.0';

  useEffect(() => {
    let active = true;
    const loadSecrets = () =>
      storage.getProviderSecrets
        ? storage.getProviderSecrets()
        : storage
            .getAppId()
            .then((k): Record<string, string> => (k ? { openexchangerates: k } : {}));

    Promise.all([storage.getSettings(), storage.getRates(), loadSecrets()])
      .then(async ([loadedSettings, loadedRates, loadedSecrets]) => {
        if (!active) return;
        const secretMap = { ...(loadedSecrets || {}) };
        setSettings(loadedSettings);
        setRatesData(loadedRates);
        setSecrets(secretMap);
        setLiveInput(loadedSettings.targetCurrency === 'USD' ? '€149.99' : '$149.99');
        settingsRef.current = loadedSettings;
        secretsRef.current = secretMap;
        lastSavedRef.current = {
          provider: loadedSettings.rateProvider || 'auto',
          activeOptionalOrigin: resolveOptionalOrigin(
            loadedSettings.rateProvider || 'auto',
            loadedSettings.customApiConfig?.url
          ),
          secret: secretMap[loadedSettings.rateProvider || 'auto'] || '',
          interval: Number(loadedSettings.refreshInterval) || 60
        };
        i18n.applyTheme(loadedSettings.theme || 'system', document);
        document.documentElement.setAttribute('lang', loadedSettings.language || 'ru');

        const hashTab = normalizeTab(window.location?.hash);
        const consumedTab = hashTab ? null : normalizeTab(await storage.consumeTargetOptionsTab());
        if (hashTab || consumedTab) {
          setActiveTab((hashTab || consumedTab) as TabId);
        }
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const onHashChange = () => {
      const next = normalizeTab(window.location?.hash);
      if (next) setActiveTab(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHashChange);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [i18n, resolveOptionalOrigin, storage]);

  useEffect(() => {
    let active = true;
    let seq = 0;
    const refreshShortcuts = () => {
      const current = ++seq;
      void loadCommandShortcuts(commands).then((map) => {
        if (active && current === seq) {
          setShortcuts(map);
        }
      });
    };
    refreshShortcuts();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshShortcuts();
    };
    window.addEventListener('focus', refreshShortcuts);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshShortcuts);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [commands]);

  const isFirefox = isFirefoxRuntime(runtime);
  const canOpenShortcuts =
    typeof commands?.openShortcutSettings === 'function' ||
    (!isFirefox && typeof tabs?.create === 'function');

  const handleOpenShortcuts = useCallback(() => {
    if (typeof commands?.openShortcutSettings === 'function') {
      void Promise.resolve(commands.openShortcutSettings()).catch(() => {});
      return;
    }
    if (!isFirefox && typeof tabs?.create === 'function') {
      void Promise.resolve(tabs.create({ url: 'chrome://extensions/shortcuts' })).catch(() => {});
    }
  }, [commands, isFirefox, tabs]);

  const engine = useMemo(
    () => converter.compile({ settings, rates: ratesData.rates }),
    [converter, settings, ratesData.rates]
  );

  const targetOptions = useMemo<CurrencyComboboxOption[]>(
    () =>
      currencies.listTargetCurrencies(lang).map((item) => ({
        code: item.code,
        symbol: item.symbol,
        name: item.name
      })),
    [currencies, lang]
  );

  const persistSecret = useCallback(
    async (providerId: string, rawSecret: string) => {
      const clean = rawSecret.trim();
      if (storage.saveProviderSecret) {
        await storage.saveProviderSecret(providerId, clean);
      } else if (providerId === 'openexchangerates') {
        await storage.saveAppId(clean);
      }
      setSecrets((prev) => {
        const next = { ...prev };
        if (clean) next[providerId] = clean;
        else delete next[providerId];
        secretsRef.current = next;
        return next;
      });
    },
    [storage]
  );

  const cleanupUnusedOrigin = useCallback(
    async (oldOrigin: string | null, newOrigin: string | null) => {
      if (!permissions) return;
      const toRevoke = new Set<string>();
      if (oldOrigin && oldOrigin !== newOrigin && !providers.isBuiltinHost(oldOrigin)) {
        toRevoke.add(oldOrigin);
      }
      for (const granted of sessionGrantedOriginsRef.current) {
        if (granted !== newOrigin && !providers.isBuiltinHost(granted)) {
          toRevoke.add(granted);
        }
      }
      for (const origin of toRevoke) {
        try {
          await permissions.remove({ origins: [origin] });
        } catch {
          // Ignore if already revoked
        }
        sessionGrantedOriginsRef.current.delete(origin);
      }
    },
    [permissions, providers]
  );

  const scheduleAutoSave = useCallback(() => {
    setSaveState('saving');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    saveTimerRef.current = setTimeout(async () => {
      try {
        const draft = settingsRef.current;
        const nextProvider = draft.rateProvider || 'auto';
        const nextSecret = String(secretsRef.current[nextProvider] || '').trim();
        const prev = lastSavedRef.current;
        const providerChanged = nextProvider !== prev.provider;
        const meta = providers.getProvider(nextProvider);
        const secretChanged =
          (nextProvider === 'custom' || Boolean(meta?.requiresKey)) && nextSecret !== prev.secret;
        const intervalChanged = draft.refreshInterval !== prev.interval;
        const nextOptionalOrigin = resolveOptionalOrigin(nextProvider, draft.customApiConfig?.url);

        await storage.saveSettings(draft);

        if (secretChanged) {
          await persistSecret(nextProvider, nextSecret);
        }

        await cleanupUnusedOrigin(prev.activeOptionalOrigin, nextOptionalOrigin);

        lastSavedRef.current = {
          provider: nextProvider,
          activeOptionalOrigin: nextOptionalOrigin,
          secret: secretChanged ? nextSecret : secretsRef.current[nextProvider] || '',
          interval: draft.refreshInterval
        };

        if (intervalChanged) {
          await sendRuntimePromise(runtime, {
            action: 'updateAlarm',
            interval: draft.refreshInterval
          });
        }
        if (providerChanged || secretChanged) {
          await sendRuntimePromise(runtime, { action: 'refreshRates' });
        }
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, saveDebounceMs);
  }, [
    cleanupUnusedOrigin,
    persistSecret,
    providers,
    resolveOptionalOrigin,
    runtime,
    saveDebounceMs,
    storage
  ]);

  const handlePatch = useCallback(
    (patch: Partial<ExtensionSettings>, options?: { immediateTheme?: boolean }) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.targetCurrency && !liveTouched) {
          setLiveInput(patch.targetCurrency === 'USD' ? '€149.99' : '$149.99');
        }
        settingsRef.current = next;
        if (options?.immediateTheme || patch.theme) {
          i18n.applyTheme(next.theme || 'system', document);
        }
        if (patch.language) {
          document.documentElement.setAttribute('lang', next.language);
        }
        return next;
      });
      scheduleAutoSave();
    },
    [i18n, liveTouched, scheduleAutoSave]
  );

  const handleProviderChange = useCallback(
    (providerId: string) => {
      setTestStatus({ state: 'hidden', text: '' });
      handlePatch({ rateProvider: providerId });
    },
    [handlePatch]
  );

  const handleSecretChange = useCallback(
    (nextSecret: string) => {
      const providerId = settingsRef.current.rateProvider || 'auto';
      setSecrets((prev) => {
        const next = { ...prev, [providerId]: nextSecret };
        secretsRef.current = next;
        return next;
      });
      scheduleAutoSave();
    },
    [scheduleAutoSave]
  );

  const handleRunProviderTest = useCallback(async () => {
    const draft = settingsRef.current;
    const currentLang = draft.language || 'ru';
    const providerId = draft.rateProvider || 'auto';
    const isCustom = providerId === 'custom';
    const meta = providers.getProvider(providerId);
    const secret = String(secretsRef.current[providerId] || '').trim();
    const customCfg = isCustom ? draft.customApiConfig : null;

    let targetOrigin: string | null = null;
    let targetUrl = '';
    if (isCustom) {
      const validated = providers.validateCustomConfig(customCfg);
      if (!validated.ok) {
        setTestStatus({
          state: 'error',
          text: `${i18n.t(currentLang, 'testFailedPrefix')}${i18n.formatSyncError(validated.error, currentLang)}`
        });
        return;
      }
      targetUrl = validated.config.url;
      targetOrigin = validated.origin;
    } else if (meta) {
      if (meta.requiresKey && !secret) {
        setTestStatus({
          state: 'error',
          text: `${i18n.t(currentLang, 'testFailedPrefix')}${i18n.formatSyncError('missing_api_key', currentLang)}`
        });
        return;
      }
      targetUrl = meta.url;
      targetOrigin = providers.toOriginPattern(meta.url);
    }

    if (targetOrigin && !providers.isBuiltinHost(targetUrl) && permissions) {
      let granted = false;
      try {
        granted = await permissions.request({ origins: [targetOrigin] });
      } catch {
        granted = false;
      }
      if (!granted) {
        setTestStatus({
          state: 'error',
          text: `${i18n.t(currentLang, 'testFailedPrefix')}${i18n.formatSyncError('permission_required', currentLang)}`
        });
        return;
      }
      sessionGrantedOriginsRef.current.add(targetOrigin);
    }

    setTestStatus({ state: 'testing', text: i18n.t(currentLang, 'testingConnection') });
    try {
      const response = await sendRuntimePromise(runtime, {
        action: 'testProvider',
        providerId,
        customApiConfig: customCfg,
        secret
      });
      if (!response?.ok) {
        const code = typeof response?.error === 'string' ? response.error : 'network';
        const status = typeof response?.status === 'number' ? response.status : undefined;
        setTestStatus({
          state: 'error',
          text: `${i18n.t(currentLang, 'testFailedPrefix')}${i18n.formatSyncError(code, currentLang, status)}`
        });
        return;
      }

      const ratesMap = (response.rates as Record<string, number> | undefined) || {};
      const targetCode = draft.targetCurrency || 'RUB';
      const targetRate = ratesMap[targetCode];
      const sample =
        targetRate > 0
          ? `1 USD = ${targetRate >= 1 ? targetRate.toFixed(2) : targetRate.toFixed(4)} ${targetCode}`
          : 'USD = 1';
      const count =
        typeof response.count === 'number' ? response.count : Object.keys(ratesMap).length;
      setTestStatus({
        state: 'ok',
        text: i18n.t(currentLang, 'testSuccess', { n: count, sample })
      });

      await storage.saveSettings(draft);
      if (secret || isCustom || meta?.requiresKey) {
        await persistSecret(providerId, secret);
      }
      const nextOptionalOrigin = resolveOptionalOrigin(providerId, customCfg?.url);
      await cleanupUnusedOrigin(lastSavedRef.current.activeOptionalOrigin, nextOptionalOrigin);
      lastSavedRef.current = {
        provider: providerId,
        activeOptionalOrigin: nextOptionalOrigin,
        secret,
        interval: draft.refreshInterval
      };
      await sendRuntimePromise(runtime, { action: 'refreshRates' });
      const nextRates = await storage.getRates();
      setRatesData(nextRates);
      setSaveState('saved');
    } catch {
      setTestStatus({
        state: 'error',
        text: `${i18n.t(currentLang, 'testFailedPrefix')}${i18n.formatSyncError('network', currentLang)}`
      });
    }
  }, [
    cleanupUnusedOrigin,
    i18n,
    permissions,
    persistSecret,
    providers,
    resolveOptionalOrigin,
    runtime,
    storage
  ]);

  const handleExportSettings = useCallback(() => {
    const draft = settingsRef.current;
    const blob = new Blob(
      [JSON.stringify({ ...draft, schemaVersion: storage.SCHEMA_VERSION }, null, 2)],
      { type: 'application/json' }
    );
    const url = window.URL?.createObjectURL?.(blob);
    if (url) {
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', 'currency-converter-settings.json');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL?.revokeObjectURL?.(url);
    }
    setBackupStatus({ state: 'ok', text: i18n.t(draft.language, 'backupExported') });
  }, [i18n, storage.SCHEMA_VERSION]);

  const commitExternalSettings = useCallback(
    async (next: ExtensionSettings) => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const prev = lastSavedRef.current;
      const nextProvider = next.rateProvider || 'auto';
      const nextOptionalOrigin = resolveOptionalOrigin(nextProvider, next.customApiConfig?.url);
      const providerChanged = nextProvider !== prev.provider;
      const intervalChanged = next.refreshInterval !== prev.interval;
      await storage.saveSettings(next);
      await cleanupUnusedOrigin(prev.activeOptionalOrigin, nextOptionalOrigin);
      lastSavedRef.current = {
        provider: nextProvider,
        activeOptionalOrigin: nextOptionalOrigin,
        secret: secretsRef.current[nextProvider] || '',
        interval: next.refreshInterval
      };
      if (intervalChanged) {
        await sendRuntimePromise(runtime, {
          action: 'updateAlarm',
          interval: next.refreshInterval
        });
      }
      if (providerChanged) {
        await sendRuntimePromise(runtime, { action: 'refreshRates' });
      }
    },
    [cleanupUnusedOrigin, resolveOptionalOrigin, runtime, storage]
  );

  const handleImportSettings = useCallback(
    async (file: File) => {
      const currentLang = settingsRef.current.language || 'ru';
      try {
        if (typeof file.size === 'number' && file.size > MAX_IMPORT_BYTES) {
          throw new Error('Settings file exceeds size limit');
        }
        const text = await file.text();
        if (text.length > MAX_IMPORT_BYTES) {
          throw new Error('Settings file exceeds size limit');
        }
        const parsed: unknown = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Invalid JSON');
        }
        const normalized = storage.normalizeSettingsRecord(parsed as Record<string, unknown>);
        await commitExternalSettings(normalized);
        settingsRef.current = normalized;
        setSettings(normalized);
        i18n.applyTheme(normalized.theme || 'system', document);
        document.documentElement.setAttribute('lang', normalized.language || 'ru');
        setSaveState('saved');
        setBackupStatus({ state: 'ok', text: i18n.t(normalized.language, 'backupImported') });
      } catch {
        setBackupStatus({ state: 'error', text: i18n.t(currentLang, 'backupInvalidFile') });
      }
    },
    [commitExternalSettings, i18n, storage]
  );

  const handleResetSettings = useCallback(async () => {
    const current = settingsRef.current;
    const defaults = storage.normalizeSettingsRecord({
      ...(storage.DEFAULT_SETTINGS as unknown as Record<string, unknown>),
      language: current.language,
      theme: current.theme
    });
    await commitExternalSettings(defaults);
    settingsRef.current = defaults;
    setSettings(defaults);
    setLiveInput(defaults.targetCurrency === 'USD' ? '€149.99' : '$149.99');
    setLiveTouched(false);
    i18n.applyTheme(defaults.theme || 'system', document);
    document.documentElement.setAttribute('lang', defaults.language || 'ru');
    setSaveState('saved');
    setBackupStatus({ state: 'ok', text: i18n.t(defaults.language, 'backupResetDone') });
  }, [commitExternalSettings, i18n, storage]);

  const handleTabChange = (next: string | number | null) => {
    const normalized = normalizeTab(typeof next === 'string' ? next : null);
    if (!normalized) return;
    setActiveTab(normalized);
    if (window.location) {
      window.location.hash = normalized;
    }
  };

  const saveStatusClass =
    saveState === 'error'
      ? 'border-foreground/30 bg-foreground/10 text-foreground'
      : saveState === 'saving'
        ? 'border-border bg-secondary text-muted-foreground'
        : 'border-border bg-card text-foreground';
  const saveLabel =
    saveState === 'saving'
      ? i18n.t(lang, 'saving')
      : saveState === 'error'
        ? i18n.t(lang, 'saveFailed')
        : i18n.t(lang, 'autosaved');

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8 text-muted-foreground text-sm">
        {i18n.t(lang, 'loading')}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-5 pt-6 pb-12 text-foreground">
      <div className="mx-auto w-full max-w-[1080px]">
        {/* Header */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-border border-b pb-5">
          <div className="flex items-center gap-3">
            <BrandMark symbol={currencies.getSymbol(settings.targetCurrency)} size="md" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-foreground text-xl leading-tight tracking-tight">
                  {i18n.t(lang, 'title')}
                </h1>
                <Badge id="optionsVersionBadge" size="sm" variant="secondary" className="font-mono">
                  v{manifestVersion}
                </Badge>
              </div>
              <p className="text-muted-foreground text-xs">{i18n.t(lang, 'options')}</p>
            </div>
          </div>

          <output
            id="optionsSaveIndicator"
            aria-live="polite"
            data-state={saveState}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-medium text-xs transition-colors ${saveStatusClass}`}
          >
            <MotionSwitch preset="icon" scene={saveState} className="inline-flex">
              {saveState === 'saving' ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : saveState === 'error' ? (
                <AlertCircle className="size-3.5" aria-hidden="true" />
              ) : (
                <Check className="size-3.5" aria-hidden="true" />
              )}
            </MotionSwitch>
            <span id="saveStatusText">{saveLabel}</span>
          </output>
        </header>

        {/* Main 2-column layout */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <main className="min-w-0">
            <TabsRoot value={activeTab} onValueChange={handleTabChange}>
              <TabsList
                variant="segment"
                aria-label={i18n.t(lang, 'tabsAriaLabel')}
                className="mb-4"
              >
                <TabsTab id="tab-general" value="general" className="px-2 py-2 text-xs">
                  {i18n.t(lang, 'tabGeneral')}
                </TabsTab>
                <TabsTab id="tab-currencies" value="currencies" className="px-2 py-2 text-xs">
                  {i18n.t(lang, 'tabCurrencies')}
                </TabsTab>
                <TabsTab id="tab-format" value="format" className="px-2 py-2 text-xs">
                  {i18n.t(lang, 'tabFormat')}
                </TabsTab>
                <TabsTab id="tab-sites" value="sites" className="px-2 py-2 text-xs">
                  {i18n.t(lang, 'tabSites')}
                </TabsTab>
                <TabsTab id="tab-rates" value="rates" className="px-2 py-2 text-xs">
                  {i18n.t(lang, 'tabRates')}
                </TabsTab>
                <TabsIndicator />
              </TabsList>

              <TabsPanel id="panel-general" value="general" animated>
                <GeneralTab
                  settings={settings}
                  engine={engine}
                  targetOptions={targetOptions}
                  i18n={i18n}
                  backupStatus={backupStatus}
                  shortcuts={shortcuts}
                  onOpenShortcuts={canOpenShortcuts ? handleOpenShortcuts : undefined}
                  onPatch={handlePatch}
                  onExportSettings={handleExportSettings}
                  onImportSettings={handleImportSettings}
                  onResetSettings={handleResetSettings}
                />
              </TabsPanel>

              <TabsPanel id="panel-currencies" value="currencies" animated>
                <CurrenciesTab
                  settings={settings}
                  currencies={currencies}
                  i18n={i18n}
                  onPatch={handlePatch}
                />
              </TabsPanel>

              <TabsPanel id="panel-format" value="format" animated>
                <FormattingTab
                  settings={settings}
                  engine={engine}
                  i18n={i18n}
                  onPatch={handlePatch}
                />
              </TabsPanel>

              <TabsPanel id="panel-sites" value="sites" animated>
                <SitesTab settings={settings} storage={storage} i18n={i18n} onPatch={handlePatch} />
              </TabsPanel>

              <TabsPanel id="panel-rates" value="rates" animated>
                <RatesTab
                  settings={settings}
                  secretValue={secrets[settings.rateProvider || 'auto'] || ''}
                  currencies={currencies}
                  providers={providers}
                  i18n={i18n}
                  testStatus={testStatus}
                  onPatch={handlePatch}
                  onSecretChange={handleSecretChange}
                  onProviderChange={handleProviderChange}
                  onRunProviderTest={handleRunProviderTest}
                />
              </TabsPanel>
            </TabsRoot>
          </main>

          <LiveSandbox
            value={liveInput}
            onChange={(next) => {
              setLiveTouched(true);
              setLiveInput(next);
            }}
            engine={engine}
            settings={settings}
            i18n={i18n}
          />
        </div>
      </div>
    </div>
  );
}
