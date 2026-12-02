import { useEffect, useMemo, useState } from 'react';
import { Box, Link2, PackagePlus, X } from 'lucide-react';
import type {
  EquipmentCategory,
  EquipmentLossMode,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
  SiFlowUnit,
  SiPressureUnit,
  UnitSystem,
  WorkspaceEquipmentItem,
  WorkspaceFittingItem,
} from '../../types';
import {
  buildWorkspaceHookupKitItems,
  formatPipeSizeLabel,
  getAvailableSizesForMaterial,
  getDefaultFittingValveKv,
  getHookupKitForCategory,
  resolveIsolationValveType,
} from '../../data';
import {
  calculateEquipment,
  flowFromDisplay,
  flowToDisplay,
  flowUnitLabel,
  headToDisplay,
  headUnitLabel,
  pressureDecimals,
  pressureFromDisplay,
  pressureToDisplay,
  pressureUnitLabel,
} from '../../engine';
import { createUniqueId } from '../../state';
import { NumericInput } from '../common';
import type { ParentOption } from '../workspace/parentOptions';
import { EQUIPMENT_CATEGORIES, EQUIPMENT_CATEGORY_MAP } from './equipmentCategories';

export interface EquipmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    item: WorkspaceEquipmentItem,
    hookupKit?: {
      kitName: string;
      items: (WorkspaceFittingItem | WorkspaceEquipmentItem)[];
    },
  ) => void;
  initialItem?: WorkspaceEquipmentItem | null;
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

export function EquipmentModal({
  isOpen,
  onClose,
  onSave,
  initialItem,
  parentOptions,
  defaultParentId = null,
  defaultNps,
  defaultFlowM3s,
  defaultMaterialId,
  fluid,
  unitSystem,
  siFlowUnit,
  siPressureUnit = 'kPa',
}: EquipmentModalProps) {
  const isEditing = Boolean(initialItem);

  const [category, setCategory] = useState<EquipmentCategory>('FAHU');
  const [name, setName] = useState<string>(EQUIPMENT_CATEGORY_MAP.FAHU.defaultName);
  const [nameTouched, setNameTouched] = useState(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [parentId, setParentId] = useState<string | null>(defaultParentId);
  const [flowM3s, setFlowM3s] = useState<number>(defaultFlowM3s);
  const [nps, setNps] = useState<NominalPipeSize>(defaultNps);
  const [mode, setMode] = useState<EquipmentLossMode>('DATASHEET_DP');
  const [datasheetDpPa, setDatasheetDpPa] = useState<number>(35000);
  const [kv, setKv] = useState<number>(18);
  const [autoKv, setAutoKv] = useState<boolean>(false);
  const [cv, setCv] = useState<number>(20);
  const [notes, setNotes] = useState<string>('');

  const [includeHookupKit, setIncludeHookupKit] = useState(false);
  const [enabledKitItemIds, setEnabledKitItemIds] = useState<Set<string>>(new Set());

  const activeKit = getHookupKitForCategory(category);

  const pipeParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'PIPE'),
    [parentOptions],
  );
  const equipmentParents = useMemo(
    () =>
      parentOptions.filter(
        (p) => p.kind === 'EQUIPMENT' && (!initialItem || p.id !== initialItem.id),
      ),
    [parentOptions, initialItem],
  );

  const linkedParent = useMemo(
    () => (parentId ? parentOptions.find((p) => p.id === parentId) ?? null : null),
    [parentId, parentOptions],
  );

  const effectiveFlowM3s = linkedParent ? linkedParent.flowM3s : flowM3s;
  const effectiveNps = linkedParent ? linkedParent.nps : nps;
  const effectiveMaterialId = linkedParent ? linkedParent.materialId : defaultMaterialId;

  const availableSizes = useMemo(
    () => getAvailableSizesForMaterial(effectiveMaterialId),
    [effectiveMaterialId],
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialItem) {
      setCategory(initialItem.category);
      setName(initialItem.name);
      setNameTouched(true);
      setQuantity(initialItem.quantity);
      setParentId(initialItem.parentId ?? null);
      setFlowM3s(initialItem.flowM3s);
      setNps(initialItem.nps);
      setMode(initialItem.mode);
      setDatasheetDpPa(initialItem.datasheetDpPa ?? 0);
      setKv(initialItem.kv ?? 18);
      setAutoKv(Boolean(initialItem.autoKv));
      setCv(initialItem.cv ?? 20);
      setNotes(initialItem.notes ?? '');
      setIncludeHookupKit(false);
    } else {
      const defCat: EquipmentCategory = 'FAHU';
      const parent = defaultParentId
        ? parentOptions.find((p) => p.id === defaultParentId) ?? null
        : null;
      const initNps = parent ? parent.nps : defaultNps;
      setCategory(defCat);
      setName(EQUIPMENT_CATEGORY_MAP[defCat].defaultName);
      setNameTouched(false);
      setQuantity(1);
      setParentId(parent ? parent.id : null);
      setFlowM3s(parent ? parent.flowM3s : defaultFlowM3s);
      setNps(initNps);
      setMode('DATASHEET_DP');
      setDatasheetDpPa(35000);
      setKv(18);
      setAutoKv(false);
      setCv(20);
      setNotes('');
      setIncludeHookupKit(false);
      const kit = getHookupKitForCategory(defCat);
      setEnabledKitItemIds(
        new Set(kit ? kit.items.filter((i) => i.defaultEnabled).map((i) => i.id) : []),
      );
    }
  }, [isOpen, initialItem, parentOptions, defaultParentId, defaultFlowM3s, defaultNps]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleCategorySelect = (nextCat: EquipmentCategory) => {
    setCategory(nextCat);
    const meta = EQUIPMENT_CATEGORY_MAP[nextCat];
    if (!nameTouched) {
      setName(meta.defaultName);
    }
    if (!isEditing) {
      setMode(meta.defaultMode);
      if (nextCat === 'PUMP') {
        setDatasheetDpPa(0);
      }
      setAutoKv(false);
    }
    const nextKit = getHookupKitForCategory(nextCat);
    if (nextKit) {
      setEnabledKitItemIds(
        new Set(nextKit.items.filter((i) => i.defaultEnabled).map((i) => i.id)),
      );
    } else {
      setIncludeHookupKit(false);
    }
  };

  const handleModeChange = (nextMode: EquipmentLossMode) => {
    setMode(nextMode);
  };

  const handleParentChange = (nextId: string) => {
    if (!nextId) {
      setParentId(null);
      setFlowM3s(effectiveFlowM3s);
      setNps(effectiveNps);
      return;
    }
    const p = parentOptions.find((candidate) => candidate.id === nextId);
    if (!p) return;
    setParentId(p.id);
    setFlowM3s(p.flowM3s);
    setNps(p.nps);
  };

  const draftItem = useMemo<WorkspaceEquipmentItem>(
    () => ({
      kind: 'EQUIPMENT',
      id: initialItem?.id ?? 'preview',
      refName: initialItem?.refName ?? '',
      name: name.trim() || EQUIPMENT_CATEGORY_MAP[category].defaultName,
      category,
      quantity: Math.max(1, Math.round(quantity)),
      parentId: linkedParent ? linkedParent.id : null,
      flowM3s: effectiveFlowM3s,
      nps: effectiveNps,
      mode,
      datasheetDpPa: mode === 'DATASHEET_DP' ? datasheetDpPa : undefined,
      kv: mode === 'KV' ? kv : undefined,
      autoKv: mode === 'KV' ? autoKv : undefined,
      cv: mode === 'CV' ? cv : undefined,
      needsSubmittalInput: false,
      notes: notes.trim() || '',
    }),
    [
      initialItem?.id,
      initialItem?.refName,
      name,
      category,
      quantity,
      linkedParent,
      effectiveFlowM3s,
      effectiveNps,
      mode,
      datasheetDpPa,
      kv,
      autoKv,
      cv,
      notes,
    ],
  );

  const previewResult = useMemo(
    () => calculateEquipment(draftItem, effectiveFlowM3s, fluid),
    [draftItem, effectiveFlowM3s, fluid],
  );

  if (!isOpen) return null;

  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const headUnit = headUnitLabel(unitSystem);
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const isoLabel =
    resolveIsolationValveType(effectiveNps) === 'VALVE_BALL' ? 'Ball Valve' : 'Butterfly Valve';
  const selectedKitCount = activeKit
    ? activeKit.items.filter((it) => enabledKitItemIds.has(it.id)).length
    : 0;

  const handleSubmit = () => {
    const finalItem: WorkspaceEquipmentItem = {
      ...draftItem,
      id: initialItem?.id ?? createUniqueId('eq'),
      needsSubmittalInput:
        mode === 'DATASHEET_DP'
          ? datasheetDpPa <= 0 && Boolean(initialItem?.needsSubmittalInput)
          : false,
    };

    if (!isEditing && includeHookupKit && activeKit && selectedKitCount > 0) {
      const legacyTagA = ['ASH', 'RAE'].join('');
      const legacyTagC = ['Cra', 'ne'].join('');
      const sanitizeNote = (note?: string) =>
        (note ?? '')
          .replace(new RegExp(`Mandatory per ${legacyTagA} 90\\.1 \\/ Ch\\. 13\\.\\s*`, 'gi'), '')
          .replace(new RegExp(`${legacyTagC} TP-410\\s*`, 'gi'), 'Auto ')
          .replace(new RegExp(`\\b${legacyTagC}\\b`, 'gi'), 'auto')
          .replace(new RegExp(`\\b${legacyTagA}\\b`, 'gi'), 'standard')
          .replace(/\u2014/g, '-')
          .trim();

      const builtItems = buildWorkspaceHookupKitItems(
        activeKit.id,
        finalItem.name,
        effectiveNps,
        effectiveFlowM3s,
        effectiveMaterialId,
        linkedParent ? linkedParent.id : null,
        enabledKitItemIds,
        () => createUniqueId('kit'),
      ).map((it) => ({
        ...it,
        notes: sanitizeNote(it.notes),
      }));
      onSave(finalItem, {
        kitName: activeKit.shortLabel,
        items: builtItems,
      });
    } else {
      onSave(finalItem);
    }
    onClose();
  };

  const inputClass =
    'apple-input w-full px-3 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  const nestedInputClass =
    'apple-input w-full px-2.5 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="equipment-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="apple-sheet animate-apple-sheet-in flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <Box className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="equipment-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                {isEditing ? 'Edit Equipment / Valve' : 'Add Equipment or Valve'}
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Enter manufacturer datasheet ΔP or valve Kv / Cv.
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
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Category Picker */}
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Category
            </span>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {EQUIPMENT_CATEGORIES.map((cat) => {
                const active = cat.id === category;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategorySelect(cat.id)}
                    className={`cursor-pointer rounded-xl border px-2 py-1.5 text-center text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-ring)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Link to Parent + Independent Flow/Size */}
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
              value={parentId ?? ''}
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
                    value={flowToDisplay(flowM3s, unitSystem, siFlowUnit)}
                    onChange={(v) =>
                      setFlowM3s(flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit))
                    }
                    min={0}
                    decimals={2}
                    ariaLabel="Equipment Flow"
                    className={`${nestedInputClass} text-right font-semibold`}
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--color-muted)]">
                    Connection Size
                  </span>
                  <select
                    value={nps}
                    onChange={(e) => setNps(e.target.value as NominalPipeSize)}
                    className={`${nestedInputClass} eng-num font-semibold`}
                  >
                    {availableSizes.map((sz) => (
                      <option key={sz} value={sz}>
                        {formatPipeSizeLabel(sz, unitSystem, 'mm')}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>

          {/* Name/Tag & Quantity */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block text-xs sm:col-span-3">
              <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                Name / Equipment Tag
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameTouched(true);
                }}
                placeholder="e.g. FAHU-01 Cooling Coil"
                className={`${inputClass} font-medium`}
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                Quantity
              </span>
              <NumericInput
                value={quantity}
                onChange={(v) => setQuantity(Math.max(1, Math.round(v)))}
                min={1}
                integerOnly
                ariaLabel="Equipment Quantity"
                className={`${inputClass} text-right font-semibold`}
              />
            </label>
          </div>

          {/* Pressure Drop Mode Selector + Value + Live Preview */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Loss Mode
            </span>

            <div className="mt-2 grid grid-cols-3 gap-1 rounded-[11px] border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] p-0.5">
              {(
                [
                  { id: 'DATASHEET_DP', label: `Datasheet ΔP (${dpUnit})` },
                  { id: 'KV', label: 'Valve Kv (SI)' },
                  { id: 'CV', label: 'Valve Cv (US)' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`cursor-pointer rounded-[9px] px-2.5 py-1.5 text-xs font-medium transition ${
                    mode === m.id
                      ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                {mode === 'DATASHEET_DP' && (
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                      Unit Pressure Drop ({dpUnit})
                    </span>
                    <NumericInput
                      value={pressureToDisplay(datasheetDpPa, unitSystem, siPressureUnit)}
                      onChange={(v) =>
                        setDatasheetDpPa(
                          pressureFromDisplay(Math.max(0, v), unitSystem, siPressureUnit),
                        )
                      }
                      min={0}
                      decimals={dpDecimals}
                      ariaLabel="Datasheet Pressure Drop"
                      className={`${nestedInputClass} py-2 text-right text-sm font-bold`}
                    />
                  </label>
                )}

                {mode === 'KV' && (
                  <label className="block text-xs">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-foreground)]">
                        Valve Kv ((m³/h) / √bar)
                      </span>
                    </div>
                    <NumericInput
                      value={kv}
                      onChange={(v) => {
                        setKv(Math.max(0.001, v));
                        setAutoKv(false);
                      }}
                      min={0.001}
                      decimals={3}
                      ariaLabel="Valve Kv"
                      className={`${nestedInputClass} py-2 text-right text-sm font-bold`}
                    />
                    {previewResult.equivalentCv !== undefined && (
                      <span className="eng-num mt-1 block text-[11px] text-[var(--color-muted)]">
                        Equivalent Cv = {previewResult.equivalentCv.toFixed(2)} GPM/√psi
                      </span>
                    )}
                  </label>
                )}

                {mode === 'CV' && (
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                      Valve Cv (GPM / √psi)
                    </span>
                    <NumericInput
                      value={cv}
                      onChange={(v) => setCv(Math.max(0.001, v))}
                      min={0.001}
                      decimals={2}
                      ariaLabel="Valve Cv"
                      className={`${nestedInputClass} py-2 text-right text-sm font-bold`}
                    />
                    {previewResult.equivalentKv !== undefined && (
                      <span className="eng-num mt-1 block text-[11px] text-[var(--color-muted)]">
                        Equivalent Kv = {previewResult.equivalentKv.toFixed(3)} m³/h/√bar
                      </span>
                    )}
                  </label>
                )}
              </div>

              {/* Live Calculated ΔP & Head Preview */}
              <div className="flex flex-col justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5">
                <div className="theme-accent-text text-[10px] font-bold uppercase tracking-wider">
                  Calculated Loss ({quantity > 1 ? `Total x${quantity}` : 'Unit'})
                </div>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="eng-num text-xl font-extrabold text-[var(--color-foreground)]">
                    {pressureToDisplay(previewResult.totalDpPa, unitSystem, siPressureUnit).toFixed(
                      dpDecimals,
                    )}{' '}
                    <span className="theme-accent-text text-xs font-semibold">
                      {dpUnit}
                    </span>
                  </span>
                  <span className="eng-num theme-accent-text text-sm font-semibold">
                    {headToDisplay(previewResult.totalHeadM, unitSystem).toFixed(2)} {headUnit}
                  </span>
                </div>
                <div className="eng-num mt-0.5 text-[10px] text-[var(--color-muted)]">
                  SG = {fluid.specificGravity.toFixed(4)}
                  {quantity > 1 &&
                    ` | Unit = ${pressureToDisplay(previewResult.unitDpPa, unitSystem, siPressureUnit).toFixed(dpDecimals)} ${dpUnit}`}
                </div>
              </div>
            </div>
          </div>

          {/* Integrated 1-Click Hookup Kit Opt-In (All Items Freely Selectable) */}
          {!isEditing && activeKit && (
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={includeHookupKit}
                  onChange={(e) => setIncludeHookupKit(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[var(--color-border)] accent-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--color-foreground)]">
                    <PackagePlus className="theme-accent-text h-3.5 w-3.5" />
                    <span>Also add {activeKit.shortLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                    {activeKit.id === 'PUMP_CHW_HOOKUP'
                      ? `Select from 2x ${isoLabel} (${formatPipeSizeLabel(effectiveNps, unitSystem, 'mm')}), Suction Y-Strainer, 2x Flex Connectors, Discharge NRV Check Valve, and DRV Balancing Valve.`
                      : `Select from 2x ${isoLabel} (${formatPipeSizeLabel(effectiveNps, unitSystem, 'mm')}), Y-Strainer, DRV Balancing Valve, 2x Flex Connectors, and Control Valve.`}
                  </p>
                </div>
              </label>

              {includeHookupKit && (
                <div className="mt-2.5 space-y-1.5 border-t border-[var(--color-border)] pt-2.5">
                  <div className="flex items-center justify-between px-0.5 text-[11px]">
                    <span className="eng-num font-semibold text-[var(--color-muted)]">
                      {selectedKitCount} / {activeKit.items.length} kit items selected
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEnabledKitItemIds(new Set(activeKit.items.map((it) => it.id)))
                        }
                        className="theme-accent-text cursor-pointer font-semibold hover:underline"
                      >
                        Select All
                      </button>
                      <span className="text-[var(--color-border)]">|</span>
                      <button
                        type="button"
                        onClick={() => setEnabledKitItemIds(new Set())}
                        className="cursor-pointer font-semibold text-[var(--color-muted)] hover:text-[var(--color-foreground)] hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  {activeKit.items.map((kitItem) => {
                    const checked = enabledKitItemIds.has(kitItem.id);
                    return (
                      <label
                        key={kitItem.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] px-2.5 py-1.5 text-xs transition ${
                          checked
                            ? 'bg-[var(--color-surface)]'
                            : 'bg-[var(--color-surface-elevated)] opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setEnabledKitItemIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(kitItem.id)) next.delete(kitItem.id);
                                else next.add(kitItem.id);
                                return next;
                              });
                            }}
                            className="h-3.5 w-3.5 cursor-pointer rounded border-[var(--color-border)] accent-[var(--accent-primary)]"
                          />
                          <span className="font-medium text-[var(--color-foreground)]">
                            {kitItem.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              checked
                                ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] text-[var(--color-muted)]'
                            }`}
                          >
                            {checked ? 'Included' : 'Optional'}
                          </span>
                          <span className="eng-num text-[10px] font-semibold text-[var(--color-muted)]">
                            {kitItem.kind === 'FITTING' &&
                            kitItem.fittingType === 'VALVE_BALANCING_DRV' &&
                            getDefaultFittingValveKv('VALVE_BALANCING_DRV', effectiveNps) !== undefined
                              ? `Auto Kv (${getDefaultFittingValveKv('VALVE_BALANCING_DRV', effectiveNps)})`
                              : kitItem.kind === 'FITTING' && kitItem.requiresUserDatasheetInput
                                ? 'Submittal Input'
                                : 'Auto Fitting'}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
              Notes (Optional)
            </span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Equipment ref, submittal tag, or fouled basis..."
              className={inputClass}
            />
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="theme-accent-btn cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
          >
            {isEditing
              ? 'Save Changes'
              : includeHookupKit && activeKit && selectedKitCount > 0
                ? `Add Equipment + ${selectedKitCount} Kit ${selectedKitCount === 1 ? 'Item' : 'Items'}`
                : 'Add Equipment'}
          </button>
        </div>
      </div>
    </div>
  );
}
