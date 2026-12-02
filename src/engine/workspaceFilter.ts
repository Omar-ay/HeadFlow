import {
  DN_BY_NPS,
  FITTINGS_CATALOG_MAP,
  FITTING_CATEGORY_LABELS,
  NPS_LIST,
  PIPE_MATERIAL_MAP,
  formatPipeSizeSi,
  normalizePipeMaterialId,
} from '../data';
import type {
  DividerColorId,
  EquipmentCategory,
  LimitStatus,
  NominalPipeSize,
  UnitSystem,
  WorkspaceEquipmentItem,
  WorkspaceEquipmentResult,
  WorkspaceFittingItem,
  WorkspaceFittingResult,
  WorkspaceItem,
  WorkspaceItemKind,
  WorkspaceItemResult,
  WorkspacePipeResult,
  WorkspaceSummaryResult,
} from '../types';
import { getEffectiveRefMap } from './naming';

export type WorkspaceStatusFilter =
  | 'PASS'
  | 'CAUTION'
  | 'EXCEED'
  | 'FROZEN'
  | 'ACTIVE'
  | 'NEEDS_SUBMITTAL';

export type WorkspaceSortBy =
  | 'ORDER'
  | 'HEAD_DESC'
  | 'HEAD_ASC'
  | 'FLOW_DESC'
  | 'VELOCITY_DESC'
  | 'NAME_ASC';

export interface WorkspaceFilterState {
  query: string;
  kinds: WorkspaceItemKind[];
  divisionIds: string[];
  sizes: NominalPipeSize[];
  statuses: WorkspaceStatusFilter[];
  sortBy: WorkspaceSortBy;
  keepParentContext: boolean;
}

export const UNGROUPED_DIVISION_ID = '__UNGROUPED__';

export const DEFAULT_WORKSPACE_FILTER: WorkspaceFilterState = {
  query: '',
  kinds: [],
  divisionIds: [],
  sizes: [],
  statuses: [],
  sortBy: 'ORDER',
  keepParentContext: true,
};

export interface FilterFacetOption<T extends string = string> {
  value: T;
  label: string;
  secondaryLabel?: string;
  count: number;
  totalCount: number;
  color?: DividerColorId;
}

export interface WorkspaceFilterFacetOptions {
  types: FilterFacetOption<WorkspaceItemKind>[];
  divisions: FilterFacetOption<string>[];
  sizes: FilterFacetOption<NominalPipeSize>[];
  statuses: FilterFacetOption<WorkspaceStatusFilter>[];
}

export interface WorkspaceFilterResult {
  filteredItems: WorkspaceItem[];
  matchedIds: Set<string>;
  contextOnlyIds: Set<string>;
  visibleIds: Set<string>;
  matchedCount: number;
  totalCount: number;
  matchedItemCount: number;
  totalItemCount: number;
  filteredDpPa: number;
  filteredHeadM: number;
  isActive: boolean;
  isSorted: boolean;
}

const NPS_ORDER_INDEX = new Map<NominalPipeSize, number>(
  NPS_LIST.map((nps, index) => [nps, index]),
);

const KIND_LABELS: Record<WorkspaceItemKind, string> = {
  PIPE: 'Pipe',
  FITTING: 'Fitting',
  EQUIPMENT: 'Equipment',
  DIVIDER: 'Divider',
};

export const WORKSPACE_STATUS_LABELS: Record<WorkspaceStatusFilter, string> = {
  PASS: 'Pass Limits',
  CAUTION: 'Caution',
  EXCEED: 'Exceed Limits',
  ACTIVE: 'Active',
  FROZEN: 'Frozen',
  NEEDS_SUBMITTAL: 'Needs Submittal',
};

const STATUS_FILTER_ORDER: readonly WorkspaceStatusFilter[] = [
  'PASS',
  'CAUTION',
  'EXCEED',
  'ACTIVE',
  'FROZEN',
  'NEEDS_SUBMITTAL',
];

const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  PUMP: 'Pump',
  HEX: 'Heat Exchanger (HEX)',
  FAHU: 'Fresh Air Handling Unit (FAHU)',
  AHU: 'Air Handling Unit (AHU)',
  CHILLER_EVAP: 'Chiller Evaporator',
  FCU: 'Fan Coil Unit (FCU)',
  CUSTOM: 'Custom Equipment / Specialty',
};

interface IndexedWorkspaceItem {
  item: WorkspaceItem;
  index: number;
  result: WorkspaceItemResult | undefined;
  effectiveRef: string;
  divisionId: string;
  divisionTitle: string;
  resolvedNps: NominalPipeSize | null;
  parentId: string | null;
  parentRef: string | null;
  searchHaystack: string;
  isFrozen: boolean;
  limitStatus: LimitStatus | null;
  needsSubmittal: boolean;
}

/** Returns true when at least one filtering criterion (excluding sortBy) is active. */
export function hasWorkspaceFilterCriteria(filter: WorkspaceFilterState): boolean {
  return (
    filter.query.trim().length > 0 ||
    filter.kinds.length > 0 ||
    filter.divisionIds.length > 0 ||
    filter.sizes.length > 0 ||
    filter.statuses.length > 0
  );
}

/** Returns true when any filter criterion or non-default sort order is active. */
export function isWorkspaceFilterActive(filter: WorkspaceFilterState): boolean {
  return hasWorkspaceFilterCriteria(filter) || filter.sortBy !== 'ORDER';
}

function combineLimitStatus(a: LimitStatus, b: LimitStatus): LimitStatus {
  if (a === 'EXCEED' || b === 'EXCEED') return 'EXCEED';
  if (a === 'CAUTION' || b === 'CAUTION') return 'CAUTION';
  return 'PASS';
}

function isEquipmentNeedsSubmittal(item: WorkspaceEquipmentItem): boolean {
  if (!item.needsSubmittalInput) return false;
  if (item.mode === 'DATASHEET_DP') {
    const val = item.datasheetDpPa ?? 0;
    return !Number.isFinite(val) || val <= 0;
  }
  if (item.mode === 'CV') {
    const val = item.cv ?? 0;
    return !Number.isFinite(val) || val <= 0;
  }
  if (item.mode === 'KV') {
    const val = item.kv ?? 0;
    return !Number.isFinite(val) || val <= 0;
  }
  return false;
}

function isFittingNeedsSubmittal(
  item: WorkspaceFittingItem,
  fittingRes: WorkspaceFittingResult | undefined,
): boolean {
  if (!item.needsSubmittalInput) return false;
  const mode = fittingRes?.resolvedLossMode ?? item.lossMode ?? 'K';
  if (mode === 'DATASHEET_DP') {
    const val = item.dpOverridePa ?? 0;
    return !Number.isFinite(val) || val <= 0;
  }
  if (mode === 'CV') {
    const val = item.cvOverride ?? 0;
    return !Number.isFinite(val) || val <= 0;
  }
  if (mode === 'KV') {
    const val = fittingRes?.effectiveKv ?? item.kvOverride ?? 0;
    return !Number.isFinite(val) || val <= 0;
  }
  return false;
}

function getSizeSearchTokens(nps: NominalPipeSize | null): string[] {
  if (!nps) return [];
  const dn = DN_BY_NPS[nps];
  if (!dn) return [nps];
  return [nps, `DN${dn}`, `DN ${dn}`, `${dn}mm`, `${dn} mm`];
}

function buildIndexedWorkspace(
  items: readonly WorkspaceItem[],
  summary: WorkspaceSummaryResult,
): IndexedWorkspaceItem[] {
  const resultMap = new Map<string, WorkspaceItemResult>();
  for (const res of summary.items) {
    resultMap.set(res.itemId, res);
  }

  const fallbackRefMap = getEffectiveRefMap(items);
  const effectiveRefMap = new Map<string, string>();
  for (const item of items) {
    if (item.kind === 'DIVIDER') continue;
    const res = resultMap.get(item.id);
    const ref =
      res && res.kind !== 'DIVIDER' && res.effectiveRef
        ? res.effectiveRef
        : (fallbackRefMap.get(item.id) ?? '');
    effectiveRefMap.set(item.id, ref);
  }

  let currentDivisionId = UNGROUPED_DIVISION_ID;
  let currentDivisionTitle = 'Ungrouped';

  return items.map((item, index) => {
    const result = resultMap.get(item.id);

    if (item.kind === 'DIVIDER') {
      currentDivisionId = item.id;
      currentDivisionTitle = item.title.trim() || 'Untitled Section';
      const tokens = [item.title, currentDivisionTitle, 'divider', 'section'];
      return {
        item,
        index,
        result,
        effectiveRef: '',
        divisionId: currentDivisionId,
        divisionTitle: currentDivisionTitle,
        resolvedNps: null,
        parentId: null,
        parentRef: null,
        searchHaystack: tokens.join(' ').toLowerCase(),
        isFrozen: false,
        limitStatus: null,
        needsSubmittal: false,
      };
    }

    const effectiveRef = effectiveRefMap.get(item.id) ?? '';
    const isFrozen = Boolean(
      item.frozen || (result && result.kind !== 'DIVIDER' && result.isFrozen),
    );

    if (item.kind === 'PIPE') {
      const pipeRes = result?.kind === 'PIPE' ? (result as WorkspacePipeResult) : undefined;
      const mat = PIPE_MATERIAL_MAP[normalizePipeMaterialId(item.materialId)];
      const limitStatus = pipeRes
        ? combineLimitStatus(pipeRes.velocityCheck.status, pipeRes.frictionRateCheck.status)
        : null;

      const tokens = [
        effectiveRef,
        item.refName,
        item.name,
        item.notes ?? '',
        'pipe',
        currentDivisionTitle,
        ...getSizeSearchTokens(item.nps),
        mat ? `${mat.name} ${mat.shortName} ${mat.shortLabel}` : '',
        isFrozen ? 'frozen' : 'active',
        limitStatus ? limitStatus.toLowerCase() : '',
      ];

      return {
        item,
        index,
        result,
        effectiveRef,
        divisionId: currentDivisionId,
        divisionTitle: currentDivisionTitle,
        resolvedNps: item.nps,
        parentId: null,
        parentRef: null,
        searchHaystack: tokens.join(' ').toLowerCase(),
        isFrozen,
        limitStatus,
        needsSubmittal: false,
      };
    }

    if (item.kind === 'FITTING') {
      const fittingItem = item as WorkspaceFittingItem;
      const fittingRes =
        result?.kind === 'FITTING' ? (result as WorkspaceFittingResult) : undefined;
      const resolvedNps = fittingRes?.resolvedNps ?? fittingItem.nps;
      const resolvedMaterialId = fittingRes?.resolvedMaterialId ?? fittingItem.materialId;
      const mat = PIPE_MATERIAL_MAP[normalizePipeMaterialId(resolvedMaterialId)];
      const catalogEntry = FITTINGS_CATALOG_MAP[fittingItem.type];
      const parentId = fittingRes ? fittingRes.parentId : (fittingItem.parentId ?? null);
      const parentRef =
        fittingRes?.parentRef ?? (parentId ? (effectiveRefMap.get(parentId) ?? null) : null);

      const needsSubmittal = isFittingNeedsSubmittal(fittingItem, fittingRes);
      const lossMode = fittingRes?.resolvedLossMode ?? fittingItem.lossMode ?? 'K';

      const tokens = [
        effectiveRef,
        fittingItem.refName,
        fittingItem.name,
        fittingItem.notes ?? '',
        'fitting',
        currentDivisionTitle,
        catalogEntry ? `${catalogEntry.label} ${catalogEntry.shortLabel} ${catalogEntry.defaultName}` : '',
        catalogEntry ? FITTING_CATEGORY_LABELS[catalogEntry.category] : '',
        ...getSizeSearchTokens(resolvedNps),
        mat ? `${mat.name} ${mat.shortName} ${mat.shortLabel}` : '',
        parentRef ?? '',
        lossMode === 'KV' ? 'kv' : lossMode === 'CV' ? 'cv' : lossMode === 'DATASHEET_DP' ? 'datasheet dp' : 'k factor',
        fittingItem.type === 'VALVE_BUTTERFLY' ? `${fittingItem.geometry.butterflyAngleDeg ?? 90} deg` : '',
        fittingRes?.resolvedConnection === 'THREADED'
          ? 'threaded screwed'
          : fittingRes?.resolvedConnection === 'FLANGED_WELDED'
            ? 'flanged welded'
            : '',
        isFrozen ? 'frozen' : 'active',
        needsSubmittal ? 'needs submittal' : '',
      ];

      return {
        item,
        index,
        result,
        effectiveRef,
        divisionId: currentDivisionId,
        divisionTitle: currentDivisionTitle,
        resolvedNps,
        parentId,
        parentRef,
        searchHaystack: tokens.join(' ').toLowerCase(),
        isFrozen,
        limitStatus: null,
        needsSubmittal,
      };
    }

    const equipItem = item as WorkspaceEquipmentItem;
    const equipRes =
      result?.kind === 'EQUIPMENT' ? (result as WorkspaceEquipmentResult) : undefined;
    const resolvedNps = equipRes?.resolvedNps ?? equipItem.nps;
    const resolvedMat = equipRes?.resolvedMaterialId
      ? PIPE_MATERIAL_MAP[normalizePipeMaterialId(equipRes.resolvedMaterialId)]
      : undefined;
    const parentId = equipRes ? equipRes.parentId : (equipItem.parentId ?? null);
    const parentRef =
      equipRes?.parentRef ?? (parentId ? (effectiveRefMap.get(parentId) ?? null) : null);
    const needsSubmittal = isEquipmentNeedsSubmittal(equipItem);

    const tokens = [
      effectiveRef,
      equipItem.refName,
      equipItem.name,
      equipItem.notes ?? '',
      'equipment',
      currentDivisionTitle,
      EQUIPMENT_CATEGORY_LABELS[equipItem.category] ?? '',
      ...getSizeSearchTokens(resolvedNps),
      resolvedMat
        ? `${resolvedMat.name} ${resolvedMat.shortName} ${resolvedMat.shortLabel}`
        : '',
      parentRef ?? '',
      equipItem.mode === 'DATASHEET_DP'
        ? 'datasheet dp'
        : equipItem.mode === 'CV'
          ? 'cv'
          : 'kv',
      isFrozen ? 'frozen' : 'active',
      needsSubmittal ? 'needs submittal' : '',
    ];

    return {
      item,
      index,
      result,
      effectiveRef,
      divisionId: currentDivisionId,
      divisionTitle: currentDivisionTitle,
      resolvedNps,
      parentId,
      parentRef,
      searchHaystack: tokens.join(' ').toLowerCase(),
      isFrozen,
      limitStatus: null,
      needsSubmittal,
    };
  });
}

function itemMatchesStatus(
  entry: IndexedWorkspaceItem,
  status: WorkspaceStatusFilter,
): boolean {
  if (entry.item.kind === 'DIVIDER') return false;
  switch (status) {
    case 'PASS':
      return entry.limitStatus === 'PASS';
    case 'CAUTION':
      return entry.limitStatus === 'CAUTION';
    case 'EXCEED':
      return entry.limitStatus === 'EXCEED';
    case 'FROZEN':
      return entry.isFrozen;
    case 'ACTIVE':
      return !entry.isFrozen;
    case 'NEEDS_SUBMITTAL':
      return entry.needsSubmittal;
  }
}

function tokenizeQuery(query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).filter((t) => t.length > 0);
}

function itemMatchesFilter(
  entry: IndexedWorkspaceItem,
  filter: WorkspaceFilterState,
  queryTokens: readonly string[],
): boolean {
  if (filter.kinds.length > 0 && !filter.kinds.includes(entry.item.kind)) {
    return false;
  }

  if (filter.divisionIds.length > 0 && !filter.divisionIds.includes(entry.divisionId)) {
    return false;
  }

  if (filter.sizes.length > 0) {
    if (!entry.resolvedNps || !filter.sizes.includes(entry.resolvedNps)) {
      return false;
    }
  }

  if (filter.statuses.length > 0) {
    if (!filter.statuses.some((status) => itemMatchesStatus(entry, status))) {
      return false;
    }
  }

  if (queryTokens.length > 0) {
    if (!queryTokens.every((tok) => entry.searchHaystack.includes(tok))) {
      return false;
    }
  }

  return true;
}

function getSortableHeadM(entry: IndexedWorkspaceItem): number {
  if (!entry.result || entry.result.kind === 'DIVIDER') return 0;
  return entry.result.totalHeadM;
}

function getSortableFlowM3s(entry: IndexedWorkspaceItem): number {
  if (entry.item.kind === 'DIVIDER') return -1;
  if (entry.item.kind === 'PIPE') return entry.item.flowM3s;
  if (entry.result && (entry.result.kind === 'FITTING' || entry.result.kind === 'EQUIPMENT')) {
    return entry.result.resolvedFlowM3s;
  }
  return entry.item.flowM3s;
}

function getSortableVelocityMs(entry: IndexedWorkspaceItem): number {
  if (entry.result?.kind === 'PIPE' || entry.result?.kind === 'FITTING') {
    return entry.result.velocityMs;
  }
  return -1;
}

function getSortableName(entry: IndexedWorkspaceItem): string {
  if (entry.item.kind === 'DIVIDER') {
    return (entry.item.title || 'Untitled Section').toLocaleLowerCase();
  }
  return (entry.item.name || entry.effectiveRef).toLocaleLowerCase();
}

function sortIndexedEntries(
  entries: IndexedWorkspaceItem[],
  sortBy: WorkspaceSortBy,
): IndexedWorkspaceItem[] {
  if (sortBy === 'ORDER') {
    return entries;
  }

  const copy = [...entries];
  copy.sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case 'HEAD_DESC':
        cmp = getSortableHeadM(b) - getSortableHeadM(a);
        break;
      case 'HEAD_ASC':
        cmp = getSortableHeadM(a) - getSortableHeadM(b);
        break;
      case 'FLOW_DESC':
        cmp = getSortableFlowM3s(b) - getSortableFlowM3s(a);
        break;
      case 'VELOCITY_DESC':
        cmp = getSortableVelocityMs(b) - getSortableVelocityMs(a);
        break;
      case 'NAME_ASC':
        cmp = getSortableName(a).localeCompare(getSortableName(b));
        break;
    }
    return cmp !== 0 ? cmp : a.index - b.index;
  });
  return copy;
}

/**
 * Extracts Excel AutoFilter-style facet options and live item counts.
 * Each facet's live count reflects items matching all OTHER active filters.
 */
export function extractFilterFacetOptions(
  items: readonly WorkspaceItem[],
  summary: WorkspaceSummaryResult,
  filter: WorkspaceFilterState,
  unitSystem: UnitSystem = 'SI',
): WorkspaceFilterFacetOptions {
  const indexed = buildIndexedWorkspace(items, summary);
  const queryTokens = tokenizeQuery(filter.query);

  // 1. Type facet (ignore filter.kinds)
  const typeFilter: WorkspaceFilterState = { ...filter, kinds: [] };
  const typeCounts = new Map<WorkspaceItemKind, number>();
  const typeTotals = new Map<WorkspaceItemKind, number>();
  for (const entry of indexed) {
    typeTotals.set(entry.item.kind, (typeTotals.get(entry.item.kind) ?? 0) + 1);
    if (itemMatchesFilter(entry, typeFilter, queryTokens)) {
      typeCounts.set(entry.item.kind, (typeCounts.get(entry.item.kind) ?? 0) + 1);
    }
  }
  const types: FilterFacetOption<WorkspaceItemKind>[] = (
    ['PIPE', 'FITTING', 'EQUIPMENT', 'DIVIDER'] as const
  ).map((kind) => ({
    value: kind,
    label: KIND_LABELS[kind],
    count: typeCounts.get(kind) ?? 0,
    totalCount: typeTotals.get(kind) ?? 0,
  }));

  // 2. Division facet (ignore filter.divisionIds)
  const divFilter: WorkspaceFilterState = { ...filter, divisionIds: [] };
  const isDividerOnly =
    filter.kinds.length > 0 && filter.kinds.every((k) => k === 'DIVIDER');
  const divCounts = new Map<string, number>();
  const divTotals = new Map<string, number>();
  let hasUngroupedItems = false;

  for (const entry of indexed) {
    if (entry.item.kind !== 'DIVIDER') {
      if (entry.divisionId === UNGROUPED_DIVISION_ID) {
        hasUngroupedItems = true;
      }
      divTotals.set(entry.divisionId, (divTotals.get(entry.divisionId) ?? 0) + 1);
      if (!isDividerOnly && itemMatchesFilter(entry, divFilter, queryTokens)) {
        divCounts.set(entry.divisionId, (divCounts.get(entry.divisionId) ?? 0) + 1);
      }
    } else if (isDividerOnly) {
      divTotals.set(entry.divisionId, (divTotals.get(entry.divisionId) ?? 0) + 1);
      if (itemMatchesFilter(entry, divFilter, queryTokens)) {
        divCounts.set(entry.divisionId, (divCounts.get(entry.divisionId) ?? 0) + 1);
      }
    }
  }

  const divisions: FilterFacetOption<string>[] = [];
  if (hasUngroupedItems) {
    divisions.push({
      value: UNGROUPED_DIVISION_ID,
      label: 'Ungrouped (Top)',
      count: divCounts.get(UNGROUPED_DIVISION_ID) ?? 0,
      totalCount: divTotals.get(UNGROUPED_DIVISION_ID) ?? 0,
    });
  }
  for (const entry of indexed) {
    if (entry.item.kind === 'DIVIDER') {
      divisions.push({
        value: entry.item.id,
        label: entry.item.title.trim() || 'Untitled Section',
        color: entry.item.color,
        count: divCounts.get(entry.item.id) ?? 0,
        totalCount: divTotals.get(entry.item.id) ?? 0,
      });
    }
  }

  // 3. Pipe Size facet (ignore filter.sizes, only present sizes)
  const sizeFilter: WorkspaceFilterState = { ...filter, sizes: [] };
  const sizeCounts = new Map<NominalPipeSize, number>();
  const sizeTotals = new Map<NominalPipeSize, number>();
  for (const entry of indexed) {
    if (!entry.resolvedNps) continue;
    sizeTotals.set(entry.resolvedNps, (sizeTotals.get(entry.resolvedNps) ?? 0) + 1);
    if (itemMatchesFilter(entry, sizeFilter, queryTokens)) {
      sizeCounts.set(entry.resolvedNps, (sizeCounts.get(entry.resolvedNps) ?? 0) + 1);
    }
  }
  const presentSizes = Array.from(sizeTotals.keys()).sort(
    (a, b) => (NPS_ORDER_INDEX.get(a) ?? 999) - (NPS_ORDER_INDEX.get(b) ?? 999),
  );
  const sizes: FilterFacetOption<NominalPipeSize>[] = presentSizes.map((nps) => ({
    value: nps,
    label: unitSystem === 'SI' ? formatPipeSizeSi(nps, 'dn') : nps,
    secondaryLabel: unitSystem === 'SI' ? nps : formatPipeSizeSi(nps, 'dn'),
    count: sizeCounts.get(nps) ?? 0,
    totalCount: sizeTotals.get(nps) ?? 0,
  }));

  // 4. Status facet (ignore filter.statuses)
  const statusFilter: WorkspaceFilterState = { ...filter, statuses: [] };
  const statusCounts = new Map<WorkspaceStatusFilter, number>();
  const statusTotals = new Map<WorkspaceStatusFilter, number>();
  for (const entry of indexed) {
    if (entry.item.kind === 'DIVIDER') continue;
    const matchesOther = itemMatchesFilter(entry, statusFilter, queryTokens);
    for (const status of STATUS_FILTER_ORDER) {
      if (itemMatchesStatus(entry, status)) {
        statusTotals.set(status, (statusTotals.get(status) ?? 0) + 1);
        if (matchesOther) {
          statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
        }
      }
    }
  }
  const statuses: FilterFacetOption<WorkspaceStatusFilter>[] = STATUS_FILTER_ORDER.map(
    (status) => ({
      value: status,
      label: WORKSPACE_STATUS_LABELS[status],
      count: statusCounts.get(status) ?? 0,
      totalCount: statusTotals.get(status) ?? 0,
    }),
  );

  return { types, divisions, sizes, statuses };
}

/**
 * Filters and sorts workspace items without mutating `items` or `summary`.
 * Preserves ancestor & division header context in `contextOnlyIds` when `keepParentContext`
 * is enabled in workspace order, while keeping `matchedCount`, `filteredDpPa`, and
 * `filteredHeadM` accurate to directly matched active items only.
 */
export function filterWorkspaceItems(
  items: readonly WorkspaceItem[],
  summary: WorkspaceSummaryResult,
  filter: WorkspaceFilterState,
): WorkspaceFilterResult {
  const indexed = buildIndexedWorkspace(items, summary);
  const byId = new Map<string, IndexedWorkspaceItem>(
    indexed.map((entry) => [entry.item.id, entry]),
  );

  const queryTokens = tokenizeQuery(filter.query);
  const criteriaActive = hasWorkspaceFilterCriteria(filter);
  const isSorted = filter.sortBy !== 'ORDER';
  const isActive = criteriaActive || isSorted;
  const includeDividersExplicitly = filter.kinds.includes('DIVIDER');
  const isDividerOnlyFilter =
    filter.kinds.length > 0 && filter.kinds.every((k) => k === 'DIVIDER');

  const matchedIds = new Set<string>();
  for (const entry of indexed) {
    if (!criteriaActive || itemMatchesFilter(entry, filter, queryTokens)) {
      matchedIds.add(entry.item.id);
    }
  }

  const contextOnlyIds = new Set<string>();
  if (criteriaActive && filter.keepParentContext && !isSorted) {
    for (const id of matchedIds) {
      const startEntry = byId.get(id);
      if (!startEntry) continue;

      if (
        startEntry.divisionId !== UNGROUPED_DIVISION_ID &&
        !matchedIds.has(startEntry.divisionId)
      ) {
        contextOnlyIds.add(startEntry.divisionId);
      }

      const visited = new Set<string>([id]);
      let curParentId = startEntry.parentId;
      while (curParentId && !visited.has(curParentId)) {
        visited.add(curParentId);
        const parentEntry = byId.get(curParentId);
        if (!parentEntry) break;

        if (!matchedIds.has(parentEntry.item.id)) {
          contextOnlyIds.add(parentEntry.item.id);
        }
        if (
          parentEntry.divisionId !== UNGROUPED_DIVISION_ID &&
          !matchedIds.has(parentEntry.divisionId)
        ) {
          contextOnlyIds.add(parentEntry.divisionId);
        }
        curParentId = parentEntry.parentId;
      }
    }
  }

  const visibleIds = new Set<string>(matchedIds);
  for (const ctxId of contextOnlyIds) {
    visibleIds.add(ctxId);
  }

  let totalItemCount = 0;
  let matchedItemCount = 0;
  let totalDividerCount = 0;
  let matchedDividerCount = 0;
  let filteredDpPa = 0;
  let filteredHeadM = 0;

  for (const entry of indexed) {
    if (entry.item.kind === 'DIVIDER') {
      totalDividerCount += 1;
      if (matchedIds.has(entry.item.id)) {
        matchedDividerCount += 1;
      }
      continue;
    }

    totalItemCount += 1;
    if (matchedIds.has(entry.item.id)) {
      matchedItemCount += 1;
      if (!entry.isFrozen && entry.result && entry.result.kind !== 'DIVIDER') {
        filteredDpPa += entry.result.totalDpPa;
        filteredHeadM += entry.result.totalHeadM;
      }
    }
  }

  const visibleEntries = indexed.filter((entry) => {
    if (isSorted) {
      // Flat metric sort omits structural dividers unless explicitly requested
      if (entry.item.kind === 'DIVIDER' && !includeDividersExplicitly) {
        return false;
      }
      return matchedIds.has(entry.item.id);
    }
    return visibleIds.has(entry.item.id);
  });

  const sortedEntries = sortIndexedEntries(visibleEntries, filter.sortBy);

  return {
    filteredItems: sortedEntries.map((entry) => entry.item),
    matchedIds,
    contextOnlyIds,
    visibleIds,
    matchedCount: isDividerOnlyFilter ? matchedDividerCount : matchedItemCount,
    totalCount: isDividerOnlyFilter ? totalDividerCount : totalItemCount,
    matchedItemCount,
    totalItemCount,
    filteredDpPa,
    filteredHeadM,
    isActive,
    isSorted,
  };
}
