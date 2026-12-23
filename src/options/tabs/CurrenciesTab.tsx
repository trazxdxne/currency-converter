import { Coins, Plus, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CollapsiblePanel,
  CollapsibleRoot,
  CollapsibleTrigger
} from '@/components/smoothui/collapsible';
import Input from '@/components/smoothui/input';
import {
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldRoot
} from '@/components/smoothui/number-field';
import SmoothButton from '@/components/smoothui/smooth-button';
import { CurrencyCombobox, type CurrencyComboboxOption } from '@/ui/components/CurrencyCombobox';
import { RemovableTagList } from '@/ui/components/RemovableTagList';
import { SegmentedControl } from '@/ui/components/SegmentedControl';
import { SettingsCard } from '@/ui/components/SettingsCard';
import type {
  CurrenciesApi,
  CustomCurrency,
  DollarCurrency,
  ExtensionSettings,
  I18nApi
} from '@/ui/lib/ext';

const POPULAR_CODES = ['USD', 'EUR', 'GBP', 'CNY'] as const;

export interface CurrenciesTabProps {
  settings: ExtensionSettings;
  currencies: CurrenciesApi;
  i18n: I18nApi;
  onPatch: (patch: Partial<ExtensionSettings>) => void;
}

export function CurrenciesTab({ settings, currencies, i18n, onPatch }: CurrenciesTabProps) {
  const lang = settings.language || 'ru';
  const [customOpen, setCustomOpen] = useState(settings.customCurrencies.length > 0);

  const availableSourceOptions = useMemo<CurrencyComboboxOption[]>(() => {
    const enabledSet = new Set(settings.enabledCurrencies);
    return currencies
      .listSelectableCurrencies(lang)
      .filter((item) => !enabledSet.has(item.code))
      .map((item) => ({
        code: item.code,
        symbol: item.symbol,
        name: item.name
      }));
  }, [currencies, lang, settings.enabledCurrencies]);

  const chipItems = useMemo(
    () =>
      settings.enabledCurrencies.map((code) => ({
        id: code,
        label: code,
        prefix: currencies.getSymbol(code) !== code ? currencies.getSymbol(code) : undefined
      })),
    [currencies, settings.enabledCurrencies]
  );

  const handleAddSource = (rawCode: string) => {
    const code = currencies.normalizeCurrencyCode(rawCode);
    if (!code || settings.enabledCurrencies.includes(code)) return;
    onPatch({ enabledCurrencies: [...settings.enabledCurrencies, code] });
  };

  const handleRemoveSource = (code: string) => {
    onPatch({ enabledCurrencies: settings.enabledCurrencies.filter((c) => c !== code) });
  };

  const handleUpdateCustomRow = (idx: number, patch: Partial<CustomCurrency>) => {
    const next = settings.customCurrencies.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onPatch({ customCurrencies: next });
  };

  const handleAddCustomRow = () => {
    setCustomOpen(true);
    onPatch({ customCurrencies: [...settings.customCurrencies, { code: '', symbol: '' }] });
  };

  const handleRemoveCustomRow = (idx: number) => {
    onPatch({ customCurrencies: settings.customCurrencies.filter((_, i) => i !== idx) });
  };

  const dollarExample =
    settings.dollarCurrency === 'none'
      ? i18n.t(lang, 'bareDollarExampleOff')
      : i18n.t(lang, 'bareDollarExampleMapped', { code: settings.dollarCurrency });

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard
        icon={<Coins className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'sourceCurrenciesTitle')}
        description={i18n.t(lang, 'sourceCurrenciesSub')}
      >
        <RemovableTagList
          id="sourceCurrenciesChipsContainer"
          items={chipItems}
          emptyText={i18n.t(lang, 'noCurrenciesSelected')}
          removeLabel={(label) => i18n.t(lang, 'removeItemAria', { item: label })}
          onRemove={handleRemoveSource}
          tagAttrName="data-currency-code"
        />

        <CurrencyCombobox
          id="sourceCurrenciesSelect"
          options={availableSourceOptions}
          placeholder={i18n.t(lang, 'addCurrencyPlaceholder')}
          searchPlaceholder={i18n.t(lang, 'searchCurrencyPlaceholder')}
          emptyText={i18n.t(lang, 'noCurrencyMatches')}
          addCustomLabel={(code) => i18n.t(lang, 'addCustomIsoCode', { code })}
          allowCustomCode
          onSelect={handleAddSource}
          aria-label={i18n.t(lang, 'addCurrencyPlaceholder')}
        />

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="font-semibold text-muted-foreground text-xs">
            {i18n.t(lang, 'presets')}
          </span>
          <SmoothButton
            id="presetPopularBtn"
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onPatch({ enabledCurrencies: [...POPULAR_CODES] })}
          >
            {i18n.t(lang, 'presetPopular')}
          </SmoothButton>
          <SmoothButton
            id="presetResetBtn"
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              onPatch({ enabledCurrencies: [...currencies.DEFAULT_ENABLED_CURRENCIES] })
            }
          >
            {i18n.t(lang, 'presetReset')}
          </SmoothButton>
          <SmoothButton
            id="presetAllBtn"
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onPatch({ enabledCurrencies: currencies.listAllCatalogCodes() })}
          >
            {i18n.t(lang, 'presetAll')}
          </SmoothButton>
          <SmoothButton
            id="presetClearBtn"
            type="button"
            variant="soft"
            color="destructive"
            size="xs"
            onClick={() => onPatch({ enabledCurrencies: [] })}
          >
            {i18n.t(lang, 'presetClear')}
          </SmoothButton>
        </div>
      </SettingsCard>

      <SettingsCard
        icon={<SlidersHorizontal className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'detectionRulesTitle')}
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-foreground text-xs">
                {i18n.t(lang, 'bareDollarLabel')}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {i18n.t(lang, 'bareDollarHint')}
              </span>
            </div>
            <span
              id="dollarMappingExample"
              className="rounded-md bg-muted px-2 py-0.5 font-mono font-medium text-[11px] text-brand-ink"
            >
              {dollarExample}
            </span>
          </div>
          <SegmentedControl<DollarCurrency>
            value={settings.dollarCurrency}
            fullWidth
            aria-label={i18n.t(lang, 'bareDollarLabel')}
            onValueChange={(next) =>
              onPatch({ dollarCurrency: next, assumeDollarIsUSD: next !== 'none' })
            }
            options={[
              { value: 'USD', label: 'USD' },
              { value: 'CAD', label: 'CAD' },
              { value: 'AUD', label: 'AUD' },
              { value: 'none', label: i18n.t(lang, 'bareDollarOff') }
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-border border-t pt-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <label htmlFor="minimumAmount" className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'minimumAmountLabel')}
            </label>
            <p className="text-[11px] text-muted-foreground">{i18n.t(lang, 'minimumAmountHint')}</p>
          </div>
          <NumberFieldRoot
            value={settings.minimumAmount}
            min={0}
            step={1}
            onValueChange={(val) => onPatch({ minimumAmount: val !== null && val >= 0 ? val : 0 })}
          >
            <NumberFieldGroup>
              <NumberFieldDecrement />
              <NumberFieldInput
                id="minimumAmount"
                aria-label={i18n.t(lang, 'minimumAmountLabel')}
              />
              <NumberFieldIncrement />
            </NumberFieldGroup>
          </NumberFieldRoot>
        </div>
      </SettingsCard>

      <SettingsCard className="p-0">
        <CollapsibleRoot open={customOpen} onOpenChange={setCustomOpen}>
          <CollapsibleTrigger className="flex w-full items-center justify-between px-5 py-4 text-left">
            <span className="flex items-center gap-2 font-semibold text-foreground text-sm">
              <Sparkles className="size-4 text-brand-ink" aria-hidden="true" />
              <span>{i18n.t(lang, 'customSymbolsToggle')}</span>
              {settings.customCurrencies.length > 0 && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {settings.customCurrencies.length}
                </span>
              )}
            </span>
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="flex flex-col gap-3 border-border border-t px-5 py-4">
              {settings.customCurrencies.length > 0 && (
                <div id="customCurrenciesList" className="flex flex-col gap-2">
                  {settings.customCurrencies.map((item, idx) => (
                    <div
                      // biome-ignore lint/suspicious/noArrayIndexKey: editable rows without persistent IDs
                      key={idx}
                      className="currency-row grid grid-cols-[1fr_1fr_36px] items-center gap-2"
                    >
                      <Input
                        type="text"
                        className="curr-code font-mono uppercase"
                        maxLength={5}
                        value={item.code}
                        placeholder={i18n.t(lang, 'codePlaceholder')}
                        aria-label={i18n.t(lang, 'codePlaceholder')}
                        onChange={(e) =>
                          handleUpdateCustomRow(idx, {
                            code: e.target.value.toUpperCase()
                          })
                        }
                      />
                      <Input
                        type="text"
                        className="curr-sym font-mono"
                        value={item.symbol}
                        placeholder={i18n.t(lang, 'symPlaceholder')}
                        aria-label={i18n.t(lang, 'symPlaceholder')}
                        onChange={(e) => handleUpdateCustomRow(idx, { symbol: e.target.value })}
                      />
                      <SmoothButton
                        type="button"
                        variant="soft"
                        color="destructive"
                        size="icon-sm"
                        aria-label={i18n.t(lang, 'removeItemAria', {
                          item: item.code || 'currency'
                        })}
                        onClick={() => handleRemoveCustomRow(idx)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </SmoothButton>
                    </div>
                  ))}
                </div>
              )}
              <div>
                <SmoothButton
                  id="addCurrencyBtn"
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCustomRow}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>{i18n.t(lang, 'addCurr').replace(/^\+\s*/, '')}</span>
                </SmoothButton>
              </div>
            </div>
          </CollapsiblePanel>
        </CollapsibleRoot>
      </SettingsCard>
    </div>
  );
}
