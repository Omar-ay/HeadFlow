import { useState, type MouseEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Link2,
  RotateCcw,
  Snowflake,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  ItemColorId,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
  SiFlowUnit,
  SiPressureUnit,
  UnitSystem,
  WorkspacePipeItem,
  WorkspacePipeResult,
} from '../../types';
import {
  NPS_LIST,
  PIPE_MATERIALS,
  PIPE_MATERIAL_MAP,
  formatPipeSizeLabel,
  getItemColorTokens,
  isSizeSupportedForMaterial,
  normalizePipeMaterialId,
} from '../../data';
import {
  diameterToDisplay,
  diameterUnitLabel,
  flowFromDisplay,
  flowToDisplay,
  flowUnitLabel,
  frictionRateToDisplay,
  frictionRateUnitLabel,
  headToDisplay,
  headUnitLabel,
  lengthFromDisplay,
  lengthToDisplay,
  lengthUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
  roughnessFromDisplay,
  roughnessToDisplay,
  roughnessUnitLabel,
  velocityToDisplay,
  velocityUnitLabel,
} from '../../engine';
import { NumericInput, StatusTick } from '../common';

export interface PipeRowProps {
  item: WorkspacePipeItem;
  result: WorkspacePipeResult;
  fluid: ResolvedFluid;
  unitSystem: UnitSystem;
  siFlowUnit: SiFlowUnit;
  siPressureUnit?: SiPressureUnit;
  colorId?: ItemColorId;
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
  recommendedNps?: NominalPipeSize;
  onAutoSize?: () => void;
  onUpdate: (patch: Partial<Omit<WorkspacePipeItem, 'kind' | 'id'>>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: 'UP' | 'DOWN') => void;
}

function cleanTooltip(msg: string): string {
  return msg
    .replace(/\bASHRAE\b/gi, 'Limit')
    .replace(/\u2014/g, '-')
    .trim();
}

function formatRegimeLabel(regime: WorkspacePipeResult['regime']): string {
  switch (regime) {
    case 'ZERO_FLOW':
      return 'Zero Flow';
    case 'LAMINAR':
      return 'Laminar';
    case 'TRANSITIONAL':
      return 'Transitional';
    case 'TURBULENT':
      return 'Turbulent';
  }
}

export function PipeRow({
  item,
  result,
  fluid,
  unitSystem,
  siFlowUnit,
  siPressureUnit = 'kPa',
  colorId = 'sky',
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
  recommendedNps,
  onAutoSize,
  onUpdate,
  onDuplicate,
  onDelete,
  onMove,
}: PipeRowProps) {
  const [expanded, setExpanded] = useState(false);

  const color = getItemColorTokens(colorId);
  const solidBtnText = 'text-white';
  const isFrozen = Boolean(item.frozen || result.isFrozen);
  const isLinkEligible = linkPickerState === 'eligible';
  const isLinkIneligible = linkPickerState === 'ineligible';

  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const lenUnit = lengthUnitLabel(unitSystem);
  const diaUnit = diameterUnitLabel(unitSystem);
  const velUnit = velocityUnitLabel(unitSystem);
  const rateUnit = frictionRateUnitLabel(unitSystem);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const headUnit = headUnitLabel(unitSystem);
  const roughUnit = roughnessUnitLabel(unitSystem);

  const idDisplay = diameterToDisplay(result.pipeDim.idMm, unitSystem);
  const odDisplay = diameterToDisplay(result.pipeDim.odMm, unitSystem);
  const wtDisplay = diameterToDisplay(result.pipeDim.wtMm, unitSystem);
  const velDisplay = velocityToDisplay(result.velocityMs, unitSystem);
  const rateDisplay = frictionRateToDisplay(
    result.frictionRatePaPerM,
    fluid.densityKgM3,
    unitSystem,
  );
  const previewDpPa = isFrozen ? result.quantity * result.unitDpPa : result.totalDpPa;
  const previewHeadM = isFrozen ? result.quantity * result.unitHeadM : result.totalHeadM;
  const dpDisplay = pressureToDisplay(previewDpPa, unitSystem, siPressureUnit);
  const headDisplay = headToDisplay(previewHeadM, unitSystem);

  const areaDisplay =
    unitSystem === 'SI'
      ? `${(result.areaM2 * 1e4).toFixed(2)} cm²`
      : `${(result.areaM2 * 1550.0031).toFixed(2)} in²`;

  const normalizedMatId = normalizePipeMaterialId(item.materialId);
  const mat = PIPE_MATERIAL_MAP[normalizedMatId];
  const hasRoughnessOverride =
    item.roughnessOverrideMm !== null && item.roughnessOverrideMm !== undefined;
  const needsResize = Boolean(recommendedNps && recommendedNps !== item.nps);
  const hasLimitWarning =
    result.velocityCheck.status !== 'PASS' || result.frictionRateCheck.status !== 'PASS';
  const recommendedSizeLabel = recommendedNps
    ? formatPipeSizeLabel(recommendedNps, unitSystem, 'mm')
    : null;

  return (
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
          aria-label={`Select pipe ${item.name || result.effectiveRef}`}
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
          aria-label="Pipe Reference"
          title="Reference tag (leave blank for auto)"
          className={`eng-num w-14 shrink-0 rounded-lg border px-1.5 py-1 text-center text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${color.refInput}`}
        />

        {/* Name Input */}
        <input
          type="text"
          value={item.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          placeholder="Pipe name..."
          aria-label="Pipe Name"
          className="min-w-[110px] flex-1 rounded-lg border border-transparent hover:border-slate-300/90 dark:hover:border-white/[0.14] bg-transparent focus:bg-white dark:focus:bg-[var(--color-surface)] px-2 py-1 text-xs font-semibold text-[var(--color-foreground)] placeholder:text-[var(--color-foreground)]/55 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] truncate"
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
        <div className="flex items-center gap-0.5 shrink-0" title="Quantity">
          <span className="text-[10px] font-semibold text-[var(--color-foreground)]/75">×</span>
          <NumericInput
            value={item.quantity}
            onChange={(v) => onUpdate({ quantity: Math.max(1, Math.round(v)) })}
            min={1}
            integerOnly
            ariaLabel="Pipe Quantity"
            className="w-10 rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
          />
        </div>

        {/* Flow */}
        <div className="flex items-center gap-1 shrink-0" title={`Flow (${flowUnit})`}>
          <NumericInput
            value={flowToDisplay(item.flowM3s, unitSystem, siFlowUnit)}
            onChange={(v) =>
              onUpdate({ flowM3s: flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit) })
            }
            min={0}
            decimals={2}
            ariaLabel={`Pipe Flow (${flowUnit})`}
            className="w-[70px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
          />
          <span className="text-[10px] font-medium text-[var(--color-foreground)]/75 w-7">
            {flowUnit}
          </span>
        </div>

        {/* Pipe Size + Inline Auto-Size */}
        <div className="flex items-center gap-1 shrink-0">
          <select
            value={item.nps}
            onChange={(e) => onUpdate({ nps: e.target.value as NominalPipeSize })}
            aria-label="Pipe Size"
            title={
              normalizedMatId === 'SS_304_316_SCH40S'
                ? 'Max size 300 mm (12") for Stainless Steel'
                : 'Nominal Pipe Size'
            }
            className="eng-num w-[84px] shrink-0 rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
          >
            {NPS_LIST.map((nps) => {
              const supported = isSizeSupportedForMaterial(normalizedMatId, nps);
              return (
                <option
                  key={nps}
                  value={nps}
                  disabled={!supported}
                  title={!supported ? 'Max size 300 mm (12") for Stainless Steel' : undefined}
                  className="bg-[var(--color-surface)] text-[var(--color-foreground)]"
                >
                  {formatPipeSizeLabel(nps, unitSystem, 'mm')}
                  {!supported ? ' (max 300 mm)' : ''}
                </option>
              );
            })}
          </select>

          {onAutoSize && (
            <button
              type="button"
              onClick={onAutoSize}
              disabled={isFrozen || !needsResize}
              aria-label={
                isFrozen
                  ? 'Unfreeze pipe to auto-size'
                  : needsResize && recommendedSizeLabel
                    ? `Auto-size pipe to ${recommendedSizeLabel}`
                    : 'Pipe size already optimal'
              }
              title={
                isFrozen
                  ? 'Unfreeze pipe to auto-size'
                  : needsResize && recommendedSizeLabel
                    ? `Auto-size to ${recommendedSizeLabel}`
                    : 'Pipe size already optimal'
              }
              className={`inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                isFrozen || !needsResize
                  ? 'border-slate-300/60 dark:border-white/[0.08] bg-white/60 dark:bg-[var(--color-input-bg)]/60 text-[var(--color-muted)] opacity-45 cursor-not-allowed'
                  : hasLimitWarning
                    ? 'border-amber-500/50 bg-amber-500/12 text-amber-700 hover:bg-amber-500/20 dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25 cursor-pointer'
                    : 'border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] text-[var(--color-foreground)]/85 hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] cursor-pointer'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Length */}
        <div className="flex items-center gap-1 shrink-0" title={`Length (${lenUnit})`}>
          <NumericInput
            value={lengthToDisplay(item.lengthM, unitSystem)}
            onChange={(v) =>
              onUpdate({ lengthM: lengthFromDisplay(Math.max(0, v), unitSystem) })
            }
            min={0}
            decimals={2}
            ariaLabel={`Pipe Length (${lenUnit})`}
            className="w-[62px] rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-1.5 py-1 text-right text-xs font-semibold text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
          />
          <span className="text-[10px] font-medium text-[var(--color-foreground)]/75 w-4">
            {lenUnit}
          </span>
        </div>

        {/* Divider */}
        <div className="hidden xl:block h-5 w-px bg-[var(--color-border)] mx-0.5 shrink-0" />

        {/* Live Readouts: ID | v + StatusTick | Rate + StatusTick | dP & Head */}
        <div className="flex items-center gap-2.5 shrink-0 text-xs">
          <div className="hidden sm:flex items-baseline gap-1" title="Internal Diameter">
            <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">ID</span>
            <span className="eng-num font-semibold text-[var(--color-foreground)]/90">
              {unitSystem === 'SI' ? idDisplay.toFixed(1) : idDisplay.toFixed(2)}
            </span>
          </div>

          <div
            className="flex items-center gap-1 min-w-[74px] justify-end"
            title={`Velocity (${velUnit})`}
          >
            <span className="eng-num font-semibold text-[var(--color-foreground)]">
              {velDisplay.toFixed(2)}
            </span>
            <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">{velUnit}</span>
            <StatusTick
              status={result.velocityCheck.status}
              tooltip={cleanTooltip(result.velocityCheck.message)}
            />
          </div>

          <div
            className="flex items-center gap-1 min-w-[88px] justify-end"
            title={`Friction Rate (${rateUnit})`}
          >
            <span className="eng-num font-semibold text-[var(--color-foreground)]">
              {unitSystem === 'SI' ? rateDisplay.toFixed(0) : rateDisplay.toFixed(2)}
            </span>
            <span className="text-[10px] font-medium text-[var(--color-foreground)]/75">
              {unitSystem === 'SI' ? 'Pa/m' : 'ft/100'}
            </span>
            <StatusTick
              status={result.frictionRateCheck.status}
              tooltip={cleanTooltip(result.frictionRateCheck.message)}
            />
          </div>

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
            title="Toggle pipe details"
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
            title="Move up"
            className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove('DOWN')}
            disabled={!canMoveDown}
            title="Move down"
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
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${color.refBadgeText}`}>
              Auto-Calculated
            </span>
            {item.quantity > 1 && (
              <span className="eng-num text-[11px] text-[var(--color-muted)]">
                Unit Pipe ΔP:{' '}
                {pressureToDisplay(result.unitDpPa, unitSystem, siPressureUnit).toFixed(dpDecimals)}{' '}
                {dpUnit} | Total (x{item.quantity}): {dpDisplay.toFixed(dpDecimals)} {dpUnit}
              </span>
            )}
          </div>

          {/* Auto-Calculated Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">OD</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {odDisplay.toFixed(unitSystem === 'SI' ? 1 : 3)} {diaUnit}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">WT</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {wtDisplay.toFixed(unitSystem === 'SI' ? 2 : 3)} {diaUnit}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">ID</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {idDisplay.toFixed(unitSystem === 'SI' ? 2 : 3)} {diaUnit}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">Area</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {areaDisplay}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">Re</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {Math.round(result.reynolds).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">Regime</div>
              <div className="text-xs font-semibold text-[var(--color-foreground)]">
                {formatRegimeLabel(result.regime)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">Darcy f</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {result.darcyF.toFixed(5)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5">
              <div className="text-[10px] font-medium text-[var(--color-muted)]">Rate</div>
              <div className="eng-num text-xs font-semibold text-[var(--color-foreground)]">
                {unitSystem === 'SI' ? rateDisplay.toFixed(1) : rateDisplay.toFixed(2)} {rateUnit}
              </div>
            </div>
          </div>

          {/* Controls: Pipe Material Override, Roughness (+ Reset), Notes */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <label className="md:col-span-4 block text-xs">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                Pipe Material
              </span>
              <select
                value={normalizedMatId}
                onChange={(e) => onUpdate({ materialId: e.target.value as PipeMaterialId })}
                className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-foreground)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
              >
                {PIPE_MATERIALS.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-[var(--color-surface)] text-[var(--color-foreground)]"
                  >
                    {m.shortLabel}
                  </option>
                ))}
              </select>
            </label>

            <div className="md:col-span-3 text-xs">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--color-foreground)]/85">
                  Roughness ({roughUnit})
                </span>
                {hasRoughnessOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdate({ roughnessOverrideMm: null })}
                    className={`inline-flex items-center gap-0.5 text-[10px] font-semibold hover:underline cursor-pointer ${color.refBadgeText}`}
                    title={`Reset to ${mat.shortLabel} default`}
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Reset
                  </button>
                )}
              </div>
              <NumericInput
                value={roughnessToDisplay(result.roughnessMm, unitSystem)}
                onChange={(v) =>
                  onUpdate({
                    roughnessOverrideMm: roughnessFromDisplay(Math.max(0, v), unitSystem),
                  })
                }
                min={0}
                decimals={unitSystem === 'SI' ? 5 : 6}
                ariaLabel={`Roughness (${roughUnit})`}
                className={`w-full rounded-lg border px-2.5 py-1.5 text-right text-xs font-semibold focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ${
                  hasRoughnessOverride
                    ? 'border-amber-400 dark:border-amber-500/70 bg-amber-500/10 dark:bg-amber-400/15 text-amber-900 dark:text-amber-200'
                    : 'border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] text-[var(--color-foreground)]'
                }`}
              />
            </div>

            <label className="md:col-span-5 block text-xs">
              <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]/85">
                Notes
              </span>
              <input
                type="text"
                value={item.notes ?? ''}
                onChange={(e) => onUpdate({ notes: e.target.value })}
                placeholder="Optional pipe run notes..."
                className="w-full rounded-lg border border-slate-300/90 dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-2.5 py-1.5 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
