import type { ReactNode } from 'react';
import { ToggleGroupItem, ToggleGroupRoot } from '@/components/smoothui/toggle-group';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  title?: string;
  id?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentedOption<T>[];
  onValueChange: (next: T) => void;
  'aria-label'?: string;
  className?: string;
  itemClassName?: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
}

const encode = (v: string) => `seg:${v}`;
const decode = (v: string) => (v.startsWith('seg:') ? v.slice(4) : v);

export function SegmentedControl<T extends string>({
  value,
  options,
  onValueChange,
  'aria-label': ariaLabel,
  className,
  itemClassName,
  fullWidth = false,
  size = 'md'
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroupRoot
      type="single"
      value={[encode(value)]}
      aria-label={ariaLabel}
      onValueChange={(nextValues) => {
        const chosen = Array.isArray(nextValues) ? nextValues[nextValues.length - 1] : undefined;
        if (typeof chosen === 'string') {
          const decoded = decode(chosen);
          if (decoded !== value) {
            onValueChange(decoded as T);
          }
        }
      }}
      className={cn(
        'h-auto flex-wrap gap-0.5 rounded-lg bg-foreground/8 p-1',
        fullWidth && 'flex w-full',
        className
      )}
    >
      {options.map((opt) => (
        <ToggleGroupItem
          key={opt.value}
          value={encode(opt.value)}
          disabled={opt.disabled}
          aria-label={opt.ariaLabel}
          className={cn(
            size === 'sm' ? 'h-7 px-2 text-[11px]' : 'h-8 px-2.5 text-xs',
            'gap-1.5 font-medium',
            fullWidth && 'min-w-0 flex-1',
            itemClassName
          )}
        >
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroupRoot>
  );
}
