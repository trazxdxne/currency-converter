import Alert from '@/components/smoothui/alert';
import Badge, { StatusDot } from '@/components/smoothui/badge';
import Input from '@/components/smoothui/input';
import MotionSwitch from '@/components/smoothui/motion-switch';
import { cn } from '@/lib/utils';
import type { CompiledEngine, ExtensionSettings, I18nApi } from '@/ui/lib/ext';

const SAMPLE_INPUTS = ['$149.99', '$1.5k', '500,- €', '£42'] as const;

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

  const previewText = (() => {
    if (!rawText) return '—';
    if (!result) return '—';
    return result.ok ? result.preview : rawText;
  })();

  const isMutedPreview = Boolean(!result || !result.ok || (result.ok && result.filteredByMinimum));

  const srcText = (() => {
    if (!rawText || !result) return '—';
    if (result.ok) return `${result.amount} ${result.from}`;
    if (result.reason === 'disabled_currency') {
      return i18n.t(lang, 'sandboxDisabledCurrency', { code: result.from ?? '' });
    }
    if (result.reason === 'no_currency') {
      return i18n.t(lang, 'sandboxNoCurrency');
    }
    return i18n.t(lang, 'sandboxInvalidInput');
  })();

  const targetText = (() => {
    if (!rawText || !result || !result.ok) return '—';
    if (result.filteredByMinimum) {
      return i18n.t(lang, 'sandboxBelowMinimum', { min: settings.minimumAmount });
    }
    return result.formatted;
  })();

  return (
    <aside className="lg:sticky lg:top-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-border border-b pb-3">
          <div className="flex items-center gap-2">
            <StatusDot size="sm" status="online" pulse />
            <h3 className="font-semibold text-foreground text-sm">{i18n.t(lang, 'liveSandbox')}</h3>
          </div>
          <Badge size="sm" variant="outline" className="font-mono tracking-wider">
            LIVE SYNC
          </Badge>
        </div>

        <p className="text-muted-foreground text-xs leading-relaxed">
          {i18n.t(lang, 'liveSandboxDesc')}
        </p>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="liveTestInput"
            className="font-semibold text-muted-foreground text-[11px]"
          >
            {i18n.t(lang, 'testInputLabel')}
          </label>
          <Input
            id="liveTestInput"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="$149.99"
            autoComplete="off"
            spellCheck={false}
            className="font-mono font-semibold text-sm"
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="font-medium text-[10px] text-muted-foreground uppercase tracking-wide">
              {i18n.t(lang, 'sandboxQuickSamples')}
            </span>
            {SAMPLE_INPUTS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => onChange(sample)}
                className={cn(
                  'focus-ring rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                  rawText === sample
                    ? 'border-brand/50 bg-brand/12 text-brand-ink'
                    : 'border-border bg-secondary/50 text-muted-foreground hover:border-brand/40 hover:text-foreground'
                )}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider">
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
          <span className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider">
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

        <Alert variant="info" className="py-2.5 text-[11px] leading-snug">
          {i18n.t(lang, 'sandboxNote')}
        </Alert>
      </div>
    </aside>
  );
}
