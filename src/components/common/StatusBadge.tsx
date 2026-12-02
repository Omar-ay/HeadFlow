import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { LimitStatus } from '../../types';

export interface StatusBadgeProps {
  status: LimitStatus;
  label?: string;
  title?: string;
  compact?: boolean;
}

export function StatusBadge({ status, label, title, compact = false }: StatusBadgeProps) {
  const styles: Record<LimitStatus, string> = {
    PASS:
      'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    CAUTION:
      'bg-amber-500/10 text-amber-800 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    EXCEED:
      'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  };

  const defaultLabels: Record<LimitStatus, string> = {
    PASS: 'PASS',
    CAUTION: 'CAUTION',
    EXCEED: 'EXCEED',
  };

  const Icon = status === 'PASS' ? CheckCircle2 : status === 'CAUTION' ? AlertTriangle : XCircle;

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full border font-medium tracking-[-0.01em] whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${styles[status]}`}
    >
      <Icon className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} />
      <span>{label ?? defaultLabels[status]}</span>
    </span>
  );
}
