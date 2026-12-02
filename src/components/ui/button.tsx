import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center font-medium tracking-[-0.01em] whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]/40 dark:focus-visible:ring-[#0A84FF]/50 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-b from-[#0071E3] to-[#0A84FF] text-white shadow-[0_1px_2px_rgba(0,113,227,0.3),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-105 active:brightness-95',
        secondary:
          'bg-black/[0.05] text-[#1D1D1F] border border-black/[0.06] hover:bg-black/[0.09] dark:bg-white/[0.09] dark:text-[#F5F5F7] dark:border-white/[0.08] dark:hover:bg-white/[0.14]',
        outline:
          'border border-black/[0.10] bg-white/85 text-[#1D1D1F] shadow-xs hover:bg-white dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]',
        ghost:
          'text-[#1D1D1F]/80 hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#F5F5F7]/80 dark:hover:bg-white/[0.08] dark:hover:text-white',
        destructive:
          'bg-rose-600 text-white shadow-xs hover:bg-rose-500 dark:bg-rose-500 dark:hover:bg-rose-400',
      },
      size: {
        xs: 'h-7 rounded-lg px-2.5 text-[11px] gap-1',
        sm: 'h-8 rounded-[10px] px-3 text-xs gap-1.5',
        default: 'h-9 rounded-[11px] px-3.5 text-[13px] gap-1.5',
        icon: 'h-8 w-8 rounded-[10px] p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
