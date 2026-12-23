import NotchedOption from '@/components/smoothui/notched-option';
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
import { Eye, Monitor, Moon, Sun } from 'lucide-react';

export interface GeneralTabProps {
  settings: ExtensionSettings;
  engine: CompiledEngine;
  targetOptions: CurrencyComboboxOption[];
  i18n: I18nApi;
  onPatch: (patch: Partial<ExtensionSettings>, options?: { immediateTheme?: boolean }) => void;
}

export function GeneralTab({ settings, engine, targetOptions, i18n, onPatch }: GeneralTabProps) {
  const lang = settings.language || 'ru';
  const sampleConverted = engine.formatAmount(
    engine.evaluate('$99.99', { ignoreEnabledFilter: true }).ok
      ? (engine.evaluate('$99.99', { ignoreEnabledFilter: true }) as { converted: number })
          .converted
      : 8999
  );
  const appendExample = `$99.99 (${sampleConverted})`;
  const replaceExample = sampleConverted;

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
      </SettingsCard>
    </div>
  );
}
