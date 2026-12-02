import type { ItemColorId } from '../types';

export interface ItemColorTokens {
  id: ItemColorId;
  label: string;
  /** Solid swatch / dot / legend indicator class. */
  swatchBg: string;
  /** Results stacked proportion bar segment fill class. */
  barFill: string;
  /** Left 5px accent border on workspace item rows. */
  rowLeftBorder: string;
  /** Clean card surface + subtle hover surface (light & dark). */
  rowBg: string;
  /** Card surface when active/focused. */
  rowActiveBg: string;
  /** Default & hover colored outer border classes. */
  rowBorder: string;
  /** Active/focused row outer border + ring classes. */
  rowActiveBorder: string;
  /** Linked-child tree connector line border class. */
  connectorBorder: string;
  /** Drag handle hover background class. */
  dragHoverBg: string;
  /** Input focus border class matching the item theme. */
  focusBorder: string;
  /** Ref badge background class. */
  refBadgeBg: string;
  /** Ref badge text color class. */
  refBadgeText: string;
  /** Ref badge border class. */
  refBadgeBorder: string;
  /** Complete ref input styling classes (solid gradient pill with crisp white text). */
  refInput: string;
  /** Compact type/category pill badge classes (bg, border, text). */
  pillBadge: string;
  /** Mini schematic thumbnail border + hover border classes. */
  thumbnailBorder: string;
  /** Complete divider bar border + background classes. */
  dividerBar: string;
  /** Divider background classes. */
  dividerBg: string;
  /** Divider border classes. */
  dividerBorder: string;
  /** Divider title text color classes. */
  dividerText: string;
  /** Reference hex swatch value for charts/reports. */
  hex: string;
}

export const ITEM_COLOR_IDS: readonly ItemColorId[] = [
  'sky',
  'blue',
  'indigo',
  'teal',
  'emerald',
  'amber',
  'orange',
  'rose',
  'violet',
  'slate',
] as const;

/**
 * 10-color dual auto-adapting palette:
 * - Light: pure crisp #FFFFFF cards, deep ink gradient anchors, -950 tinted badges, bold saturated banners.
 * - Dark: clean surface cards, matte jewel gradient anchors, translucent colored outlines, frosted badges, bold dark banners.
 * Every Tailwind utility class is written as an explicit static string literal
 * so Tailwind CSS v4 content scanning generates all required rules reliably.
 */
export const ITEM_COLOR_PALETTE: Record<ItemColorId, ItemColorTokens> = {
  sky: {
    id: 'sky',
    label: 'Ocean Sky',
    swatchBg: 'bg-gradient-to-br from-[#0284C7] to-[#0369A1]',
    barFill: 'bg-gradient-to-r from-[#0284C7] to-[#0369A1]',
    rowLeftBorder: 'border-l-[#0284C7] dark:border-l-[#0EA5E9]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-sky-600/30 hover:border-sky-600/60 dark:border-sky-400/28 dark:hover:border-sky-400/55',
    rowActiveBorder:
      'border-sky-600/70 dark:border-sky-400/65 ring-1 ring-sky-600/30 dark:ring-sky-400/30 shadow-sm',
    connectorBorder: 'border-sky-600/45 dark:border-sky-400/45',
    dragHoverBg: 'hover:bg-sky-500/12 dark:hover:bg-sky-400/18',
    focusBorder: 'focus:border-[#0284C7] dark:focus:border-[#0EA5E9]',
    refBadgeBg: 'bg-sky-100 dark:bg-sky-500/18',
    refBadgeText: 'text-sky-950 dark:text-sky-200',
    refBadgeBorder: 'border-sky-600/35 dark:border-sky-400/30',
    refInput:
      'border-sky-700/35 dark:border-sky-400/35 bg-gradient-to-br from-[#0284C7] to-[#0369A1] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-sky-100 border-sky-600/35 text-sky-950 dark:bg-sky-500/18 dark:border-sky-400/30 dark:text-sky-200',
    thumbnailBorder:
      'border-sky-600/35 dark:border-sky-400/35 hover:border-[#0284C7] dark:hover:border-[#0EA5E9]',
    dividerBar:
      'border-[#0369A1] dark:border-sky-400/35 bg-gradient-to-r from-[#0369A1] to-[#0284C7] dark:from-[#0C4A6E] dark:to-[#0369A1]',
    dividerBg:
      'bg-gradient-to-r from-[#0369A1] to-[#0284C7] dark:from-[#0C4A6E] dark:to-[#0369A1]',
    dividerBorder: 'border-[#0369A1] dark:border-sky-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#0284C7',
  },
  blue: {
    id: 'blue',
    label: 'Cobalt Blue',
    swatchBg: 'bg-gradient-to-br from-[#2563EB] to-[#1D4ED8]',
    barFill: 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8]',
    rowLeftBorder: 'border-l-[#2563EB] dark:border-l-[#3B82F6]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-blue-600/30 hover:border-blue-600/60 dark:border-blue-400/28 dark:hover:border-blue-400/55',
    rowActiveBorder:
      'border-blue-600/70 dark:border-blue-400/65 ring-1 ring-blue-600/30 dark:ring-blue-400/30 shadow-sm',
    connectorBorder: 'border-blue-600/45 dark:border-blue-400/45',
    dragHoverBg: 'hover:bg-blue-500/12 dark:hover:bg-blue-400/18',
    focusBorder: 'focus:border-[#2563EB] dark:focus:border-[#3B82F6]',
    refBadgeBg: 'bg-blue-100 dark:bg-blue-500/18',
    refBadgeText: 'text-blue-950 dark:text-blue-200',
    refBadgeBorder: 'border-blue-600/35 dark:border-blue-400/30',
    refInput:
      'border-blue-700/35 dark:border-blue-400/35 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-blue-100 border-blue-600/35 text-blue-950 dark:bg-blue-500/18 dark:border-blue-400/30 dark:text-blue-200',
    thumbnailBorder:
      'border-blue-600/35 dark:border-blue-400/35 hover:border-[#2563EB] dark:hover:border-[#3B82F6]',
    dividerBar:
      'border-[#1E40AF] dark:border-blue-400/35 bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] dark:from-[#1E3A8A] dark:to-[#1D4ED8]',
    dividerBg:
      'bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] dark:from-[#1E3A8A] dark:to-[#1D4ED8]',
    dividerBorder: 'border-[#1E40AF] dark:border-blue-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#2563EB',
  },
  indigo: {
    id: 'indigo',
    label: 'Deep Indigo',
    swatchBg: 'bg-gradient-to-br from-[#4F46E5] to-[#3730A3]',
    barFill: 'bg-gradient-to-r from-[#4F46E5] to-[#3730A3]',
    rowLeftBorder: 'border-l-[#4F46E5] dark:border-l-[#6366F1]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-indigo-600/30 hover:border-indigo-600/60 dark:border-indigo-400/28 dark:hover:border-indigo-400/55',
    rowActiveBorder:
      'border-indigo-600/70 dark:border-indigo-400/65 ring-1 ring-indigo-600/30 dark:ring-indigo-400/30 shadow-sm',
    connectorBorder: 'border-indigo-600/45 dark:border-indigo-400/45',
    dragHoverBg: 'hover:bg-indigo-500/12 dark:hover:bg-indigo-400/18',
    focusBorder: 'focus:border-[#4F46E5] dark:focus:border-[#6366F1]',
    refBadgeBg: 'bg-indigo-100 dark:bg-indigo-500/18',
    refBadgeText: 'text-indigo-950 dark:text-indigo-200',
    refBadgeBorder: 'border-indigo-600/35 dark:border-indigo-400/30',
    refInput:
      'border-indigo-700/35 dark:border-indigo-400/35 bg-gradient-to-br from-[#4F46E5] to-[#3730A3] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-indigo-100 border-indigo-600/35 text-indigo-950 dark:bg-indigo-500/18 dark:border-indigo-400/30 dark:text-indigo-200',
    thumbnailBorder:
      'border-indigo-600/35 dark:border-indigo-400/35 hover:border-[#4F46E5] dark:hover:border-[#6366F1]',
    dividerBar:
      'border-[#312E81] dark:border-indigo-400/35 bg-gradient-to-r from-[#3730A3] to-[#4F46E5] dark:from-[#312E81] dark:to-[#4338CA]',
    dividerBg:
      'bg-gradient-to-r from-[#3730A3] to-[#4F46E5] dark:from-[#312E81] dark:to-[#4338CA]',
    dividerBorder: 'border-[#312E81] dark:border-indigo-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#4F46E5',
  },
  teal: {
    id: 'teal',
    label: 'Fjord Teal',
    swatchBg: 'bg-gradient-to-br from-[#0D9488] to-[#0F766E]',
    barFill: 'bg-gradient-to-r from-[#0D9488] to-[#0F766E]',
    rowLeftBorder: 'border-l-[#0D9488] dark:border-l-[#14B8A6]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-teal-600/30 hover:border-teal-600/60 dark:border-teal-400/28 dark:hover:border-teal-400/55',
    rowActiveBorder:
      'border-teal-600/70 dark:border-teal-400/65 ring-1 ring-teal-600/30 dark:ring-teal-400/30 shadow-sm',
    connectorBorder: 'border-teal-600/45 dark:border-teal-400/45',
    dragHoverBg: 'hover:bg-teal-500/12 dark:hover:bg-teal-400/18',
    focusBorder: 'focus:border-[#0D9488] dark:focus:border-[#14B8A6]',
    refBadgeBg: 'bg-teal-100 dark:bg-teal-500/18',
    refBadgeText: 'text-teal-950 dark:text-teal-200',
    refBadgeBorder: 'border-teal-600/35 dark:border-teal-400/30',
    refInput:
      'border-teal-700/35 dark:border-teal-400/35 bg-gradient-to-br from-[#0D9488] to-[#0F766E] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-teal-100 border-teal-600/35 text-teal-950 dark:bg-teal-500/18 dark:border-teal-400/30 dark:text-teal-200',
    thumbnailBorder:
      'border-teal-600/35 dark:border-teal-400/35 hover:border-[#0D9488] dark:hover:border-[#14B8A6]',
    dividerBar:
      'border-[#115E59] dark:border-teal-400/35 bg-gradient-to-r from-[#0F766E] to-[#0D9488] dark:from-[#134E4A] dark:to-[#0F766E]',
    dividerBg:
      'bg-gradient-to-r from-[#0F766E] to-[#0D9488] dark:from-[#134E4A] dark:to-[#0F766E]',
    dividerBorder: 'border-[#115E59] dark:border-teal-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#0D9488',
  },
  emerald: {
    id: 'emerald',
    label: 'Pine Emerald',
    swatchBg: 'bg-gradient-to-br from-[#16A34A] to-[#15803D] dark:from-[#059669] dark:to-[#047857]',
    barFill: 'bg-gradient-to-r from-[#16A34A] to-[#15803D] dark:from-[#059669] dark:to-[#047857]',
    rowLeftBorder: 'border-l-[#16A34A] dark:border-l-[#10B981]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-emerald-600/30 hover:border-emerald-600/60 dark:border-emerald-400/28 dark:hover:border-emerald-400/55',
    rowActiveBorder:
      'border-emerald-600/70 dark:border-emerald-400/65 ring-1 ring-emerald-600/30 dark:ring-emerald-400/30 shadow-sm',
    connectorBorder: 'border-emerald-600/45 dark:border-emerald-400/45',
    dragHoverBg: 'hover:bg-emerald-500/12 dark:hover:bg-emerald-400/18',
    focusBorder: 'focus:border-[#16A34A] dark:focus:border-[#10B981]',
    refBadgeBg: 'bg-emerald-100 dark:bg-emerald-500/18',
    refBadgeText: 'text-emerald-950 dark:text-emerald-200',
    refBadgeBorder: 'border-emerald-600/35 dark:border-emerald-400/30',
    refInput:
      'border-emerald-700/35 dark:border-emerald-400/35 bg-gradient-to-br from-[#16A34A] to-[#15803D] dark:from-[#059669] dark:to-[#047857] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-emerald-100 border-emerald-600/35 text-emerald-950 dark:bg-emerald-500/18 dark:border-emerald-400/30 dark:text-emerald-200',
    thumbnailBorder:
      'border-emerald-600/35 dark:border-emerald-400/35 hover:border-[#16A34A] dark:hover:border-[#10B981]',
    dividerBar:
      'border-[#166534] dark:border-emerald-400/35 bg-gradient-to-r from-[#15803D] to-[#16A34A] dark:from-[#064E3B] dark:to-[#047857]',
    dividerBg:
      'bg-gradient-to-r from-[#15803D] to-[#16A34A] dark:from-[#064E3B] dark:to-[#047857]',
    dividerBorder: 'border-[#166534] dark:border-emerald-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#16A34A',
  },
  amber: {
    id: 'amber',
    label: 'Burnt Amber',
    swatchBg: 'bg-gradient-to-br from-[#B45309] to-[#92400E]',
    barFill: 'bg-gradient-to-r from-[#D97706] to-[#B45309]',
    rowLeftBorder: 'border-l-[#B45309] dark:border-l-[#D97706]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-amber-700/30 hover:border-amber-700/60 dark:border-amber-400/28 dark:hover:border-amber-400/55',
    rowActiveBorder:
      'border-amber-700/70 dark:border-amber-400/65 ring-1 ring-amber-600/30 dark:ring-amber-400/30 shadow-sm',
    connectorBorder: 'border-amber-600/45 dark:border-amber-400/45',
    dragHoverBg: 'hover:bg-amber-500/12 dark:hover:bg-amber-400/18',
    focusBorder: 'focus:border-[#B45309] dark:focus:border-[#D97706]',
    refBadgeBg: 'bg-amber-100 dark:bg-amber-500/18',
    refBadgeText: 'text-amber-950 dark:text-amber-200',
    refBadgeBorder: 'border-amber-700/35 dark:border-amber-400/30',
    refInput:
      'border-amber-800/35 dark:border-amber-400/35 bg-gradient-to-br from-[#B45309] to-[#92400E] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-amber-100 border-amber-700/35 text-amber-950 dark:bg-amber-500/18 dark:border-amber-400/30 dark:text-amber-200',
    thumbnailBorder:
      'border-amber-700/35 dark:border-amber-400/35 hover:border-[#B45309] dark:hover:border-[#D97706]',
    dividerBar:
      'border-[#78350F] dark:border-amber-400/35 bg-gradient-to-r from-[#92400E] to-[#B45309] dark:from-[#78350F] dark:to-[#92400E]',
    dividerBg:
      'bg-gradient-to-r from-[#92400E] to-[#B45309] dark:from-[#78350F] dark:to-[#92400E]',
    dividerBorder: 'border-[#78350F] dark:border-amber-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#B45309',
  },
  orange: {
    id: 'orange',
    label: 'Terracotta',
    swatchBg: 'bg-gradient-to-br from-[#EA580C] to-[#C2410C]',
    barFill: 'bg-gradient-to-r from-[#EA580C] to-[#C2410C]',
    rowLeftBorder: 'border-l-[#EA580C] dark:border-l-[#EA580C]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-orange-600/30 hover:border-orange-600/60 dark:border-orange-400/28 dark:hover:border-orange-400/55',
    rowActiveBorder:
      'border-orange-600/70 dark:border-orange-400/65 ring-1 ring-orange-600/30 dark:ring-orange-400/30 shadow-sm',
    connectorBorder: 'border-orange-600/45 dark:border-orange-400/45',
    dragHoverBg: 'hover:bg-orange-500/12 dark:hover:bg-orange-400/18',
    focusBorder: 'focus:border-[#EA580C] dark:focus:border-[#FB923C]',
    refBadgeBg: 'bg-orange-100 dark:bg-orange-500/18',
    refBadgeText: 'text-orange-950 dark:text-orange-200',
    refBadgeBorder: 'border-orange-600/35 dark:border-orange-400/30',
    refInput:
      'border-orange-700/35 dark:border-orange-400/35 bg-gradient-to-br from-[#EA580C] to-[#C2410C] dark:from-[#C2410C] dark:to-[#9A3412] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-orange-100 border-orange-600/35 text-orange-950 dark:bg-orange-500/18 dark:border-orange-400/30 dark:text-orange-200',
    thumbnailBorder:
      'border-orange-600/35 dark:border-orange-400/35 hover:border-[#EA580C] dark:hover:border-[#FB923C]',
    dividerBar:
      'border-[#9A3412] dark:border-orange-400/35 bg-gradient-to-r from-[#C2410C] to-[#EA580C] dark:from-[#7C2D12] dark:to-[#9A3412]',
    dividerBg:
      'bg-gradient-to-r from-[#C2410C] to-[#EA580C] dark:from-[#7C2D12] dark:to-[#9A3412]',
    dividerBorder: 'border-[#9A3412] dark:border-orange-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#EA580C',
  },
  rose: {
    id: 'rose',
    label: 'Crimson Rose',
    swatchBg: 'bg-gradient-to-br from-[#E11D48] to-[#BE123C]',
    barFill: 'bg-gradient-to-r from-[#E11D48] to-[#BE123C]',
    rowLeftBorder: 'border-l-[#E11D48] dark:border-l-[#F43F5E]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-rose-600/30 hover:border-rose-600/60 dark:border-rose-400/28 dark:hover:border-rose-400/55',
    rowActiveBorder:
      'border-rose-600/70 dark:border-rose-400/65 ring-1 ring-rose-600/30 dark:ring-rose-400/30 shadow-sm',
    connectorBorder: 'border-rose-600/45 dark:border-rose-400/45',
    dragHoverBg: 'hover:bg-rose-500/12 dark:hover:bg-rose-400/18',
    focusBorder: 'focus:border-[#E11D48] dark:focus:border-[#F43F5E]',
    refBadgeBg: 'bg-rose-100 dark:bg-rose-500/18',
    refBadgeText: 'text-rose-950 dark:text-rose-200',
    refBadgeBorder: 'border-rose-600/35 dark:border-rose-400/30',
    refInput:
      'border-rose-700/35 dark:border-rose-400/35 bg-gradient-to-br from-[#E11D48] to-[#BE123C] dark:from-[#BE123C] dark:to-[#9F1239] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-rose-100 border-rose-600/35 text-rose-950 dark:bg-rose-500/18 dark:border-rose-400/30 dark:text-rose-200',
    thumbnailBorder:
      'border-rose-600/35 dark:border-rose-400/35 hover:border-[#E11D48] dark:hover:border-[#F43F5E]',
    dividerBar:
      'border-[#9F1239] dark:border-rose-400/35 bg-gradient-to-r from-[#BE123C] to-[#E11D48] dark:from-[#7F1D3A] dark:to-[#9F1239]',
    dividerBg:
      'bg-gradient-to-r from-[#BE123C] to-[#E11D48] dark:from-[#7F1D3A] dark:to-[#9F1239]',
    dividerBorder: 'border-[#9F1239] dark:border-rose-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#E11D48',
  },
  violet: {
    id: 'violet',
    label: 'Royal Violet',
    swatchBg: 'bg-gradient-to-br from-[#9333EA] to-[#6D28D9]',
    barFill: 'bg-gradient-to-r from-[#9333EA] to-[#6D28D9]',
    rowLeftBorder: 'border-l-[#9333EA] dark:border-l-[#8B5CF6]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-violet-600/30 hover:border-violet-600/60 dark:border-violet-400/28 dark:hover:border-violet-400/55',
    rowActiveBorder:
      'border-violet-600/70 dark:border-violet-400/65 ring-1 ring-violet-600/30 dark:ring-violet-400/30 shadow-sm',
    connectorBorder: 'border-violet-600/45 dark:border-violet-400/45',
    dragHoverBg: 'hover:bg-violet-500/12 dark:hover:bg-violet-400/18',
    focusBorder: 'focus:border-[#9333EA] dark:focus:border-[#8B5CF6]',
    refBadgeBg: 'bg-violet-100 dark:bg-violet-500/18',
    refBadgeText: 'text-violet-950 dark:text-violet-200',
    refBadgeBorder: 'border-violet-600/35 dark:border-violet-400/30',
    refInput:
      'border-violet-700/35 dark:border-violet-400/35 bg-gradient-to-br from-[#9333EA] to-[#6D28D9] dark:from-[#7C3AED] dark:to-[#6D28D9] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-violet-100 border-violet-600/35 text-violet-950 dark:bg-violet-500/18 dark:border-violet-400/30 dark:text-violet-200',
    thumbnailBorder:
      'border-violet-600/35 dark:border-violet-400/35 hover:border-[#9333EA] dark:hover:border-[#8B5CF6]',
    dividerBar:
      'border-[#5B21B6] dark:border-violet-400/35 bg-gradient-to-r from-[#6D28D9] to-[#9333EA] dark:from-[#4C1D95] dark:to-[#6D28D9]',
    dividerBg:
      'bg-gradient-to-r from-[#6D28D9] to-[#9333EA] dark:from-[#4C1D95] dark:to-[#6D28D9]',
    dividerBorder: 'border-[#5B21B6] dark:border-violet-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#9333EA',
  },
  slate: {
    id: 'slate',
    label: 'Graphite',
    swatchBg: 'bg-gradient-to-br from-[#475569] to-[#334155]',
    barFill: 'bg-gradient-to-r from-[#475569] to-[#334155]',
    rowLeftBorder: 'border-l-[#475569] dark:border-l-[#64748B]',
    rowBg:
      'bg-white hover:bg-[#FAFBFD] dark:bg-[var(--color-surface)] dark:hover:bg-[var(--color-surface-elevated)]',
    rowActiveBg: 'bg-white dark:bg-[var(--color-surface-elevated)]',
    rowBorder:
      'border-slate-600/30 hover:border-slate-600/60 dark:border-slate-400/28 dark:hover:border-slate-400/55',
    rowActiveBorder:
      'border-slate-600/70 dark:border-slate-400/65 ring-1 ring-slate-600/30 dark:ring-slate-400/30 shadow-sm',
    connectorBorder: 'border-slate-600/45 dark:border-slate-400/45',
    dragHoverBg: 'hover:bg-slate-500/12 dark:hover:bg-slate-400/18',
    focusBorder: 'focus:border-[#475569] dark:focus:border-[#64748B]',
    refBadgeBg: 'bg-slate-200/80 dark:bg-slate-500/18',
    refBadgeText: 'text-slate-950 dark:text-slate-200',
    refBadgeBorder: 'border-slate-600/35 dark:border-slate-400/30',
    refInput:
      'border-slate-700/35 dark:border-slate-400/35 bg-gradient-to-br from-[#475569] to-[#334155] text-white placeholder:text-white/95 focus:brightness-110',
    pillBadge:
      'bg-slate-200/80 border-slate-600/35 text-slate-950 dark:bg-slate-500/18 dark:border-slate-400/30 dark:text-slate-200',
    thumbnailBorder:
      'border-slate-600/35 dark:border-slate-400/35 hover:border-[#475569] dark:hover:border-[#64748B]',
    dividerBar:
      'border-[#1E293B] dark:border-slate-400/35 bg-gradient-to-r from-[#334155] to-[#475569] dark:from-[#1E293B] dark:to-[#334155]',
    dividerBg:
      'bg-gradient-to-r from-[#334155] to-[#475569] dark:from-[#1E293B] dark:to-[#334155]',
    dividerBorder: 'border-[#1E293B] dark:border-slate-400/35',
    dividerText: 'text-white dark:text-white',
    hex: '#475569',
  },
};

export const ITEM_COLOR_LIST: readonly ItemColorTokens[] = ITEM_COLOR_IDS.map(
  (id) => ITEM_COLOR_PALETTE[id],
);

export function getItemColorTokens(color: ItemColorId | undefined | null): ItemColorTokens {
  if (color && color in ITEM_COLOR_PALETTE) {
    return ITEM_COLOR_PALETTE[color];
  }
  return ITEM_COLOR_PALETTE.sky;
}
