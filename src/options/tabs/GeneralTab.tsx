import {
  Download,
  ExternalLink,
  Eye,
  Gauge,
  Keyboard,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
  Upload
} from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import Alert from '@/components/smoothui/alert';
import {
  CollapsiblePanel,
  CollapsibleRoot,
  CollapsibleTrigger
} from '@/components/smoothui/collapsible';
import { AlertDialog, AlertDialogAction, AlertDialogCancel } from '@/components/smoothui/dialog';
import NotchedOption from '@/components/smoothui/notched-option';
import SmoothButton from '@/components/smoothui/smooth-button';
import Switch from '@/components/smoothui/switch';
import { CurrencyCombobox, type CurrencyComboboxOption } from '@/ui/components/CurrencyCombobox';
import { SegmentedControl } from '@/ui/components/SegmentedControl';
import { SettingsCard } from '@/ui/components/SettingsCard';
import type {
  CompiledEngine,
  DisplayMode,
  ExtensionSettings,
  I18nApi,
  LanguageCode,
  ThemeMode
} from '@/ui/lib/ext';

export interface GeneralTabProps {
  settings: ExtensionSettings;
  engine: CompiledEngine;
  targetOptions: CurrencyComboboxOption[];
  i18n: I18nApi;
  backupStatus: { state: 'hidden' | 'ok' | 'error'; text: string };
  shortcuts?: Record<string, string>;
  onOpenShortcuts?: () => void;
  onPatch: (patch: Partial<ExtensionSettings>, options?: { immediateTheme?: boolean }) => void;
  onExportSettings: () => void;
  onImportSettings: (file: File) => void;
  onResetSettings: () => void;
}

const SHORTCUT_ITEMS = [
  { name: 'toggle-site', labelKey: 'shortcutToggleSite' },
  { name: 'toggle-display-mode', labelKey: 'shortcutToggleDisplay' }
] as const;

export function GeneralTab({
  settings,
  engine,
  targetOptions,
  i18n,
  backupStatus,
  shortcuts,
  onOpenShortcuts,
  onPatch,
  onExportSettings,
  onImportSettings,
  onResetSettings
}: GeneralTabProps) {
  const lang = settings.language || 'ru';
  const [speedOpen, setSpeedOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sampleSource = settings.targetCurrency === 'USD' ? '€99.99' : '$99.99';
  const sampleEval = engine.evaluate(sampleSource, { ignoreEnabledFilter: true });
  const sampleConverted = engine.formatAmount(sampleEval.ok ? sampleEval.converted : 8999);
  const appendExample = `${sampleSource} (${sampleConverted})`;
  const replaceExample = sampleConverted;
  const throttleShortKey = `throttleShort${settings.throttleMs}`;
  const throttleBadgeText = [50, 150, 300, 500, 1000].includes(settings.throttleMs)
    ? i18n.t(lang, throttleShortKey)
    : lang === 'ru'
      ? `${settings.throttleMs} мс`
      : `${settings.throttleMs} ms`;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImportSettings(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard
        icon={<Sun className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'appearance')}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'themeLabel')}
            </span>
            <SegmentedControl<ThemeMode>
              value={settings.theme}
              fullWidth
              aria-label={i18n.t(lang, 'themeLabel')}
              onValueChange={(next) => onPatch({ theme: next }, { immediateTheme: true })}
              options={[
                {
                  value: 'system',
                  label: (
                    <>
                      <Monitor className="size-3.5" aria-hidden="true" />
                      <span>{i18n.t(lang, 'themeSystem')}</span>
                    </>
                  )
                },
                {
                  value: 'light',
                  label: (
                    <>
                      <Sun className="size-3.5" aria-hidden="true" />
                      <span>{i18n.t(lang, 'themeLight')}</span>
                    </>
                  )
                },
                {
                  value: 'dark',
                  label: (
                    <>
                      <Moon className="size-3.5" aria-hidden="true" />
                      <span>{i18n.t(lang, 'themeDark')}</span>
                    </>
                  )
                }
              ]}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'langLabel')}
            </span>
            <SegmentedControl<LanguageCode>
              value={settings.language}
              fullWidth
              aria-label={i18n.t(lang, 'langLabel')}
              onValueChange={(next) => onPatch({ language: next })}
              options={[
                { value: 'ru', label: 'Русский' },
                { value: 'en', label: 'English' }
              ]}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="targetCurrency" className="font-semibold text-foreground text-xs">
            {i18n.t(lang, 'targetCurrencyLabel')}
          </label>
          <CurrencyCombobox
            id="targetCurrency"
            value={settings.targetCurrency}
            options={targetOptions}
            searchPlaceholder={i18n.t(lang, 'searchCurrencyPlaceholder')}
            emptyText={i18n.t(lang, 'noCurrencyMatches')}
            onSelect={(next) => onPatch({ targetCurrency: next })}
            aria-label={i18n.t(lang, 'targetCurrencyLabel')}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        icon={<Eye className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'displayStyle')}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NotchedOption
            id="modeAppend"
            name="displayMode"
            value="append"
            checked={settings.displayMode === 'append'}
            onChange={() => onPatch({ displayMode: 'append' as DisplayMode })}
            label={i18n.t(lang, 'appendBeside')}
            description={i18n.t(lang, 'appendDesc')}
            price={appendExample}
          />
          <NotchedOption
            id="modeReplace"
            name="displayMode"
            value="replace"
            checked={settings.displayMode === 'replace'}
            onChange={() => onPatch({ displayMode: 'replace' as DisplayMode })}
            label={i18n.t(lang, 'replaceOriginal')}
            description={i18n.t(lang, 'replaceDesc')}
            price={replaceExample}
          />
        </div>

        <label
          htmlFor="selectionChipSwitch"
          className="mt-1 flex cursor-pointer items-center justify-between gap-3 border-border border-t pt-3"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'selectionChipLabel')}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {i18n.t(lang, 'selectionChipDesc')}
            </span>
          </span>
          <Switch
            id="selectionChipSwitch"
            checked={settings.selectionChip}
            onCheckedChange={(checked) => onPatch({ selectionChip: checked })}
          />
        </label>
      </SettingsCard>

      {/* Collapsible Scanner Speed */}
      <SettingsCard className="p-0">
        <CollapsibleRoot open={speedOpen} onOpenChange={setSpeedOpen}>
          <CollapsibleTrigger className="flex w-full items-center justify-between px-5 py-4 text-left">
            <span className="flex items-center gap-2 font-semibold text-foreground text-sm">
              <Gauge className="size-4 text-brand-ink" aria-hidden="true" />
              <span>{i18n.t(lang, 'performanceCardTitle')}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {throttleBadgeText}
              </span>
            </span>
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="flex flex-col gap-3 border-border border-t px-5 py-4">
              <p className="text-muted-foreground text-xs">{i18n.t(lang, 'scannerCardSub')}</p>
              <div className="flex flex-col gap-1.5">
                <span className="font-semibold text-foreground text-xs">
                  {i18n.t(lang, 'throttleMsLabel')}
                </span>
                <SegmentedControl<string>
                  value={String(settings.throttleMs)}
                  fullWidth
                  size="sm"
                  aria-label={i18n.t(lang, 'throttleMsLabel')}
                  onValueChange={(next) =>
                    onPatch({ throttleMs: Number.parseInt(next, 10) || 150 })
                  }
                  options={[
                    { value: '50', label: i18n.t(lang, 'throttleShort50') },
                    { value: '150', label: i18n.t(lang, 'throttleShort150') },
                    { value: '300', label: i18n.t(lang, 'throttleShort300') },
                    { value: '500', label: i18n.t(lang, 'throttleShort500') },
                    { value: '1000', label: i18n.t(lang, 'throttleShort1000') }
                  ]}
                />
              </div>
            </div>
          </CollapsiblePanel>
        </CollapsibleRoot>
      </SettingsCard>

      {/* Keyboard Shortcuts */}
      <SettingsCard
        id="shortcutsCard"
        icon={<Keyboard className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'shortcutsTitle')}
        description={i18n.t(lang, 'shortcutsSub')}
      >
        <div className="flex flex-col gap-2 text-xs">
          {SHORTCUT_ITEMS.map((cmd) => {
            const binding = shortcuts?.[cmd.name]?.trim() || '';
            return (
              <div
                key={cmd.name}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/35 px-3 py-2"
              >
                <span className="text-foreground">{i18n.t(lang, cmd.labelKey)}</span>
                {binding ? (
                  <kbd
                    data-shortcut-command={cmd.name}
                    className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-foreground"
                  >
                    {binding}
                  </kbd>
                ) : (
                  <span
                    data-shortcut-command={cmd.name}
                    data-shortcut-unset="true"
                    className="rounded-md border border-border border-dashed bg-background/60 px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {i18n.t(lang, 'shortcutNotSet')}
                  </span>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-muted-foreground">
              {i18n.t(lang, 'shortcutsCustomizeHint')}
            </p>
            {onOpenShortcuts && (
              <SmoothButton
                id="openShortcutsBtn"
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenShortcuts}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                <span>{i18n.t(lang, 'shortcutsOpenBtn')}</span>
              </SmoothButton>
            )}
          </div>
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
