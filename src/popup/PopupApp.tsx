import {
  ArrowLeftRight,
  Calculator,
  ClipboardPaste,
  Globe,
  Power,
  RefreshCw,
  Settings
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@/components/smoothui/alert';
import Badge, { StatusDot } from '@/components/smoothui/badge';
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
import { LocalizedCopyButton } from '@/ui/components/LocalizedCopyButton';
import {
  type ActiveSiteState,
  type ClipboardPort,
  type ExtensionSettings,
  getBrowserClipboard,
  getChromeRuntime,
  getChromeTabs,
  getCurrencyExt,
  type RateErrorInfo,
  type RatesRecord,
  type RuntimePort,
  resolveActiveSite,
  type StorageApi,
  sendRuntimePromise,
  type TabsPort
} from '@/ui/lib/ext';
import { parseQuickInput } from '@/ui/lib/quickCalc';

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
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('RUB');
  const [pairTouched, setPairTouched] = useState(false);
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
        const target = loadedSettings.targetCurrency || 'RUB';
        setSettings(loadedSettings);
        setRatesData(loadedRates);
        setSiteState(loadedSite);
        setFromCode(target === 'USD' ? 'EUR' : 'USD');
        setToCode(target);
        i18n.applyTheme(loadedSettings.theme || 'system', document);
        document.documentElement.setAttribute('lang', loadedSettings.language || 'ru');
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const unsub = storage.onContentRelevantChange(async ({ area }) => {
      if (area === 'local') {
        const nextRates = await storage.getRates();
        if (!active) return;
        setRatesData(nextRates);
        return;
      }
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

  const calcCurrencyOptions = useMemo<CurrencyComboboxOption[]>(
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

  const calcEngine = useMemo(
    () =>
      converter.compile({
        settings: { ...settings, targetCurrency: toCode },
        rates: ratesData.rates
      }),
    [converter, settings, toCode, ratesData.rates]
  );

  const applyCalcInput = useCallback(
    (raw: string) => {
      const parsed = parseQuickInput(raw, currencies, engine);
      if (parsed) {
        const nextFrom = parsed.detectedCode;
        setFromCode(nextFrom);
        setToCode((prevTo) =>
          prevTo === nextFrom ? (nextFrom === 'USD' ? 'EUR' : 'USD') : prevTo
        );
        setPairTouched(true);
        setCalcValue(parsed.cleanAmount);
        return;
      }
      setCalcValue(raw);
    },
    [currencies, engine]
  );

  const evalResult = useMemo(
    () =>
      calcEngine.evaluate(calcValue, {
        ignoreEnabledFilter: true,
        swapped: false,
        defaultSource: fromCode
      }),
    [calcEngine, calcValue, fromCode]
  );

  const displayPair = useMemo(() => {
    const activeFrom = evalResult.ok ? evalResult.from : fromCode;
    const activeTo = evalResult.ok ? evalResult.to : toCode;
    const rawRate = calcEngine.getUnitRate(activeFrom, activeTo);
    const fee = activeFrom !== activeTo ? settings.conversionFeePercent : 0;
    const unitRate =
      Number.isFinite(rawRate) && rawRate > 0 ? rawRate * (fee > 0 ? 1 + fee / 100 : 1) : null;
    const feeSuffix = fee > 0 ? ` · +${fee}%` : '';
    return {
      from: activeFrom,
      to: activeTo,
      directionLabel: `${activeFrom} → ${activeTo}`,
      formatted: evalResult.ok ? evalResult.formatted : '—',
      rateHint:
        evalResult.ok && unitRate !== null
          ? `1 ${activeFrom} = ${unitRate >= 1 ? unitRate.toFixed(2) : unitRate.toFixed(4)} ${activeTo}${feeSuffix}`
          : ''
    };
  }, [calcEngine, evalResult, fromCode, settings.conversionFeePercent, toCode]);

  const isSiteActive =
    siteState.kind === 'web' &&
    Boolean(siteState.domain) &&
    storage.isSiteActive(siteState.domain, settings);
  const isSiteIgnored = !isSiteActive;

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
    const toggled = storage.toggleSiteForMode(siteState.domain, settings);
    setSettings((prev) => ({ ...prev, ...toggled.patch }));
    await storage.saveSettings(toggled.patch);
  }, [settings, siteState.domain, siteState.kind, storage]);

  const handleTargetCurrencyChange = useCallback(
    async (nextTarget: string) => {
      setSettings((prev) => ({ ...prev, targetCurrency: nextTarget }));
      if (!pairTouched || toCode !== nextTarget) {
        setToCode(nextTarget);
        if (fromCode === nextTarget) {
          setFromCode(nextTarget === 'USD' ? 'EUR' : 'USD');
        }
      }
      await storage.saveSettings({ targetCurrency: nextTarget });
    },
    [fromCode, pairTouched, storage, toCode]
  );

  const handleFromSelect = useCallback(
    (code: string) => {
      setPairTouched(true);
      setFromCode(code);
      if (code === toCode) {
        setToCode(fromCode);
      }
    },
    [fromCode, toCode]
  );

  const handleSwap = useCallback(() => {
    setPairTouched(true);
    setFromCode(toCode);
    setToCode(fromCode);
  }, [fromCode, toCode]);

  const handleOpenOptions = useCallback(
    async (tab: 'general' | 'rates') => {
      await storage.setTargetOptionsTab(tab);
      void Promise.resolve(runtime?.openOptionsPage?.()).catch(() => {});
    },
    [runtime, storage]
  );

  const handleRefresh = useCallback(async () => {
    if (!runtime?.sendMessage) return;
    setIsRefreshing(true);
    setRefreshFailed(false);
    try {
      const response = await sendRuntimePromise(runtime, { action: 'refreshRates' });
      setIsRefreshing(false);
      if (response?.success) {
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
    } catch {
      setIsRefreshing(false);
      setRefreshFailed(true);
      setWarningError({ code: 'network' });
    }
  }, [runtime, storage]);

  const handlePaste = useCallback(async () => {
    try {
      if (!clipboard?.readText) return;
      const text = await clipboard.readText();
      if (text && text.trim().length > 0) {
        applyCalcInput(text.trim());
      }
    } catch {
      document.getElementById('calcInput')?.focus();
    }
  }, [applyCalcInput, clipboard]);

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
      <div className="flex min-h-[240px] items-center justify-center p-4 text-muted-foreground text-xs">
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

      {/* Current Website / Global Off / System Page State */}
      {!settings.enabled ? (
        <section
          id="globalOffStrip"
          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/70 px-3 py-2.5"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Power className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate font-medium text-foreground text-xs">
              {i18n.t(lang, 'globalOffNotice')}
            </span>
          </div>
          <SmoothButton
            id="turnOnBtn"
            type="button"
            variant="candy"
            color="accent"
            size="xs"
            onClick={() => handleGlobalToggle(true)}
          >
            {i18n.t(lang, 'turnOnBtn')}
          </SmoothButton>
        </section>
      ) : siteState.kind !== 'web' || !siteState.domain ? (
        <section
          id="currentSiteCard"
          className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-muted-foreground text-xs"
        >
          <Globe className="size-3.5 shrink-0" aria-hidden="true" />
          <span id="currentSiteHint" className="leading-snug">
            {i18n.t(lang, 'systemTabNotice')}
          </span>
        </section>
      ) : (
        <section
          id="currentSiteCard"
          aria-labelledby="currentSiteLabel"
          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs"
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span
              id="currentSiteLabel"
              className="flex items-center gap-1 font-medium text-[11px] text-muted-foreground"
            >
              <Globe className="size-3" aria-hidden="true" />
              {i18n.t(lang, 'currentWebsite')}
            </span>
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                id="currentSiteDomain"
                className="max-w-[165px] truncate font-mono font-semibold text-foreground text-xs"
              >
                {siteState.domain}
              </span>
              <Badge
                id="currentSiteBadge"
                size="sm"
                variant={isSiteIgnored ? 'warning' : 'success'}
              >
                <StatusDot
                  size="sm"
                  status={isSiteIgnored ? 'away' : 'online'}
                  pulse={!isSiteIgnored}
                />
                <span>{i18n.t(lang, isSiteIgnored ? 'paused' : 'active')}</span>
              </Badge>
            </div>
          </div>

          <SmoothButton
            id="toggleSiteBtn"
            type="button"
            variant={isSiteIgnored ? 'candy' : 'outline'}
            color={isSiteIgnored ? 'accent' : undefined}
            size="xs"
            onClick={handleToggleSite}
          >
            {i18n.t(lang, isSiteIgnored ? 'resume' : 'pause')}
          </SmoothButton>
        </section>
      )}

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

      {/* Quick Converter Card (explicit From/To pair, smart token stripping, no presets) */}
      <section
        aria-labelledby="quickCalcHeading"
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            id="quickCalcHeading"
            className="flex items-center gap-1.5 font-semibold text-foreground text-xs"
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
            onClick={handleSwap}
            shape="pill"
            className="h-6 px-2 text-[11px]"
          >
            <span id="calcSwapText" className="font-mono font-semibold">
              {displayPair.directionLabel}
            </span>
            <ArrowLeftRight className="size-3" aria-hidden="true" />
          </SmoothButton>
        </div>

        <InputGroup className="h-10 rounded-lg border border-input bg-secondary/40 px-1 transition-colors focus-within:border-ring focus-within:bg-background focus-within:ring-[3px] focus-within:ring-ring/25">
          <InputGroupAddon align="start" className="pl-0.5">
            <CurrencyCombobox
              id="calcSourceCurrency"
              value={displayPair.from}
              options={calcCurrencyOptions}
              searchPlaceholder={i18n.t(lang, 'searchCurrencyPlaceholder')}
              emptyText={i18n.t(lang, 'noCurrencyMatches')}
              onSelect={handleFromSelect}
              compact
              displayMode="symbol-code"
              className="h-7 border-transparent bg-background/90 shadow-xs hover:bg-background"
              aria-label={i18n.t(lang, 'quickCalcFromLabel')}
            />
          </InputGroupAddon>
          <Input
            id="calcInput"
            type="text"
            value={calcValue}
            onChange={(e) => applyCalcInput(e.target.value)}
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

        <div className="flex items-center justify-between gap-2 rounded-xl border border-foreground/15 bg-secondary/70 px-3 py-2.5">
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-[11px] text-muted-foreground">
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

          <LocalizedCopyButton
            id="calcCopyBtn"
            onCopy={handleCopy}
            disabled={displayPair.formatted === '—'}
            copyLabel={i18n.t(lang, 'copy')}
            copiedLabel={i18n.t(lang, 'copied')}
            failedLabel={i18n.t(lang, 'copyFailed')}
            className="border-foreground/15 bg-background text-foreground shadow-xs hover:bg-muted"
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
                onClick={() => handleOpenOptions('rates')}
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
