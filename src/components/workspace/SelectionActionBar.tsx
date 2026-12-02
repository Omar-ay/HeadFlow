import {
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  ClipboardPaste,
  CopyPlus,
  Link2,
  Snowflake,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { SiPressureUnit, UnitSystem } from '../../types';
import {
  headToDisplay,
  headUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
} from '../../engine';
import { ShineBorder } from '../magicui';

export interface SelectionActionBarProps {
  selectedCount: number;
  selectedNonDividerCount: number;
  selectedFrozenCount: number;
  selectedUnfrozenPipeCount: number;
  linkableCount: number;
  canLinkToAnyParent: boolean;
  isLinkPickerActive: boolean;
  totalDpPa: number;
  totalHeadM: number;
  unitSystem: UnitSystem;
  siPressureUnit?: SiPressureUnit;
  clipboardCount: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  shouldUnfreezeAll: boolean;
  onStartLinkPicker: () => void;
  onCancelLinkPicker: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAutoSizeSelectedPipes: () => void;
  onToggleFreeze: () => void;
  onDelete: () => void;
  onClear: () => void;
}

export function SelectionActionBar({
  selectedCount,
  selectedNonDividerCount,
  selectedFrozenCount,
  selectedUnfrozenPipeCount,
  linkableCount,
  canLinkToAnyParent,
  isLinkPickerActive,
  totalDpPa,
  totalHeadM,
  unitSystem,
  siPressureUnit = 'kPa',
  clipboardCount,
  canMoveUp,
  canMoveDown,
  shouldUnfreezeAll,
  onStartLinkPicker,
  onCancelLinkPicker,
  onCopy,
  onPaste,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onAutoSizeSelectedPipes,
  onToggleFreeze,
  onDelete,
  onClear,
}: SelectionActionBarProps) {
  if (selectedCount <= 0) return null;

  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const headUnit = headUnitLabel(unitSystem);
  const dpDisplay = pressureToDisplay(totalDpPa, unitSystem, siPressureUnit);
  const headDisplay = headToDisplay(totalHeadM, unitSystem);

  return (
    <div
      role="region"
      aria-label="Selection actions and pressure drop summary"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-[1220px] -translate-x-1/2"
    >
      <div className="relative overflow-hidden rounded-[22px] bg-[var(--surface-glass)] backdrop-blur-2xl backdrop-saturate-180 border border-[var(--color-border)] px-3.5 py-2.5 text-[var(--color-foreground)] shadow-[0_16px_44px_rgba(0,0,0,0.16)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.65)]">
        <ShineBorder
          borderWidth={1.5}
          duration={14}
          shineColor={['var(--accent-primary)', 'var(--accent-secondary)', 'var(--accent-primary)']}
          className="pointer-events-none"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Selected Count + Live Summed Total ΔP & Head */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="theme-accent-pill eng-num inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold">
              {selectedCount} selected
            </span>

            <div className="flex items-baseline gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 py-1 text-xs">
              <span className="text-[11px] font-medium text-[var(--color-muted)]">
                Total ΔP:
              </span>
              <span className="eng-num font-bold text-[var(--accent-primary)]">
                {dpDisplay.toFixed(dpDecimals)} {dpUnit}
              </span>
              <span className="eng-num text-[11px] font-semibold text-[var(--color-foreground)]/85">
                ({headDisplay.toFixed(2)} {headUnit})
              </span>
              {selectedFrozenCount > 0 && (
                <span
                  className="eng-num ml-1 inline-flex items-center gap-0.5 rounded-full border border-cyan-500/35 bg-cyan-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-cyan-400/40 dark:bg-cyan-400/15 dark:text-cyan-300"
                  title="Frozen items contribute 0 to totals"
                >
                  <Snowflake className="h-2.5 w-2.5" />
                  {selectedFrozenCount} frozen
                </span>
              )}
            </div>
          </div>

          {/* Right: Bulk Actions */}
          <div className="flex flex-wrap items-center gap-1">
            {linkableCount > 0 && (
              <button
                type="button"
                disabled={!isLinkPickerActive && !canLinkToAnyParent}
                onClick={isLinkPickerActive ? onCancelLinkPicker : onStartLinkPicker}
                title={
                  isLinkPickerActive
                    ? 'Cancel parent selection (Esc)'
                    : canLinkToAnyParent
                      ? `Link ${linkableCount} selected ${linkableCount === 1 ? 'item' : 'items'} to a parent Pipe or Equipment`
                      : 'No eligible parent Pipe or Equipment available'
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed ${
                  isLinkPickerActive
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25 dark:border-emerald-400/60 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:border-emerald-500/50 hover:bg-emerald-500/18 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:border-emerald-400/60 dark:hover:bg-emerald-500/25'
                }`}
              >
                <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{isLinkPickerActive ? 'Cancel Link' : 'Link'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCopy}
              title="Copy selected items"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] cursor-pointer"
            >
              <ClipboardCopy className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Copy</span>
            </button>

            {clipboardCount > 0 && (
              <button
                type="button"
                onClick={onPaste}
                title={`Paste ${clipboardCount} copied item${clipboardCount === 1 ? '' : 's'} after selection`}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105 cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span className="eng-num">Paste ({clipboardCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate selected items"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] cursor-pointer"
            >
              <CopyPlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span className="hidden sm:inline">Duplicate</span>
            </button>

            <div className="mx-0.5 inline-flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] p-0.5">
              <button
                type="button"
                onClick={onMoveUp}
                disabled={!canMoveUp}
                title="Move selected up"
                aria-label="Move selected up"
                className="rounded-lg p-1 text-[var(--color-foreground)]/85 transition hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--accent-primary)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onMoveDown}
                disabled={!canMoveDown}
                title="Move selected down"
                aria-label="Move selected down"
                className="rounded-lg p-1 text-[var(--color-foreground)]/85 transition hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--accent-primary)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {selectedUnfrozenPipeCount > 0 && (
              <button
                type="button"
                onClick={onAutoSizeSelectedPipes}
                title={`Auto-size ${selectedUnfrozenPipeCount} selected pipe${selectedUnfrozenPipeCount === 1 ? '' : 's'}`}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Auto-Size</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleFreeze}
              disabled={selectedNonDividerCount === 0}
              title={
                shouldUnfreezeAll
                  ? 'Unfreeze selected items'
                  : 'Freeze selected items (exclude from totals)'
              }
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed ${
                shouldUnfreezeAll
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-800 hover:bg-cyan-500/25 dark:border-cyan-400/50 dark:bg-cyan-500/20 dark:text-cyan-200 dark:hover:bg-cyan-500/30'
                  : 'border-[var(--color-border)] bg-[var(--color-input-bg)] text-[var(--color-foreground)] hover:border-cyan-500/40 hover:bg-cyan-500/10 hover:text-cyan-800 dark:hover:border-cyan-400/50 dark:hover:bg-cyan-500/15 dark:hover:text-cyan-200'
              }`}
            >
              <Snowflake className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>{shouldUnfreezeAll ? 'Unfreeze' : 'Freeze'}</span>
            </button>

            <button
              type="button"
              onClick={onDelete}
              title="Delete selected items (Delete)"
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/20 hover:text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 dark:hover:text-rose-200 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>

            <button
              type="button"
              onClick={onClear}
              title="Clear selection (Esc)"
              aria-label="Clear selection"
              className="ml-0.5 rounded-xl p-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
