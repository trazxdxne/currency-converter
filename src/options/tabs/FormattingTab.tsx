import { Type } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import MotionSwitch from '@/components/smoothui/motion-switch';
import Select from '@/components/smoothui/select';
import { SegmentedControl } from '@/ui/components/SegmentedControl';
import { SettingsCard } from '@/ui/components/SettingsCard';
import type {
  CompiledEngine,
  ExtensionSettings,
  I18nApi,
  RoundingDirection,
  RoundingMode,
  RoundingStep,
  SmartStyle
} from '@/ui/lib/ext';

export interface FormattingTabProps {
  settings: ExtensionSettings;
  engine: CompiledEngine;
  i18n: I18nApi;
  onPatch: (patch: Partial<ExtensionSettings>) => void;
}

export function FormattingTab({ settings, engine, i18n, onPatch }: FormattingTabProps) {
  const lang = settings.language || 'ru';
  const reduced = useReducedMotion();

  const sampleNumber =
    settings.rounding === 'smart' ? 154320.5 : settings.rounding === 'none' ? 12345.6789 : 12345.67;
  const formattedSample = engine.formatAmount(sampleNumber);
  const showDirectionControls = settings.rounding === '0' || settings.rounding === 'smart';
  const stepOptions = [
    { value: 'auto', label: i18n.t(lang, 'roundingStepAuto') },
    { value: '1', label: i18n.t(lang, 'roundingStep1') },
    { value: '10', label: i18n.t(lang, 'roundingStep10') },
    { value: '100', label: i18n.t(lang, 'roundingStep100') },
    { value: '1000', label: i18n.t(lang, 'roundingStep1000') }
  ];

  const handleThousandChange = (next: string) => {
    const patch: Partial<ExtensionSettings> = { thousandSeparator: next };
    if (next === '.' && settings.decimalSeparator === '.') {
      patch.decimalSeparator = ',';
    } else if (next === ',' && settings.decimalSeparator === ',') {
      patch.decimalSeparator = '.';
    }
    onPatch(patch);
  };

  const handleDecimalChange = (next: string) => {
    const patch: Partial<ExtensionSettings> = { decimalSeparator: next };
    if (next === '.' && settings.thousandSeparator === '.') {
      patch.thousandSeparator = ',';
    } else if (next === ',' && settings.thousandSeparator === ',') {
      patch.thousandSeparator = '.';
    }
    onPatch(patch);
  };

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard
        icon={<Type className="size-4" aria-hidden="true" />}
        title={i18n.t(lang, 'roundingLogic')}
        headerAction={
          <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/50 px-2.5 py-1">
            <span className="text-[11px] text-muted-foreground">
              {i18n.t(lang, 'formatLiveSampleLabel')}
            </span>
            <span
              id="formatLiveSample"
              className="overflow-hidden font-mono font-semibold text-foreground text-xs tabular-nums"
            >
              <MotionSwitch preset="drum" scene={formattedSample}>
                <span>{formattedSample}</span>
              </MotionSwitch>
            </span>
          </div>
        }
      >
        <div className="flex flex-col gap-1.5">
          <span className="font-semibold text-foreground text-xs">
            {i18n.t(lang, 'roundingLabel')}
          </span>
          <SegmentedControl<RoundingMode>
            value={settings.rounding}
            fullWidth
            aria-label={i18n.t(lang, 'roundingLabel')}
            onValueChange={(next) => onPatch({ rounding: next })}
            options={[
              { value: 'smart', label: i18n.t(lang, 'roundingShortSmart') },
              { value: '0', label: i18n.t(lang, 'roundingShortNearest') },
              { value: '2', label: i18n.t(lang, 'roundingShortTwoDec') },
              { value: 'none', label: i18n.t(lang, 'roundingShortExact') }
            ]}
          />
        </div>

        <AnimatePresence initial={false}>
          {showDirectionControls && (
            <motion.div
              id="roundingDirRow"
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-[minmax(0,1fr)_148px]">
                <div className="flex flex-col gap-1.5">
                  <span className="font-semibold text-foreground text-xs">
                    {i18n.t(lang, 'roundingDirLabel')}
                  </span>
                  <SegmentedControl<RoundingDirection>
                    value={settings.roundingDirection}
                    fullWidth
                    aria-label={i18n.t(lang, 'roundingDirLabel')}
                    onValueChange={(next) => onPatch({ roundingDirection: next })}
                    options={[
                      { value: 'round', label: i18n.t(lang, 'roundShortMath') },
                      { value: 'up', label: i18n.t(lang, 'roundShortUp') },
                      { value: 'down', label: i18n.t(lang, 'roundShortDown') }
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="roundingStepSelect"
                    className="font-semibold text-foreground text-xs"
                  >
                    {i18n.t(lang, 'roundingStepLabel')}
                  </label>
                  <Select
                    id="roundingStepSelect"
                    value={settings.roundingStep}
                    options={stepOptions}
                    onValueChange={(next) => onPatch({ roundingStep: next as RoundingStep })}
                    size="sm"
                    aria-label={i18n.t(lang, 'roundingStepLabel')}
                    className="h-9 w-full justify-between"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {settings.rounding === 'smart' && (
            <motion.div
              id="smartOptionsRow"
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-secondary/40 p-3.5 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="font-semibold text-foreground text-xs">
                    {i18n.t(lang, 'smartThresholdLabel')}
                  </span>
                  <SegmentedControl<string>
                    value={String(settings.smartThreshold)}
                    fullWidth
                    size="sm"
                    aria-label={i18n.t(lang, 'smartThresholdLabel')}
                    onValueChange={(next) =>
                      onPatch({ smartThreshold: Number.parseInt(next, 10) || 100000 })
                    }
                    options={[
                      { value: '1000', label: i18n.t(lang, 'thresholdShort1k') },
                      { value: '10000', label: i18n.t(lang, 'thresholdShort10k') },
                      { value: '100000', label: i18n.t(lang, 'thresholdShort100k') },
                      { value: '1000000', label: i18n.t(lang, 'thresholdShort1m') }
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-semibold text-foreground text-xs">
                    {i18n.t(lang, 'smartStyleLabel')}
                  </span>
                  <SegmentedControl<SmartStyle>
                    value={settings.smartStyle}
                    fullWidth
                    size="sm"
                    aria-label={i18n.t(lang, 'smartStyleLabel')}
                    onValueChange={(next) => onPatch({ smartStyle: next })}
                    options={[
                      { value: 'classic', label: i18n.t(lang, 'styleShortClassic') },
                      { value: 'slang', label: i18n.t(lang, 'styleShortSlang') }
                    ]}
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 gap-4 border-border border-t pt-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'thousandSeparatorLabel')}
            </span>
            <SegmentedControl<string>
              value={settings.thousandSeparator}
              fullWidth
              size="sm"
              aria-label={i18n.t(lang, 'thousandSeparatorLabel')}
              onValueChange={handleThousandChange}
              options={[
                { value: ' ', label: i18n.t(lang, 'sepShortSpace') },
                { value: '.', label: i18n.t(lang, 'sepShortDot') },
                { value: ',', label: i18n.t(lang, 'sepShortComma') },
                { value: '', label: i18n.t(lang, 'sepShortNone') }
              ]}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-foreground text-xs">
              {i18n.t(lang, 'decimalSeparatorLabel')}
            </span>
            <SegmentedControl<string>
              value={settings.decimalSeparator}
              fullWidth
              size="sm"
              aria-label={i18n.t(lang, 'decimalSeparatorLabel')}
              onValueChange={handleDecimalChange}
              options={[
                { value: ',', label: i18n.t(lang, 'decComma') },
                { value: '.', label: i18n.t(lang, 'decDot') }
              ]}
            />
          </div>
        </div>
      </SettingsCard>
    </div>
  );
}
