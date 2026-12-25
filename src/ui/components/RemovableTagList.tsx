import { CircleX } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface RemovableTagItem {
  id: string;
  label: string;
  prefix?: string;
}

export interface RemovableTagListProps {
  id?: string;
  items: RemovableTagItem[];
  emptyText: string;
  removeLabel: (itemLabel: string) => string;
  onRemove: (id: string) => void;
  className?: string;
  tagAttrName?: 'data-currency-code' | 'data-domain' | 'data-manual-pair';
}

export function RemovableTagList({
  id,
  items,
  emptyText,
  removeLabel,
  onRemove,
  className,
  tagAttrName
}: RemovableTagListProps) {
  const reduced = useReducedMotion();

  return (
    <div id={id} className={cn('flex min-h-8 flex-wrap items-center gap-1.5', className)}>
      {items.length === 0 ? (
        <span className="text-muted-foreground text-xs italic">{emptyText}</span>
      ) : (
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const extraAttrs = tagAttrName ? { [tagAttrName]: item.id } : {};
            return (
              <motion.span
                key={item.id}
                layout={!reduced}
                initial={reduced ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                transition={{ type: 'spring', duration: 0.22, bounce: 0.1 }}
                className="chip inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-2 py-1 font-mono text-foreground text-xs"
                {...extraAttrs}
              >
                {item.prefix && <span className="text-brand-ink font-semibold">{item.prefix}</span>}
                <span className="max-w-44 truncate">{item.label}</span>
                <button
                  type="button"
                  aria-label={removeLabel(item.label)}
                  onClick={() => onRemove(item.id)}
                  className="focus-ring inline-flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:text-destructive"
                >
                  <CircleX className="size-3.5" aria-hidden="true" />
                </button>
              </motion.span>
            );
          })}
        </AnimatePresence>
      )}
    </div>
  );
}
