import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-[-0.01em] whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default:
          'border-black/[0.06] bg-black/[0.05] text-[#1D1D1F] dark:border-white/[0.10] dark:bg-white/[0.08] dark:text-[#F5F5F7]',
        blue:
          'border-[#0071E3]/20 bg-[#0071E3]/10 text-[#0071E3] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#60A5FA]',
        success:
          'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
        warning:
          'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
        destructive:
          'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
        outline:
          'border-black/[0.12] bg-transparent text-[#1D1D1F]/80 dark:border-white/[0.14] dark:text-[#F5F5F7]/80',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
