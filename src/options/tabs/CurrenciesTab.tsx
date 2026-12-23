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
import Select from '@/components/smoothui/select';
import SmoothButton from '@/components/smoothui/smooth-button';
import { CurrencyCombobox, type CurrencyComboboxOption } from '@/ui/components/CurrencyCombobox';
import { RemovableTagList } from '@/ui/components/RemovableTagList';
import { SettingsCard } from '@/ui/components/SettingsCard';
import type { CurrenciesApi, DollarCurrency, ExtensionSettings, I18nApi } from '@/ui/lib/ext';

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
  const [draftCode, setDraftCode] = useState('');
  const [draftSymbol, setDraftSymbol] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const visibleEnabled = useMemo(
    () => settings.enabledCurrencies.filter((code) => code !== settings.targetCurrency),
    [settings.enabledCurrencies, settings.targetCurrency]
  );

  const availableSourceOptions = useMemo<CurrencyComboboxOption[]>(() => {
    const enabledSet = new Set(visibleEnabled);
    return currencies
      .listSelectableCurrencies(lang)
      .filter((item) => !enabledSet.has(item.code) && item.code !== settings.targetCurrency)
      .map((item) => ({
        code: item.code,
        symbol: item.symbol,
        name: item.name
      }));
  }, [currencies, lang, settings.targetCurrency, visibleEnabled]);

  const chipItems = useMemo(
    () =>
      visibleEnabled.map((code) => ({
        id: code,
        label: code,
        prefix: currencies.getSymbol(code) !== code ? currencies.getSymbol(code) : undefined
      })),
    [currencies, visibleEnabled]
  );

  const handleAddSource = (rawCode: string) => {
    const code = currencies.normalizeCurrencyCode(rawCode);
    if (!code || code === settings.targetCurrency || settings.enabledCurrencies.includes(code)) {
      return;
    }
    onPatch({ enabledCurrencies: [...settings.enabledCurrencies, code] });
  };

  const handleRemoveSource = (code: string) => {
    const nextEnabled = settings.enabledCurrencies.filter((c) => c !== code);
    const patch: Partial<ExtensionSettings> = { enabledCurrencies: nextEnabled };
    if (settings.dollarCurrency === code) {
      patch.dollarCurrency = 'none';
      patch.assumeDollarIsUSD = false;
    }
    onPatch(patch);
  };

  const handleDollarChange = (next: DollarCurrency) => {
    const patch: Partial<ExtensionSettings> = {
      dollarCurrency: next,
      assumeDollarIsUSD: next !== 'none'
    };
    if (
      next !== 'none' &&
      next !== settings.targetCurrency &&
      !settings.enabledCurrencies.includes(next)
    ) {
      patch.enabledCurrencies = [...settings.enabledCurrencies, next];
    }
    onPatch(patch);
  };

  const handleAddCustom = () => {
    const code = currencies.normalizeCurrencyCode(draftCode);
    const symbol = draftSymbol.trim();
    if (!code || !symbol) {
      setCustomError(i18n.t(lang, 'customSymbolInvalidError'));
      return;
    }
    if (settings.customCurrencies.some((item) => item.code === code)) {
      setCustomError(i18n.t(lang, 'customSymbolDuplicateError', { code }));
      return;
    }

    setCustomError(null);
    const nextCustom = [...settings.customCurrencies, { code, symbol }];
    const patch: Partial<ExtensionSettings> = { customCurrencies: nextCustom };
    if (code !== settings.targetCurrency && !settings.enabledCurrencies.includes(code)) {
      patch.enabledCurrencies = [...settings.enabledCurrencies, code];
    }
    onPatch(patch);
    setDraftCode('');
    setDraftSymbol('');
  };

  const handleRemoveCustomRow = (code: string) => {
    onPatch({ customCurrencies: settings.customCurrencies.filter((item) => item.code !== code) });
  };

  const effectiveDollarValue: DollarCurrency =
    settings.dollarCurrency === settings.targetCurrency ? 'none' : settings.dollarCurrency;

  const dollarOptions = useMemo(
    () => [
      { value: 'USD', label: 'USD ($)', disabled: settings.targetCurrency === 'USD' },
      { value: 'CAD', label: 'CAD (C$)', disabled: settings.targetCurrency === 'CAD' },
      { value: 'AUD', label: 'AUD (A$)', disabled: settings.targetCurrency === 'AUD' },
      { value: 'NZD', label: 'NZD (NZ$)', disabled: settings.targetCurrency === 'NZD' },
      { value: 'SGD', label: 'SGD (S$)', disabled: settings.targetCurrency === 'SGD' },
      { value: 'HKD', label: 'HKD (HK$)', disabled: settings.targetCurrency === 'HKD' },
      { value: 'none', label: i18n.t(lang, 'bareDollarOff') }
    ],
    [i18n, lang, settings.targetCurrency]
  );

  const targetSymbol = currencies.getSymbol(settings.targetCurrency);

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
            {i18n.t(lang, 'currencyPresetsLabel')}
          </span>
          <SmoothButton
            id="presetPopularBtn"
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              onPatch({
                enabledCurrencies: POPULAR_CODES.filter((c) => c !== settings.targetCurrency)
              })
            }
          >
            {i18n.t(lang, 'presetPopular')}
          </SmoothButton>
          <SmoothButton
            id="presetResetBtn"
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              onPatch({
                enabledCurrencies: currencies.DEFAULT_ENABLED_CURRENCIES.filter(
                  (c) => c !== settings.targetCurrency
                ),
                ...(settings.dollarCurrency === 'none' && settings.targetCurrency !== 'USD'
                  ? { dollarCurrency: 'USD' as const, assumeDollarIsUSD: true }
                  : {})
              })
            }
          >
            {i18n.t(lang, 'presetReset')}
          </SmoothButton>
          <SmoothButton
            id="presetAllBtn"
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              onPatch({
                enabledCurrencies: currencies
                  .listAllCatalogCodes()
                  .filter((c) => c !== settings.targetCurrency)
              })
            }
          >
            {i18n.t(lang, 'presetAll')}
          </SmoothButton>
          <SmoothButton
            id="presetClearBtn"
            type="button"
            variant="soft"
            color="destructive"
            size="xs"
            onClick={() =>
              onPatch({
                enabledCurrencies: [],
                dollarCurrency: 'none',
                assumeDollarIsUSD: false
              })
            }
          >
            {i18n.t(lang, 'presetClear')}
          </SmoothButton>
        </div>
      </SettingsCard>

      <SettingsCard
        icon={<SlidersHorizontal className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'detectionRulesTitle')}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <label htmlFor="dollarCurrencySelect" className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'bareDollarLabel')}
            </label>
            <p className="text-[11px] text-muted-foreground">{i18n.t(lang, 'bareDollarHint')}</p>
          </div>
          <div className="w-[168px] shrink-0">
            <Select
              id="dollarCurrencySelect"
              value={effectiveDollarValue}
              options={dollarOptions}
              onValueChange={(next) => handleDollarChange(next as DollarCurrency)}
              size="sm"
              aria-label={i18n.t(lang, 'bareDollarLabel')}
              className="h-9 w-full justify-between"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-border border-t pt-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <label htmlFor="minimumAmount" className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'minimumAmountLabel')}
            </label>
            <p className="text-[11px] text-muted-foreground">
              {i18n.t(lang, 'minimumAmountHint', { code: settings.targetCurrency })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <NumberFieldRoot
              value={settings.minimumAmount}
              min={0}
              step={1}
              onValueChange={(val) =>
                onPatch({ minimumAmount: val !== null && val >= 0 ? val : 0 })
              }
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
            <span
              id="minimumAmountUnit"
              className="rounded-md bg-muted px-2 py-1 font-mono font-semibold text-foreground text-xs"
            >
              {targetSymbol}
            </span>
          </div>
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
              {/* Dedicated inline add row with validation */}
              <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                <Input
                  id="customCodeInput"
                  type="text"
                  className="font-mono uppercase"
                  maxLength={5}
                  value={draftCode}
                  placeholder={i18n.t(lang, 'codePlaceholder')}
                  aria-label={i18n.t(lang, 'codePlaceholder')}
                  onChange={(e) => {
                    setDraftCode(e.target.value.toUpperCase());
                    if (customError) setCustomError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustom();
                    }
                  }}
                />
                <Input
                  id="customSymbolInput"
                  type="text"
                  className="font-mono"
                  value={draftSymbol}
                  placeholder={i18n.t(lang, 'symPlaceholder')}
                  aria-label={i18n.t(lang, 'symPlaceholder')}
                  onChange={(e) => {
                    setDraftSymbol(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustom();
                    }
                  }}
                />
                <SmoothButton
                  id="addCurrencyBtn"
                  type="button"
                  variant="candy"
                  color="accent"
                  size="sm"
                  onClick={handleAddCustom}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>{i18n.t(lang, 'addCurr')}</span>
                </SmoothButton>
              </div>

              {customError && (
                <p
                  id="customSymbolError"
                  role="alert"
                  className="font-medium text-foreground text-xs"
                >
                  {customError}
                </p>
              )}

              {settings.customCurrencies.length > 0 && (
                <div id="customCurrenciesList" className="flex flex-col gap-1.5">
                  {settings.customCurrencies.map((item) => (
                    <div
                      key={item.code}
                      className="currency-row flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span className="rounded bg-background px-1.5 py-0.5 font-semibold text-foreground">
                          {item.symbol}
                        </span>
                        <span className="font-semibold text-foreground">{item.code}</span>
                      </div>
                      <SmoothButton
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={i18n.t(lang, 'removeItemAria', { item: item.code })}
                        onClick={() => handleRemoveCustomRow(item.code)}
                        className="size-7 text-muted-foreground hover:text-foreground"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </SmoothButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CollapsiblePanel>
        </CollapsibleRoot>
      </SettingsCard>
    </div>
  );
}
