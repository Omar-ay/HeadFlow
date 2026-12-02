import type { ShortcutBinding } from '../../types';
import { formatShortcutBinding } from '../../data';

export interface KeyCapProps {
  binding: ShortcutBinding;
  isMac?: boolean;
  className?: string;
}

export function KeyCap({ binding, isMac = false, className = '' }: KeyCapProps) {
  const formatted = formatShortcutBinding(binding, isMac);
  return (
    <kbd
      className={`inline-flex items-center rounded-[6px] border border-black/[0.10] bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tracking-[-0.01em] text-[#1D1D1F] shadow-[0_1px_0_rgba(0,0,0,0.08)] dark:border-white/[0.14] dark:bg-[#2C2C2E] dark:text-[#F5F5F7] dark:shadow-[0_1px_0_rgba(0,0,0,0.45)] ${className}`}
    >
      {formatted}
    </kbd>
  );
}
