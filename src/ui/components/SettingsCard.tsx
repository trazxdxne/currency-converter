import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SettingsCardProps {
  icon?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  headerAction?: ReactNode;
  className?: string;
  children: ReactNode;
  id?: string;
}

export function SettingsCard({
  icon,
  title,
  description,
  headerAction,
  className,
  children,
  id
}: SettingsCardProps) {
  const hasHeader = Boolean(title || description || headerAction);

  return (
    <section
      id={id}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs',
        className
      )}
    >
      {hasHeader && (
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title && (
              <h3 className="flex items-center gap-2 font-semibold text-foreground text-sm leading-tight">
                {icon && <span className="shrink-0 text-brand-ink">{icon}</span>}
                <span>{title}</span>
              </h3>
            )}
            {description && (
              <p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
