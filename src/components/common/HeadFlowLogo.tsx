import { useId } from 'react';

export interface HeadFlowLogoProps {
  size?: number;
  showWordmark?: boolean;
  onColoredHeader?: boolean;
  className?: string;
  wordmarkClassName?: string;
}

const IMP_VANE_PATH =
  'M32.6 34.8C33.1 29.8 35.6 27 39.2 26.1C38.1 28.9 36.6 31.6 35.7 35.4Z';

export function HeadFlowLogo({
  size = 26,
  showWordmark = false,
  onColoredHeader = false,
  className = '',
  wordmarkClassName = '',
}: HeadFlowLogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `hf-imp-grad-${uid}`;
  const maskId = `hf-imp-mask-${uid}`;

  const voluteColorClass = onColoredHeader
    ? 'text-[var(--header-logo-volute)]'
    : 'text-[var(--color-foreground)]';
  const innerChamberFill = onColoredHeader
    ? 'var(--header-logo-inner)'
    : 'var(--color-surface, #FFFFFF)';
  const impellerStopStart = onColoredHeader
    ? 'var(--header-logo-flow)'
    : 'var(--accent-primary, #0071E3)';
  const impellerStopEnd = onColoredHeader
    ? 'var(--header-logo-volute)'
    : 'var(--accent-secondary, #32ADE6)';
  const headTextClass = onColoredHeader
    ? 'text-[var(--header-fg)]'
    : 'text-[var(--color-foreground)]';
  const flowTextClass = onColoredHeader
    ? 'text-[var(--header-logo-flow)]'
    : 'text-[var(--accent-primary)]';

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 ${voluteColorClass}`}
      >
        <defs>
          <linearGradient id={gradId} x1="22" y1="47" x2="46" y2="25" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={impellerStopStart} />
            <stop offset="100%" stopColor={impellerStopEnd} />
          </linearGradient>
          <mask id={maskId}>
            <rect width="64" height="64" fill="white" />
            <circle cx="34" cy="36" r="2.1" fill="black" />
          </mask>
        </defs>

        {/* Tangent discharge neck + volute casing */}
        <path d="M17 36V11H27.5V20.3A17 17 0 1 1 17 36Z" fill="currentColor" />
        {/* Top discharge flange */}
        <rect x="14.5" y="7.5" width="15.5" height="4" rx="1.4" fill="currentColor" />
        {/* Pedestal base */}
        <path d="M24 50L22 54.5H46L44 50Z" fill="currentColor" />
        <rect x="19" y="54" width="30" height="4" rx="1.5" fill="currentColor" />

        {/* Clean inner chamber */}
        <circle cx="34" cy="36" r="11.5" fill={innerChamberFill} />

        {/* Theme-accent 6-vane curved impeller */}
        <g mask={`url(#${maskId})`} fill={`url(#${gradId})`}>
          <circle cx="34" cy="36" r="3.8" />
          <path d={IMP_VANE_PATH} />
          <g transform="rotate(60 34 36)">
            <path d={IMP_VANE_PATH} />
          </g>
          <g transform="rotate(120 34 36)">
            <path d={IMP_VANE_PATH} />
          </g>
          <g transform="rotate(180 34 36)">
            <path d={IMP_VANE_PATH} />
          </g>
          <g transform="rotate(240 34 36)">
            <path d={IMP_VANE_PATH} />
          </g>
          <g transform="rotate(300 34 36)">
            <path d={IMP_VANE_PATH} />
          </g>
        </g>
      </svg>

      {showWordmark && (
        <span className={`font-brand text-[15px] tracking-tight leading-none ${wordmarkClassName}`}>
          <span className={headTextClass}>Head</span>
          <span className={flowTextClass}>Flow</span>
        </span>
      )}
    </span>
  );
}
