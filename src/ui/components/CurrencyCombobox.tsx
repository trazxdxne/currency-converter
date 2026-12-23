import SmoothButton from '@/components/smoothui/smooth-button';
import { cn } from '@/lib/utils';
import { getCurrencyExt } from '@/ui/lib/ext';
import { Command as CommandPrimitive } from 'cmdk';
import { Check, ChevronsUpDown, Plus, Search } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useMemo, useState } from 'react';

export interface CurrencyComboboxOption {
  code: string;
  symbol: string;
  name: string;
  keywords?: string;
}

export interface CurrencyComboboxProps {
  id?: string;
  value?: string;
  options: CurrencyComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  addCustomLabel?: (code: string) => string;
  allowCustomCode?: boolean;
  onSelect: (code: string) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  contentClassName?: string;
  'aria-label'?: string;
  align?: 'start' | 'center' | 'end';
  displayMode?: 'full' | 'symbol-code' | 'symbol-only';
}

export function CurrencyCombobox({
  id,
  value,
  options,
  placeholder,
  searchPlaceholder = 'Search currency...',
  emptyText = 'No currencies found',
  addCustomLabel,
  allowCustomCode = false,
  onSelect,
  disabled = false,
  compact = false,
  className,
  contentClassName,
  'aria-label': ariaLabel,
  align = 'start',
  displayMode = 'full'
}: CurrencyComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { currencies } = getCurrencyExt();

  const selected = useMemo(
    () => (value ? options.find((o) => o.code === value) : undefined),
    [options, value]
  );

  const normalizedCustomCode = useMemo(() => {
    if (!allowCustomCode) return null;
    const code = currencies.normalizeCurrencyCode(query);
    if (!code) return null;
    if (options.some((o) => o.code === code)) return null;
    return code;
  }, [allowCustomCode, currencies, options, query]);

  const handleChoose = (code: string) => {
    onSelect(code);
    setQuery('');
    setOpen(false);
  };

  const triggerLabel = (() => {
    if (!selected) {
      return <span className="truncate text-muted-foreground">{placeholder}</span>;
    }
    if (displayMode === 'symbol-only') {
      return <span className="font-mono font-semibold text-sm">{selected.symbol}</span>;
    }
    if (displayMode === 'symbol-code') {
      return (
        <span className="flex items-center gap-1.5 font-mono text-xs">
          <span className="font-semibold text-brand-ink">{selected.symbol}</span>
          <span>{selected.code}</span>
        </span>
      );
    }
    return (
      <span className="flex min-w-0 items-center gap-1.5 truncate">
        <span className="inline-flex min-w-6 shrink-0 items-center justify-center rounded bg-muted px-1 py-0.5 font-mono font-semibold text-[11px] text-foreground">
          {selected.symbol}
        </span>
        <span className="font-mono font-semibold text-xs">{selected.code}</span>
        <span className="truncate text-muted-foreground text-xs">{selected.name}</span>
      </span>
    );
  })();

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <SmoothButton
          id={id}
          type="button"
          variant="outline"
          size={compact ? 'xs' : 'sm'}
          // biome-ignore lint/a11y/useSemanticElements: searchable WAI-ARIA combobox trigger button
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'justify-between gap-1.5 font-normal',
            compact ? 'h-8 px-2' : 'h-9 w-full px-2.5',
            className
          )}
        >
          {triggerLabel}
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
        </SmoothButton>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align={align}
          collisionPadding={8}
          sideOffset={4}
          className={cn(
            'overlay-surface z-50 w-72 max-w-[calc(100vw-16px)] rounded-xl p-0',
            contentClassName
          )}
        >
          <CommandPrimitive
            className="flex w-full flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground"
            shouldFilter={true}
          >
            <div className="flex h-9 items-center gap-2 border-border border-b px-3">
              <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <CommandPrimitive.Input
                value={query}
                onValueChange={setQuery}
                placeholder={searchPlaceholder}
                className="flex h-full w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              />
            </div>
            <CommandPrimitive.List className="max-h-60 overflow-y-auto p-1">
              <CommandPrimitive.Empty className="px-3 py-4 text-center text-muted-foreground text-xs">
                {normalizedCustomCode ? null : emptyText}
              </CommandPrimitive.Empty>
              {options.map((opt) => (
                <CommandPrimitive.Item
                  key={opt.code}
                  value={`${opt.code} ${opt.symbol} ${opt.name} ${opt.keywords ?? ''}`}
                  onSelect={() => handleChoose(opt.code)}
                  className="flex cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-1.5 text-xs outline-none data-[selected=true]:bg-muted data-[selected=true]:text-foreground"
                >
                  <span className="inline-flex min-w-7 shrink-0 items-center justify-center rounded bg-secondary px-1 py-0.5 font-mono font-semibold text-[11px] text-secondary-foreground">
                    {opt.symbol}
                  </span>
                  <span className="font-mono font-semibold">{opt.code}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{opt.name}</span>
                  {value === opt.code && (
                    <Check className="size-3.5 shrink-0 text-brand-ink" aria-hidden="true" />
                  )}
                </CommandPrimitive.Item>
              ))}
              {normalizedCustomCode && (
                <CommandPrimitive.Item
                  value={`__custom__ ${normalizedCustomCode}`}
                  onSelect={() => handleChoose(normalizedCustomCode)}
                  forceMount
                  className="mt-1 flex cursor-pointer select-none items-center gap-2 rounded-lg border border-dashed border-brand/40 bg-brand/5 px-2.5 py-2 font-medium text-brand-ink text-xs outline-none data-[selected=true]:bg-brand/15"
                >
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {addCustomLabel
                      ? addCustomLabel(normalizedCustomCode)
                      : `Add "${normalizedCustomCode}"`}
                  </span>
                </CommandPrimitive.Item>
              )}
            </CommandPrimitive.List>
          </CommandPrimitive>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
