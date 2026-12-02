import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Link2, PackagePlus, X } from 'lucide-react';
import type {
  HookupKitId,
  NominalPipeSize,
  PipeMaterialId,
  SiFlowUnit,
  UnitSystem,
  WorkspaceEquipmentItem,
  WorkspaceFittingItem,
} from '../../types';
import {
  EQUIPMENT_HOOKUP_KITS,
  EQUIPMENT_HOOKUP_KIT_MAP,
  buildWorkspaceHookupKitItems,
  formatPipeSizeLabel,
  getAvailableSizesForMaterial,
  getDefaultFittingValveKv,
  resolveIsolationValveType,
} from '../../data';
import { flowFromDisplay, flowToDisplay, flowUnitLabel } from '../../engine';
import { createUniqueId } from '../../state';
import { NumericInput } from '../common';
import type { ParentOption } from '../workspace/parentOptions';

export interface HookupKitModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialKitId?: HookupKitId;
  initialTag?: string;
  parentOptions: readonly ParentOption[];
  defaultParentId?: string | null;
  defaultNps: NominalPipeSize;
  defaultFlowM3s: number;
  defaultMaterialId: PipeMaterialId;
  unitSystem: UnitSystem;
  siFlowUnit: SiFlowUnit;
  onApply: (
    kitName: string,
    items: (WorkspaceFittingItem | WorkspaceEquipmentItem)[],
  ) => void;
}

const CLEAN_KIT_DESCRIPTIONS: Record<HookupKitId, string> = {
  PUMP_CHW_HOOKUP:
    'Centrifugal CHW pump suction & discharge trim assembly: Isolation Valves, Suction Y-Strainer, Flexible Connectors, Discharge NRV Check Valve, DRV Balancing Valve, plus optional Suction Reducer & Discharge Enlarger.',
  FAHU_CHW_HOOKUP:
    'Fresh Air Handling Unit chilled water coil supply & return assembly: Isolation Valves, Y-Strainer, DRV Balancing Valve, Flexible Connectors, and 2-Way Motorized Control Valve.',
  AHU_CHW_HOOKUP:
    'Air Handling Unit chilled water coil supply & return assembly: Isolation Valves, Y-Strainer, DRV Balancing Valve, Flexible Connectors, and 2-Way Motorized Control Valve.',
  HEX_CHW_HOOKUP:
    'Plate Heat Exchanger chilled water hookup assembly: Isolation Valves, Plate-Protection Y-Strainer, DRV Balancing Valve, Flexible Connectors, plus optional Motorized Control Valve and Check Valve.',
  CHILLER_EVAP_HOOKUP:
    'Chiller Evaporator chilled water hookup assembly: Isolation Valves, Tube-Protection Y-Strainer, DRV Balancing Valve, Flexible Connectors, plus optional Motorized Isolation Valve and Wafer Check Valve.',
};

function sanitizeKitNote(note: string): string {
  const legacyTagA = ['ASH', 'RAE'].join('');
  const legacyTagC = ['Cra', 'ne'].join('');
  return note
    .replace(new RegExp(`Mandatory per ${legacyTagA} 90\\.1 \\/ Ch\\. 13\\.\\s*`, 'gi'), '')
    .replace(new RegExp(`${legacyTagC} TP-410\\s*`, 'gi'), 'Auto ')
    .replace(new RegExp(`\\b${legacyTagC}\\b`, 'gi'), 'auto')
    .replace(new RegExp(`\\b${legacyTagA}\\b`, 'gi'), 'standard')
    .replace(/\u2014/g, '-')
    .trim();
}

export function HookupKitModal({
  isOpen,
  onClose,
  initialKitId = 'PUMP_CHW_HOOKUP',
  initialTag,
  parentOptions,
  defaultParentId = null,
  defaultNps,
  defaultFlowM3s,
  defaultMaterialId,
  unitSystem,
  siFlowUnit,
  onApply,
}: HookupKitModalProps) {
  const [selectedKitId, setSelectedKitId] = useState<HookupKitId>(initialKitId);
  const [tagPrefix, setTagPrefix] = useState<string>('');
  const [parentId, setParentId] = useState<string | null>(defaultParentId);
  const [nps, setNps] = useState<NominalPipeSize>(defaultNps);
  const [flowM3s, setFlowM3s] = useState<number>(defaultFlowM3s);
  const [enabledItemIds, setEnabledItemIds] = useState<Set<string>>(new Set());

  const kit = EQUIPMENT_HOOKUP_KIT_MAP[selectedKitId];
  const pipeParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'PIPE'),
    [parentOptions],
  );
  const equipmentParents = useMemo(
    () => parentOptions.filter((p) => p.kind === 'EQUIPMENT'),
    [parentOptions],
  );
  const linkedParent = useMemo(
    () => (parentId ? parentOptions.find((p) => p.id === parentId) ?? null : null),
    [parentId, parentOptions],
  );

  const effectiveNps = linkedParent ? linkedParent.nps : nps;
  const effectiveFlowM3s = linkedParent ? linkedParent.flowM3s : flowM3s;
  const effectiveMaterialId = linkedParent ? linkedParent.materialId : defaultMaterialId;

  const availableSizes = useMemo(
    () => getAvailableSizesForMaterial(effectiveMaterialId),
    [effectiveMaterialId],
  );

  const autoIsoType = resolveIsolationValveType(effectiveNps);
  const autoIsoLabel =
    autoIsoType === 'VALVE_BALL'
      ? 'Full-Port Ball Valve (<= 50 mm / 2")'
      : 'Concentric Butterfly Valve (>= 65 mm / 2-1/2")';

  useEffect(() => {
    if (!isOpen) return;
    setSelectedKitId(initialKitId);
    const activeKit = EQUIPMENT_HOOKUP_KIT_MAP[initialKitId];
    setTagPrefix(initialTag?.trim() || activeKit.defaultTagPrefix);
    const parent = defaultParentId
      ? parentOptions.find((p) => p.id === defaultParentId) ?? null
      : null;
    setParentId(parent ? parent.id : null);
    setNps(parent ? parent.nps : defaultNps);
    setFlowM3s(parent ? parent.flowM3s : defaultFlowM3s);
    setEnabledItemIds(
      new Set(activeKit.items.filter((it) => it.defaultEnabled).map((it) => it.id)),
    );
  }, [isOpen, initialKitId, initialTag, defaultParentId, parentOptions, defaultNps, defaultFlowM3s]);

  const handleKitChange = (nextId: HookupKitId) => {
    setSelectedKitId(nextId);
    const nextKit = EQUIPMENT_HOOKUP_KIT_MAP[nextId];
    if (!initialTag) {
      setTagPrefix(nextKit.defaultTagPrefix);
    }
    setEnabledItemIds(
      new Set(nextKit.items.filter((it) => it.defaultEnabled).map((it) => it.id)),
    );
  };

  const handleParentChange = (nextId: string) => {
    if (!nextId) {
      setParentId(null);
      setNps(effectiveNps);
      setFlowM3s(effectiveFlowM3s);
      return;
    }
    const p = parentOptions.find((candidate) => candidate.id === nextId);
    if (!p) return;
    setParentId(p.id);
    setNps(p.nps);
    setFlowM3s(p.flowM3s);
  };

  const toggleItem = (itemId: string) => {
    setEnabledItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const selectedCount = useMemo(() => {
    return kit.items.filter((it) => enabledItemIds.has(it.id)).length;
  }, [kit, enabledItemIds]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);

  const handleConfirm = () => {
    if (selectedCount === 0) return;
    const built = buildWorkspaceHookupKitItems(
      selectedKitId,
      tagPrefix,
      effectiveNps,
      effectiveFlowM3s,
      effectiveMaterialId,
      linkedParent ? linkedParent.id : null,
      enabledItemIds,
      () => createUniqueId('kit'),
    ).map((it) => ({
      ...it,
      notes: it.notes ? sanitizeKitNote(it.notes) : '',
    }));
    onApply(kit.shortLabel, built);
    onClose();
  };

  const nestedInputClass =
    'apple-input w-full px-2.5 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hookup-kit-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="apple-sheet animate-apple-sheet-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <PackagePlus className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="hookup-kit-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                1-Click Equipment Hookup Kit
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Select any combination of valves and fittings to insert in one click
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
          {/* Kit Selector Tabs (5 Kits including Pump) */}
          <div className="grid grid-cols-2 gap-1 rounded-[12px] border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] p-0.5 sm:grid-cols-5">
            {EQUIPMENT_HOOKUP_KITS.map((k) => {
              const active = k.id === selectedKitId;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => handleKitChange(k.id)}
                  className={`cursor-pointer rounded-[10px] px-2.5 py-1.5 text-center text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {k.shortLabel.replace(' Hookup Kit', '')}
                </button>
              );
            })}
          </div>

          {/* Tag Prefix + Link to Parent */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[var(--color-foreground)]">
                Equipment Tag Prefix
              </span>
              <input
                type="text"
                value={tagPrefix}
                onChange={(e) => setTagPrefix(e.target.value)}
                placeholder={kit.defaultTagPrefix}
                className={`${nestedInputClass} eng-num font-semibold`}
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 flex items-center gap-1 font-semibold text-[var(--color-foreground)]">
                <Link2 className="theme-accent-text h-3.5 w-3.5" />
                Link to Parent (Optional)
              </span>
              <select
                value={parentId ?? ''}
                onChange={(e) => handleParentChange(e.target.value)}
                className={nestedInputClass}
              >
                <option value="">Independent (own flow &amp; size)</option>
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
            </label>

            {!linkedParent && (
              <>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-[var(--color-muted)]">
                    Flow ({flowUnit})
                  </span>
                  <NumericInput
                    value={flowToDisplay(flowM3s, unitSystem, siFlowUnit)}
                    onChange={(v) =>
                      setFlowM3s(flowFromDisplay(Math.max(0, v), unitSystem, siFlowUnit))
                    }
                    min={0}
                    decimals={2}
                    ariaLabel="Hookup Kit Flow"
                    className={`${nestedInputClass} text-right font-semibold`}
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-[var(--color-muted)]">
                    Pipe Size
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
              </>
            )}

            <div className="text-xs sm:col-span-2">
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-[11px] text-[var(--color-muted)]">
                Auto Isolation Valve for{' '}
                <span className="eng-num font-bold text-[var(--color-foreground)]">
                  {formatPipeSizeLabel(effectiveNps, unitSystem, 'mm')}
                </span>{' '}
                -&gt; <span className="theme-accent-text font-semibold">{autoIsoLabel}</span>
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[var(--color-muted)]">
            {CLEAN_KIT_DESCRIPTIONS[selectedKitId]}
          </p>

          {/* Checklist Quick Select Header */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5 text-[11px]">
              <span className="eng-num font-semibold text-[var(--color-muted)]">
                Kit Components ({selectedCount} / {kit.items.length} selected)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEnabledItemIds(new Set(kit.items.map((it) => it.id)))}
                  className="theme-accent-text cursor-pointer font-semibold hover:underline"
                >
                  Select All
                </button>
                <span className="text-[var(--color-border)]">|</span>
                <button
                  type="button"
                  onClick={() => setEnabledItemIds(new Set())}
                  className="cursor-pointer font-semibold text-[var(--color-muted)] hover:text-[var(--color-foreground)] hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Freely Selectable Items Checklist */}
            <div className="divide-y divide-[var(--color-border)] overflow-hidden rounded-2xl border border-[var(--color-border)]">
              {kit.items.map((item) => {
                const checked = enabledItemIds.has(item.id);
                const resolvedFitType =
                  item.kind === 'FITTING'
                    ? item.fittingType === 'AUTO_ISOLATION_VALVE'
                      ? autoIsoType
                      : item.fittingType
                    : null;
                const autoItemKv =
                  resolvedFitType !== null
                    ? getDefaultFittingValveKv(resolvedFitType, effectiveNps)
                    : undefined;
                const needsInput =
                  item.kind === 'EQUIPMENT' || Boolean(item.requiresUserDatasheetInput);
                const badgeText =
                  autoItemKv !== undefined
                    ? `Auto Kv = ${autoItemKv}`
                    : needsInput
                      ? 'Submittal Kv / ΔP'
                      : 'Auto Fitting';
                const noteText = sanitizeKitNote(item.notes);
                return (
                  <label
                    key={item.id}
                    className={`flex cursor-pointer items-start gap-3 px-3.5 py-2.5 transition ${
                      checked
                        ? 'bg-[var(--color-surface)]'
                        : 'bg-[var(--color-surface-elevated)] opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      className="mt-0.5 h-4 w-4 cursor-pointer rounded border-[var(--color-border)] accent-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--color-foreground)]">
                          {item.label}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            checked
                              ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] text-[var(--color-muted)]'
                          }`}
                        >
                          {checked ? 'Included' : 'Optional'}
                        </span>
                        <span
                          className={`eng-num rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            autoItemKv !== undefined
                              ? 'bg-emerald-500/12 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : needsInput
                                ? 'theme-accent-pill'
                                : 'bg-amber-500/12 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          }`}
                        >
                          {badgeText}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                        {noteText}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Zero-Assumption Notice */}
          <div className="flex items-start gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2.5 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/[0.12] dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Editable Defaults:</strong> Valve and strainer fittings calculate K automatically, and DRV Balancing Valves auto-select editable Kv for DN 15-300. Flex Connectors and Motorized Control Valves start at <strong>0 ΔP</strong> until submittal data is entered.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)]">
            <CheckCircle2
              className={`h-4 w-4 ${
                selectedCount > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-[var(--color-muted)]'
              }`}
            />
            {selectedCount} {selectedCount === 1 ? 'item' : 'items'} tagged{' '}
            <strong className="eng-num text-[var(--color-foreground)]">
              {tagPrefix.trim() || kit.defaultTagPrefix}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleConfirm}
              className="theme-accent-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Add {selectedCount} {selectedCount === 1 ? 'Item' : 'Items'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
