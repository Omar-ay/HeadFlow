import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Link2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ButterflyOpeningAngle,
  ConnectionMode,
  EntranceProfile,
  FittingCategory,
  FittingGeometry,
  FittingLossMode,
  FittingType,
  LiftCheckStyle,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
  SiFlowUnit,
  SiPressureUnit,
  SwingCheckStyle,
  UnitSystem,
  WorkspaceFittingItem,
} from '../../types';
import {
  FITTINGS_CATALOG,
  FITTINGS_CATALOG_MAP,
  FITTING_CATEGORY_LABELS,
  REDUCER_ENLARGER_THETA_CHIPS_DEG,
  ROUNDED_ENTRANCE_K_TABLE,
  formatPipeSizeLabel,
  getAvailableButterflyAngles,
  getAvailableSizesForMaterial,
  getButterflyValveKv,
  getDefaultFittingValveKv,
  getPipeDimension,
} from '../../data';
import {
  calculateFitting,
  flowFromDisplay,
  flowToDisplay,
  flowUnitLabel,
  headToDisplay,
  headUnitLabel,
  pressureDecimals,
  pressureFromDisplay,
  pressureToDisplay,
  pressureUnitLabel,
  resolveConnectionType,
} from '../../engine';
import { createUniqueId, useProject } from '../../state';
import { NumericInput } from '../common';
import type { ParentOption } from '../workspace/parentOptions';
import { FittingSchematicSvg } from './FittingSchematicSvg';

export interface FittingPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (fitting: WorkspaceFittingItem) => void;
  initialFitting?: WorkspaceFittingItem | null;
  parentOptions: readonly ParentOption[];
  defaultParentId?: string | null;
  defaultNps: NominalPipeSize;
  defaultFlowM3s: number;
  defaultMaterialId: PipeMaterialId;
  fluid: ResolvedFluid;
  unitSystem: UnitSystem;
  siFlowUnit: SiFlowUnit;
  siPressureUnit?: SiPressureUnit;
}

type CategoryFilter = 'ALL' | FittingCategory;

const CATEGORY_ORDER: readonly CategoryFilter[] = [
  'ALL',
  'ELBOWS_BENDS',
  'TEES',
  'REDUCERS_ENLARGERS',
  'ENTRANCE_EXIT',
  'VALVES',
  'STRAINERS',
];

function pickDefaultOtherNps(
  type: FittingType,
  activeNps: NominalPipeSize,
  availableSizes: readonly NominalPipeSize[],
): NominalPipeSize {
  const idx = availableSizes.indexOf(activeNps);
  const preferSmaller = type === 'REDUCER_SUDDEN' || type === 'REDUCER_GRADUAL';
  if (idx >= 0) {
    if (preferSmaller) {
      if (idx > 0) return availableSizes[idx - 1];
      if (idx + 1 < availableSizes.length) return availableSizes[idx + 1];
    } else {
      if (idx + 1 < availableSizes.length) return availableSizes[idx + 1];
      if (idx > 0) return availableSizes[idx - 1];
    }
  }
  const fallback = availableSizes.find((s) => s !== activeNps);
  return fallback ?? '4"';
}

function buildDefaultGeometry(
  type: FittingType,
  activeNps: NominalPipeSize,
  availableSizes: readonly NominalPipeSize[],
  existing?: FittingGeometry,
): FittingGeometry {
  const entry = FITTINGS_CATALOG_MAP[type];
  const geom: FittingGeometry = {};

  if (entry.requiresOtherNps) {
    const validExisting =
      existing?.otherNps &&
      existing.otherNps !== activeNps &&
      availableSizes.includes(existing.otherNps)
        ? existing.otherNps
        : undefined;
    geom.otherNps = validExisting ?? pickDefaultOtherNps(type, activeNps, availableSizes);
  }
  if (entry.supportsTheta) {
    geom.thetaDeg = existing?.thetaDeg ?? 30;
  }
  if (entry.supportsEntranceProfile) {
    geom.entranceProfile = existing?.entranceProfile ?? 'SHARP';
    if (geom.entranceProfile === 'ROUNDED') {
      geom.entranceROverD = existing?.entranceROverD ?? 0.06;
    }
  }
  if (entry.supportsSwingCheckStyle) {
    geom.swingCheckStyle = existing?.swingCheckStyle ?? 'STANDARD';
  }
  if (entry.supportsLiftCheckStyle) {
    geom.liftCheckStyle = existing?.liftCheckStyle ?? 'WAFER_TILTING_DISC';
  }
  if (entry.supportsButterflyAngle) {
    geom.butterflyAngleDeg = existing?.butterflyAngleDeg ?? 90;
  }
  return geom;
}

function cleanNoteText(raw: string): string {
  return raw
    .replace(/\bCrane\s*TP-410\b/gi, 'standard')
    .replace(/\bCrane\b/gi, 'standard')
    .replace(/\bASHRAE\b/gi, 'standard')
    .replace(/\u2014/g, '-')
    .trim();
}

export const FittingPickerModal: React.FC<FittingPickerModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialFitting,
  parentOptions,
  defaultParentId = null,
  defaultNps,
  defaultFlowM3s,
  defaultMaterialId,
  fluid,
  unitSystem,
  siFlowUnit,
  siPressureUnit = 'kPa',
}) => {
  const { state } = useProject();
  const kvCatalog = state.kvCatalog;
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [nameTouched, setNameTouched] = useState(false);

  const [draft, setDraft] = useState<WorkspaceFittingItem>(() => {
    const defaultType: FittingType = 'ELBOW_90_LR';
    const sizes = getAvailableSizesForMaterial(defaultMaterialId);
    return {
      kind: 'FITTING',
      id: createUniqueId('fit'),
      refName: '',
      name: FITTINGS_CATALOG_MAP[defaultType].defaultName,
      quantity: 1,
      parentId: defaultParentId,
      flowM3s: defaultFlowM3s,
      nps: defaultNps,
      materialId: defaultMaterialId,
      type: defaultType,
      connectionMode: 'AUTO',
      geometry: buildDefaultGeometry(defaultType, defaultNps, sizes),
      kOverride: null,
      notes: '',
    };
  });

  const [kOverrideInput, setKOverrideInput] = useState<string>('');

  const pipeParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'PIPE'),
    [parentOptions],
  );
  const equipmentParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'EQUIPMENT'),
    [parentOptions],
  );

  const linkedParent = useMemo(
    () => (draft.parentId ? parentOptions.find((p) => p.id === draft.parentId) ?? null : null),
    [draft.parentId, parentOptions],
  );

  const effectiveNps = linkedParent ? linkedParent.nps : draft.nps;
  const effectiveFlowM3s = linkedParent ? linkedParent.flowM3s : draft.flowM3s;
  const effectiveMaterialId = linkedParent ? linkedParent.materialId : draft.materialId;

  const availableSizes = useMemo(
    () => getAvailableSizesForMaterial(effectiveMaterialId),
    [effectiveMaterialId],
  );
  const selectableOtherSizes = useMemo(
    () => availableSizes.filter((nps) => nps !== effectiveNps),
    [availableSizes, effectiveNps],
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialFitting) {
      const parent = initialFitting.parentId
        ? parentOptions.find((p) => p.id === initialFitting.parentId) ?? null
        : null;
      const mat = parent ? parent.materialId : initialFitting.materialId;
      const nps = parent ? parent.nps : initialFitting.nps;
      const sizes = getAvailableSizesForMaterial(mat);
      setDraft({
        ...initialFitting,
        geometry: buildDefaultGeometry(initialFitting.type, nps, sizes, initialFitting.geometry),
      });
      setNameTouched(true);
      setCategory('ALL');
      setSearchQuery('');
      setKOverrideInput(
        initialFitting.kOverride !== null && initialFitting.kOverride !== undefined
          ? String(initialFitting.kOverride)
          : '',
      );
    } else {
      const defaultType: FittingType = 'ELBOW_90_LR';
      const parent = defaultParentId
        ? parentOptions.find((p) => p.id === defaultParentId) ?? null
        : null;
      const mat = parent ? parent.materialId : defaultMaterialId;
      const nps = parent ? parent.nps : defaultNps;
      const flow = parent ? parent.flowM3s : defaultFlowM3s;
      const sizes = getAvailableSizesForMaterial(mat);
      setDraft({
        kind: 'FITTING',
        id: createUniqueId('fit'),
        refName: '',
        name: FITTINGS_CATALOG_MAP[defaultType].defaultName,
        quantity: 1,
        parentId: parent ? parent.id : null,
        flowM3s: flow,
        nps,
        materialId: mat,
        type: defaultType,
        connectionMode: 'AUTO',
        geometry: buildDefaultGeometry(defaultType, nps, sizes),
        kOverride: null,
        notes: '',
      });
      setNameTouched(false);
      setCategory('ALL');
      setSearchQuery('');
      setKOverrideInput('');
    }
  }, [isOpen, initialFitting, parentOptions, defaultParentId, defaultMaterialId, defaultNps, defaultFlowM3s]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const effectiveVelocityMs = useMemo(() => {
    const dim =
      getPipeDimension(effectiveMaterialId, effectiveNps) ??
      getPipeDimension('CS_SEAMLESS_A106_SCH40', effectiveNps);
    if (!dim || dim.idMm <= 0) return 0;
    const idM = dim.idMm / 1000;
    const area = (Math.PI * idM * idM) / 4;
    return Math.max(0, effectiveFlowM3s) / area;
  }, [effectiveMaterialId, effectiveNps, effectiveFlowM3s]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FITTINGS_CATALOG.filter((entry) => {
      if (category !== 'ALL' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.label.toLowerCase().includes(q) ||
        entry.shortLabel.toLowerCase().includes(q) ||
        FITTING_CATEGORY_LABELS[entry.category].toLowerCase().includes(q)
      );
    });
  }, [category, searchQuery]);

  const activeEntry = FITTINGS_CATALOG_MAP[draft.type];

  const liveResult = useMemo(
    () =>
      calculateFitting(
        {
          id: draft.id,
          name: draft.name,
          quantity: draft.quantity,
          type: draft.type,
          connectionMode: draft.connectionMode,
          geometry: draft.geometry,
          lossMode: draft.lossMode,
          kOverride: draft.kOverride ?? null,
          kvOverride: draft.kvOverride ?? null,
          cvOverride: draft.cvOverride ?? null,
          dpOverridePa: draft.dpOverridePa ?? null,
          needsSubmittalInput: draft.needsSubmittalInput,
          notes: draft.notes,
        },
        effectiveNps,
        effectiveMaterialId,
        effectiveVelocityMs,
        fluid,
        effectiveFlowM3s,
        kvCatalog,
      ),
    [draft, effectiveNps, effectiveMaterialId, effectiveVelocityMs, effectiveFlowM3s, fluid, kvCatalog],
  );

  const autoResolvedConn = useMemo(
    () => resolveConnectionType('AUTO', effectiveNps),
    [effectiveNps],
  );

  if (!isOpen) return null;

  const handleSelectType = (nextType: FittingType) => {
    const nextEntry = FITTINGS_CATALOG_MAP[nextType];
    setKOverrideInput('');
    setDraft((prev) => ({
      ...prev,
      type: nextType,
      name: nameTouched ? prev.name : nextEntry.defaultName,
      geometry: buildDefaultGeometry(nextType, effectiveNps, availableSizes, prev.geometry),
      lossMode: nextEntry.defaultLossMode,
      kOverride: null,
      kvOverride: null,
      cvOverride: null,
      dpOverridePa: nextEntry.defaultLossMode === 'DATASHEET_DP' ? 0 : null,
      needsSubmittalInput:
        nextType === 'VALVE_CONTROL' || nextType === 'FLEX_CONNECTOR' ? true : false,
    }));
  };

  const handleParentChange = (nextParentId: string) => {
    if (!nextParentId) {
      setDraft((prev) => ({
        ...prev,
        parentId: null,
        flowM3s: effectiveFlowM3s,
        nps: effectiveNps,
        materialId: effectiveMaterialId,
      }));
      return;
    }
    const targetParent = parentOptions.find((p) => p.id === nextParentId);
    if (!targetParent) return;
    const nextSizes = getAvailableSizesForMaterial(targetParent.materialId);
    setDraft((prev) => ({
      ...prev,
      parentId: targetParent.id,
      flowM3s: targetParent.flowM3s,
      nps: targetParent.nps,
      materialId: targetParent.materialId,
      geometry: buildDefaultGeometry(prev.type, targetParent.nps, nextSizes, prev.geometry),
    }));
  };

  const handleKOverrideChange = (raw: string) => {
    setKOverrideInput(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      setDraft((prev) => ({ ...prev, kOverride: null }));
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setDraft((prev) => ({ ...prev, kOverride: parsed }));
    }
  };

  const handleResetKOverride = () => {
    setKOverrideInput('');
    setDraft((prev) => ({ ...prev, kOverride: null }));
  };

  const isInvalid =
    draft.name.trim().length === 0 ||
    !Number.isInteger(draft.quantity) ||
    draft.quantity < 1 ||
    (activeEntry.requiresOtherNps &&
      (!draft.geometry.otherNps || draft.geometry.otherNps === effectiveNps));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isInvalid) return;
    onSave({
      ...draft,
      kind: 'FITTING',
      name: draft.name.trim(),
      quantity: Math.max(1, Math.round(draft.quantity)),
      flowM3s: effectiveFlowM3s,
      nps: effectiveNps,
      materialId: effectiveMaterialId,
      notes: draft.notes?.trim() || '',
    });
    onClose();
  };

  const dpDisp = pressureToDisplay(liveResult.totalDpPa, unitSystem, siPressureUnit);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const headDisp = headToDisplay(liveResult.totalHeadM, unitSystem);
  const headUnit = headUnitLabel(unitSystem);
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);

  const inputClass =
    'apple-input w-full px-3 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  const nestedInputClass =
    'apple-input w-full px-2.5 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-3 backdrop-blur-md sm:p-5 dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fitting-picker-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="apple-sheet animate-apple-sheet-in flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[24px]">
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5 text-[var(--color-foreground)]">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <Wrench className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="fitting-picker-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                {initialFitting ? 'Edit Fitting / Valve' : 'Add Fitting / Valve'}
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Active Pipe Size:{' '}
                <span className="eng-num font-semibold text-[var(--color-foreground)]">
                  {formatPipeSizeLabel(effectiveNps, unitSystem, 'mm')}
                </span>{' '}
                | Flow:{' '}
                <span className="eng-num theme-accent-text font-semibold">
                  {flowToDisplay(effectiveFlowM3s, unitSystem, siFlowUnit).toFixed(2)} {flowUnit}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Tabs + Search Catalog Picker */}
        <div className="shrink-0 space-y-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-[12px] border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] p-0.5">
              {CATEGORY_ORDER.map((cat) => {
                const isActive = category === cat;
                const label =
                  cat === 'ALL' ? `All (${FITTINGS_CATALOG.length})` : FITTING_CATEGORY_LABELS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`cursor-pointer rounded-[9px] px-2.5 py-1 text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${FITTINGS_CATALOG.length} fittings & valves...`}
                className="apple-input w-full py-1.5 pr-3 pl-8 text-xs placeholder:text-[var(--color-muted)]"
              />
            </div>
          </div>

          {/* Horizontal Scrollable Visual Fitting Strip */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {filteredCatalog.length === 0 ? (
              <div className="py-2 text-xs text-[var(--color-muted)]">
                No fittings match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredCatalog.map((entry) => {
                const selected = draft.type === entry.type;
                const previewFitting: WorkspaceFittingItem = {
                  ...draft,
                  id: `prev-${entry.type}`,
                  name: entry.defaultName,
                  quantity: 1,
                  type: entry.type,
                  geometry:
                    entry.type === draft.type
                      ? draft.geometry
                      : buildDefaultGeometry(entry.type, effectiveNps, availableSizes),
                };
                return (
                  <button
                    key={entry.type}
                    type="button"
                    onClick={() => handleSelectType(entry.type)}
                    className={`group flex w-[108px] shrink-0 cursor-pointer flex-col items-center justify-between rounded-2xl border p-1.5 text-center transition-all ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)] shadow-xs'
                        : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--accent-border)]'
                    }`}
                  >
                    <div className="flex h-11 w-full items-center justify-center">
                      <FittingSchematicSvg
                        fitting={previewFitting}
                        sectionNps={effectiveNps}
                        sectionMaterialId={effectiveMaterialId}
                        sectionVelocityMs={effectiveVelocityMs}
                        fluid={fluid}
                        unitSystem={unitSystem}
                        siPressureUnit={siPressureUnit}
                        compact
                        className="h-full w-full"
                      />
                    </div>
                    <span
                      className={`mt-1 line-clamp-2 text-[11px] leading-tight font-medium ${
                        selected
                          ? 'theme-accent-text font-semibold'
                          : 'text-[var(--color-muted)]'
                      }`}
                    >
                      {entry.shortLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Split-Pane Main Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
            {/* LEFT PANE: Interactive Parametric SVG + Live Hydraulic Readout */}
            <div className="flex flex-col gap-3.5 lg:col-span-7">
              <FittingSchematicSvg
                fitting={draft}
                sectionNps={effectiveNps}
                sectionMaterialId={effectiveMaterialId}
                sectionVelocityMs={effectiveVelocityMs}
                fluid={fluid}
                unitSystem={unitSystem}
                siPressureUnit={siPressureUnit}
                result={liveResult}
              />

              {/* Live Calculated KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2">
                  {liveResult.resolvedLossMode === 'KV' ? (
                    <>
                      <div className="text-[11px] font-medium text-[var(--color-muted)]">
                        Valve Kv
                      </div>
                      <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                        {liveResult.effectiveKv !== undefined
                          ? liveResult.effectiveKv.toFixed(liveResult.effectiveKv >= 100 ? 0 : 2)
                          : '-'}
                      </div>
                      {liveResult.isAutoKv !== undefined && (
                        <span
                          className={`text-[10px] font-semibold ${
                            liveResult.isAutoKv
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {liveResult.isAutoKv ? 'Auto catalog' : 'Manual Kv'}
                        </span>
                      )}
                    </>
                  ) : liveResult.resolvedLossMode === 'CV' ? (
                    <>
                      <div className="text-[11px] font-medium text-[var(--color-muted)]">
                        Valve Cv
                      </div>
                      <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                        {liveResult.effectiveCv !== undefined ? liveResult.effectiveCv.toFixed(2) : '-'}
                      </div>
                    </>
                  ) : liveResult.resolvedLossMode === 'DATASHEET_DP' ? (
                    <>
                      <div className="text-[11px] font-medium text-[var(--color-muted)]">
                        Unit ΔP
                      </div>
                      <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                        {pressureToDisplay(liveResult.unitDpPa, unitSystem, siPressureUnit).toFixed(dpDecimals)}{' '}
                        <span className="text-xs font-normal text-[var(--color-muted)]">{dpUnit}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-[11px] font-medium text-[var(--color-muted)]">
                        Unit K
                      </div>
                      <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                        {liveResult.kRefSection.toFixed(3)}
                      </div>
                      {draft.kOverride !== null && draft.kOverride !== undefined && (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                          Manual override
                        </span>
                      )}
                    </>
                  )}
                </div>
                <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2">
                  <div className="text-[11px] font-medium text-[var(--color-muted)]">
                    {liveResult.resolvedLossMode === 'K' ? `Total K (${draft.quantity} x K)` : 'Eq. Unit K'}
                  </div>
                  <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                    {liveResult.resolvedLossMode === 'K'
                      ? liveResult.totalK.toFixed(3)
                      : liveResult.kRefSection.toFixed(3)}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2">
                  <div className="theme-accent-text text-[11px] font-medium">
                    Total ΔP
                  </div>
                  <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                    {dpDisp.toFixed(dpDecimals)}{' '}
                    <span className="theme-accent-text text-xs font-normal">
                      {dpUnit}
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2">
                  <div className="theme-accent-text text-[11px] font-medium">
                    Total Head
                  </div>
                  <div className="eng-num mt-0.5 text-base font-bold text-[var(--color-foreground)]">
                    {headDisp.toFixed(3)}{' '}
                    <span className="theme-accent-text text-xs font-normal">
                      {headUnit}
                    </span>
                  </div>
                </div>
              </div>

              {/* Clean Calculation Summary */}
              <div className="space-y-1 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-xs">
                <div className="font-medium text-[var(--color-foreground)]">
                  {cleanNoteText(liveResult.velocityRefNote)}
                </div>
                <div className="eng-num text-[11px] text-[var(--color-muted)]">
                  {activeEntry.formulaSummary}
                </div>
              </div>

              {/* Warnings */}
              {liveResult.warnings.length > 0 && (
                <div className="space-y-1 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] px-3.5 py-2.5 dark:border-amber-500/30 dark:bg-amber-500/[0.12]">
                  {liveResult.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{cleanNoteText(w)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT PANE: Editable Form Parameters */}
            <div className="flex flex-col gap-3.5 lg:col-span-5">
              {/* Parent Link + Independent Flow/Size */}
              <div className="space-y-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foreground)]">
                    <Link2 className="theme-accent-text h-3.5 w-3.5" />
                    Link to Parent (Optional)
                  </label>
                  <span className="text-[10px] text-[var(--color-muted)]">
                    {linkedParent ? 'Inherits Flow & Size live' : 'Independent item'}
                  </span>
                </div>
                <select
                  value={draft.parentId ?? ''}
                  onChange={(e) => handleParentChange(e.target.value)}
                  className={nestedInputClass}
                >
                  <option value="">Independent (own flow &amp; pipe size)</option>
                  {pipeParents.length > 0 && (
                    <optgroup label="Pipes">
                      {pipeParents.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.ref} - {p.name || 'Pipe'} ({formatPipeSizeLabel(p.nps, unitSystem, 'mm')})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {equipmentParents.length > 0 && (
                    <optgroup label="Equipment">
                      {equipmentParents.map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.ref} - {eq.name || 'Equipment'} ({formatPipeSizeLabel(eq.nps, unitSystem, 'mm')})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>

                {!linkedParent && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <label className="block text-xs">
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-muted)]">
                        Flow ({flowUnit})
                      </span>
                      <NumericInput
                        value={flowToDisplay(draft.flowM3s, unitSystem, siFlowUnit)}
                        onChange={(v) =>
                          setDraft((prev) => ({
                            ...prev,
                            flowM3s: flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit),
                          }))
                        }
                        min={0}
                        decimals={2}
                        ariaLabel="Fitting Flow"
                        className={`${nestedInputClass} text-right font-semibold`}
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block text-[11px] font-semibold text-[var(--color-muted)]">
                        Pipe Size
                      </span>
                      <select
                        value={draft.nps}
                        onChange={(e) => {
                          const nextNps = e.target.value as NominalPipeSize;
                          setDraft((prev) => ({
                            ...prev,
                            nps: nextNps,
                            geometry: buildDefaultGeometry(
                              prev.type,
                              nextNps,
                              availableSizes,
                              prev.geometry,
                            ),
                          }));
                        }}
                        className={`${nestedInputClass} eng-num font-semibold`}
                      >
                        {availableSizes.map((nps) => (
                          <option key={nps} value={nps}>
                            {formatPipeSizeLabel(nps, unitSystem, 'mm')}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>

              {/* Name / Tag & Quantity */}
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-8">
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                    Fitting Name / Tag <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => {
                      setNameTouched(true);
                      setDraft((prev) => ({ ...prev, name: e.target.value }));
                    }}
                    placeholder={activeEntry.defaultName}
                    className={`${inputClass} py-2 text-sm`}
                  />
                </div>
                <div className="col-span-4">
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                    Quantity <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)]">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          quantity: Math.max(1, prev.quantity - 1),
                        }))
                      }
                      className="cursor-pointer px-2 py-2 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] hover:text-[var(--color-foreground)]"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={draft.quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setDraft((prev) => ({
                          ...prev,
                          quantity: Number.isFinite(val) && val >= 1 ? val : 1,
                        }));
                      }}
                      className="eng-num w-full bg-transparent py-1.5 text-center text-sm font-semibold text-[var(--color-foreground)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, quantity: prev.quantity + 1 }))
                      }
                      className="cursor-pointer px-2 py-2 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] hover:text-[var(--color-foreground)]"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Connection Mode */}
              {activeEntry.supportsConnectionOverride && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
                    End Connection Type
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded-[11px] border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] p-0.5">
                    {(
                      [
                        {
                          mode: 'AUTO' as ConnectionMode,
                          label: `Auto (${autoResolvedConn === 'THREADED' ? 'Thrd' : 'Flgd'})`,
                        },
                        { mode: 'THREADED' as ConnectionMode, label: 'Threaded' },
                        { mode: 'FLANGED_WELDED' as ConnectionMode, label: 'Flanged / Welded' },
                      ] as const
                    ).map((opt) => {
                      const active = draft.connectionMode === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, connectionMode: opt.mode }))
                          }
                          className={`cursor-pointer rounded-[9px] px-2 py-1.5 text-xs font-medium transition-all ${
                            active
                              ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                              : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                    Auto uses Threaded for &lt;= 50 mm (2&quot;) and Flanged / Welded for &gt;= 65 mm (2-1/2&quot;).
                  </p>
                </div>
              )}

              {/* Geometry: Connected Pipe Size (Reducers & Enlargers) */}
              {activeEntry.requiresOtherNps && (
                <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                      Connected Pipe Size
                    </label>
                    <select
                      value={draft.geometry.otherNps ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          geometry: {
                            ...prev.geometry,
                            otherNps: e.target.value as NominalPipeSize,
                          },
                        }))
                      }
                      className={`${nestedInputClass} eng-num py-2 text-sm`}
                    >
                      {selectableOtherSizes.map((nps) => (
                        <option key={nps} value={nps}>
                          {formatPipeSizeLabel(nps, unitSystem, 'mm')}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeEntry.supportsTheta && (
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-xs font-semibold text-[var(--color-foreground)]">
                          Total Included Cone Angle (θ)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={180}
                            step={1}
                            value={draft.geometry.thetaDeg ?? 30}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v)) {
                                setDraft((prev) => ({
                                  ...prev,
                                  geometry: {
                                    ...prev.geometry,
                                    thetaDeg: Math.max(1, Math.min(180, v)),
                                  },
                                }));
                              }
                            }}
                            className="apple-input eng-num w-16 rounded-lg px-2 py-0.5 text-right text-xs font-semibold"
                          />
                          <span className="text-xs font-semibold text-[var(--color-muted)]">°</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={180}
                        step={1}
                        value={draft.geometry.thetaDeg ?? 30}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            geometry: {
                              ...prev.geometry,
                              thetaDeg: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-full cursor-pointer accent-[var(--accent-primary)]"
                      />
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="mr-1 text-[11px] text-[var(--color-muted)]">Quick:</span>
                        {REDUCER_ENLARGER_THETA_CHIPS_DEG.map((deg) => {
                          const active = Math.round(draft.geometry.thetaDeg ?? 30) === deg;
                          return (
                            <button
                              key={deg}
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  geometry: { ...prev.geometry, thetaDeg: deg },
                                }))
                              }
                              className={`eng-num cursor-pointer rounded-full border px-2 py-0.5 text-xs font-medium transition-colors ${
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] font-semibold text-[var(--accent-on-primary)]'
                                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                              }`}
                            >
                              {deg}°
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Geometry: Entrance Profile + r/d */}
              {activeEntry.supportsEntranceProfile && (
                <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
                      Entrance Profile
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'SHARP' as EntranceProfile, label: 'Sharp Flush', sub: 'K = 0.50' },
                          { id: 'PROJECTING' as EntranceProfile, label: 'Projecting', sub: 'K = 1.00' },
                          { id: 'ROUNDED' as EntranceProfile, label: 'Rounded', sub: 'r/d curve' },
                        ] as const
                      ).map((p) => {
                        const active = (draft.geometry.entranceProfile ?? 'SHARP') === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                geometry: {
                                  ...prev.geometry,
                                  entranceProfile: p.id,
                                  entranceROverD:
                                    p.id === 'ROUNDED'
                                      ? (prev.geometry.entranceROverD ?? 0.06)
                                      : prev.geometry.entranceROverD,
                                },
                              }))
                            }
                            className={`flex cursor-pointer flex-col items-center rounded-xl border px-2 py-1.5 text-xs transition-colors ${
                              active
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                            }`}
                          >
                            <span className="font-semibold">{p.label}</span>
                            <span className={`eng-num text-[10px] ${active ? 'opacity-85' : 'text-[var(--color-muted)]'}`}>
                              {p.sub}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {draft.geometry.entranceProfile === 'ROUNDED' && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
                        Fillet Radius Ratio (r/d)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ROUNDED_ENTRANCE_K_TABLE.map((pt) => {
                          const active =
                            Math.abs((draft.geometry.entranceROverD ?? 0.06) - pt.rOverD) < 0.001;
                          return (
                            <button
                              key={pt.rOverD}
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  geometry: { ...prev.geometry, entranceROverD: pt.rOverD },
                                }))
                              }
                              className={`eng-num cursor-pointer rounded-xl border px-2.5 py-1 text-xs transition-colors ${
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] font-semibold text-[var(--accent-on-primary)]'
                                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                              }`}
                            >
                              {pt.rOverD === 0.15 ? '>=0.15' : pt.rOverD.toFixed(2)}{' '}
                              <span className={active ? 'opacity-85' : 'text-[var(--color-muted)]'}>
                                (K={pt.k.toFixed(2)})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Geometry: Swing Check Sub-Style */}
              {activeEntry.supportsSwingCheckStyle && (
                <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
                    Swing Check Style
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'STANDARD' as SwingCheckStyle, label: 'Standard Swing', sub: '100 · f_T' },
                        { id: 'CLEARWAY' as SwingCheckStyle, label: 'Clearway (Full Port)', sub: '50 · f_T' },
                      ] as const
                    ).map((opt) => {
                      const active = (draft.geometry.swingCheckStyle ?? 'STANDARD') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              geometry: { ...prev.geometry, swingCheckStyle: opt.id },
                            }))
                          }
                          className={`flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                          }`}
                        >
                          <span className="font-semibold">{opt.label}</span>
                          <span className={`eng-num text-[11px] ${active ? 'opacity-85' : 'text-[var(--color-muted)]'}`}>
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Geometry: Lift / Wafer Check Sub-Style */}
              {activeEntry.supportsLiftCheckStyle && (
                <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
                    Check Valve Body Style
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'WAFER_TILTING_DISC' as LiftCheckStyle,
                          label: 'Wafer / Tilting Disc (5°)',
                          sub: '40 / 30 / 20 · f_T',
                        },
                        {
                          id: 'LIFT_GLOBE' as LiftCheckStyle,
                          label: 'Lift Check (Globe Body)',
                          sub: '600 · f_T',
                        },
                      ] as const
                    ).map((opt) => {
                      const active =
                        (draft.geometry.liftCheckStyle ?? 'WAFER_TILTING_DISC') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              geometry: { ...prev.geometry, liftCheckStyle: opt.id },
                            }))
                          }
                          className={`flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                          }`}
                        >
                          <span className="font-semibold">{opt.label}</span>
                          <span className={`eng-num text-[11px] ${active ? 'opacity-85' : 'text-[var(--color-muted)]'}`}>
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Butterfly Opening Angle */}
              {activeEntry.supportsButterflyAngle && (() => {
                const availableAngles = getAvailableButterflyAngles(kvCatalog, effectiveNps);
                const selectedAngle = availableAngles.includes(draft.geometry.butterflyAngleDeg ?? 90)
                  ? (draft.geometry.butterflyAngleDeg ?? 90)
                  : 90;
                const previewButterflyKv = getButterflyValveKv(
                  effectiveNps,
                  selectedAngle,
                  kvCatalog,
                );
                return (
                  <div className="space-y-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--color-foreground)]">
                        {availableAngles.length > 1
                          ? 'Disc Opening Angle (90° = Full Open)'
                          : 'Disc Opening Angle'}
                      </span>
                      <span className="eng-num theme-accent-text font-semibold">
                        {previewButterflyKv !== undefined
                          ? `Kv = ${previewButterflyKv}`
                          : 'K fallback'}
                      </span>
                    </div>
                    {availableAngles.length > 1 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {availableAngles.map((ang) => {
                          const active = selectedAngle === ang;
                          return (
                            <button
                              key={ang}
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  geometry: {
                                    ...prev.geometry,
                                    butterflyAngleDeg: ang as ButterflyOpeningAngle,
                                  },
                                }))
                              }
                              className={`eng-num cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                              }`}
                            >
                              {ang}°
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--color-muted)]">
                        90° (Full Open) only - selected manufacturer only publishes full-open Kv.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Y-Strainer Advisory */}
              {draft.type === 'Y_STRAINER_K' && liveResult.resolvedLossMode !== 'DATASHEET_DP' && (
                <div className="space-y-1 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/[0.12] dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    {liveResult.autoKv !== undefined
                      ? `Clean-Screen Estimate Only (Auto Kv = ${liveResult.autoKv})`
                      : 'Clean-Screen Estimate Only (K = 250·f_T)'}
                  </div>
                  <p className="leading-relaxed text-amber-800 dark:text-amber-200/90">
                    Models a clean basket only. Switch Method below to ΔP to enter manufacturer fouled (50% clogged) submittal loss.
                  </p>
                </div>
              )}

              {/* Loss Method + Parameter Input */}
              {(() => {
                const mode = liveResult.resolvedLossMode;
                const autoKv = getDefaultFittingValveKv(
                  draft.type,
                  effectiveNps,
                  draft.geometry.liftCheckStyle,
                  draft.geometry.butterflyAngleDeg ?? 90,
                  kvCatalog,
                );
                const hasManualKv =
                  draft.kvOverride !== null &&
                  draft.kvOverride !== undefined &&
                  draft.kvOverride > 0;

                return (
                  <div className="space-y-2.5">
                    {activeEntry.allowedLossModes.length > 1 && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                          Calculation Method
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {activeEntry.allowedLossModes.map((m) => {
                            const active = mode === m;
                            const label =
                              m === 'KV'
                                ? 'Kv Factor'
                                : m === 'CV'
                                  ? 'Cv Factor'
                                  : m === 'DATASHEET_DP'
                                    ? 'Datasheet ΔP'
                                    : 'K Factor';
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  setDraft((prev) => ({ ...prev, lossMode: m as FittingLossMode }))
                                }
                                className={`cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                                    : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {mode === 'KV' && (
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs font-semibold text-[var(--color-foreground)]">
                            Valve Kv ((m³/h) / √bar)
                          </label>
                          {hasManualKv && autoKv !== undefined && (
                            <button
                              type="button"
                              onClick={() => setDraft((prev) => ({ ...prev, kvOverride: null }))}
                              className="theme-accent-text inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium hover:underline"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reset to Auto Kv ({autoKv})
                            </button>
                          )}
                        </div>
                        <NumericInput
                          value={hasManualKv ? (draft.kvOverride ?? null) : (liveResult.effectiveKv ?? null)}
                          allowEmpty
                          onEmpty={() => setDraft((prev) => ({ ...prev, kvOverride: null }))}
                          onChange={(v) =>
                            setDraft((prev) => ({
                              ...prev,
                              kvOverride: v > 0 ? v : null,
                              ...(v > 0 ? { needsSubmittalInput: false } : {}),
                            }))
                          }
                          min={0.001}
                          decimals={3}
                          placeholder={autoKv !== undefined ? `Auto: ${autoKv}` : 'Enter Kv > 0'}
                          ariaLabel="Valve Kv Override"
                          className={`${inputClass} eng-num text-right text-sm font-semibold`}
                        />
                      </div>
                    )}

                    {mode === 'CV' && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                          Valve Cv (US GPM / √psi)
                        </label>
                        <NumericInput
                          value={draft.cvOverride ?? null}
                          allowEmpty
                          onEmpty={() => setDraft((prev) => ({ ...prev, cvOverride: null }))}
                          onChange={(v) =>
                            setDraft((prev) => ({
                              ...prev,
                              cvOverride: v > 0 ? v : null,
                              ...(v > 0 ? { needsSubmittalInput: false } : {}),
                            }))
                          }
                          min={0.001}
                          decimals={2}
                          placeholder="Enter Cv > 0"
                          ariaLabel="Valve Cv Override"
                          className={`${inputClass} eng-num text-right text-sm font-semibold`}
                        />
                      </div>
                    )}

                    {mode === 'DATASHEET_DP' && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                          Manufacturer Submittal ΔP ({dpUnit})
                        </label>
                        <NumericInput
                          value={pressureToDisplay(draft.dpOverridePa ?? 0, unitSystem, siPressureUnit)}
                          onChange={(v) =>
                            setDraft((prev) => ({
                              ...prev,
                              dpOverridePa: pressureFromDisplay(Math.max(0, v), unitSystem, siPressureUnit),
                              ...(v > 0 ? { needsSubmittalInput: false } : {}),
                            }))
                          }
                          min={0}
                          decimals={dpDecimals}
                          ariaLabel={`Manufacturer Submittal ΔP (${dpUnit})`}
                          className={`${inputClass} eng-num text-right text-sm font-semibold`}
                        />
                      </div>
                    )}

                    {mode === 'K' && (
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs font-semibold text-[var(--color-foreground)]">
                            Manual K Override (Optional)
                          </label>
                          {draft.kOverride !== null && draft.kOverride !== undefined && (
                            <button
                              type="button"
                              onClick={handleResetKOverride}
                              className="theme-accent-text inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium hover:underline"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reset to Auto K
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={kOverrideInput}
                          onChange={(e) => handleKOverrideChange(e.target.value)}
                          placeholder={`Auto: ${liveResult.kRefSection.toFixed(3)} (blank = auto)`}
                          className={`${inputClass} eng-num text-sm`}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Notes */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draft.notes ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. Pump discharge isolation, riser turn..."
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
            <div className="hidden text-xs text-[var(--color-muted)] sm:block">
              {liveResult.resolvedLossMode === 'KV'
                ? 'ΔP = Qty · SG · (Q/Kv)² = '
                : liveResult.resolvedLossMode === 'CV'
                  ? 'ΔP = Qty · SG · (Q/Cv)² = '
                  : liveResult.resolvedLossMode === 'DATASHEET_DP'
                    ? 'ΔP = Qty · Datasheet ΔP = '
                    : 'ΔP = ΣK · (½ρv²) = '}
              <span className="eng-num font-semibold text-[var(--color-foreground)]">
                {dpDisp.toFixed(dpDecimals)} {dpUnit} ({headDisp.toFixed(3)} {headUnit})
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isInvalid}
                className="theme-accent-btn cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {initialFitting ? 'Update Fitting' : 'Add Fitting'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
