import { Check, Copy, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import MotionSwitch from '@/components/smoothui/motion-switch';
import SmoothButton from '@/components/smoothui/smooth-button';
import Tooltip from '@/components/smoothui/tooltip';
import { cn } from '@/lib/utils';

export interface LocalizedCopyButtonProps {
  id?: string;
  onCopy: () => Promise<void>;
  disabled?: boolean;
  copyLabel: string;
  copiedLabel: string;
  failedLabel: string;
  className?: string;
}

export function LocalizedCopyButton({
  id,
  onCopy,
  disabled = false,
  copyLabel,
  copiedLabel,
  failedLabel,
  className
}: LocalizedCopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (disabled) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      await onCopy();
      setState('copied');
    } catch {
      setState('error');
    }
    timerRef.current = setTimeout(() => setState('idle'), 1600);
  };

  const label = state === 'copied' ? copiedLabel : state === 'error' ? failedLabel : copyLabel;

  return (
    <Tooltip content={label} side="top">
      <SmoothButton
        id={id}
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={disabled}
        aria-label={label}
        onClick={handleClick}
        className={cn('size-8 shrink-0 rounded-lg', className)}
      >
        <MotionSwitch preset="icon" scene={state} className="inline-flex">
          {state === 'copied' ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : state === 'error' ? (
            <RotateCcw className="size-3.5" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
        </MotionSwitch>
      </SmoothButton>
    </Tooltip>
  );
}
