import type { MouseEvent } from 'react';
import { ArrowDown, ArrowUp, Check, GripVertical, Trash2 } from 'lucide-react';
import type {
  SiPressureUnit,
  UnitSystem,
  WorkspaceDividerItem,
  WorkspaceDividerResult,
} from '../../types';
import { ITEM_COLOR_LIST, getItemColorTokens } from '../../data';
import {
  headToDisplay,
  headUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
} from '../../engine';

export interface DividerRowProps {
  item: WorkspaceDividerItem;
  result: WorkspaceDividerResult;
  unitSystem: UnitSystem;
  siPressureUnit?: SiPressureUnit;
  isActive: boolean;
  isSelected: boolean;
  isDragging?: boolean;
  dragDisabled?: boolean;
  dragDisabledReason?: string;
  dimmedForLinkPicker?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onFocus: () => void;
  onToggleSelect: (event: MouseEvent) => void;
  onUpdate: (patch: Partial<Omit<WorkspaceDividerItem, 'kind' | 'id'>>) => void;
  onDelete: () => void;
  onMove: (direction: 'UP' | 'DOWN') => void;
}

export function DividerRow({
  item,
  result,
  unitSystem,
  siPressureUnit = 'kPa',
  isActive,
  isSelected,
  isDragging = false,
  dragDisabled = false,
  dragDisabledReason,
  dimmedForLinkPicker = false,
  canMoveUp,
  canMoveDown,
  onFocus,
  onToggleSelect,
  onUpdate,
  onDelete,
  onMove,
}: DividerRowProps) {
  const palette = getItemColorTokens(item.color);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const dpDisplay = pressureToDisplay(result.subtotalDpPa, unitSystem, siPressureUnit);
  const headDisplay = headToDisplay(result.subtotalHeadM, unitSystem);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const headUnit = headUnitLabel(unitSystem);

  return (
    <div
      onMouseDown={onFocus}
      className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-2.5 py-2 backdrop-blur-md transition-all shadow-[0_2px_8px_rgba(15,23,42,0.06)] dark:shadow-[0_3px_12px_rgba(0,0,0,0.4)] ${palette.dividerBar} ${
        isDragging ? 'opacity-45' : dimmedForLinkPicker ? 'opacity-45' : ''
      } ${
        isSelected
          ? 'ring-2 ring-[var(--accent-ring)]'
          : isActive
            ? 'ring-1 ring-[var(--color-border)]'
            : ''
      }`}
    >
      {/* Left: Drag Handle + Checkbox + Color dot + Inline-editable Title */}
      <div className="flex items-center gap-1.5 min-w-[160px] flex-1">
        <span
          data-drag-handle="true"
          aria-disabled={dragDisabled || undefined}
          title={
            dragDisabled
              ? (dragDisabledReason ?? 'Clear filter or reset sort to Workspace Order to drag-reorder')
              : 'Drag to reorder'
          }
          aria-label="Drag to reorder"
          className={`touch-none flex h-6 w-4 shrink-0 items-center justify-center rounded-md transition ${
            dragDisabled
              ? 'text-white/40 cursor-not-allowed'
              : 'text-white/80 hover:bg-white/15 hover:text-white cursor-grab active:cursor-grabbing'
          }`}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </span>

        <button
          type="button"
          role="checkbox"
          aria-checked={isSelected}
          aria-label={`Select divider ${item.title || 'Section'}`}
          title="Select divider (Shift+Click for range)"
          onMouseDown={(e) => {
            if (e.shiftKey) e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(e);
          }}
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
            isSelected
              ? 'border-white bg-white text-slate-900 shadow-xs'
              : 'border-white/55 bg-black/20 hover:border-white'
          }`}
        >
          {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
        </button>

        <span className={`h-2.5 w-2.5 rounded-full shrink-0 ring-2 ring-white/80 ${palette.swatchBg}`} />
        <input
          type="text"
          value={item.title}
          onChange={(e) => onUpdate({ title: e.target.value })}
          placeholder="Division title (e.g. Ground Floor, Riser)..."
          aria-label="Division Title"
          className={`min-w-[120px] flex-1 rounded-lg border border-transparent hover:border-white/35 focus:border-white/50 bg-transparent focus:bg-black/20 px-2 py-0.5 text-xs font-bold uppercase tracking-wider placeholder:text-white/75 focus:outline-none focus:ring-2 focus:ring-white/30 ${palette.dividerText}`}
        />
      </div>

      {/* Center: Compact 10-Color Dot Picker */}
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Divider color">
        {ITEM_COLOR_LIST.map((c) => {
          const selected = c.id === item.color;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onUpdate({ color: c.id })}
              title={c.label}
              aria-label={`Divider color ${c.label}`}
              aria-checked={selected}
              role="radio"
              className={`h-3.5 w-3.5 rounded-full transition cursor-pointer ${c.swatchBg} ${
                selected
                  ? 'ring-2 ring-white ring-offset-1 ring-offset-black/40 scale-115 opacity-100'
                  : 'opacity-80 hover:opacity-100 ring-1 ring-white/30'
              }`}
            />
          );
        })}
      </div>

      {/* Right: Division Subtotal + Move/Delete */}
      <div className="flex items-center gap-2 ml-auto shrink-0">
        <div className="flex items-center gap-1.5 rounded-xl bg-black/25 border border-white/25 text-white px-2.5 py-0.5 text-xs shadow-2xs">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-white/85">
            Subtotal (<span className="eng-num">{result.itemCount}</span>{' '}
            {result.itemCount === 1 ? 'item' : 'items'})
          </span>
          <span className="eng-num font-bold text-white">
            {dpDisplay.toFixed(dpDecimals)} {dpUnit}
          </span>
          <span className="text-white/50">/</span>
          <span className="eng-num font-semibold text-white">
            {headDisplay.toFixed(2)} {headUnit}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onMove('UP')}
            disabled={!canMoveUp}
            title="Move up"
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove('DOWN')}
            disabled={!canMoveDown}
            title="Move down"
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete divider"
            className="rounded-lg p-1 text-white/80 hover:bg-rose-950/35 hover:text-rose-200 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
