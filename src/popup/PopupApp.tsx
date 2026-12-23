import Alert from '@/components/smoothui/alert';
import Badge, { StatusDot } from '@/components/smoothui/badge';
import ButtonCopy from '@/components/smoothui/button-copy';
import Input from '@/components/smoothui/input';
import InputGroup, { InputGroupAddon } from '@/components/smoothui/input-group';
import MotionSwitch from '@/components/smoothui/motion-switch';
import Separator from '@/components/smoothui/separator';
import SmoothButton from '@/components/smoothui/smooth-button';
import Switch from '@/components/smoothui/switch';
import Tooltip from '@/components/smoothui/tooltip';
import { cn } from '@/lib/utils';
import { BrandMark } from '@/ui/components/BrandMark';
import { CurrencyCombobox, type CurrencyComboboxOption } from '@/ui/components/CurrencyCombobox';
import {
  type ActiveSiteState,
  type ClipboardPort,
  type ExtensionSettings,
  type RateErrorInfo,
  type RatesRecord,
  type RuntimePort,
  type StorageApi,
  type TabsPort,
  getBrowserClipboard,
  getChromeRuntime,
  getChromeTabs,
  getCurrencyExt,
  resolveActiveSite
} from '@/ui/lib/ext';
import {
  ArrowLeftRight,
  Calculator,
  ClipboardPaste,
  Globe,
  RefreshCw,
  Settings
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

const PRESET_AMOUNTS = ['25', '50', '100', '499'] as const;

export interface PopupAppProps {
  storage?: StorageApi;
  runtime?: RuntimePort | null;
  tabs?: TabsPort | null;
  clipboard?: ClipboardPort | null;
}

export function PopupApp({
  storage: storageProp,
  runtime: runtimeProp,
  tabs: tabsProp,
  clipboard: clipboardProp
}: PopupAppProps) {
  const ext = useMemo(() => getCurrencyExt(), []);
  const { currencies, converter, i18n } = ext;
  const storage = storageProp ?? ext.storage;
  const runtime = runtimeProp === undefined ? getChromeRuntime() : runtimeProp;
  const tabs = tabsProp === undefined ? getChromeTabs() : tabsProp;
  const clipboard = clipboardProp === undefined ? getBrowserClipboard() : clipboardProp;

  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<ExtensionSettings>(() =>
    storage.normalizeSettingsRecord({})
  );
  const [ratesData, setRatesData] = useState<RatesRecord>(() => ({
    rates: { ...currencies.FALLBACK_RATES },
    lastUpdated: 0,
    source: 'default',
    lastError: null
  }));
  const [siteState, setSiteState] = useState<ActiveSiteState>({ kind: 'system', domain: null });

  const [calcValue, setCalcValue] = useState('100');
  const [isSwapped, setIsSwapped] = useState(false);
  const [customSource, setCustomSource] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [warningError, setWarningError] = useState<RateErrorInfo | null>(null);

  const lang = settings.language || 'ru';
  const manifestVersion = runtime?.getManifest?.()?.version || '3.0.0';

  useEffect(() => {
    let active = true;
    Promise.all([
      storage.getSettings(),
      storage.getRates(),
      resolveActiveSite(tabs, runtime, storage)
    ])
      .then(([loadedSettings, loadedRates, loadedSite]) => {
        if (!active) return;
        setSettings(loadedSettings);
        setRatesData(loadedRates);
        setSiteState(loadedSite);
        i18n.applyTheme(loadedSettings.theme || 'system', document);
        document.documentElement.setAttribute('lang', loadedSettings.language || 'ru');
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const unsub = storage.onContentRelevantChange(async () => {
      const next = await storage.getSettings();
      if (!active) return;
      setSettings(next);
      i18n.applyTheme(next.theme || 'system', document);
      document.documentElement.setAttribute('lang', next.language || 'ru');
    });

    return () => {
      active = false;
      unsub();
    };
  }, [i18n, runtime, storage, tabs]);

  const targetCurrencyOptions = useMemo<CurrencyComboboxOption[]>(
    () =>
      currencies.listTargetCurrencies(lang).map((item) => ({
        code: item.code,
        symbol: item.symbol,
        name: item.name
      })),
    [currencies, lang]
  );

  const calcSourceOptions = useMemo<CurrencyComboboxOption[]>(
    () =>
      currencies.listSelectableCurrencies(lang).map((item) => ({
        code: item.code,
        symbol: item.symbol,
        name: item.name
      })),
    [currencies, lang]
  );

  const engine = useMemo(
    () => converter.compile({ settings, rates: ratesData.rates }),
    [converter, settings, ratesData.rates]
  );

  const defaultSourceCode = useMemo(() => {
    if (customSource && customSource !== settings.targetCurrency) return customSource;
    return settings.targetCurrency === 'USD' ? 'EUR' : 'USD';
  }, [customSource, settings.targetCurrency]);

  const evalResult = useMemo(
    () =>
      engine.evaluate(calcValue, {
        ignoreEnabledFilter: true,
        swapped: isSwapped,
        defaultSource: defaultSourceCode
      }),
    [calcValue, defaultSourceCode, engine, isSwapped]
  );

  const displayPair = useMemo(() => {
    if (evalResult.ok) {
      const fromRate = ratesData.rates[evalResult.from];
      const toRate = ratesData.rates[evalResult.to];
      const unitRate = fromRate > 0 && toRate > 0 ? toRate / fromRate : null;
      return {
        from: evalResult.from,
        to: evalResult.to,
        fromSymbol: evalResult.fromSymbol,
        directionLabel: evalResult.directionLabel,
        formatted: evalResult.formatted,
        rateHint:
          unitRate !== null
            ? `1 ${evalResult.from} = ${unitRate >= 1 ? unitRate.toFixed(2) : unitRate.toFixed(4)} ${evalResult.to}`
            : ''
      };
    }
    const from = isSwapped ? settings.targetCurrency : defaultSourceCode;
    const to = isSwapped ? defaultSourceCode : settings.targetCurrency;
    return {
      from,
      to,
      fromSymbol: currencies.getSymbol(from),
      directionLabel: `${from} → ${to}`,
      formatted: '—',
      rateHint: ''
    };
  }, [
    currencies,
    defaultSourceCode,
    evalResult,
    isSwapped,
    ratesData.rates,
    settings.targetCurrency
  ]);

  const isSiteIgnored =
    siteState.kind === 'web' &&
    Boolean(siteState.domain) &&
    storage.isDomainIgnored(siteState.domain, settings.ignoredSites);

  const siteStatus = useMemo(() => {
    if (siteState.kind !== 'web' || !siteState.domain) {
      return {
        variant: 'secondary' as const,
        dot: 'offline' as const,
        label: i18n.t(lang, 'notSupported')
      };
    }
    if (isSiteIgnored) {
      return {
        variant: 'warning' as const,
        dot: 'away' as const,
        label: i18n.t(lang, 'paused')
      };
    }
    if (!settings.enabled) {
      return {
        variant: 'secondary' as const,
        dot: 'offline' as const,
        label: i18n.t(lang, 'globalDisabled')
      };
    }
    return {
      variant: 'success' as const,
      dot: 'online' as const,
      label: i18n.t(lang, 'active')
    };
  }, [i18n, isSiteIgnored, lang, settings.enabled, siteState.domain, siteState.kind]);

  const activeError = warningError ?? ratesData.lastError;
  const showAttribution = ratesData.source === 'open_er_api' || ratesData.source === 'public_api';

  const handleGlobalToggle = useCallback(
    async (checked: boolean) => {
      setSettings((prev) => ({ ...prev, enabled: checked }));
      await storage.saveSettings({ enabled: checked });
    },
    [storage]
  );

  const handleToggleSite = useCallback(async () => {
    if (siteState.kind !== 'web' || !siteState.domain) return;
    const toggled = storage.toggleIgnoredDomain(siteState.domain, settings.ignoredSites);
    setSettings((prev) => ({ ...prev, ignoredSites: toggled.ignoredSites }));
    await storage.saveSettings({ ignoredSites: toggled.ignoredSites });
  }, [settings.ignoredSites, siteState.domain, siteState.kind, storage]);

  const handleTargetCurrencyChange = useCallback(
    async (nextTarget: string) => {
      setSettings((prev) => ({ ...prev, targetCurrency: nextTarget }));
      await storage.saveSettings({ targetCurrency: nextTarget });
    },
    [storage]
  );

  const handleOpenOptions = useCallback(
    async (tab: 'general' | 'sites') => {
      await storage.setTargetOptionsTab(tab);
      runtime?.openOptionsPage?.();
    },
    [runtime, storage]
  );

  const handleRefresh = useCallback(() => {
    if (!runtime?.sendMessage) return;
    setIsRefreshing(true);
    setRefreshFailed(false);
    runtime.sendMessage({ action: 'refreshRates' }, async (response) => {
      const lastErr = runtime.lastError;
      setIsRefreshing(false);
      if (!lastErr && response && response.success) {
        const nextRates = await storage.getRates();
        setRatesData(nextRates);
        const respWarning = response.warning as RateErrorInfo | undefined;
        const respErr = response.error as string | undefined;
        setWarningError(respWarning ?? (respErr ? { code: respErr } : null));
        setRefreshFailed(false);
      } else {
        setRefreshFailed(true);
        const errCode = typeof response?.error === 'string' ? response.error : 'network';
        const errStatus = typeof response?.status === 'number' ? response.status : undefined;
        setWarningError({ code: errCode, status: errStatus });
      }
    });
  }, [runtime, storage]);

  const handlePaste = useCallback(async () => {
    try {
      if (!clipboard?.readText) return;
      const text = await clipboard.readText();
      if (text && text.trim().length > 0) {
        setCalcValue(text.trim());
      }
    } catch {
      document.getElementById('calcInput')?.focus();
    }
  }, [clipboard]);

  const handleCopy = useCallback(async () => {
    const text = displayPair.formatted.trim();
    if (!text || text === '—') {
      throw new Error('Nothing to copy');
    }
    if (!clipboard?.writeText) {
      throw new Error('Clipboard unavailable');
    }
    await clipboard.writeText(text);
  }, [clipboard, displayPair.formatted]);

  const syncDotStatus = (() => {
    if (refreshFailed) return 'busy' as const;
    if (!ratesData.lastUpdated) return 'offline' as const;
    if (activeError) return 'away' as const;
    return 'online' as const;
  })();

  const syncTimeLabel = (() => {
    if (isRefreshing) return i18n.t(lang, 'syncing');
    if (refreshFailed) return i18n.t(lang, 'updateFailed');
    if (!ratesData.lastUpdated) return i18n.t(lang, 'neverUpdated');
    return i18n.formatRelativeTime(ratesData.lastUpdated, lang);
  })();

  if (!ready) {
    return (
      <div className="flex min-h-[260px] items-center justify-center p-4 text-muted-foreground text-xs">
        {i18n.t(lang, 'loading')}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 p-3.5">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pb-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark symbol={currencies.getSymbol(settings.targetCurrency)} size="sm" />
          <div className="min-w-0">
            <h1 className="truncate font-bold text-foreground text-sm leading-tight tracking-tight">
              {i18n.t(lang, 'title')}
            </h1>
            <p className="truncate text-[11px] text-muted-foreground leading-tight">
              {i18n.t(lang, 'autoInPage')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Tooltip content={i18n.t(lang, 'options')} side="bottom">
            <SmoothButton
              id="optionsBtn"
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={i18n.t(lang, 'options')}
              onClick={() => handleOpenOptions('general')}
              className="size-8 text-muted-foreground hover:text-foreground"
            >
              <Settings className="size-4" aria-hidden="true" />
            </SmoothButton>
          </Tooltip>
          <Switch
            id="toggleEnabled"
            checked={settings.enabled}
            onCheckedChange={handleGlobalToggle}
            aria-label={i18n.t(lang, 'globalToggleLabel')}
          />
        </div>
      </header>

      <Separator />

      {/* Current Website Card */}
      <section
        id="currentSiteCard"
        aria-labelledby="currentSiteLabel"
        className="flex flex-col gap-1.5 rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span
              id="currentSiteLabel"
              className="flex items-center gap-1 font-semibold text-[10px] text-muted-foreground uppercase tracking-wider"
            >
              <Globe className="size-3" aria-hidden="true" />
              {i18n.t(lang, 'currentWebsite')}
            </span>
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                id="currentSiteDomain"
                className="max-w-[165px] truncate font-mono font-semibold text-foreground text-xs"
              >
                {siteState.kind === 'web' && siteState.domain
                  ? siteState.domain
                  : i18n.t(lang, 'systemTab')}
              </span>
              <Badge id="currentSiteBadge" size="sm" variant={siteStatus.variant}>
                <StatusDot size="sm" status={siteStatus.dot} pulse={siteStatus.dot === 'online'} />
                <span>{siteStatus.label}</span>
              </Badge>
            </div>
          </div>

          <SmoothButton
            id="toggleSiteBtn"
            type="button"
            variant={isSiteIgnored ? 'candy' : 'outline'}
            color={isSiteIgnored ? 'accent' : undefined}
            size="xs"
            disabled={siteState.kind !== 'web' || !siteState.domain}
            onClick={handleToggleSite}
          >
            {i18n.t(lang, isSiteIgnored ? 'resume' : 'pause')}
          </SmoothButton>
        </div>

        {siteState.kind !== 'web' && (
          <p id="currentSiteHint" className="text-[11px] text-muted-foreground leading-snug">
            {i18n.t(lang, 'systemPageHint')}
          </p>
        )}
      </section>

      {/* Target Currency Selector */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-xs">
        <label
          htmlFor="popupTargetCurrency"
          className="shrink-0 font-semibold text-muted-foreground text-xs"
        >
          {i18n.t(lang, 'targetCurrencyLabel')}
        </label>
        <div className="min-w-0 max-w-[215px] flex-1">
          <CurrencyCombobox
            id="popupTargetCurrency"
            value={settings.targetCurrency}
            options={targetCurrencyOptions}
            searchPlaceholder={i18n.t(lang, 'searchCurrencyPlaceholder')}
            emptyText={i18n.t(lang, 'noCurrencyMatches')}
            onSelect={handleTargetCurrencyChange}
            align="end"
            compact
            aria-label={i18n.t(lang, 'targetCurrencyLabel')}
          />
        </div>
      </div>

      {/* Quick Converter Card */}
      <section
        aria-labelledby="quickCalcHeading"
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            id="quickCalcHeading"
            className="flex items-center gap-1.5 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider"
          >
            <Calculator className="size-3.5 text-brand-ink" aria-hidden="true" />
            <span>{i18n.t(lang, 'quickConvertTitle')}</span>
          </span>

          <SmoothButton
            id="calcSwapBtn"
            type="button"
            variant="outline"
            size="xs"
            aria-label={i18n.t(lang, 'swap')}
            onClick={() => setIsSwapped((prev) => !prev)}
            shape="pill"
            className="h-6 px-2 text-[11px]"
          >
            <span id="calcSwapText" className="font-mono font-semibold">
              {displayPair.directionLabel}
            </span>
            <ArrowLeftRight
              className={cn('size-3 transition-transform duration-200', isSwapped && 'rotate-180')}
              aria-hidden="true"
            />
          </SmoothButton>
        </div>

        <InputGroup className="h-10 rounded-lg border border-input bg-secondary/40 px-1 transition-colors focus-within:border-ring focus-within:bg-background focus-within:ring-[3px] focus-within:ring-ring/25">
          <InputGroupAddon align="start" className="pl-0.5">
            <CurrencyCombobox
              id="calcSourceCurrency"
              value={displayPair.from}
              options={calcSourceOptions}
              searchPlaceholder={i18n.t(lang, 'searchCurrencyPlaceholder')}
              emptyText={i18n.t(lang, 'noCurrencyMatches')}
              onSelect={(code) => {
                setCustomSource(code);
                if (isSwapped) setIsSwapped(false);
              }}
              compact
              displayMode="symbol-only"
              className="h-7 min-w-11 border-transparent bg-background/80 shadow-xs hover:bg-background"
              aria-label={i18n.t(lang, 'quickCalcFromLabel')}
            />
          </InputGroupAddon>
          <Input
            id="calcInput"
            type="text"
            value={calcValue}
            onChange={(e) => setCalcValue(e.target.value)}
            placeholder="100"
            aria-labelledby="quickCalcHeading"
            autoComplete="off"
            spellCheck={false}
            className="h-8 flex-1 border-0 bg-transparent px-1.5 font-mono font-semibold text-sm shadow-none focus-visible:ring-0"
          />
          <InputGroupAddon align="end" className="pr-0.5">
            <Tooltip content={i18n.t(lang, 'paste')} side="top">
              <SmoothButton
                id="calcPasteBtn"
                type="button"
                variant="ghost"
                size="xs"
                onClick={handlePaste}
                className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <ClipboardPaste className="size-3" aria-hidden="true" />
                <span>{i18n.t(lang, 'paste')}</span>
              </SmoothButton>
            </Tooltip>
          </InputGroupAddon>
        </InputGroup>

        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wide">
            {i18n.t(lang, 'presets')}
          </span>
          {PRESET_AMOUNTS.map((preset) => {
            const isMatch = calcValue.trim() === preset;
            return (
              <button
                key={preset}
                type="button"
                data-preset={preset}
                onClick={() => setCalcValue(preset)}
                className={cn(
                  'preset-pill focus-ring rounded-md border px-2 py-0.5 font-mono font-medium text-[11px] transition-colors',
                  isMatch
                    ? 'border-brand/50 bg-brand/12 text-brand-ink'
                    : 'border-border bg-secondary/50 text-muted-foreground hover:border-brand/40 hover:text-foreground'
                )}
              >
                {preset}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-foreground/15 bg-secondary/70 px-3 py-2.5">
          <div className="flex min-w-0 flex-col">
            <span className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider">
              {i18n.t(lang, 'convertedTotal')}
            </span>
            <output
              id="calcResult"
              htmlFor="calcInput"
              className="overflow-hidden font-bold font-mono text-foreground text-lg leading-tight tracking-tight tabular-nums"
            >
              <MotionSwitch preset="drum" scene={displayPair.formatted}>
                <span>{displayPair.formatted}</span>
              </MotionSwitch>
            </output>
            {displayPair.rateHint && (
              <span
                id="calcRateHint"
                className="truncate font-mono text-[10px] text-muted-foreground tabular-nums"
              >
                {displayPair.rateHint}
              </span>
            )}
          </div>

          <ButtonCopy
            id="calcCopyBtn"
            onCopy={handleCopy}
            aria-label={i18n.t(lang, 'copy')}
            className="h-8 w-8 shrink-0 rounded-lg border-foreground/15 bg-background text-foreground shadow-xs hover:bg-muted"
          />
        </div>
      </section>

      {/* Sync Status Footer */}
      <footer className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span id="syncStatusDot" data-status={syncDotStatus} className="inline-flex shrink-0">
            <StatusDot
              size="sm"
              status={syncDotStatus}
              pulse={syncDotStatus === 'online' && !isRefreshing}
            />
          </span>
          <div className="flex min-w-0 flex-col">
            <span id="lastUpdated" className="truncate text-[11px] text-muted-foreground">
              {syncTimeLabel}
            </span>
            {ratesData.lastUpdated > 0 && (
              <button
                id="rateSource"
                type="button"
                title={i18n.t(lang, 'openApiSettings')}
                onClick={() => handleOpenOptions('sites')}
                className="focus-ring w-fit truncate rounded text-left text-[10px] text-muted-foreground/80 transition-colors hover:text-brand-ink hover:underline"
              >
                {`${i18n.t(lang, 'rateSource')}: ${i18n.formatRateSource(ratesData.source || 'default', lang)}`}
              </button>
            )}
          </div>
        </div>

        <SmoothButton
          id="refreshBtn"
          type="button"
          variant="outline"
          size="xs"
          disabled={isRefreshing}
          onClick={handleRefresh}
          title={i18n.t(lang, 'sync')}
          className="h-7 shrink-0 gap-1 px-2.5 text-[11px]"
        >
          <RefreshCw className={cn('size-3', isRefreshing && 'animate-spin')} aria-hidden="true" />
          <span>{i18n.t(lang, 'sync')}</span>
        </SmoothButton>
      </footer>

      {activeError && (
        <Alert id="syncErrorBanner" variant="destructive" role="alert" className="py-2 text-[11px]">
          <span id="syncErrorText">
            {i18n.formatSyncError(activeError.code, lang, activeError.status)}
          </span>
        </Alert>
      )}

      <div className="flex items-center justify-between gap-2 border-border border-t pt-2">
        {showAttribution ? (
          <a
            id="rateAttributionLink"
            href="https://www.exchangerate-api.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-muted-foreground transition-colors hover:text-brand-ink hover:underline"
          >
            {i18n.t(lang, 'rateAttribution')}
          </a>
        ) : (
          <span />
        )}
        <span
          id="versionBadge"
          className="ml-auto font-mono text-[10px] text-muted-foreground tabular-nums"
        >
          v{manifestVersion}
        </span>
      </div>
    </div>
  );
}
