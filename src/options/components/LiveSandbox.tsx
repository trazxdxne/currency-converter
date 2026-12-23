import { StatusDot } from '@/components/smoothui/badge';
import Input from '@/components/smoothui/input';
import MotionSwitch from '@/components/smoothui/motion-switch';
import { cn } from '@/lib/utils';
import type { CompiledEngine, ExtensionSettings, I18nApi } from '@/ui/lib/ext';

export interface LiveSandboxProps {
  value: string;
  onChange: (next: string) => void;
  engine: CompiledEngine;
  settings: ExtensionSettings;
  i18n: I18nApi;
}

export function LiveSandbox({ value, onChange, engine, settings, i18n }: LiveSandboxProps) {
  const lang = settings.language || 'ru';
  const rawText = value.trim();
  const result = rawText ? engine.evaluate(rawText, { ignoreEnabledFilter: false }) : null;

  const sampleInputs =
    settings.targetCurrency === 'USD'
      ? (['€149.99', '£85', '€1.5k'] as const)
      : settings.targetCurrency === 'EUR'
        ? (['$149.99', '£85', '$1.5k'] as const)
        : (['$149.99', '€85', '$1.5k'] as const);

  const previewText = (() => {
    if (!rawText || !result) return '—';
    return result.ok ? result.preview : rawText;
  })();

  const isMutedPreview = Boolean(!result?.ok || (result.ok && result.filteredByMinimum));

  const srcText = (() => {
    if (!rawText || !result) return '—';
    if (result.ok) return `${result.amount} ${result.from}`;
    if (result.reason === 'same_currency') {
      return i18n.t(lang, 'sandboxSameCurrency', { code: result.from ?? settings.targetCurrency });
    }
    if (result.reason === 'disabled_currency') {
      return i18n.t(lang, 'sandboxDisabledCurrency', { code: result.from ?? '' });
    }
    if (result.reason === 'no_currency') {
      return i18n.t(lang, 'sandboxNoCurrency');
    }
    return i18n.t(lang, 'sandboxInvalidInput');
  })();

  const targetText = (() => {
    if (!rawText || !result?.ok) return '—';
    if (result.filteredByMinimum) {
      return i18n.t(lang, 'sandboxBelowMinimum', { min: settings.minimumAmount });
    }
    return result.formatted;
  })();

  const unitRateHint = (() => {
    if (!result?.ok) return '';
    const fromRate = engine.rates[result.from];
    const toRate = engine.rates[result.to];
    if (!(fromRate > 0 && toRate > 0)) return '';
    const fee = result.from !== result.to ? settings.conversionFeePercent : 0;
    const unitRate = (toRate / fromRate) * (fee > 0 ? 1 + fee / 100 : 1);
    const feeSuffix = fee > 0 ? ` · +${fee}%` : '';
    return `1 ${result.from} = ${unitRate >= 1 ? unitRate.toFixed(2) : unitRate.toFixed(4)} ${result.to}${feeSuffix}`;
  })();

  return (
    <aside className="lg:sticky lg:top-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between gap-2 border-border border-b pb-3">
          <div className="flex items-center gap-2">
            <StatusDot size="sm" status="online" pulse />
            <h3 className="font-semibold text-foreground text-sm">{i18n.t(lang, 'liveSandbox')}</h3>
          </div>
          {unitRateHint && (
            <span
              id="sandboxUnitRate"
              className="truncate rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums"
            >
              {unitRateHint}
            </span>
          )}
        </div>

        <p className="text-muted-foreground text-xs leading-relaxed">
          {i18n.t(lang, 'liveSandboxDesc')}
        </p>

        <div className="flex flex-col gap-2">
          <label htmlFor="liveTestInput" className="font-semibold text-muted-foreground text-xs">
            {i18n.t(lang, 'testInputLabel')}
          </label>
          <Input
            id="liveTestInput"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={sampleInputs[0]}
            autoComplete="off"
            spellCheck={false}
            className="font-mono font-semibold text-sm"
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="font-medium text-[11px] text-muted-foreground">
              {i18n.t(lang, 'sandboxQuickSamples')}
            </span>
            {sampleInputs.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => onChange(sample)}
                className={cn(
                  'focus-ring rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                  rawText === sample
                    ? 'border-foreground bg-foreground font-semibold text-background'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:border-foreground/40 hover:text-foreground'
                )}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-semibold text-muted-foreground text-xs">
            {i18n.t(lang, 'inlinePreviewLabel')}
          </span>
          <div
            id="liveRenderedPreview"
            className="rounded-xl border border-border bg-secondary/45 px-3.5 py-3 text-sm leading-relaxed break-words"
          >
            <span className="text-muted-foreground">{i18n.t(lang, 'retailPricePrefix')}</span>
            <span className="cur-conv-wrap">
              <span
                id="livePriceSpan"
                className={cn('cur-conv-rub font-mono', isMutedPreview && 'cur-conv-muted')}
              >
                {previewText}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-border bg-secondary/35 p-3">
          <span className="font-semibold text-muted-foreground text-xs">
            {i18n.t(lang, 'extractedAmount')}
          </span>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{i18n.t(lang, 'sourceLabel')}</span>
            <span
              id="livePreviewSrc"
              className="truncate font-mono font-medium text-foreground tabular-nums"
            >
              {srcText}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-border border-t pt-2 text-xs">
            <span className="text-muted-foreground">{i18n.t(lang, 'targetResult')}</span>
            <span
              id="livePreviewTarget"
              className="overflow-hidden font-mono font-bold text-brand-ink tabular-nums"
            >
              <MotionSwitch preset="drum" scene={targetText}>
                <span>{targetText}</span>
              </MotionSwitch>
            </span>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground leading-snug">
          {i18n.t(lang, 'sandboxNote')}
        </p>
      </div>
    </aside>
  );
}
