import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Layers, X } from 'lucide-react';
import type {
  AshraeVelocityProfile,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
  RiserConfig,
  RiserDirectionMode,
  RiserFlowStepMode,
  SiFlowUnit,
  SiPressureUnit,
  UnitSystem,
  WorkspaceFittingItem,
  WorkspaceItem,
  WorkspacePipeItem,
} from '../../types';
import {
  NPS_LIST,
  formatPipeSizeLabel,
  getPipeDimension,
  isSizeSupportedForMaterial,
} from '../../data';
import {
  flowFromDisplay,
  flowToDisplay,
  flowUnitLabel,
  generateFloorLabels,
  generateRiserItems,
  lengthFromDisplay,
  lengthToDisplay,
  lengthUnitLabel,
  velocityToDisplay,
  velocityUnitLabel,
} from '../../engine';
import { createUniqueId } from '../../state';
import { NumericInput } from '../common';

export interface RiserModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultFlowM3s: number;
  defaultNps: NominalPipeSize;
  defaultMaterialId: PipeMaterialId;
  fluid: ResolvedFluid;
  ashraeVelocityProfile: AshraeVelocityProfile;
  maxFrictionRatePaPerM?: number | null;
  linkParentChildQuantity?: boolean;
  unitSystem: UnitSystem;
  siFlowUnit: SiFlowUnit;
  siPressureUnit?: SiPressureUnit;
  onGenerate: (items: WorkspaceItem[]) => void;
}

const START_FLOOR_PRESETS = ['GF', 'B2', 'B1', '1st'] as const;

type PreviewRow =
  | {
      kind: 'DIVIDER';
      id: string;
      title: string;
    }
  | {
      kind: 'SEGMENT';
      id: string;
      pipeRef: string;
      teeLabel: string;
      qty: number;
      flowM3s: number;
      nps: NominalPipeSize;
      velocityMs: number;
    }
  | {
      kind: 'TRANSITION';
      id: string;
      refName: string;
      label: string;
      fromNps: NominalPipeSize;
      toNps: NominalPipeSize;
      qty: number;
      thetaDeg: number;
    };

export function RiserModal({
  isOpen,
  onClose,
  defaultFlowM3s,
  defaultNps,
  defaultMaterialId,
  fluid,
  ashraeVelocityProfile,
  maxFrictionRatePaPerM = null,
  linkParentChildQuantity = false,
  unitSystem,
  siFlowUnit,
  onGenerate,
}: RiserModalProps) {
  const [floorCount, setFloorCount] = useState(4);
  const [startFloor, setStartFloor] = useState('GF');
  const [directionMode, setDirectionMode] = useState<RiserDirectionMode>('COMBINED_SR');
  const [startFlowM3s, setStartFlowM3s] = useState(defaultFlowM3s);
  const [flowStepMode, setFlowStepMode] = useState<RiserFlowStepMode>('REDUCE');
  const [flowStepM3s, setFlowStepM3s] = useState(0.002);
  const [floorHeightM, setFloorHeightM] = useState(4.0);
  const [nps, setNps] = useState<NominalPipeSize>(defaultNps);
  const [autoSizePerFloor, setAutoSizePerFloor] = useState(false);
  const [includeDivider, setIncludeDivider] = useState(true);
  const [dividerTitle, setDividerTitle] = useState('CHW Riser');

  useEffect(() => {
    if (!isOpen) return;
    setStartFlowM3s(defaultFlowM3s > 0 ? defaultFlowM3s : 0.012);
    setFlowStepM3s(defaultFlowM3s > 0 ? Math.max(0.0005, defaultFlowM3s / 6) : 0.002);
    setNps(
      isSizeSupportedForMaterial(defaultMaterialId, defaultNps)
        ? defaultNps
        : defaultMaterialId === 'SS_304_316_SCH40S'
          ? '12"'
          : '4"',
    );
    setAutoSizePerFloor(false);
  }, [isOpen, defaultFlowM3s, defaultNps, defaultMaterialId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const config = useMemo<RiserConfig>(
    () => ({
      startFloor: startFloor.trim() || 'GF',
      floorCount: Math.max(1, Math.min(60, Math.round(floorCount))),
      floorHeightM: Math.max(0, floorHeightM),
      startFlowM3s: Math.max(0.00001, startFlowM3s),
      flowStepM3s: Math.max(0, flowStepM3s),
      flowStepMode,
      materialId: defaultMaterialId,
      nps,
      autoSizePerFloor,
      directionMode,
      includeDivider,
      dividerTitle: dividerTitle.trim() || 'CHW Riser',
      dividerColor: 'sky',
    }),
    [
      startFloor,
      floorCount,
      floorHeightM,
      startFlowM3s,
      flowStepM3s,
      flowStepMode,
      defaultMaterialId,
      nps,
      autoSizePerFloor,
      directionMode,
      includeDivider,
      dividerTitle,
    ],
  );

  const previewItems = useMemo(
    () =>
      generateRiserItems(
        config,
        fluid,
        ashraeVelocityProfile,
        undefined,
        linkParentChildQuantity,
        maxFrictionRatePaPerM,
      ),
    [config, fluid, ashraeVelocityProfile, linkParentChildQuantity, maxFrictionRatePaPerM],
  );

  const floorRangePreview = useMemo(() => {
    const labels = generateFloorLabels(config.startFloor, config.floorCount + 1);
    if (labels.length < 2) return '';
    return `${labels[0]} → ${labels[labels.length - 1]}`;
  }, [config.startFloor, config.floorCount]);

  // Extract divider, pipe + linked T-line, and auto-sized reducer/enlarger transition rows
  const { previewRows, transitionCount } = useMemo(() => {
    const rows: PreviewRow[] = [];
    let transitions = 0;

    for (let i = 0; i < previewItems.length; i += 1) {
      const it = previewItems[i];
      if (it.kind === 'DIVIDER') {
        rows.push({
          kind: 'DIVIDER',
          id: it.id,
          title: it.title,
        });
        continue;
      }

      if (it.kind === 'PIPE') {
        const pipe = it as WorkspacePipeItem;
        const next = previewItems[i + 1];
        const teeLabel =
          next && next.kind === 'FITTING' && next.parentId === pipe.id && next.type === 'TEE_LINE'
            ? next.name
            : '';
        const dim =
          getPipeDimension(pipe.materialId, pipe.nps) ??
          getPipeDimension('CS_SEAMLESS_A106_SCH40', pipe.nps);
        const idM = (dim?.idMm ?? 100) / 1000;
        const area = (Math.PI * idM * idM) / 4;
        const velocityMs = area > 0 ? pipe.flowM3s / area : 0;

        rows.push({
          kind: 'SEGMENT',
          id: pipe.id,
          pipeRef: pipe.refName.replace('->', ' → '),
          teeLabel,
          qty: pipe.quantity,
          flowM3s: pipe.flowM3s,
          nps: pipe.nps,
          velocityMs,
        });
        continue;
      }

      if (
        it.kind === 'FITTING' &&
        (it.type === 'REDUCER_GRADUAL' || it.type === 'ENLARGER_GRADUAL')
      ) {
        const fit = it as WorkspaceFittingItem;
        if (fit.geometry.otherNps) {
          transitions += 1;
          rows.push({
            kind: 'TRANSITION',
            id: fit.id,
            refName: fit.refName,
            label: fit.name,
            fromNps: fit.nps,
            toNps: fit.geometry.otherNps,
            qty: fit.quantity,
            thetaDeg: fit.geometry.thetaDeg ?? 30,
          });
        }
      }
    }

    return { previewRows: rows, transitionCount: transitions };
  }, [previewItems]);

  if (!isOpen) return null;

  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const lenUnit = lengthUnitLabel(unitSystem);
  const velUnit = velocityUnitLabel(unitSystem);

  const handleConfirm = () => {
    const generated = generateRiserItems(
      config,
      fluid,
      ashraeVelocityProfile,
      () => createUniqueId('riser'),
      linkParentChildQuantity,
      maxFrictionRatePaPerM,
    );
    onGenerate(generated);
    onClose();
  };

  const inputClass =
    'apple-input w-full px-3 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="riser-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="apple-sheet animate-apple-sheet-in flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[24px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="riser-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                Riser Generator
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Generate floor-by-floor riser pipes with linked Tee-Line fittings ({floorRangePreview})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left Controls */}
          <div className="space-y-3.5 lg:col-span-6">
            {/* Floors Count & Starting Floor */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                  Number of Floors (1-60)
                </span>
                <NumericInput
                  value={floorCount}
                  onChange={(v) => setFloorCount(Math.max(1, Math.min(60, Math.round(v))))}
                  min={1}
                  max={60}
                  integerOnly
                  ariaLabel="Number of Floors"
                  className={`${inputClass} text-right font-bold`}
                />
              </label>

              <div className="text-xs">
                <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                  Starting Floor
                </span>
                <input
                  type="text"
                  value={startFloor}
                  onChange={(e) => setStartFloor(e.target.value)}
                  placeholder="GF"
                  className={`${inputClass} font-semibold`}
                />
                <div className="mt-1.5 flex items-center gap-1">
                  {START_FLOOR_PRESETS.map((preset) => {
                    const active = startFloor.toUpperCase() === preset.toUpperCase();
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setStartFloor(preset)}
                        className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Riser Mode */}
            <div className="text-xs">
              <span className="mb-1.5 block font-semibold text-[var(--color-foreground)]">
                Riser Mode
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'SINGLE' as RiserDirectionMode, label: 'Single Run', sub: 'Qty 1' },
                    { id: 'COMBINED_SR' as RiserDirectionMode, label: 'Supply + Return', sub: 'Combined (Qty 2)' },
                    { id: 'SEPARATE_SR' as RiserDirectionMode, label: 'Separate S & R', sub: '2 Divisions' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDirectionMode(m.id)}
                    className={`flex cursor-pointer flex-col items-center rounded-xl border px-2 py-2 text-center transition ${
                      directionMode === m.id
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-ring)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    <span className="text-[11px] font-semibold">{m.label}</span>
                    <span className="text-[10px] opacity-75">{m.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Starting Flow & Floor Height */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                  Starting Flow ({flowUnit})
                </span>
                <NumericInput
                  value={flowToDisplay(startFlowM3s, unitSystem, siFlowUnit)}
                  onChange={(v) =>
                    setStartFlowM3s(flowFromDisplay(Math.max(0.01, v), unitSystem, siFlowUnit))
                  }
                  min={0.01}
                  decimals={2}
                  ariaLabel="Starting Flow"
                  className={`${inputClass} text-right font-semibold`}
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                  Floor Height / Length ({lenUnit})
                </span>
                <NumericInput
                  value={lengthToDisplay(floorHeightM, unitSystem)}
                  onChange={(v) =>
                    setFloorHeightM(lengthFromDisplay(Math.max(0, v), unitSystem))
                  }
                  min={0}
                  decimals={2}
                  ariaLabel="Floor Height"
                  className={`${inputClass} text-right font-semibold`}
                />
              </label>
            </div>

            {/* Flow Step Per Floor */}
            <div className="space-y-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
              <span className="block text-xs font-semibold text-[var(--color-foreground)]">
                Flow Step per Floor
              </span>
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-6 grid grid-cols-2 gap-1 rounded-[11px] border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setFlowStepMode('REDUCE')}
                    className={`cursor-pointer rounded-[9px] px-2 py-1 text-xs font-semibold transition ${
                      flowStepMode === 'REDUCE'
                        ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    Reduce by
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlowStepMode('INCREASE')}
                    className={`cursor-pointer rounded-[9px] px-2 py-1 text-xs font-semibold transition ${
                      flowStepMode === 'INCREASE'
                        ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    Increase by
                  </button>
                </div>
                <div className="col-span-6 flex items-center gap-1.5">
                  <NumericInput
                    value={flowToDisplay(flowStepM3s, unitSystem, siFlowUnit)}
                    onChange={(v) =>
                      setFlowStepM3s(flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit))
                    }
                    min={0}
                    decimals={2}
                    ariaLabel="Flow Step"
                    className="apple-input w-full px-2.5 py-1.5 text-right text-xs font-semibold"
                  />
                  <span className="shrink-0 text-[11px] font-medium text-[var(--color-muted)]">
                    {flowUnit}
                  </span>
                </div>
              </div>
            </div>

            {/* Pipe Size + Auto-Size Checkbox */}
            <div className="space-y-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--color-foreground)]">
                  Pipe Size
                </label>
                <label className="theme-accent-text inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={autoSizePerFloor}
                    onChange={(e) => setAutoSizePerFloor(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[var(--color-border)] accent-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
                  />
                  <span>Auto-size pipe per floor</span>
                </label>
              </div>
              <select
                value={nps}
                disabled={autoSizePerFloor}
                onChange={(e) => setNps(e.target.value as NominalPipeSize)}
                className="apple-input eng-num w-full px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
              >
                {NPS_LIST.map((sz) => {
                  const supported = isSizeSupportedForMaterial(defaultMaterialId, sz);
                  return (
                    <option key={sz} value={sz} disabled={!supported}>
                      {formatPipeSizeLabel(sz, unitSystem, 'mm')}
                      {!supported ? ' (max 300 mm)' : ''}
                    </option>
                  );
                })}
              </select>
              {autoSizePerFloor && (
                <p className="text-[11px] text-[var(--color-muted)]">
                  Automatically adds linked Reducer (1R) or Enlarger (1EN) fittings whenever pipe size changes between floors.
                </p>
              )}
            </div>

            {/* Divider Option */}
            <div className="flex items-center gap-3">
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--color-foreground)]">
                <input
                  type="checkbox"
                  checked={directionMode === 'SEPARATE_SR' ? true : includeDivider}
                  disabled={directionMode === 'SEPARATE_SR'}
                  onChange={(e) => setIncludeDivider(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[var(--color-border)] accent-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
                />
                <span>Add Riser Divider</span>
              </label>
              {(includeDivider || directionMode === 'SEPARATE_SR') && (
                <input
                  type="text"
                  value={dividerTitle}
                  onChange={(e) => setDividerTitle(e.target.value)}
                  placeholder="CHW Riser"
                  className="apple-input flex-1 px-2.5 py-1 text-xs font-medium"
                />
              )}
            </div>
          </div>

          {/* Right: Live Preview Table */}
          <div className="flex min-h-[280px] flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Live Preview ({previewItems.length} rows)
              </span>
              <span className="text-[11px] text-[var(--color-muted)]">
                {transitionCount > 0
                  ? `Pipe + T-Line + ${transitionCount} ${transitionCount === 1 ? 'transition' : 'transitions'}`
                  : 'Pipe + Linked T-Line per floor'}
              </span>
            </div>
            <div className="max-h-[380px] flex-1 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[var(--color-surface-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)] backdrop-blur-md">
                  <tr>
                    <th className="px-2.5 py-1.5">Pipe</th>
                    <th className="px-2 py-1.5">T-Line / Fit</th>
                    <th className="px-2 py-1.5 text-right">Qty</th>
                    <th className="px-2 py-1.5 text-right">Flow ({flowUnit})</th>
                    <th className="px-2 py-1.5 text-right">Size</th>
                    <th className="px-2.5 py-1.5 text-right">v ({velUnit})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {previewRows.map((row) => {
                    if (row.kind === 'DIVIDER') {
                      return (
                        <tr
                          key={row.id}
                          className="bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                        >
                          <td
                            colSpan={6}
                            className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                          >
                            {row.title}
                          </td>
                        </tr>
                      );
                    }

                    if (row.kind === 'TRANSITION') {
                      return (
                        <tr
                          key={row.id}
                          className="bg-amber-500/[0.08] text-amber-900 dark:bg-amber-500/[0.12] dark:text-amber-200"
                        >
                          <td colSpan={2} className="px-2.5 py-1">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="eng-num rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200">
                                {row.refName}
                              </span>
                              <span className="text-[11px] font-semibold">{row.label}</span>
                            </div>
                          </td>
                          <td className="eng-num px-2 py-1 text-right text-[11px] text-amber-800 dark:text-amber-300">
                            {row.qty}
                          </td>
                          <td
                            colSpan={2}
                            className="eng-num px-2 py-1 text-right text-[11px] font-semibold whitespace-nowrap"
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>{formatPipeSizeLabel(row.fromNps, unitSystem, 'mm')}</span>
                              <ArrowRight className="h-3 w-3 opacity-75" />
                              <span>{formatPipeSizeLabel(row.toNps, unitSystem, 'mm')}</span>
                            </span>
                          </td>
                          <td className="eng-num px-2.5 py-1 text-right text-[10px] text-amber-700 dark:text-amber-400">
                            θ={row.thetaDeg}°
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr
                        key={row.id}
                        className="bg-[var(--color-surface)] hover:bg-[var(--accent-soft)]"
                      >
                        <td className="eng-num theme-accent-text whitespace-nowrap px-2.5 py-1.5 font-semibold">
                          {row.pipeRef}
                        </td>
                        <td className="eng-num whitespace-nowrap px-2 py-1.5 font-medium text-amber-700 dark:text-amber-300">
                          {row.teeLabel}
                        </td>
                        <td className="eng-num px-2 py-1.5 text-right text-[var(--color-muted)]">
                          {row.qty}
                        </td>
                        <td className="eng-num px-2 py-1.5 text-right font-medium text-[var(--color-foreground)]">
                          {flowToDisplay(row.flowM3s, unitSystem, siFlowUnit).toFixed(2)}
                        </td>
                        <td className="eng-num whitespace-nowrap px-2 py-1.5 text-right font-semibold text-[var(--color-foreground)]">
                          {formatPipeSizeLabel(row.nps, unitSystem, 'mm')}
                        </td>
                        <td className="eng-num px-2.5 py-1.5 text-right text-[var(--color-muted)]">
                          {velocityToDisplay(row.velocityMs, unitSystem).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <span className="text-xs text-[var(--color-muted)]">
            Will insert <strong className="eng-num text-[var(--color-foreground)]">{previewItems.length}</strong>{' '}
            workspace items
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="theme-accent-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
            >
              <Layers className="h-3.5 w-3.5" />
              Insert Riser ({previewItems.length} Rows)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
