import {
  Ban,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  RotateCcw,
  Upload,
  Wallet
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import Alert from '@/components/smoothui/alert';
import Badge from '@/components/smoothui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel } from '@/components/smoothui/dialog';
import Input from '@/components/smoothui/input';
import InputGroup, { InputGroupAddon } from '@/components/smoothui/input-group';
import Select from '@/components/smoothui/select';
import SmoothButton from '@/components/smoothui/smooth-button';
import Switch from '@/components/smoothui/switch';
import { RemovableTagList } from '@/ui/components/RemovableTagList';
import { SegmentedControl } from '@/ui/components/SegmentedControl';
import { SettingsCard } from '@/ui/components/SettingsCard';
import type {
  AuthMode,
  CustomApiConfig,
  ExtensionSettings,
  I18nApi,
  ProvidersApi,
  ResponseFormat,
  StorageApi
} from '@/ui/lib/ext';

export interface SitesApiTabProps {
  settings: ExtensionSettings;
  secretValue: string;
  providers: ProvidersApi;
  storage: StorageApi;
  i18n: I18nApi;
  testStatus: { state: 'hidden' | 'testing' | 'ok' | 'error'; text: string };
  backupStatus: { state: 'hidden' | 'ok' | 'error'; text: string };
  onPatch: (patch: Partial<ExtensionSettings>) => void;
  onSecretChange: (nextSecret: string) => void;
  onProviderChange: (providerId: string) => void;
  onRunProviderTest: (persistAfterSuccess: boolean) => void;
  onExportSettings: () => void;
  onImportSettings: (file: File) => void;
  onResetSettings: () => void;
}

export function SitesApiTab({
  settings,
  secretValue,
  providers,
  storage,
  i18n,
  testStatus,
  backupStatus,
  onPatch,
  onSecretChange,
  onProviderChange,
  onRunProviderTest,
  onExportSettings,
  onImportSettings,
  onResetSettings
}: SitesApiTabProps) {
  const lang = settings.language || 'ru';
  const reduced = useReducedMotion();
  const [domainInput, setDomainInput] = useState('');
  const [revealKey, setRevealKey] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const providerId = settings.rateProvider || 'auto';
  const providerMeta = providers.getProvider(providerId);
  const isCustom = providerId === 'custom';
  const customCfg = settings.customApiConfig;

  const providerGroups = useMemo(
    () => [
      {
        label: i18n.t(lang, 'providerGroupAuto'),
        options: [{ value: 'auto', label: i18n.t(lang, 'providerAutoOption') }]
      },
      {
        label: i18n.t(lang, 'providerGroupOpen'),
        options: providers.CATALOG.filter((p) => p.tier === 'open').map((p) => ({
          value: p.id,
          label: p.label
        }))
      },
      {
        label: i18n.t(lang, 'providerGroupKeyed'),
        options: providers.CATALOG.filter((p) => p.tier === 'keyed').map((p) => ({
          value: p.id,
          label: p.label
        }))
      },
      {
        label: i18n.t(lang, 'providerGroupCustom'),
        options: [{ value: 'custom', label: i18n.t(lang, 'providerCustomOption') }]
      }
    ],
    [i18n, lang, providers.CATALOG]
  );

  const requiresKey = isCustom ? customCfg.authMode !== 'none' : Boolean(providerMeta?.requiresKey);

  const targetOrigin = isCustom
    ? providers.toOriginPattern(customCfg.url || '')
    : providerMeta
      ? providers.toOriginPattern(providerMeta.url)
      : null;
  const needsPermission = Boolean(targetOrigin && !providers.isBuiltinHost(targetOrigin));

  const docsUrl =
    providerId === 'auto'
      ? 'https://github.com/fawazahmed0/exchange-api'
      : providerMeta?.docsUrl || '';
  const signupUrl = providerMeta?.signupUrl || '';

  const tierBadge = (() => {
    if (providerId === 'auto') {
      return { variant: 'success' as const, label: i18n.t(lang, 'providerBadgeAuto') };
    }
    if (isCustom) {
      return { variant: 'outline' as const, label: i18n.t(lang, 'providerBadgeCustom') };
    }
    if (providerMeta?.tier === 'keyed') {
      return { variant: 'warning' as const, label: i18n.t(lang, 'providerBadgeKeyed') };
    }
    return { variant: 'success' as const, label: i18n.t(lang, 'providerBadgeOpen') };
  })();

  const handleAddDomain = () => {
    const normalized = storage.normalizeDomain(domainInput);
    if (normalized && !settings.ignoredSites.includes(normalized)) {
      onPatch({ ignoredSites: [...settings.ignoredSites, normalized] });
    }
    setDomainInput('');
  };

  const handleRemoveDomain = (domain: string) => {
    onPatch({ ignoredSites: settings.ignoredSites.filter((d) => d !== domain) });
  };

  const patchCustom = (partial: Partial<CustomApiConfig>) => {
    onPatch({
      customApiConfig: providers.sanitizeCustomConfig({ ...customCfg, ...partial })
    });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImportSettings(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Ignored Domains */}
      <SettingsCard
        icon={<Ban className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'ignoredDomainsTitle')}
        description={i18n.t(lang, 'ignoredDomainsSub')}
      >
        <InputGroup className="h-9 rounded-lg border border-input bg-background px-1 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
          <Input
            id="newDomainInput"
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddDomain();
              }
            }}
            placeholder={i18n.t(lang, 'domainPlaceholder')}
            aria-label={i18n.t(lang, 'ignoredDomainsTitle')}
            autoComplete="off"
            spellCheck={false}
            className="h-8 flex-1 border-0 bg-transparent px-2 font-mono text-xs shadow-none focus-visible:ring-0"
          />
          <InputGroupAddon align="end">
            <SmoothButton
              id="addDomainBtn"
              type="button"
              variant="candy"
              color="accent"
              size="xs"
              onClick={handleAddDomain}
            >
              {i18n.t(lang, 'addBtn').replace(/^\+\s*/, '')}
            </SmoothButton>
          </InputGroupAddon>
        </InputGroup>

        <RemovableTagList
          id="domainChipsContainer"
          items={settings.ignoredSites.map((d) => ({ id: d, label: d }))}
          emptyText={i18n.t(lang, 'noIgnoredDomains')}
          removeLabel={(label) => i18n.t(lang, 'removeItemAria', { item: label })}
          onRemove={handleRemoveDomain}
          tagAttrName="data-domain"
        />
      </SettingsCard>

      {/* Rate Feeds & Custom API Builder */}
      <SettingsCard
        id="rateFeedsCard"
        icon={<Wallet className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'feedSyncTitle')}
        description={i18n.t(lang, 'feedSyncSub')}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rateProvider" className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'providerSelectLabel')}
            </label>
            <Select
              id="rateProvider"
              value={providerId}
              groups={providerGroups}
              onValueChange={(next) => {
                setRevealKey(false);
                onProviderChange(next);
              }}
              size="sm"
              aria-label={i18n.t(lang, 'providerSelectLabel')}
              className="h-9 w-full justify-between"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'syncFreq')}
            </span>
            <SegmentedControl<string>
              value={String(settings.refreshInterval)}
              size="sm"
              aria-label={i18n.t(lang, 'syncFreq')}
              onValueChange={(next) =>
                onPatch({ refreshInterval: Math.max(5, Number.parseInt(next, 10) || 60) })
              }
              options={[
                { value: '15', label: i18n.t(lang, 'interval15m') },
                { value: '60', label: i18n.t(lang, 'interval1h') },
                { value: '360', label: i18n.t(lang, 'interval6h') },
                { value: '1440', label: i18n.t(lang, 'interval24h') }
              ]}
            />
          </div>
        </div>

        {/* Provider Meta & Test Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/45 px-3 py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge id="providerTierBadge" size="sm" variant={tierBadge.variant}>
              {tierBadge.label}
            </Badge>
            <span className="font-mono text-[11px] text-muted-foreground">
              {i18n.t(lang, 'providerMetaCoverage', {
                n: providerId === 'auto' ? '200+' : providerMeta?.coverage || '—'
              })}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {i18n.t(lang, 'providerMetaCadence', {
                t: providerId === 'auto' ? '24h' : providerMeta?.cadence || '—'
              })}
            </span>
            {docsUrl && (
              <a
                id="providerDocsLink"
                href={docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[11px] text-brand-ink hover:underline"
              >
                {i18n.t(lang, 'providerDocsLink')}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
            {signupUrl && (
              <a
                id="providerSignupLink"
                href={signupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[11px] text-brand-ink hover:underline"
              >
                {i18n.t(lang, 'providerSignupLink')}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <SmoothButton
            id="testProviderBtn"
            type="button"
            variant="outline"
            size="xs"
            disabled={testStatus.state === 'testing'}
            onClick={() => onRunProviderTest(false)}
          >
            {i18n.t(lang, 'testConnectionBtn')}
          </SmoothButton>
        </div>

        {testStatus.state !== 'hidden' && (
          <Alert
            id="providerTestStatus"
            data-state={testStatus.state}
            variant={
              testStatus.state === 'ok'
                ? 'success'
                : testStatus.state === 'error'
                  ? 'destructive'
                  : 'warning'
            }
            className="py-2 font-mono text-[11px]"
          >
            {testStatus.text}
          </Alert>
        )}

        {needsPermission && targetOrigin && (
          <Alert id="providerPermissionNotice" variant="warning" className="py-2 text-[11px]">
            {i18n.t(lang, 'providerPermissionHint', { origin: targetOrigin })}
          </Alert>
        )}

        {/* Contextual Local-Only API Key Input */}
        {requiresKey && (
          <div id="providerKeyGroup" className="flex flex-col gap-1.5">
            <label htmlFor="appId" className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'providerKeyLabel', {
                provider: isCustom
                  ? i18n.t(lang, 'sourceCustom')
                  : providerMeta?.label || providerId
              })}
            </label>
            <InputGroup className="h-9 rounded-lg border border-input bg-background px-1 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
              <Input
                id="appId"
                type={revealKey ? 'text' : 'password'}
                value={secretValue}
                onChange={(e) => onSecretChange(e.target.value)}
                placeholder="API key..."
                autoComplete="off"
                spellCheck={false}
                className="h-8 flex-1 border-0 bg-transparent px-2 font-mono text-xs shadow-none focus-visible:ring-0"
              />
              <InputGroupAddon align="end">
                <SmoothButton
                  id="toggleAppIdBtn"
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-pressed={revealKey}
                  onClick={() => setRevealKey((prev) => !prev)}
                  className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  {revealKey ? (
                    <EyeOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{i18n.t(lang, revealKey ? 'hideAppId' : 'showAppId')}</span>
                </SmoothButton>
              </InputGroupAddon>
            </InputGroup>
            <p className="text-[11px] text-muted-foreground">{i18n.t(lang, 'providerKeyHint')}</p>
          </div>
        )}

        {/* Custom API Builder */}
        <AnimatePresence initial={false}>
          {isCustom && (
            <motion.div
              id="customApiBuilder"
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="overflow-hidden"
            >
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/40 p-4">
                <h4 className="font-semibold text-foreground text-xs">
                  {i18n.t(lang, 'customApiTitle')}
                </h4>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-[11px] text-muted-foreground">
                    {i18n.t(lang, 'customTemplatesLabel')}
                  </span>
                  {providers.CUSTOM_TEMPLATES.map((tpl) => (
                    <SmoothButton
                      key={tpl.id}
                      type="button"
                      variant="outline"
                      size="xs"
                      data-template-id={tpl.id}
                      onClick={() =>
                        patchCustom({ ...providers.DEFAULT_CUSTOM_CONFIG, ...tpl.config })
                      }
                    >
                      {tpl.label}
                    </SmoothButton>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="customApiName" className="font-medium text-xs">
                      {i18n.t(lang, 'customNameLabel')}
                    </label>
                    <Input
                      id="customApiName"
                      value={customCfg.name}
                      placeholder={i18n.t(lang, 'customNamePlaceholder')}
                      onChange={(e) => patchCustom({ name: e.target.value })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="customApiUrl" className="font-medium text-xs">
                      {i18n.t(lang, 'customUrlLabel')}
                    </label>
                    <Input
                      id="customApiUrl"
                      className="font-mono text-xs"
                      value={customCfg.url}
                      placeholder={i18n.t(lang, 'customUrlPlaceholder')}
                      spellCheck={false}
                      onChange={(e) => patchCustom({ url: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-xs">
                      {i18n.t(lang, 'customAuthModeLabel')}
                    </span>
                    <SegmentedControl<AuthMode>
                      value={customCfg.authMode}
                      fullWidth
                      size="sm"
                      aria-label={i18n.t(lang, 'customAuthModeLabel')}
                      onValueChange={(next) => patchCustom({ authMode: next })}
                      options={[
                        { value: 'none', label: i18n.t(lang, 'authNone') },
                        { value: 'query', label: 'Query' },
                        { value: 'header_bearer', label: 'Bearer' },
                        { value: 'header_custom', label: 'Header' }
                      ]}
                    />
                  </div>
                  {(customCfg.authMode === 'query' || customCfg.authMode === 'header_custom') && (
                    <div className="flex flex-col gap-1">
                      <label htmlFor="customAuthParam" className="font-medium text-xs">
                        {i18n.t(lang, 'customAuthParamLabel')}
                      </label>
                      <Input
                        id="customAuthParam"
                        className="font-mono text-xs"
                        value={customCfg.authParamOrHeader}
                        placeholder={i18n.t(lang, 'customAuthParamPlaceholder')}
                        spellCheck={false}
                        onChange={(e) => patchCustom({ authParamOrHeader: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-xs">{i18n.t(lang, 'customFormatLabel')}</span>
                    <SegmentedControl<ResponseFormat>
                      value={customCfg.format}
                      fullWidth
                      size="sm"
                      aria-label={i18n.t(lang, 'customFormatLabel')}
                      onValueChange={(next) => patchCustom({ format: next })}
                      options={[
                        { value: 'map', label: 'Object { map }' },
                        { value: 'array', label: 'Array [ ... ]' }
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="customRatesPath" className="font-medium text-xs">
                      {i18n.t(lang, 'customRatesPathLabel')}
                    </label>
                    <Input
                      id="customRatesPath"
                      className="font-mono text-xs"
                      value={customCfg.ratesPath}
                      placeholder={i18n.t(lang, 'customRatesPathPlaceholder')}
                      spellCheck={false}
                      onChange={(e) => patchCustom({ ratesPath: e.target.value })}
                    />
                  </div>
                </div>

                {customCfg.format === 'map' ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="customValueField" className="font-medium text-xs">
                        {i18n.t(lang, 'customValueFieldLabel')}
                      </label>
                      <Input
                        id="customValueField"
                        className="font-mono text-xs"
                        value={customCfg.valueField}
                        placeholder={i18n.t(lang, 'customValueFieldPlaceholder')}
                        spellCheck={false}
                        onChange={(e) => patchCustom({ valueField: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="customKeyPrefix" className="font-medium text-xs">
                        {i18n.t(lang, 'customKeyPrefixLabel')}
                      </label>
                      <Input
                        id="customKeyPrefix"
                        className="font-mono text-xs"
                        value={customCfg.keyPrefixToStrip}
                        placeholder={i18n.t(lang, 'customKeyPrefixPlaceholder')}
                        spellCheck={false}
                        onChange={(e) => patchCustom({ keyPrefixToStrip: e.target.value })}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="customCodeField" className="font-medium text-xs">
                        {i18n.t(lang, 'customCodeFieldLabel')}
                      </label>
                      <Input
                        id="customCodeField"
                        className="font-mono text-xs"
                        value={customCfg.codeField}
                        spellCheck={false}
                        onChange={(e) => patchCustom({ codeField: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="customArrayRateField" className="font-medium text-xs">
                        {i18n.t(lang, 'customArrayRateFieldLabel')}
                      </label>
                      <Input
                        id="customArrayRateField"
                        className="font-mono text-xs"
                        value={customCfg.arrayRateField}
                        spellCheck={false}
                        onChange={(e) => patchCustom({ arrayRateField: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="customScaleField" className="font-medium text-xs">
                      {i18n.t(lang, 'customScaleFieldLabel')}
                    </label>
                    <Input
                      id="customScaleField"
                      className="font-mono text-xs"
                      value={customCfg.scaleField}
                      placeholder={i18n.t(lang, 'customScaleFieldPlaceholder')}
                      spellCheck={false}
                      onChange={(e) => patchCustom({ scaleField: e.target.value })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="customBaseCurrency" className="font-medium text-xs">
                      {i18n.t(lang, 'customBaseCurrencyLabel')}
                    </label>
                    <Input
                      id="customBaseCurrency"
                      className="font-mono text-xs uppercase"
                      maxLength={5}
                      value={customCfg.baseCurrency}
                      spellCheck={false}
                      onChange={(e) => patchCustom({ baseCurrency: e.target.value.toUpperCase() })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="customBasePath" className="font-medium text-xs">
                      {i18n.t(lang, 'customBasePathLabel')}
                    </label>
                    <Input
                      id="customBasePath"
                      className="font-mono text-xs"
                      value={customCfg.basePath}
                      placeholder={i18n.t(lang, 'customBasePathPlaceholder')}
                      spellCheck={false}
                      onChange={(e) => patchCustom({ basePath: e.target.value })}
                    />
                  </div>
                </div>

                <label
                  htmlFor="customInvertedRates"
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-xs"
                >
                  <span>{i18n.t(lang, 'customInvertedLabel')}</span>
                  <Switch
                    id="customInvertedRates"
                    checked={customCfg.invertedRates}
                    onCheckedChange={(checked) => patchCustom({ invertedRates: checked })}
                  />
                </label>

                <div className="pt-1">
                  <SmoothButton
                    id="customTestSaveBtn"
                    type="button"
                    variant="candy"
                    color="accent"
                    size="sm"
                    onClick={() => onRunProviderTest(true)}
                  >
                    {i18n.t(lang, 'customTestAndSaveBtn')}
                  </SmoothButton>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {(providerId === 'auto' || providerId === 'open_er_api') && (
          <p className="text-[11px] text-muted-foreground">
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-brand-ink hover:underline"
            >
              {i18n.t(lang, 'rateAttribution')}
            </a>
          </p>
        )}
      </SettingsCard>

      {/* Scanner Performance */}
      <SettingsCard
        icon={<Gauge className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'performanceCardTitle')}
        description={i18n.t(lang, 'scannerCardSub')}
      >
        <div className="flex flex-col gap-1.5">
          <span className="font-semibold text-foreground text-xs">
            {i18n.t(lang, 'throttleMsLabel')}
          </span>
          <SegmentedControl<string>
            value={String(settings.throttleMs)}
            fullWidth
            size="sm"
            aria-label={i18n.t(lang, 'throttleMsLabel')}
            onValueChange={(next) => onPatch({ throttleMs: Number.parseInt(next, 10) || 150 })}
            options={[
              { value: '50', label: i18n.t(lang, 'throttleShort50') },
              { value: '150', label: i18n.t(lang, 'throttleShort150') },
              { value: '300', label: i18n.t(lang, 'throttleShort300') },
              { value: '500', label: i18n.t(lang, 'throttleShort500') },
              { value: '1000', label: i18n.t(lang, 'throttleShort1000') }
            ]}
          />
        </div>
      </SettingsCard>

      {/* Backup & Reset */}
      <SettingsCard
        id="backupCard"
        icon={<Download className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'backupTitle')}
        description={i18n.t(lang, 'backupSub')}
      >
        <div className="flex flex-wrap items-center gap-2">
          <SmoothButton
            id="exportSettingsBtn"
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportSettings}
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>{i18n.t(lang, 'exportSettingsBtn')}</span>
          </SmoothButton>

          <SmoothButton
            id="importSettingsBtn"
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" aria-hidden="true" />
            <span>{i18n.t(lang, 'importSettingsBtn')}</span>
          </SmoothButton>
          <input
            ref={fileInputRef}
            id="importSettingsFile"
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
          />

          <AlertDialog
            open={resetDialogOpen}
            onOpenChange={setResetDialogOpen}
            title={i18n.t(lang, 'resetDialogTitle')}
            description={i18n.t(lang, 'resetDialogDesc')}
            trigger={
              <SmoothButton
                id="resetSettingsBtn"
                type="button"
                variant="soft"
                color="destructive"
                size="sm"
                className="ml-auto"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{i18n.t(lang, 'resetSettingsBtn')}</span>
              </SmoothButton>
            }
            footer={
              <>
                <AlertDialogCancel id="cancelResetBtn" onClick={() => setResetDialogOpen(false)}>
                  {i18n.t(lang, 'cancelBtn')}
                </AlertDialogCancel>
                <AlertDialogAction
                  id="confirmResetBtn"
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => {
                    setResetDialogOpen(false);
                    onResetSettings();
                  }}
                >
                  {i18n.t(lang, 'confirmResetBtn')}
                </AlertDialogAction>
              </>
            }
          />
        </div>

        {backupStatus.state !== 'hidden' && (
          <Alert
            id="backupStatusText"
            variant={backupStatus.state === 'error' ? 'destructive' : 'success'}
            className="py-2 text-xs"
          >
            {backupStatus.text}
          </Alert>
        )}
      </SettingsCard>
    </div>
  );
}
