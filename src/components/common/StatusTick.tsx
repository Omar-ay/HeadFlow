import { AlertCircle, AlertTriangle, Check } from 'lucide-react';
import type { LimitStatus } from '../../types';

export interface StatusTickProps {
  status: LimitStatus;
  tooltip?: string;
  className?: string;
}

export function StatusTick({ status, tooltip, className = '' }: StatusTickProps) {
  if (status === 'PASS') {
    return (
      <span
        title={tooltip}
        aria-label={tooltip ?? 'Within limit'}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} />
      </span>
    );
  }

  if (status === 'CAUTION') {
    return (
      <span
        title={tooltip}
        aria-label={tooltip ?? 'Caution'}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <AlertTriangle className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
      </span>
    );
  }

  return (
    <span
      title={tooltip}
      aria-label={tooltip ?? 'Exceeds limit'}
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
    </span>
  );
}
