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
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Trash2,
  Unlink,
} from 'lucide-react';
import type {
  ButterflyOpeningAngle,
  ConnectionMode,
  EntranceProfile,
  FittingLossMode,
  ItemColorId,
  LiftCheckStyle,
  NominalPipeSize,
  ResolvedFluid,
  SiFlowUnit,
  SiPressureUnit,
  SwingCheckStyle,
  UnitSystem,
  WorkspaceFittingItem,
  WorkspaceFittingResult,
} from '../../types';
import {
  FITTINGS_CATALOG_MAP,
  REDUCER_ENLARGER_THETA_CHIPS_DEG,
  ROUNDED_ENTRANCE_K_TABLE,
  formatPipeSizeLabel,
  getAvailableButterflyAngles,
  getAvailableSizesForMaterial,
  getButterflyValveKv,
  getDefaultFittingValveKv,
  getItemColorTokens,
} from '../../data';
import { useProject } from '../../state';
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
import { NumericInput } from '../common';
import { FittingSchematicSvg } from '../fittings/FittingSchematicSvg';
import type { ParentOption } from './parentOptions';

export interface FittingItemRowProps {
  item: WorkspaceFittingItem;
  result: WorkspaceFittingResult;
  parentOptions: readonly ParentOption[];
  fluid: ResolvedFluid;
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
  dimmedForLinkPicker?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onFocus: () => void;
  onToggleSelect: (event: MouseEvent) => void;
  onToggleFreeze: () => void;
  onFocusParent: (parentId: string) => void;
  onUpdate: (patch: Partial<Omit<WorkspaceFittingItem, 'kind' | 'id'>>) => void;
  onLinkParent: (parentId: string | null) => void;
  onUnlink: () => void;
  onOpenVisualPicker: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: 'UP' | 'DOWN') => void;
}

export function FittingItemRow({
  item,
  result,
  parentOptions,
  fluid,
  unitSystem,
  siFlowUnit,
  siPressureUnit = 'kPa',
  colorId = 'amber',
  parentColorId = 'sky',
  nestingDepth = 0,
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
  onToggleFreeze,
  onFocusParent,
  onUpdate,
  onLinkParent,
  onUnlink,
  onOpenVisualPicker,
  onDuplicate,
  onDelete,
  onMove,
}: FittingItemRowProps) {
  const [expanded, setExpanded] = useState(false);

  const color = getItemColorTokens(colorId);
  const solidBtnText = 'text-white';
  const parentColor = getItemColorTokens(parentColorId);
  const isFrozen = Boolean(item.frozen || result.isFrozen);
  const catalogEntry = FITTINGS_CATALOG_MAP[item.type];
  const isLinked = Boolean(result.parentId);
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const headUnit = headUnitLabel(unitSystem);

  const pipeParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'PIPE'),
    [parentOptions],
  );
  const equipmentParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'EQUIPMENT'),
    [parentOptions],
  );

  const availableSizes = useMemo(
    () => getAvailableSizesForMaterial(result.resolvedMaterialId),
    [result.resolvedMaterialId],
  );
  const selectableOtherSizes = useMemo(
    () => availableSizes.filter((nps) => nps !== result.resolvedNps),
    [availableSizes, result.resolvedNps],
  );

  const previewDpPa = isFrozen ? result.effectiveQuantity * result.unitDpPa : result.totalDpPa;
  const previewHeadM = isFrozen ? paToHeadM(previewDpPa, fluid.densityKgM3) : result.totalHeadM;
  const dpDisplay = pressureToDisplay(previewDpPa, unitSystem, siPressureUnit);
  const headDisplay = headToDisplay(previewHeadM, unitSystem);
  const hasKOverride = item.kOverride !== null && item.kOverride !== undefined;
  const { state } = useProject();
  const kvCatalog = state.kvCatalog;
  const activeLossMode: FittingLossMode = result.resolvedLossMode;
  const availableButterflyAngles = useMemo(
    () =>
      item.type === 'VALVE_BUTTERFLY'
        ? getAvailableButterflyAngles(kvCatalog, result.resolvedNps)
        : [90 as ButterflyOpeningAngle],
    [item.type, kvCatalog, result.resolvedNps],
  );
  const rawButterflyAngle = (item.geometry.butterflyAngleDeg ?? 90) as ButterflyOpeningAngle;
  const butterflyAngle = availableButterflyAngles.includes(rawButterflyAngle)
    ? rawButterflyAngle
    : (90 as ButterflyOpeningAngle);
  const autoKvForSize = getDefaultFittingValveKv(
    item.type,
    result.resolvedNps,
    item.geometry.liftCheckStyle,
    butterflyAngle,
    kvCatalog,
  );
  const hasManualKv =
    item.kvOverride !== null && item.kvOverride !== undefined && item.kvOverride > 0;
  const needsSubmittalHighlight =
    Boolean(item.needsSubmittalInput) &&
    ((activeLossMode === 'DATASHEET_DP' && (item.dpOverridePa ?? 0) <= 0) ||
      (activeLossMode === 'KV' && (result.effectiveKv ?? 0) <= 0) ||
      (activeLossMode === 'CV' && (item.cvOverride ?? 0) <= 0));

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
          isDragging ? 'opacity-45' : dimmedForLinkPicker ? 'opacity-45' : isFrozen ? 'opacity-65' : ''
        } ${
          isSelected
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
            aria-label={`Select fitting ${item.name || result.effectiveRef}`}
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

          {/* Mini Schematic Thumbnail */}
          <button
            type="button"
            onClick={onOpenVisualPicker}
            title="Open visual fitting picker"
            className={`h-7 w-10 shrink-0 rounded-lg border bg-white/95 dark:bg-[var(--color-input-bg)] p-0.5 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${color.thumbnailBorder}`}
          >
            <FittingSchematicSvg
              fitting={item}
              sectionNps={result.resolvedNps}
              sectionMaterialId={result.resolvedMaterialId}
              sectionVelocityMs={result.velocityMs}
              fluid={fluid}
              unitSystem={unitSystem}
              siPressureUnit={siPressureUnit}
              result={result}
              compact
              className="h-full w-full"
            />
          </button>

          {/* Ref Input */}
          <input
            type="text"
            value={item.refName}
            onChange={(e) => onUpdate({ refName: e.target.value })}
            placeholder={result.effectiveRef}
            aria-label="Fitting Reference"
            title="Reference tag (leave blank for auto)"
            className={`eng-num w-14 shrink-0 rounded-lg border px-1.5 py-1 text-center text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${color.refInput}`}
          />

          {/* Fitting Name & Short Type */}
          <div className="flex items-center gap-1.5 min-w-[130px] flex-1">
            <input
              type="text"
              value={item.name}
              onChange={(e) => onUpdate({ name: e.target.value })}
              placeholder={catalogEntry.defaultName}
              aria-label="Fitting Name"
              className="min-w-[90px] flex-1 rounded-lg border border-transparent hover:border-slate-300/90 dark:hover:border-white/[0.14] bg-transparent focus:bg-white dark:focus:bg-[var(--color-surface)] focus:border-[var(--accent-primary)] px-2 py-1 text-xs font-semibold text-[var(--color-foreground)] placeholder:text-[var(--color-foreground)]/55 focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] truncate"
            />
            <span
              className={`hidden md:inline-flex shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${color.pillBadge}`}
            >
              {catalogEntry.shortLabel}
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
          </div>

          {/* Qty */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="flex items-center gap-0.5" title="Quantity">
              <span className="text-[10px] font-semibold text-[var(--color-foreground)]/75">×</span>
              <NumericInput
                value={item.quantity}
                onChange={(v) => onUpdate({ quantity: Math.max(1, Math.round(v)) })}
                min={1}
                integerOnly
                ariaLabel="Fitting Quantity"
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

          {/* Linked Parent Pill OR Independent Flow + Size */}
          {isLinked && result.parentId ? (
            <button
              type="button"
              onClick={() => onFocusParent(result.parentId!)}
              title={`Linked to parent ${parentKindLabel} (click to jump, or use unlink button)`}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold hover:brightness-95 dark:hover:brightness-110 shrink-0 cursor-pointer transition ${parentColor.pillBadge}`}
            >
              <CornerDownRight className="h-3 w-3" />
              <span className="eng-num">{result.parentRef ?? 'Parent'}</span>
              <span className="eng-num text-[10px] font-normal opacity-80">
                ({formatPipeSizeLabel(result.resolvedNps, unitSystem, 'mm')})
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1" title={`Flow (${flowUnit})`}>
                <NumericInput
                  value={flowToDisplay(item.flowM3s, unitSystem, siFlowUnit)}
                  onChange={(v) =>
                    onUpdate({ flowM3s: flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit) })
                  }
                  min={0}
                  decimals={2}
                  ariaLabel={`Fitting Flow (${flowUnit})`}
                  className="w-[66px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                />
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">
                  {flowUnit}
                </span>
              </div>
              <select
                value={item.nps}
                onChange={(e) => onUpdate({ nps: e.target.value as NominalPipeSize })}
                aria-label="Fitting Pipe Size"
                className="eng-num w-[78px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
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
            </div>
          )}

          {/* Visual Picker Pill + Live Kv / Cv / dP / K Readout + dP, Head */}
          <div className="flex items-center gap-2 shrink-0 text-xs">
            <button
              type="button"
              onClick={onOpenVisualPicker}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition hover:brightness-95 dark:hover:brightness-110 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${color.pillBadge}`}
              title="Open visual fitting picker"
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>Visual</span>
            </button>

            {activeLossMode === 'KV' && (
              <div className="flex items-center gap-1 shrink-0">
                {item.type === 'VALVE_BUTTERFLY' && availableButterflyAngles.length > 1 && (
                  <select
                    value={butterflyAngle}
                    onChange={(e) =>
                      onUpdate({
                        geometry: {
                          ...item.geometry,
                          butterflyAngleDeg: Number(e.target.value) as ButterflyOpeningAngle,
                        },
                      })
                    }
                    aria-label="Butterfly Opening Angle"
                    title="Butterfly opening angle (90 deg = full open)"
                    className="eng-num rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1 py-1 text-[11px] font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
                  >
                    {availableButterflyAngles.map((ang) => (
                      <option
                        key={ang}
                        value={ang}
                        className="bg-[var(--color-surface)] text-[var(--color-foreground)]"
                      >
                        {ang}°
                      </option>
                    ))}
                  </select>
                )}
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">
                  Kv
                </span>
                <NumericInput
                  value={hasManualKv ? (item.kvOverride ?? null) : (result.effectiveKv ?? null)}
                  allowEmpty
                  onEmpty={() => onUpdate({ kvOverride: null })}
                  onChange={(v) =>
                    onUpdate({
                      kvOverride: v > 0 ? v : null,
                      ...(v > 0 ? { needsSubmittalInput: false } : {}),
                    })
                  }
                  min={0.001}
                  decimals={2}
                  placeholder={autoKvForSize !== undefined ? String(autoKvForSize) : 'Enter Kv'}
                  ariaLabel="Valve Kv"
                  title={
                    hasManualKv
                      ? 'Manual Kv override (clear to restore Auto Kv)'
                      : autoKvForSize !== undefined
                        ? `Auto Kv = ${autoKvForSize} (edit to override)`
                        : 'Enter submittal Kv'
                  }
                  className={`w-[60px] rounded-lg border bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${
                    needsSubmittalHighlight
                      ? 'border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/35'
                      : hasManualKv
                        ? 'border-amber-400/70 dark:border-amber-500/60 text-amber-800 dark:text-amber-300'
                        : 'border-slate-300/90 dark:border-white/[0.14]'
                  }`}
                />
              </div>
            )}

            {activeLossMode === 'CV' && (
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">
                  Cv
                </span>
                <NumericInput
                  value={item.cvOverride ?? null}
                  allowEmpty
                  onEmpty={() => onUpdate({ cvOverride: null })}
                  onChange={(v) =>
                    onUpdate({
                      cvOverride: v > 0 ? v : null,
                      ...(v > 0 ? { needsSubmittalInput: false } : {}),
                    })
                  }
                  min={0.001}
                  decimals={2}
                  placeholder="Cv"
                  ariaLabel="Valve Cv"
                  className={`w-[60px] rounded-lg border bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${
                    needsSubmittalHighlight
                      ? 'border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/35'
                      : 'border-slate-300/90 dark:border-white/[0.14]'
                  }`}
                />
              </div>
            )}

            {activeLossMode === 'DATASHEET_DP' && (
              <div className="flex items-center gap-1 shrink-0">
                <NumericInput
                  value={pressureToDisplay(item.dpOverridePa ?? 0, unitSystem, siPressureUnit)}
                  onChange={(v) =>
                    onUpdate({
                      dpOverridePa: pressureFromDisplay(Math.max(0, v), unitSystem, siPressureUnit),
                      ...(v > 0 ? { needsSubmittalInput: false } : {}),
                    })
                  }
                  min={0}
                  decimals={dpDecimals}
                  ariaLabel={`Datasheet ΔP (${dpUnit})`}
                  title={
                    needsSubmittalHighlight
                      ? 'Enter submittal ΔP'
                      : `Datasheet ΔP (${dpUnit})`
                  }
                  className={`w-[62px] rounded-lg border bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${
                    needsSubmittalHighlight
                      ? 'border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/35'
                      : 'border-slate-300/90 dark:border-white/[0.14]'
                  }`}
                />
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">
                  {dpUnit}
                </span>
              </div>
            )}

            {activeLossMode === 'K' && (
              <div
                className="flex items-baseline gap-1 min-w-[60px] justify-end"
                title={hasKOverride ? 'Manual K override' : 'Total K'}
              >
                <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">K</span>
                <span
                  className={`eng-num font-semibold ${
                    hasKOverride
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-[var(--color-foreground)]'
                  }`}
                >
                  {result.totalK.toFixed(2)}
                </span>
              </div>
            )}

            <div
              className={`flex items-baseline gap-1.5 min-w-[122px] justify-end rounded-lg border px-2 py-0.5 ${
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
              title="Toggle fitting details"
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
            className="border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)]/85 backdrop-blur-md px-3.5 py-3 rounded-b-2xl"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Live Interactive Schematic */}
              <div className="lg:col-span-5">
                <FittingSchematicSvg
                  fitting={item}
                  sectionNps={result.resolvedNps}
                  sectionMaterialId={result.resolvedMaterialId}
                  sectionVelocityMs={result.velocityMs}
                  fluid={fluid}
                  unitSystem={unitSystem}
                  siPressureUnit={siPressureUnit}
                  result={result}
                />
              </div>

              {/* Right: Controls */}
              <div className="lg:col-span-7 space-y-3">
                {/* Link to Parent + Connection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs">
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

                  {catalogEntry.supportsConnectionOverride && (
                    <div className="text-xs">
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                        Connection
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'AUTO' as ConnectionMode, label: 'Auto' },
                            { id: 'THREADED' as ConnectionMode, label: 'Threaded' },
                            { id: 'FLANGED_WELDED' as ConnectionMode, label: 'Flanged' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdate({ connectionMode: opt.id })}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                              item.connectionMode === opt.id
                                ? `${color.swatchBg} border-transparent ${solidBtnText} shadow-xs`
                                : 'border-[var(--color-border)] bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 hover:bg-[var(--color-foreground)]/[0.04]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Geometry Controls */}
                {catalogEntry.requiresOtherNps && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/80 p-2.5">
                    <label className="block text-xs">
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                        Connected Size
                      </span>
                      <select
                        value={item.geometry.otherNps ?? ''}
                        onChange={(e) =>
                          onUpdate({
                            geometry: {
                              ...item.geometry,
                              otherNps: e.target.value as NominalPipeSize,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] eng-num focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
                      >
                        {selectableOtherSizes.map((sz) => (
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

                    {catalogEntry.supportsTheta && (
                      <div className="text-xs">
                        <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                          Cone Angle θ (<span className="eng-num">{item.geometry.thetaDeg ?? 30}°</span>)
                        </span>
                        <div className="flex items-center gap-1">
                          {REDUCER_ENLARGER_THETA_CHIPS_DEG.map((deg) => (
                            <button
                              key={deg}
                              type="button"
                              onClick={() =>
                                onUpdate({ geometry: { ...item.geometry, thetaDeg: deg } })
                              }
                              className={`rounded-lg px-2 py-1 text-[11px] eng-num font-semibold border cursor-pointer ${
                                Math.round(item.geometry.thetaDeg ?? 30) === deg
                                  ? `${color.swatchBg} ${solidBtnText} border-transparent shadow-xs`
                                  : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                              }`}
                            >
                              {deg}°
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {catalogEntry.supportsEntranceProfile && (
                  <div className="space-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/80 p-2.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'SHARP' as EntranceProfile, label: 'Sharp (0.50)' },
                          { id: 'PROJECTING' as EntranceProfile, label: 'Projecting (1.00)' },
                          { id: 'ROUNDED' as EntranceProfile, label: 'Rounded (r/d)' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            onUpdate({
                              geometry: {
                                ...item.geometry,
                                entranceProfile: p.id,
                                entranceROverD:
                                  p.id === 'ROUNDED'
                                    ? (item.geometry.entranceROverD ?? 0.06)
                                    : item.geometry.entranceROverD,
                              },
                            })
                          }
                          className={`eng-num rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            (item.geometry.entranceProfile ?? 'SHARP') === p.id
                              ? `${color.swatchBg} ${solidBtnText} border-transparent shadow-xs`
                              : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    {item.geometry.entranceProfile === 'ROUNDED' && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[11px] font-medium text-[var(--color-muted)] mr-1">
                          r/d:
                        </span>
                        {ROUNDED_ENTRANCE_K_TABLE.map((pt) => (
                          <button
                            key={pt.rOverD}
                            type="button"
                            onClick={() =>
                              onUpdate({
                                geometry: { ...item.geometry, entranceROverD: pt.rOverD },
                              })
                            }
                            className={`rounded-md border px-2 py-0.5 text-[11px] eng-num cursor-pointer ${
                              Math.abs((item.geometry.entranceROverD ?? 0.06) - pt.rOverD) < 0.001
                                ? `${color.swatchBg} ${solidBtnText} border-transparent font-semibold`
                                : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                            }`}
                          >
                            {pt.rOverD.toFixed(2)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {catalogEntry.supportsSwingCheckStyle && (
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'STANDARD' as SwingCheckStyle, label: 'Standard Swing (100·f_T)' },
                        { id: 'CLEARWAY' as SwingCheckStyle, label: 'Clearway Full Port (50·f_T)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdate({ geometry: { ...item.geometry, swingCheckStyle: opt.id } })
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          (item.geometry.swingCheckStyle ?? 'STANDARD') === opt.id
                            ? `${color.swatchBg} ${solidBtnText} border-transparent shadow-xs`
                            : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {catalogEntry.supportsLiftCheckStyle && (
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'WAFER_TILTING_DISC' as LiftCheckStyle, label: 'Wafer Tilting Disc (5°)' },
                        { id: 'LIFT_GLOBE' as LiftCheckStyle, label: 'Globe Lift Check (600·f_T)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdate({ geometry: { ...item.geometry, liftCheckStyle: opt.id } })
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          (item.geometry.liftCheckStyle ?? 'WAFER_TILTING_DISC') === opt.id
                            ? `${color.swatchBg} ${solidBtnText} border-transparent shadow-xs`
                            : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Butterfly Disc Opening Angle */}
                {catalogEntry.supportsButterflyAngle && (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/80 p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-[11px] font-semibold text-[var(--color-foreground)]/85">
                        {availableButterflyAngles.length > 1
                          ? 'Opening Angle (90° = Full Open)'
                          : 'Opening Angle'}
                      </span>
                      <span className="eng-num text-[11px] font-semibold text-[var(--accent-primary)]">
                        {getButterflyValveKv(result.resolvedNps, butterflyAngle, kvCatalog) !== undefined
                          ? `Kv = ${getButterflyValveKv(result.resolvedNps, butterflyAngle, kvCatalog)}`
                          : 'Small pipe fallback'}
                      </span>
                    </div>
                    {availableButterflyAngles.length > 1 ? (
                      <div className="flex flex-wrap gap-1">
                        {availableButterflyAngles.map((ang) => (
                          <button
                            key={ang}
                            type="button"
                            onClick={() =>
                              onUpdate({
                                geometry: { ...item.geometry, butterflyAngleDeg: ang },
                              })
                            }
                            className={`rounded-lg px-2 py-1 text-[11px] eng-num font-semibold border cursor-pointer ${
                              butterflyAngle === ang
                                ? `${color.swatchBg} ${solidBtnText} border-transparent shadow-xs`
                                : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                            }`}
                          >
                            {ang}°
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--color-muted)]">
                        90° (Full Open) only - selected manufacturer only publishes full-open Kv.
                      </p>
                    )}
                  </div>
                )}

                {/* Loss Method Switcher + Active Input + Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  {catalogEntry.allowedLossModes.length > 1 && (
                    <div className="sm:col-span-5 text-xs">
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                        Method
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {catalogEntry.allowedLossModes.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onUpdate({ lossMode: m })}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                              activeLossMode === m
                                ? `${color.swatchBg} ${solidBtnText} border-transparent shadow-xs`
                                : 'bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 border-[var(--color-border)]'
                            }`}
                          >
                            {m === 'KV' ? 'Kv' : m === 'CV' ? 'Cv' : m === 'DATASHEET_DP' ? 'ΔP' : 'K'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeLossMode === 'KV' && (
                    <div className={catalogEntry.allowedLossModes.length > 1 ? 'sm:col-span-7 text-xs' : 'sm:col-span-4 text-xs'}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--color-foreground)]/85">
                          Valve Kv ((m³/h)/√bar)
                        </span>
                        {hasManualKv && autoKvForSize !== undefined && (
                          <button
                            type="button"
                            onClick={() => onUpdate({ kvOverride: null })}
                            className={`eng-num inline-flex items-center gap-0.5 text-[10px] font-semibold hover:underline cursor-pointer ${color.refBadgeText}`}
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Reset Auto ({autoKvForSize})
                          </button>
                        )}
                      </div>
                      <NumericInput
                        value={hasManualKv ? (item.kvOverride ?? null) : (result.effectiveKv ?? null)}
                        allowEmpty
                        onEmpty={() => onUpdate({ kvOverride: null })}
                        onChange={(v) =>
                          onUpdate({
                            kvOverride: v > 0 ? v : null,
                            ...(v > 0 ? { needsSubmittalInput: false } : {}),
                          })
                        }
                        min={0.001}
                        decimals={3}
                        placeholder={autoKvForSize !== undefined ? `Auto (${autoKvForSize})` : 'Enter Kv > 0'}
                        ariaLabel="Valve Kv Override"
                        className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                      />
                    </div>
                  )}

                  {activeLossMode === 'CV' && (
                    <div className={catalogEntry.allowedLossModes.length > 1 ? 'sm:col-span-7 text-xs' : 'sm:col-span-4 text-xs'}>
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                        Valve Cv (US GPM/√psi)
                      </span>
                      <NumericInput
                        value={item.cvOverride ?? null}
                        allowEmpty
                        onEmpty={() => onUpdate({ cvOverride: null })}
                        onChange={(v) =>
                          onUpdate({
                            cvOverride: v > 0 ? v : null,
                            ...(v > 0 ? { needsSubmittalInput: false } : {}),
                          })
                        }
                        min={0.001}
                        decimals={2}
                        placeholder="Enter Cv > 0"
                        ariaLabel="Valve Cv Override"
                        className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                      />
                    </div>
                  )}

                  {activeLossMode === 'DATASHEET_DP' && (
                    <div className={catalogEntry.allowedLossModes.length > 1 ? 'sm:col-span-7 text-xs' : 'sm:col-span-4 text-xs'}>
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                        Datasheet ΔP ({dpUnit})
                      </span>
                      <NumericInput
                        value={pressureToDisplay(item.dpOverridePa ?? 0, unitSystem, siPressureUnit)}
                        onChange={(v) =>
                          onUpdate({
                            dpOverridePa: pressureFromDisplay(Math.max(0, v), unitSystem, siPressureUnit),
                            ...(v > 0 ? { needsSubmittalInput: false } : {}),
                          })
                        }
                        min={0}
                        decimals={dpDecimals}
                        ariaLabel={`Datasheet ΔP (${dpUnit})`}
                        className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                      />
                    </div>
                  )}

                  {activeLossMode === 'K' && (
                    <div className={catalogEntry.allowedLossModes.length > 1 ? 'sm:col-span-7 text-xs' : 'sm:col-span-4 text-xs'}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--color-foreground)]/85">
                          Manual K
                        </span>
                        {hasKOverride && (
                          <button
                            type="button"
                            onClick={() => onUpdate({ kOverride: null })}
                            className={`inline-flex items-center gap-0.5 text-[10px] font-semibold hover:underline cursor-pointer ${color.refBadgeText}`}
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Reset
                          </button>
                        )}
                      </div>
                      <NumericInput
                        value={item.kOverride ?? null}
                        allowEmpty
                        onEmpty={() => onUpdate({ kOverride: null })}
                        onChange={(v) => onUpdate({ kOverride: Math.max(0, v) })}
                        min={0}
                        decimals={4}
                        placeholder={`Auto (${result.kRefSection.toFixed(3)})`}
                        ariaLabel="Manual K Override"
                        className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                      />
                    </div>
                  )}

                  <label className="sm:col-span-12 block text-xs">
                    <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                      Notes
                    </span>
                    <input
                      type="text"
                      value={item.notes ?? ''}
                      onChange={(e) => onUpdate({ notes: e.target.value })}
                      placeholder="Optional fitting notes..."
                      className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
                    />
                  </label>
                </div>

                {/* Y-Strainer Fouled Submittal Reminder */}
                {item.type === 'Y_STRAINER_K' && activeLossMode !== 'DATASHEET_DP' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 dark:border-amber-500/35 bg-amber-500/10 dark:bg-amber-400/12 px-3 py-2">
                    <span className="text-[11px] text-amber-900 dark:text-amber-200">
                      Clean-screen basis active. Switch Method to ΔP if entering fouled (50% clogged) submittal loss.
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdate({ lossMode: 'DATASHEET_DP', dpOverridePa: item.dpOverridePa ?? 0 })}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition cursor-pointer shrink-0"
                    >
                      Use Datasheet ΔP
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
