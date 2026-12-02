import { useMemo, useState, type MouseEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CornerDownRight,
  GripVertical,
  Link2,
  PackagePlus,
  Snowflake,
  Trash2,
  Unlink,
} from 'lucide-react';
import type {
  EquipmentCategory,
  EquipmentLossMode,
  HookupKitId,
  ItemColorId,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
  SiFlowUnit,
  SiPressureUnit,
  UnitSystem,
  WorkspaceEquipmentItem,
  WorkspaceEquipmentResult,
} from '../../types';
import {
  formatPipeSizeLabel,
  getAvailableSizesForMaterial,
  getHookupKitForCategory,
  getItemColorTokens,
} from '../../data';
import {
  flowFromDisplay,
  flowToDisplay,
  flowUnitLabel,
  headToDisplay,
  headUnitLabel,
  paToHeadM,
  pressureDecimals,
  pressureFromDisplay,
  pressureToDisplay,
  pressureUnitLabel,
} from '../../engine';
import { EQUIPMENT_CATEGORIES, EQUIPMENT_CATEGORY_MAP } from '../circuit/equipmentCategories';
import { NumericInput } from '../common';
import type { ParentOption } from './parentOptions';

export interface EquipmentItemRowProps {
  item: WorkspaceEquipmentItem;
  result: WorkspaceEquipmentResult;
  parentOptions: readonly ParentOption[];
  fluid: ResolvedFluid;
  defaultMaterialId: PipeMaterialId;
  unitSystem: UnitSystem;
  siFlowUnit: SiFlowUnit;
  siPressureUnit?: SiPressureUnit;
  colorId?: ItemColorId;
  parentColorId?: ItemColorId;
  nestingDepth?: number;
  isActive: boolean;
  isSelected: boolean;
  isDragging?: boolean;
  dragDisabled?: boolean;
  dragDisabledReason?: string;
  linkPickerState?: 'eligible' | 'ineligible' | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onFocus: () => void;
  onToggleSelect: (event: MouseEvent) => void;
  onToggleFreeze: () => void;
  onPickAsLinkParent?: () => void;
  onFocusParent: (parentId: string) => void;
  onUpdate: (patch: Partial<Omit<WorkspaceEquipmentItem, 'kind' | 'id'>>) => void;
  onLinkParent: (parentId: string | null) => void;
  onUnlink: () => void;
  onOpenHookupKit: (kitId: HookupKitId, tag: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: 'UP' | 'DOWN') => void;
}

export function EquipmentItemRow({
  item,
  result,
  parentOptions,
  fluid,
  defaultMaterialId,
  unitSystem,
  siFlowUnit,
  siPressureUnit = 'kPa',
  colorId = 'violet',
  parentColorId = 'sky',
  nestingDepth = 0,
  isActive,
  isSelected,
  isDragging = false,
  dragDisabled = false,
  dragDisabledReason,
  linkPickerState = null,
  canMoveUp,
  canMoveDown,
  onFocus,
  onToggleSelect,
  onToggleFreeze,
  onPickAsLinkParent,
  onFocusParent,
  onUpdate,
  onLinkParent,
  onUnlink,
  onOpenHookupKit,
  onDuplicate,
  onDelete,
  onMove,
}: EquipmentItemRowProps) {
  const [expanded, setExpanded] = useState(false);

  const color = getItemColorTokens(colorId);
  const solidBtnText = 'text-white';
  const parentColor = getItemColorTokens(parentColorId);
  const isFrozen = Boolean(item.frozen || result.isFrozen);
  const isLinkEligible = linkPickerState === 'eligible';
  const isLinkIneligible = linkPickerState === 'ineligible';
  const catMeta = EQUIPMENT_CATEGORY_MAP[item.category];
  const hookupKit = getHookupKitForCategory(item.category);
  const isLinked = Boolean(result.parentId);

  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const headUnit = headUnitLabel(unitSystem);
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);

  const pipeParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'PIPE'),
    [parentOptions],
  );
  const equipmentParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'EQUIPMENT' && p.id !== item.id),
    [parentOptions, item.id],
  );

  const availableSizes = useMemo(
    () => getAvailableSizesForMaterial(defaultMaterialId),
    [defaultMaterialId],
  );

  const previewDpPa = isFrozen ? result.effectiveQuantity * result.unitDpPa : result.totalDpPa;
  const previewHeadM = isFrozen ? paToHeadM(previewDpPa, fluid.densityKgM3) : result.totalHeadM;
  const dpDisplay = pressureToDisplay(previewDpPa, unitSystem, siPressureUnit);
  const headDisplay = headToDisplay(previewHeadM, unitSystem);
  const needsSubmittalHighlight =
    Boolean(item.needsSubmittalInput) &&
    item.mode === 'DATASHEET_DP' &&
    (item.datasheetDpPa ?? 0) === 0;

  const indentClass = isLinked ? (nestingDepth >= 2 ? 'relative ml-12' : 'relative ml-7') : '';
  const parentKindLabel = result.parentKind === 'EQUIPMENT' ? 'equipment' : 'pipe';

  return (
    <div className={indentClass}>
      {isLinked && result.parentId && (
        <>
          <div
            className={`pointer-events-none absolute -left-4 -top-1.5 w-3.5 h-[calc(50%+0.375rem)] border-l-2 border-b-2 rounded-bl-lg ${color.connectorBorder}`}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnlink();
            }}
            onMouseDown={(e) => e.stopPropagation()}
            title={`Unlink from ${result.parentRef ?? 'parent'} (moves right after parent group)`}
            aria-label={`Unlink from ${result.parentRef ?? 'parent'}`}
            className="absolute -left-[25px] top-1/2 z-10 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] shadow-xs transition hover:border-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:border-rose-500/70 dark:hover:bg-rose-950/90 dark:hover:text-rose-300 cursor-pointer"
          >
            <Unlink className="h-2.5 w-2.5" />
          </button>
        </>
      )}

      <div
        onMouseDown={onFocus}
        className={`rounded-2xl border border-l-[5px] ${color.rowLeftBorder} transition-all shadow-[0_2px_8px_rgba(15,23,42,0.07)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45)] ${
          isDragging ? 'opacity-45' : isLinkIneligible ? 'opacity-45' : isFrozen ? 'opacity-65' : ''
        } ${
          isLinkEligible
            ? 'border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/80 dark:ring-emerald-400/80 shadow-md cursor-pointer'
            : isSelected
              ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-ring)]'
              : isFrozen
                ? 'border-cyan-400/70 dark:border-cyan-500/45 ring-1 ring-cyan-400/35 dark:ring-cyan-500/30'
                : isActive
                  ? color.rowActiveBorder
                  : color.rowBorder
        } ${
          isFrozen
            ? 'bg-[var(--color-surface-elevated)]/85'
            : isActive
              ? color.rowActiveBg
              : color.rowBg
        }`}
      >
        {/* Compact 1-Row Primary Strip */}
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 px-2.5 py-1.5">
          {/* Drag Handle + Selection Checkbox */}
          <span
            data-drag-handle="true"
            aria-disabled={dragDisabled || undefined}
            title={
              dragDisabled
                ? (dragDisabledReason ?? 'Clear filter or reset sort to Workspace Order to drag-reorder')
                : isLinked
                  ? 'Drag to reorder within parent group'
                  : 'Drag to reorder'
            }
            aria-label="Drag to reorder"
            className={`touch-none flex h-6 w-4 shrink-0 items-center justify-center rounded-md transition ${
              dragDisabled
                ? 'text-[var(--color-muted)] opacity-40 cursor-not-allowed'
                : `text-[var(--color-muted)] hover:text-[var(--color-foreground)] cursor-grab active:cursor-grabbing ${color.dragHoverBg}`
            }`}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>

          <button
            type="button"
            role="checkbox"
            aria-checked={isSelected}
            aria-label={`Select equipment ${item.name || result.effectiveRef}`}
            title="Select item (Shift+Click for range)"
            onMouseDown={(e) => {
              if (e.shiftKey) e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(e);
            }}
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
              isSelected
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)] shadow-xs'
                : 'border-slate-300/90 dark:border-white/[0.18] bg-white/95 dark:bg-[var(--color-input-bg)] hover:border-[var(--accent-primary)]'
            }`}
          >
            {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
          </button>

          {/* Ref Input */}
          <input
            type="text"
            value={item.refName}
            onChange={(e) => onUpdate({ refName: e.target.value })}
            placeholder={result.effectiveRef}
            aria-label="Equipment Reference"
            title="Reference tag (leave blank for auto)"
            className={`eng-num w-14 shrink-0 rounded-lg border px-1.5 py-1 text-center text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${color.refInput}`}
          />

          {/* Equipment Name */}
          <input
            type="text"
            value={item.name}
            onChange={(e) => onUpdate({ name: e.target.value })}
            placeholder={catMeta.defaultName}
            aria-label="Equipment Name"
            className="min-w-[110px] flex-1 rounded-lg border border-transparent hover:border-slate-300/90 dark:hover:border-white/[0.14] bg-transparent focus:bg-white dark:focus:bg-[var(--color-surface)] focus:border-[var(--accent-primary)] px-2 py-1 text-xs font-semibold text-[var(--color-foreground)] placeholder:text-[var(--color-foreground)]/55 focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] truncate"
          />

          {isLinkEligible && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPickAsLinkParent?.();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm transition hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
            >
              <Link2 className="h-3 w-3" />
              <span>Set as Parent</span>
            </button>
          )}

          {/* Category Pill */}
          <span
            className={`hidden sm:inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${catMeta.badgeClass}`}
          >
            {catMeta.shortLabel}
          </span>

          {isFrozen && (
            <span
              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-cyan-400/50 dark:border-cyan-500/40 bg-cyan-500/12 dark:bg-cyan-400/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-300"
              title="Excluded from totals"
            >
              <Snowflake className="h-2.5 w-2.5" />
              Frozen
            </span>
          )}

          {/* Qty */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="flex items-center gap-0.5" title="Quantity">
              <span className="text-[10px] font-semibold text-[var(--color-foreground)]/75">×</span>
              <NumericInput
                value={item.quantity}
                onChange={(v) => onUpdate({ quantity: Math.max(1, Math.round(v)) })}
                min={1}
                integerOnly
                ariaLabel="Equipment Quantity"
                className="w-10 rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
              />
            </div>
            {result.effectiveQuantity !== item.quantity && (
              <span
                className="eng-num shrink-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]"
                title={`${item.quantity} x ${result.parentQuantityMultiplier} (parent)`}
              >
                = {result.effectiveQuantity} total
              </span>
            )}
          </div>

          {/* Mode Toggle: ΔP | Kv | Cv */}
          <div className="inline-flex rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] p-0.5 shrink-0">
            {(
              [
                { id: 'DATASHEET_DP' as EquipmentLossMode, label: 'ΔP' },
                { id: 'KV' as EquipmentLossMode, label: 'Kv' },
                { id: 'CV' as EquipmentLossMode, label: 'Cv' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdate({ mode: m.id })}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                  item.mode === m.id
                    ? `${color.swatchBg} ${solidBtnText} shadow-xs`
                    : 'text-[var(--color-foreground)]/70 hover:text-[var(--color-foreground)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Inline Value Input */}
          <div className="flex items-center gap-1 shrink-0">
            {item.mode === 'DATASHEET_DP' && (
              <>
                <NumericInput
                  value={pressureToDisplay(item.datasheetDpPa ?? 0, unitSystem, siPressureUnit)}
                  onChange={(v) =>
                    onUpdate({
                      datasheetDpPa: pressureFromDisplay(
                        Math.max(0, v),
                        unitSystem,
                        siPressureUnit,
                      ),
                    })
                  }
                  min={0}
                  decimals={dpDecimals}
                  ariaLabel={`Datasheet ΔP (${dpUnit})`}
                  title={
                    needsSubmittalHighlight
                      ? 'Enter submittal ΔP'
                      : `Unit ΔP (${dpUnit})`
                  }
                  className={`w-[72px] rounded-lg border bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${
                    needsSubmittalHighlight
                      ? 'border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/35'
                      : 'border-slate-300/90 dark:border-white/[0.14]'
                  }`}
                />
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75 w-6">
                  {dpUnit}
                </span>
              </>
            )}

            {item.mode === 'KV' && (
              <>
                <NumericInput
                  value={result.equivalentKv ?? item.kv ?? 0}
                  onChange={(v) => onUpdate({ kv: Math.max(0, v), autoKv: false })}
                  min={0}
                  decimals={2}
                  ariaLabel="Valve Kv"
                  title={
                    item.autoKv
                      ? 'Auto-selected Kv by pipe size (edit to override)'
                      : 'Valve Kv'
                  }
                  className="w-[72px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                />
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75 w-6">
                  Kv
                </span>
              </>
            )}

            {item.mode === 'CV' && (
              <>
                <NumericInput
                  value={item.cv ?? 0}
                  onChange={(v) => onUpdate({ cv: Math.max(0, v) })}
                  min={0}
                  decimals={2}
                  ariaLabel="Valve Cv"
                  className="w-[72px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                />
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75 w-6">
                  Cv
                </span>
              </>
            )}
          </div>

          {/* Linked Parent Pill OR Inline Flow when Kv/Cv and Independent */}
          {isLinked && result.parentId ? (
            <button
              type="button"
              onClick={() => onFocusParent(result.parentId!)}
              title={`Linked to parent ${parentKindLabel} (click to jump, or use unlink button)`}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold hover:brightness-95 dark:hover:brightness-110 shrink-0 cursor-pointer transition ${parentColor.pillBadge}`}
            >
              <CornerDownRight className="h-3 w-3" />
              <span className="eng-num">{result.parentRef ?? 'Parent'}</span>
            </button>
          ) : item.mode !== 'DATASHEET_DP' ? (
            <div className="flex items-center gap-1 shrink-0" title={`Flow (${flowUnit})`}>
              <NumericInput
                value={flowToDisplay(item.flowM3s, unitSystem, siFlowUnit)}
                onChange={(v) =>
                  onUpdate({ flowM3s: flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit) })
                }
                min={0}
                decimals={2}
                ariaLabel={`Equipment Flow (${flowUnit})`}
                className="w-[62px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
              />
              <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">
                {flowUnit}
              </span>
            </div>
          ) : null}

          {/* Hookup Kit Trigger Pill (placed before dP/Head to keep right-side badges aligned) */}
          {hookupKit && (
            <button
              type="button"
              onClick={() => onOpenHookupKit(hookupKit.id, item.name)}
              title={`Add ${hookupKit.shortLabel}`}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition hover:brightness-95 dark:hover:brightness-110 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${color.pillBadge}`}
            >
              <PackagePlus className="h-3 w-3" />
              <span>+ Kit</span>
            </button>
          )}

          {/* Live Readouts: dP & Head */}
          <div
            className={`flex items-baseline gap-1.5 min-w-[122px] justify-end rounded-lg border px-2 py-0.5 shrink-0 text-xs ${
              isFrozen
                ? 'bg-[var(--color-surface-elevated)]/90 border-cyan-400/50 dark:border-cyan-500/35'
                : `${color.refBadgeBg} ${color.refBadgeBorder}`
            }`}
            title={
              isFrozen
                ? `Frozen preview: ${dpDisplay.toFixed(dpDecimals)} ${dpUnit} (${headDisplay.toFixed(2)} ${headUnit}) | Active contribution: 0`
                : undefined
            }
          >
            {isFrozen ? (
              <>
                <span className="eng-num text-[11px] font-medium line-through text-[var(--color-muted)]">
                  {dpDisplay.toFixed(dpDecimals)} {dpUnit}
                </span>
                <span className="eng-num text-[11px] font-bold text-cyan-700 dark:text-cyan-400">
                  0
                </span>
              </>
            ) : (
              <>
                <span className={`eng-num font-bold ${color.refBadgeText}`}>
                  {dpDisplay.toFixed(dpDecimals)}
                  <span className="ml-0.5 text-[10px] font-normal opacity-85">{dpUnit}</span>
                </span>
                <span className={`eng-num text-[11px] font-medium opacity-90 ${color.refBadgeText}`}>
                  {headDisplay.toFixed(2)} {headUnit}
                </span>
              </>
            )}
          </div>

          {/* Row Action Buttons */}
          <div className="flex items-center gap-0.5 ml-auto shrink-0">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                expanded
                  ? `border-transparent ${color.swatchBg} ${solidBtnText} shadow-xs`
                  : `border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 ${color.dragHoverBg}`
              }`}
              title="Toggle equipment details"
            >
              <span>Details</span>
              {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={onToggleFreeze}
              title={isFrozen ? 'Unfreeze item' : 'Freeze item (exclude from totals)'}
              aria-label={isFrozen ? 'Unfreeze item' : 'Freeze item'}
              aria-pressed={isFrozen}
              className={`rounded-lg p-1 transition cursor-pointer ${
                isFrozen
                  ? 'bg-cyan-500/15 text-cyan-700 ring-1 ring-cyan-500/40 hover:bg-cyan-500/25 dark:bg-cyan-400/20 dark:text-cyan-300 dark:ring-cyan-400/40 dark:hover:bg-cyan-400/30'
                  : 'text-[var(--color-muted)] hover:bg-cyan-500/10 dark:hover:bg-cyan-400/15 hover:text-cyan-700 dark:hover:text-cyan-300'
              }`}
            >
              <Snowflake className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate row"
              className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMove('UP')}
              disabled={!canMoveUp}
              title={
                isLinked && !canMoveUp
                  ? 'Unlink from parent to move outside parent group'
                  : 'Move up'
              }
              className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMove('DOWN')}
              disabled={!canMoveDown}
              title={
                isLinked && !canMoveDown
                  ? 'Unlink from parent to move outside parent group'
                  : 'Move down'
              }
              className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="Delete row"
              className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-rose-500/10 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Expandable Details Drawer */}
        {expanded && (
          <div
            className="border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)]/85 backdrop-blur-md px-3.5 py-3 rounded-b-2xl space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              {/* Category Selector */}
              <label className="lg:col-span-3 block text-xs">
                <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                  Category
                </span>
                <select
                  value={item.category}
                  onChange={(e) => onUpdate({ category: e.target.value as EquipmentCategory })}
                  className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
                >
                  {EQUIPMENT_CATEGORIES.map((c) => (
                    <option
                      key={c.id}
                      value={c.id}
                      className="bg-[var(--color-surface)] text-[var(--color-foreground)]"
                    >
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* Link to Parent */}
              <label className="lg:col-span-3 block text-xs">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[var(--color-foreground)]/85">
                  <Link2 className={`h-3 w-3 ${color.refBadgeText}`} />
                  Link to Parent
                </span>
                <select
                  value={item.parentId ?? ''}
                  onChange={(e) => onLinkParent(e.target.value || null)}
                  className="eng-num w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <option value="" className="bg-[var(--color-surface)] text-[var(--color-foreground)]">Independent</option>
                  {pipeParents.length > 0 && (
                    <optgroup label="Pipes" className="bg-[var(--color-surface)] text-[var(--color-foreground)]">
                      {pipeParents.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.ref} - {p.name || 'Pipe'} ({formatPipeSizeLabel(p.nps, unitSystem, 'mm')})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {equipmentParents.length > 0 && (
                    <optgroup label="Equipment" className="bg-[var(--color-surface)] text-[var(--color-foreground)]">
                      {equipmentParents.map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.ref} - {eq.name || 'Equipment'} ({formatPipeSizeLabel(eq.nps, unitSystem, 'mm')})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>

              {/* Independent Pipe Size & Flow */}
              {!isLinked && (
                <>
                  <label className="lg:col-span-2 block text-xs">
                    <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                      Pipe Size
                    </span>
                    <select
                      value={item.nps}
                      onChange={(e) => onUpdate({ nps: e.target.value as NominalPipeSize })}
                      className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] eng-num focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
                    >
                      {availableSizes.map((sz) => (
                        <option
                          key={sz}
                          value={sz}
                          className="bg-[var(--color-surface)] text-[var(--color-foreground)]"
                        >
                          {formatPipeSizeLabel(sz, unitSystem, 'mm')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="lg:col-span-2 block text-xs">
                    <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                      Flow ({flowUnit})
                    </span>
                    <NumericInput
                      value={flowToDisplay(item.flowM3s, unitSystem, siFlowUnit)}
                      onChange={(v) =>
                        onUpdate({
                          flowM3s: flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit),
                        })
                      }
                      min={0}
                      decimals={2}
                      ariaLabel="Equipment Flow"
                      className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                    />
                  </label>
                </>
              )}

              {/* Notes */}
              <label className={isLinked ? 'lg:col-span-6 block text-xs' : 'lg:col-span-2 block text-xs'}>
                <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                  Notes
                </span>
                <input
                  type="text"
                  value={item.notes ?? ''}
                  onChange={(e) => onUpdate({ notes: e.target.value })}
                  placeholder="Submittal notes..."
                  className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                />
              </label>
            </div>

            {/* Equivalent Cv / Kv + Hookup Kit Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--color-muted)] eng-num">
                {result.equivalentKv !== undefined && (
                  <span>
                    Kv = <strong className="text-[var(--color-foreground)]">{result.equivalentKv.toFixed(3)}</strong>
                  </span>
                )}
                {result.equivalentCv !== undefined && (
                  <span>
                    Cv = <strong className="text-[var(--color-foreground)]">{result.equivalentCv.toFixed(2)}</strong>
                  </span>
                )}
                {result.effectiveQuantity > 1 && (
                  <span>
                    Unit ΔP ={' '}
                    <strong className="text-[var(--color-foreground)]">
                      {pressureToDisplay(result.unitDpPa, unitSystem, siPressureUnit).toFixed(dpDecimals)}{' '}
                      {dpUnit}
                    </strong>
                  </span>
                )}
              </div>

              {hookupKit && (
                <button
                  type="button"
                  onClick={() => onOpenHookupKit(hookupKit.id, item.name)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition hover:brightness-95 cursor-pointer ${color.swatchBg} ${solidBtnText}`}
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  + {hookupKit.shortLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
