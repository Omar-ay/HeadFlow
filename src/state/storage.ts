import {
  DEFAULT_ITEM_COLORS,
  DEFAULT_KV_CATALOG_CONFIG,
  type ConnectionMode,
  type DividerColorId,
  type EquipmentCategory,
  type EquipmentLossMode,
  type FittingGeometry,
  type FittingLossMode,
  type FittingType,
  type ItemColorId,
  type ItemColorScheme,
  type KvCatalogConfig,
  type KvManufacturerId,
  type KvValveCategory,
  type NominalPipeSize,
  type PipeMaterialId,
  type ProjectState,
  type ShortcutActionId,
  type ShortcutBinding,
  type ShortcutConfig,
  type SiPressureUnit,
  type ThemeMode,
  type WorkspaceDividerItem,
  type WorkspaceEquipmentItem,
  type WorkspaceFittingItem,
  type WorkspaceItem,
  type WorkspacePipeItem,
} from '../types';
import {
  DEFAULT_CHW_TEMP_C,
  DEFAULT_SHORTCUT_BINDINGS,
  DEFAULT_SHORTCUT_CONFIG,
  FITTINGS_CATALOG_MAP,
  ITEM_COLOR_IDS,
  PIPE_MATERIAL_MAP,
  SHORTCUT_ACTIONS,
  createDefaultProject,
  isDarkTheme,
  isSizeSupportedForMaterial,
  isValidThemeMode,
  normalizePipeMaterialId,
} from '../data';
import { parseLogoDataUrl } from '../lib/branding';
import { normalizeParentChildGroups } from './projectReducer';

export const PROJECT_STORAGE_KEY = 'chwp-head-calc:project:v2';
export const LEGACY_PROJECT_STORAGE_KEY_V1 = 'chwp-head-calc:project:v1';
export const DIRTY_STATE_STORAGE_KEY = 'headflow:unsaved-changes:v1';
export const SHORTCUTS_STORAGE_KEY = 'chwp-head-calc:shortcuts:v2';
export const LEGACY_SHORTCUTS_STORAGE_KEY_V1 = 'chwp-head-calc:shortcuts:v1';

const VALID_ITEM_COLORS: ReadonlySet<ItemColorId> = new Set(ITEM_COLOR_IDS);

const VALID_KV_MANUFACTURERS: ReadonlySet<KvManufacturerId> = new Set([
  'CRANE',
  'MAPLEF',
  'HERZ',
  'DANFOSS',
  'IMI_TA',
  'OVENTROP',
  'BRAY',
]);

const VALID_KV_VALVE_CATEGORIES: readonly KvValveCategory[] = [
  'VALVE_BALANCING_DRV',
  'VALVE_BUTTERFLY',
  'VALVE_BALL',
  'VALVE_LIFT_CHECK',
  'Y_STRAINER_K',
];

const VALID_EQUIPMENT_CATEGORIES: ReadonlySet<EquipmentCategory> = new Set([
  'PUMP',
  'HEX',
  'FAHU',
  'AHU',
  'CHILLER_EVAP',
  'FCU',
  'CUSTOM',
]);

const LEGACY_EQUIPMENT_TO_FITTING: Record<string, FittingType> = {
  CONTROL_VALVE: 'VALVE_CONTROL',
  BALANCING_VALVE: 'VALVE_BALANCING_DRV',
  STRAINER: 'Y_STRAINER_K',
  FLEX_CONNECTOR: 'FLEX_CONNECTOR',
};

function normalizeFittingLossMode(raw: unknown): FittingLossMode | undefined {
  if (raw === 'K' || raw === 'KV' || raw === 'CV' || raw === 'DATASHEET_DP') return raw;
  return undefined;
}

function migrateLegacyEquipmentToFitting(
  entry: Record<string, unknown>,
  fallbackId: string,
  defaultMaterialId: PipeMaterialId,
  fallbackFlowM3s?: number,
  fallbackNps?: NominalPipeSize,
  fallbackParentId?: string | null,
  fallbackQty?: number,
): WorkspaceFittingItem | null {
  const rawCat = typeof entry.category === 'string' ? entry.category : '';
  const mappedType = LEGACY_EQUIPMENT_TO_FITTING[rawCat];
  if (!mappedType) return null;

  const eqMode = normalizeEquipmentMode(entry.mode);
  const lossMode: FittingLossMode =
    eqMode === 'CV' ? 'CV' : eqMode === 'KV' ? 'KV' : 'DATASHEET_DP';
  const nps = fallbackNps ?? normalizeNps(entry.nps, defaultMaterialId);
  const isAutoKv = Boolean(entry.autoKv);

  return {
    kind: 'FITTING',
    id:
      typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : fallbackId,
    refName: typeof entry.refName === 'string' ? entry.refName : '',
    name: typeof entry.name === 'string' && entry.name.trim() ? entry.name : 'Valve / Fitting',
    quantity: fallbackQty ?? normalizePositiveInt(entry.quantity, 1),
    parentId:
      fallbackParentId !== undefined
        ? fallbackParentId
        : typeof entry.parentId === 'string' && entry.parentId.trim()
          ? entry.parentId.trim()
          : null,
    flowM3s: fallbackFlowM3s ?? normalizeNonNegNumber(entry.flowM3s, 0),
    nps,
    materialId: defaultMaterialId,
    type: mappedType,
    connectionMode: 'AUTO',
    geometry: {},
    lossMode,
    kOverride: null,
    kvOverride:
      lossMode === 'KV' && !isAutoKv && typeof entry.kv === 'number' && Number.isFinite(entry.kv) && entry.kv > 0
        ? entry.kv
        : null,
    cvOverride:
      lossMode === 'CV' && typeof entry.cv === 'number' && Number.isFinite(entry.cv) && entry.cv > 0
        ? entry.cv
        : null,
    dpOverridePa:
      lossMode === 'DATASHEET_DP' &&
      typeof entry.datasheetDpPa === 'number' &&
      Number.isFinite(entry.datasheetDpPa)
        ? Math.max(0, entry.datasheetDpPa)
        : null,
    ...(typeof entry.needsSubmittalInput === 'boolean'
      ? { needsSubmittalInput: entry.needsSubmittalInput }
      : {}),
    ...(typeof entry.frozen === 'boolean' ? { frozen: entry.frozen } : {}),
    notes: typeof entry.notes === 'string' ? entry.notes : '',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const THEME_BAR_COLOR_MAP: Record<ThemeMode, string> = {
  light: '#0055B8',
  'light-forest': '#1D764A',
  'light-aurora': '#5761B2',
  'light-cobalt': '#5B21B6',
  dark: '#14141A',
  'dark-ocean': '#071C30',
  'dark-volt': '#101410',
  'dark-ember': '#161829',
};

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    const resolved: ThemeMode = isValidThemeMode(theme) ? theme : 'light';
    const dark = isDarkTheme(resolved);
    const scheme = dark ? 'dark' : 'only light';
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = scheme;

    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute('content', scheme);
    }

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', THEME_BAR_COLOR_MAP[resolved]);
    }
  }
}

function normalizeMaterialId(raw: unknown, fallback: PipeMaterialId): PipeMaterialId {
  if (typeof raw === 'string' && raw in PIPE_MATERIAL_MAP) {
    return normalizePipeMaterialId(raw as PipeMaterialId);
  }
  return normalizePipeMaterialId(fallback);
}

function normalizeNps(raw: unknown, materialId: PipeMaterialId): NominalPipeSize {
  const candidate = (typeof raw === 'string' ? raw : '4"') as NominalPipeSize;
  if (isSizeSupportedForMaterial(materialId, candidate)) {
    return candidate;
  }
  return materialId === 'SS_304_316_SCH40S' ? '12"' : '4"';
}

function normalizePositiveInt(raw: unknown, fallback = 1): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1
    ? Math.round(raw)
    : fallback;
}

function normalizeNonNegNumber(raw: unknown, fallback = 0): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : fallback;
}

function normalizeConnectionMode(raw: unknown): ConnectionMode {
  if (raw === 'THREADED' || raw === 'FLANGED_WELDED') return raw;
  return 'AUTO';
}

function normalizeFittingType(raw: unknown): FittingType {
  if (typeof raw === 'string' && raw in FITTINGS_CATALOG_MAP) {
    return raw as FittingType;
  }
  return 'ELBOW_90_STD';
}

function normalizeEquipmentCategory(raw: unknown): EquipmentCategory {
  if (typeof raw === 'string' && VALID_EQUIPMENT_CATEGORIES.has(raw as EquipmentCategory)) {
    return raw as EquipmentCategory;
  }
  return 'CUSTOM';
}

function normalizeEquipmentMode(raw: unknown): EquipmentLossMode {
  if (raw === 'CV' || raw === 'KV') return raw;
  return 'DATASHEET_DP';
}

function normalizeItemColor(raw: unknown, fallback: ItemColorId): ItemColorId {
  if (typeof raw === 'string' && VALID_ITEM_COLORS.has(raw as ItemColorId)) {
    return raw as ItemColorId;
  }
  return fallback;
}

function normalizeDividerColor(raw: unknown): DividerColorId {
  return normalizeItemColor(raw, 'sky');
}

function normalizeGeometry(raw: unknown): FittingGeometry {
  return isRecord(raw) ? ({ ...raw } as FittingGeometry) : {};
}

export function normalizeKvCatalog(raw: unknown): KvCatalogConfig {
  if (!isRecord(raw)) {
    return { preset: DEFAULT_KV_CATALOG_CONFIG.preset, overrides: {} };
  }
  const preset: KvManufacturerId =
    typeof raw.preset === 'string' && VALID_KV_MANUFACTURERS.has(raw.preset as KvManufacturerId)
      ? (raw.preset as KvManufacturerId)
      : DEFAULT_KV_CATALOG_CONFIG.preset;

  const overrides: Partial<Record<KvValveCategory, KvManufacturerId>> = {};
  if (isRecord(raw.overrides)) {
    for (const category of VALID_KV_VALVE_CATEGORIES) {
      const candidate = raw.overrides[category];
      if (
        typeof candidate === 'string' &&
        VALID_KV_MANUFACTURERS.has(candidate as KvManufacturerId)
      ) {
        overrides[category] = candidate as KvManufacturerId;
      }
    }
  }

  return { preset, overrides };
}

function migrateV1SectionsToItems(
  rawSections: unknown[],
  defaultMaterialId: PipeMaterialId,
): { ok: true; items: WorkspaceItem[] } | { ok: false; error: string } {
  const items: WorkspaceItem[] = [];

  for (let i = 0; i < rawSections.length; i += 1) {
    const s = rawSections[i];
    if (!isRecord(s)) {
      return { ok: false, error: `Section #${i + 1} is malformed.` };
    }

    const materialId = normalizeMaterialId(s.materialId, defaultMaterialId);
    const nps = normalizeNps(s.nps, materialId);
    const pipeId =
      typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `pipe-${Date.now()}-${i + 1}`;
    const pipeQty = normalizePositiveInt(s.quantity, 1);
    const flowM3s = normalizeNonNegNumber(s.flowM3s, 0);
    const lengthM = normalizeNonNegNumber(s.lengthM, 0);

    const pipeItem: WorkspacePipeItem = {
      kind: 'PIPE',
      id: pipeId,
      refName: '',
      name: typeof s.name === 'string' && s.name.trim() ? s.name : `Pipe ${i + 1}`,
      quantity: pipeQty,
      materialId,
      nps,
      flowM3s,
      lengthM,
      roughnessOverrideMm:
        typeof s.roughnessOverrideMm === 'number' &&
        Number.isFinite(s.roughnessOverrideMm) &&
        s.roughnessOverrideMm > 0
          ? s.roughnessOverrideMm
          : null,
      notes: typeof s.notes === 'string' ? s.notes : '',
    };
    items.push(pipeItem);

    const rawFittings = Array.isArray(s.fittings) ? s.fittings : [];
    for (let fi = 0; fi < rawFittings.length; fi += 1) {
      const f = rawFittings[fi];
      if (!isRecord(f)) continue;
      const fitQty = normalizePositiveInt(f.quantity, 1) * pipeQty;
      const fitItem: WorkspaceFittingItem = {
        kind: 'FITTING',
        id:
          typeof f.id === 'string' && f.id.trim()
            ? f.id.trim()
            : `fit-${Date.now()}-${i + 1}-${fi + 1}`,
        refName: '',
        name: typeof f.name === 'string' && f.name.trim() ? f.name : 'Fitting',
        quantity: fitQty,
        parentId: pipeId,
        flowM3s,
        nps,
        materialId,
        type: normalizeFittingType(f.type),
        connectionMode: normalizeConnectionMode(f.connectionMode),
        geometry: normalizeGeometry(f.geometry),
        kOverride:
          typeof f.kOverride === 'number' && Number.isFinite(f.kOverride) && f.kOverride >= 0
            ? f.kOverride
            : null,
        notes: typeof f.notes === 'string' ? f.notes : '',
      };
      items.push(fitItem);
    }

    const rawEquipment = Array.isArray(s.equipment) ? s.equipment : [];
    for (let ei = 0; ei < rawEquipment.length; ei += 1) {
      const eq = rawEquipment[ei];
      if (!isRecord(eq)) continue;
      const eqQty = normalizePositiveInt(eq.quantity, 1) * pipeQty;
      const migratedFit = migrateLegacyEquipmentToFitting(
        eq,
        `eq-${Date.now()}-${i + 1}-${ei + 1}`,
        materialId,
        flowM3s,
        nps,
        pipeId,
        eqQty,
      );
      if (migratedFit) {
        items.push(migratedFit);
        continue;
      }
      const eqItem: WorkspaceEquipmentItem = {
        kind: 'EQUIPMENT',
        id:
          typeof eq.id === 'string' && eq.id.trim()
            ? eq.id.trim()
            : `eq-${Date.now()}-${i + 1}-${ei + 1}`,
        refName: '',
        name: typeof eq.name === 'string' && eq.name.trim() ? eq.name : 'Equipment',
        category: normalizeEquipmentCategory(eq.category),
        quantity: eqQty,
        parentId: pipeId,
        flowM3s,
        nps,
        mode: normalizeEquipmentMode(eq.mode),
        ...(typeof eq.datasheetDpPa === 'number' && Number.isFinite(eq.datasheetDpPa)
          ? { datasheetDpPa: Math.max(0, eq.datasheetDpPa) }
          : {}),
        ...(typeof eq.cv === 'number' && Number.isFinite(eq.cv) ? { cv: Math.max(0, eq.cv) } : {}),
        ...(typeof eq.kv === 'number' && Number.isFinite(eq.kv) ? { kv: Math.max(0, eq.kv) } : {}),
        ...(typeof eq.needsSubmittalInput === 'boolean'
          ? { needsSubmittalInput: eq.needsSubmittalInput }
          : {}),
        notes: typeof eq.notes === 'string' ? eq.notes : '',
      };
      items.push(eqItem);
    }
  }

  return { ok: true, items: normalizeParentChildGroups(items) };
}

function normalizeV2Items(
  rawItems: unknown[],
  defaultMaterialId: PipeMaterialId,
): { ok: true; items: WorkspaceItem[] } | { ok: false; error: string } {
  const items: WorkspaceItem[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const entry = rawItems[i];
    if (!isRecord(entry)) {
      return { ok: false, error: `Workspace item #${i + 1} is malformed.` };
    }

    const kind = entry.kind;
    if (kind === 'DIVIDER') {
      const divider: WorkspaceDividerItem = {
        kind: 'DIVIDER',
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `div-${Date.now()}-${i + 1}`,
        title: typeof entry.title === 'string' && entry.title.trim() ? entry.title : 'Section',
        color: normalizeDividerColor(entry.color),
      };
      items.push(divider);
      continue;
    }

    if (kind === 'PIPE') {
      const materialId = normalizeMaterialId(entry.materialId, defaultMaterialId);
      const nps = normalizeNps(entry.nps, materialId);
      const pipe: WorkspacePipeItem = {
        kind: 'PIPE',
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `pipe-${Date.now()}-${i + 1}`,
        refName: typeof entry.refName === 'string' ? entry.refName : '',
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name : `Pipe ${i + 1}`,
        quantity: normalizePositiveInt(entry.quantity, 1),
        materialId,
        nps,
        flowM3s: normalizeNonNegNumber(entry.flowM3s, 0),
        lengthM: normalizeNonNegNumber(entry.lengthM, 0),
        roughnessOverrideMm:
          typeof entry.roughnessOverrideMm === 'number' &&
          Number.isFinite(entry.roughnessOverrideMm) &&
          entry.roughnessOverrideMm > 0
            ? entry.roughnessOverrideMm
            : null,
        ...(typeof entry.frozen === 'boolean' ? { frozen: entry.frozen } : {}),
        notes: typeof entry.notes === 'string' ? entry.notes : '',
      };
      items.push(pipe);
      continue;
    }

    if (kind === 'FITTING') {
      const materialId = normalizeMaterialId(entry.materialId, defaultMaterialId);
      const nps = normalizeNps(entry.nps, materialId);
      const lossMode = normalizeFittingLossMode(entry.lossMode);
      const fitting: WorkspaceFittingItem = {
        kind: 'FITTING',
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `fit-${Date.now()}-${i + 1}`,
        refName: typeof entry.refName === 'string' ? entry.refName : '',
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name : 'Fitting',
        quantity: normalizePositiveInt(entry.quantity, 1),
        parentId:
          typeof entry.parentId === 'string' && entry.parentId.trim()
            ? entry.parentId.trim()
            : null,
        flowM3s: normalizeNonNegNumber(entry.flowM3s, 0),
        nps,
        materialId,
        type: normalizeFittingType(entry.type),
        connectionMode: normalizeConnectionMode(entry.connectionMode),
        geometry: normalizeGeometry(entry.geometry),
        ...(lossMode ? { lossMode } : {}),
        kOverride:
          typeof entry.kOverride === 'number' &&
          Number.isFinite(entry.kOverride) &&
          entry.kOverride >= 0
            ? entry.kOverride
            : null,
        kvOverride:
          typeof entry.kvOverride === 'number' &&
          Number.isFinite(entry.kvOverride) &&
          entry.kvOverride > 0
            ? entry.kvOverride
            : null,
        cvOverride:
          typeof entry.cvOverride === 'number' &&
          Number.isFinite(entry.cvOverride) &&
          entry.cvOverride > 0
            ? entry.cvOverride
            : null,
        dpOverridePa:
          typeof entry.dpOverridePa === 'number' &&
          Number.isFinite(entry.dpOverridePa) &&
          entry.dpOverridePa >= 0
            ? entry.dpOverridePa
            : null,
        ...(typeof entry.needsSubmittalInput === 'boolean'
          ? { needsSubmittalInput: entry.needsSubmittalInput }
          : {}),
        ...(typeof entry.frozen === 'boolean' ? { frozen: entry.frozen } : {}),
        notes: typeof entry.notes === 'string' ? entry.notes : '',
      };
      items.push(fitting);
      continue;
    }

    if (kind === 'EQUIPMENT') {
      const migratedFit = migrateLegacyEquipmentToFitting(
        entry,
        `eq-${Date.now()}-${i + 1}`,
        defaultMaterialId,
      );
      if (migratedFit) {
        items.push(migratedFit);
        continue;
      }
      const nps = normalizeNps(entry.nps, defaultMaterialId);
      const eq: WorkspaceEquipmentItem = {
        kind: 'EQUIPMENT',
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `eq-${Date.now()}-${i + 1}`,
        refName: typeof entry.refName === 'string' ? entry.refName : '',
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name : 'Equipment',
        category: normalizeEquipmentCategory(entry.category),
        quantity: normalizePositiveInt(entry.quantity, 1),
        parentId:
          typeof entry.parentId === 'string' && entry.parentId.trim()
            ? entry.parentId.trim()
            : null,
        flowM3s: normalizeNonNegNumber(entry.flowM3s, 0),
        nps,
        mode: normalizeEquipmentMode(entry.mode),
        ...(typeof entry.datasheetDpPa === 'number' && Number.isFinite(entry.datasheetDpPa)
          ? { datasheetDpPa: Math.max(0, entry.datasheetDpPa) }
          : {}),
        ...(typeof entry.cv === 'number' && Number.isFinite(entry.cv)
          ? { cv: Math.max(0, entry.cv) }
          : {}),
        ...(typeof entry.kv === 'number' && Number.isFinite(entry.kv)
          ? { kv: Math.max(0, entry.kv) }
          : {}),
        ...(typeof entry.autoKv === 'boolean' ? { autoKv: entry.autoKv } : {}),
        ...(typeof entry.needsSubmittalInput === 'boolean'
          ? { needsSubmittalInput: entry.needsSubmittalInput }
          : {}),
        ...(typeof entry.frozen === 'boolean' ? { frozen: entry.frozen } : {}),
        notes: typeof entry.notes === 'string' ? entry.notes : '',
      };
      items.push(eq);
      continue;
    }

    return { ok: false, error: `Unknown workspace item kind at index ${i + 1}.` };
  }

  // Allow parentId pointing to PIPE or EQUIPMENT, clearing dangling pointers, self-links, and cycles
  const itemById = new Map<string, WorkspaceItem>();
  for (const it of items) {
    itemById.set(it.id, it);
  }

  const parentMap = new Map<string, string | null>();
  for (const it of items) {
    if (it.kind === 'FITTING' || it.kind === 'EQUIPMENT') {
      const candidate = it.parentId ? itemById.get(it.parentId) : undefined;
      const validTarget =
        candidate &&
        candidate.id !== it.id &&
        (candidate.kind === 'PIPE' || candidate.kind === 'EQUIPMENT');
      parentMap.set(it.id, validTarget ? candidate.id : null);
    }
  }

  // Break any parent cycles cleanly
  for (const it of items) {
    if (it.kind !== 'EQUIPMENT') continue;
    const visited = new Set<string>([it.id]);
    let curId = parentMap.get(it.id) ?? null;
    while (curId) {
      if (visited.has(curId)) {
        parentMap.set(it.id, null);
        break;
      }
      visited.add(curId);
      const curItem = itemById.get(curId);
      if (!curItem || curItem.kind !== 'EQUIPMENT') break;
      curId = parentMap.get(curId) ?? null;
    }
  }

  const cleaned = items.map((it) => {
    if (it.kind === 'FITTING' || it.kind === 'EQUIPMENT') {
      const resolvedParentId = parentMap.get(it.id) ?? null;
      if (resolvedParentId !== (it.parentId ?? null)) {
        return { ...it, parentId: resolvedParentId };
      }
    }
    return it;
  });

  return { ok: true, items: normalizeParentChildGroups(cleaned) };
}

/**
 * Validates and normalizes an unknown parsed JSON payload into a safe V2 ProjectState.
 * Seamlessly migrates legacy schemaVersion 1 projects (sections[]) into V2 flat workspace items[],
 * normalizes legacy CS_ERW_A53_SCH40 material IDs, siPressureUnit, itemColors, and parent-child groups.
 */
export function validateAndNormalizeProject(
  raw: unknown,
): { ok: true; state: ProjectState } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Project file must be a valid JSON object.' };
  }
  if (raw.schemaVersion !== 2 && raw.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported schema version (${String(raw.schemaVersion ?? 'missing')}). Expected version 2 (or legacy version 1).`,
    };
  }

  const defaults = createDefaultProject();
  const metaRaw = isRecord(raw.metadata) ? raw.metadata : {};
  const pumpRaw = isRecord(raw.pumpSettings) ? raw.pumpSettings : {};
  const fluidRaw = isRecord(raw.fluid) ? raw.fluid : {};
  const colorsRaw = isRecord(raw.itemColors) ? raw.itemColors : {};

  const theme: ThemeMode = isValidThemeMode(raw.theme) ? raw.theme : 'light';
  const unitSystem = raw.unitSystem === 'US' ? 'US' : 'SI';
  const siFlowUnit = raw.siFlowUnit === 'm3/h' ? 'm3/h' : 'L/s';
  const siPressureUnit: SiPressureUnit = raw.siPressureUnit === 'bar' ? 'bar' : 'kPa';
  const customViscosityUnit = raw.customViscosityUnit === 'Pa·s' ? 'Pa·s' : 'cP';
  const defaultMaterialId = normalizeMaterialId(raw.defaultMaterialId, defaults.defaultMaterialId);
  const itemColors: ItemColorScheme = {
    pipe: normalizeItemColor(colorsRaw.pipe, DEFAULT_ITEM_COLORS.pipe),
    fitting: normalizeItemColor(colorsRaw.fitting, DEFAULT_ITEM_COLORS.fitting),
    equipment: normalizeItemColor(colorsRaw.equipment, DEFAULT_ITEM_COLORS.equipment),
  };

  const fluid: ProjectState['fluid'] =
    fluidRaw.mode === 'CUSTOM'
      ? {
          mode: 'CUSTOM',
          name:
            typeof fluidRaw.name === 'string' && fluidRaw.name.trim()
              ? fluidRaw.name
              : 'Custom Fluid',
          densityKgM3:
            typeof fluidRaw.densityKgM3 === 'number' &&
            Number.isFinite(fluidRaw.densityKgM3) &&
            fluidRaw.densityKgM3 > 0
              ? fluidRaw.densityKgM3
              : 1000,
          dynamicViscosityPaS:
            typeof fluidRaw.dynamicViscosityPaS === 'number' &&
            Number.isFinite(fluidRaw.dynamicViscosityPaS) &&
            fluidRaw.dynamicViscosityPaS > 0
              ? fluidRaw.dynamicViscosityPaS
              : 0.001,
        }
      : {
          mode: 'PURE_WATER',
          temperatureC:
            typeof fluidRaw.temperatureC === 'number' && Number.isFinite(fluidRaw.temperatureC)
              ? Math.min(100, Math.max(4, fluidRaw.temperatureC))
              : DEFAULT_CHW_TEMP_C,
        };

  let itemsResult: { ok: true; items: WorkspaceItem[] } | { ok: false; error: string };
  if (raw.schemaVersion === 1) {
    if (!Array.isArray(raw.sections) || raw.sections.length === 0) {
      return { ok: false, error: 'Legacy v1 project file must contain at least one pipe section.' };
    }
    itemsResult = migrateV1SectionsToItems(raw.sections, defaultMaterialId);
  } else {
    if (!Array.isArray(raw.items)) {
      return { ok: false, error: 'Project file must contain an items array.' };
    }
    itemsResult = normalizeV2Items(raw.items, defaultMaterialId);
  }

  if (!itemsResult.ok) {
    return itemsResult;
  }

  const parsedLogo = parseLogoDataUrl(
    typeof metaRaw.companyLogoDataUrl === 'string' ? metaRaw.companyLogoDataUrl : null,
  );
  const hasValidLogo = parsedLogo !== null;

  const normalized: ProjectState = {
    schemaVersion: 2,
    theme,
    metadata: {
      projectName:
        typeof metaRaw.projectName === 'string'
          ? metaRaw.projectName
          : defaults.metadata.projectName,
      projectNumber:
        typeof metaRaw.projectNumber === 'string'
          ? metaRaw.projectNumber
          : defaults.metadata.projectNumber,
      systemTag:
        typeof metaRaw.systemTag === 'string' ? metaRaw.systemTag : defaults.metadata.systemTag,
      engineer: typeof metaRaw.engineer === 'string' ? metaRaw.engineer : '',
      client: typeof metaRaw.client === 'string' ? metaRaw.client : '',
      companyName: typeof metaRaw.companyName === 'string' ? metaRaw.companyName : '',
      companyLogoDataUrl: parsedLogo?.dataUrl ?? null,
      companyLogoWidth:
        hasValidLogo &&
        typeof metaRaw.companyLogoWidth === 'number' &&
        Number.isFinite(metaRaw.companyLogoWidth) &&
        metaRaw.companyLogoWidth > 0
          ? metaRaw.companyLogoWidth
          : null,
      companyLogoHeight:
        hasValidLogo &&
        typeof metaRaw.companyLogoHeight === 'number' &&
        Number.isFinite(metaRaw.companyLogoHeight) &&
        metaRaw.companyLogoHeight > 0
          ? metaRaw.companyLogoHeight
          : null,
      dateIso: typeof metaRaw.dateIso === 'string' ? metaRaw.dateIso : defaults.metadata.dateIso,
      notes: typeof metaRaw.notes === 'string' ? metaRaw.notes : '',
    },
    unitSystem,
    siFlowUnit,
    siPressureUnit,
    customViscosityUnit,
    fluid,
    defaultMaterialId,
    itemColors,
    linkParentChildQuantity:
      typeof raw.linkParentChildQuantity === 'boolean' ? raw.linkParentChildQuantity : false,
    autoSizeNewPipes:
      typeof raw.autoSizeNewPipes === 'boolean' ? raw.autoSizeNewPipes : false,
    kvCatalog: normalizeKvCatalog(raw.kvCatalog),
    pumpSettings: {
      safetyFactorPct:
        typeof pumpRaw.safetyFactorPct === 'number' &&
        Number.isFinite(pumpRaw.safetyFactorPct) &&
        pumpRaw.safetyFactorPct >= 0
          ? pumpRaw.safetyFactorPct
          : defaults.pumpSettings.safetyFactorPct,
      pumpEfficiencyPct:
        typeof pumpRaw.pumpEfficiencyPct === 'number' &&
        Number.isFinite(pumpRaw.pumpEfficiencyPct) &&
        pumpRaw.pumpEfficiencyPct > 0 &&
        pumpRaw.pumpEfficiencyPct <= 100
          ? pumpRaw.pumpEfficiencyPct
          : defaults.pumpSettings.pumpEfficiencyPct,
      motorEfficiencyPct:
        typeof pumpRaw.motorEfficiencyPct === 'number' &&
        Number.isFinite(pumpRaw.motorEfficiencyPct) &&
        pumpRaw.motorEfficiencyPct > 0 &&
        pumpRaw.motorEfficiencyPct <= 100
          ? pumpRaw.motorEfficiencyPct
          : defaults.pumpSettings.motorEfficiencyPct,
      includeMotorPower:
        typeof pumpRaw.includeMotorPower === 'boolean'
          ? pumpRaw.includeMotorPower
          : defaults.pumpSettings.includeMotorPower,
      ashraeVelocityProfile:
        typeof pumpRaw.ashraeVelocityProfile === 'string'
          ? (pumpRaw.ashraeVelocityProfile as ProjectState['pumpSettings']['ashraeVelocityProfile'])
          : defaults.pumpSettings.ashraeVelocityProfile,
      autoSizeMaxFrictionPaPerM:
        typeof pumpRaw.autoSizeMaxFrictionPaPerM === 'number' &&
        Number.isFinite(pumpRaw.autoSizeMaxFrictionPaPerM) &&
        pumpRaw.autoSizeMaxFrictionPaPerM > 0
          ? pumpRaw.autoSizeMaxFrictionPaPerM
          : null,
      designFlowOverrideM3s:
        typeof pumpRaw.designFlowOverrideM3s === 'number' &&
        Number.isFinite(pumpRaw.designFlowOverrideM3s) &&
        pumpRaw.designFlowOverrideM3s > 0
          ? pumpRaw.designFlowOverrideM3s
          : null,
    },
    items: itemsResult.items,
  };

  return { ok: true, state: normalized };
}

export function loadProjectFromStorage(): ProjectState | null {
  try {
    const rawV2 = window.localStorage.getItem(PROJECT_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      const result = validateAndNormalizeProject(parsed);
      if (result.ok) return result.state;
    }
    const rawV1 = window.localStorage.getItem(LEGACY_PROJECT_STORAGE_KEY_V1);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      const result = validateAndNormalizeProject(parsed);
      if (result.ok) return result.state;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveProjectToStorage(state: ProjectState): void {
  try {
    window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private-mode errors gracefully
  }
}

export function loadDirtyStateFromStorage(): boolean | null {
  try {
    const raw = window.localStorage.getItem(DIRTY_STATE_STORAGE_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return null;
  } catch {
    return null;
  }
}

export function saveDirtyStateToStorage(dirty: boolean): void {
  try {
    window.localStorage.setItem(DIRTY_STATE_STORAGE_KEY, dirty ? '1' : '0');
  } catch {
    // Ignore storage quota / private-mode errors gracefully
  }
}

export function parseProjectJson(
  text: string,
): { ok: true; state: ProjectState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text);
    return validateAndNormalizeProject(parsed);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON file.',
    };
  }
}

function sanitizeFilenamePart(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export function buildProjectFilename(state: ProjectState): string {
  const tag = sanitizeFilenamePart(state.metadata.systemTag || state.metadata.projectName, 'HeadFlow');
  const date = state.metadata.dateIso || new Date().toISOString().slice(0, 10);
  return `HeadFlow_Project_${tag}_${date}.headflow`;
}

export function downloadProjectJson(state: ProjectState): string {
  const filename = buildProjectFilename(state);
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

function isValidBinding(raw: unknown): raw is ShortcutBinding {
  return (
    isRecord(raw) &&
    typeof raw.ctrl === 'boolean' &&
    typeof raw.alt === 'boolean' &&
    typeof raw.shift === 'boolean' &&
    typeof raw.meta === 'boolean' &&
    typeof raw.key === 'string' &&
    raw.key.length > 0
  );
}

const LEGACY_SHORTCUT_KEY_MAP: Partial<Record<ShortcutActionId, string>> = {
  addPipe: 'addSection',
  deleteActiveItem: 'deleteActiveSection',
  openSettings: 'openShortcuts',
};

export function loadShortcutConfig(): ShortcutConfig {
  try {
    const raw =
      window.localStorage.getItem(SHORTCUTS_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_SHORTCUTS_STORAGE_KEY_V1);
    if (!raw) return DEFAULT_SHORTCUT_CONFIG;
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.bindings)) {
      return DEFAULT_SHORTCUT_CONFIG;
    }
    const merged: Record<ShortcutActionId, ShortcutBinding> = { ...DEFAULT_SHORTCUT_BINDINGS };
    for (const action of SHORTCUT_ACTIONS) {
      const legacyKey = LEGACY_SHORTCUT_KEY_MAP[action.id];
      const candidate =
        parsed.bindings[action.id] ?? (legacyKey ? parsed.bindings[legacyKey] : undefined);
      if (isValidBinding(candidate)) {
        merged[action.id] = {
          ctrl: candidate.ctrl,
          alt: candidate.alt,
          shift: candidate.shift,
          meta: candidate.meta,
          key: candidate.key,
        };
      }
    }
    return { version: 2, bindings: merged };
  } catch {
    return DEFAULT_SHORTCUT_CONFIG;
  }
}

export function saveShortcutConfig(config: ShortcutConfig): void {
  try {
    window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors gracefully
  }
}
