import type { CSSProperties, HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export interface ShineBorderProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Width of the border in pixels.
   * @default 1
   */
  borderWidth?: number;
  /**
   * Duration of the animation in seconds.
   * @default 14
   */
  duration?: number;
  /**
   * Color of the border, can be a single color or an array of colors.
   * @default ["#0071E3", "#32ADE6", "#5856D6"]
   */
  shineColor?: string | string[];
}

export function ShineBorder({
  borderWidth = 1,
  duration = 14,
  shineColor = ['#0071E3', '#32ADE6', '#5856D6'],
  className,
  style,
  ...props
}: ShineBorderProps) {
  return (
    <div
      style={
        {
          '--border-width': `${borderWidth}px`,
          '--duration': `${duration}s`,
          backgroundImage: `radial-gradient(transparent, transparent, ${
            Array.isArray(shineColor) ? shineColor.join(',') : shineColor
          }, transparent, transparent)`,
          backgroundSize: '300% 300%',
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
          padding: 'var(--border-width)',
          ...style,
        } as CSSProperties
      }
      className={cn(
        'pointer-events-none absolute inset-0 size-full rounded-[inherit] will-change-[background-position] animate-shine',
        className,
      )}
      {...props}
    />
  );
}
