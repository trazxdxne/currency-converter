import MotionSwitch from '@/components/smoothui/motion-switch';
import { cn } from '@/lib/utils';

export interface BrandMarkProps {
  symbol: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function BrandMark({ symbol, size = 'md', className }: BrandMarkProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-foreground/15 bg-brand font-bold text-on-brand shadow-xs',
        size === 'sm' ? 'size-8 text-[15px]' : 'size-10 text-lg',
        className
      )}
    >
      <MotionSwitch preset="pop" scene={symbol} className="flex items-center justify-center">
        <span className="leading-none">{symbol}</span>
      </MotionSwitch>
    </div>
  );
}
