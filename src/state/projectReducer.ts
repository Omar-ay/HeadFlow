import {
  DEFAULT_ITEM_COLORS,
  DEFAULT_KV_CATALOG_CONFIG,
  type CustomViscosityUnit,
  type DividerColorId,
  type EquipmentCategory,
  type FittingType,
  type FluidConfig,
  type ItemColorId,
  type KvCatalogConfig,
  type KvManufacturerId,
  type KvValveCategory,
  type NominalPipeSize,
  type PipeMaterialId,
  type ProjectMetadata,
  type ProjectState,
  type PumpDesignSettings,
  type SiFlowUnit,
  type SiPressureUnit,
  type ThemeMode,
  type UnitSystem,
  type WorkspaceDividerItem,
  type WorkspaceEquipmentItem,
  type WorkspaceFittingItem,
  type WorkspaceItem,
  type WorkspacePipeItem,
} from '../types';
import {
  FITTINGS_CATALOG_MAP,
  ITEM_COLOR_PALETTE,
  createDefaultProject,
  isDarkTheme,
  isSizeSupportedForMaterial,
  isValidThemeMode,
  normalizePipeMaterialId,
} from '../data';
import { resolveParentChain } from '../engine/circuit';
import { autoSizePipeForFlow } from '../engine/autoSize';
import { resolveFluid } from '../engine/fluid';

let idCounter = 0;

export function createUniqueId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function makeDuplicatedName(original: string, fallback: string): string {
  const trimmed = original.trim() || fallback;
  const copyMatch = trimmed.match(/^(.*)\s+\(Copy(?:\s+(\d+))?\)$/i);
  if (copyMatch) {
    const base = copyMatch[1];
    const nextNum = copyMatch[2] ? Number(copyMatch[2]) + 1 : 2;
    return `${base} (Copy ${nextNum})`;
  }
  return `${trimmed} (Copy)`;
}

function clampNpsForMaterial(materialId: PipeMaterialId, nps: NominalPipeSize): NominalPipeSize {
  const canonical = normalizePipeMaterialId(materialId);
  if (isSizeSupportedForMaterial(canonical, nps)) return nps;
  return canonical === 'SS_304_316_SCH40S' ? '12"' : '4"';
}

function buildItemMap(items: readonly WorkspaceItem[]): Map<string, WorkspaceItem> {
  const map = new Map<string, WorkspaceItem>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return map;
}

function isValidParentLink(
  childId: string,
  parentId: string | null | undefined,
  itemById: ReadonlyMap<string, WorkspaceItem>,
): boolean {
  if (!parentId || parentId === childId) return false;
  const parent = itemById.get(parentId);
  if (!parent || (parent.kind !== 'PIPE' && parent.kind !== 'EQUIPMENT')) {
    return false;
  }
  const visited = new Set<string>([childId]);
  let cur: WorkspaceItem | undefined = parent;
  while (cur && cur.kind === 'EQUIPMENT' && cur.parentId) {
    if (cur.parentId === childId) return false;
    if (visited.has(cur.id)) return false;
    visited.add(cur.id);
    cur = itemById.get(cur.parentId);
  }
  return true;
}

function getValidParentId(
  item: WorkspaceItem,
  itemById: ReadonlyMap<string, WorkspaceItem>,
): string | null {
  if ((item.kind !== 'FITTING' && item.kind !== 'EQUIPMENT') || !item.parentId) {
    return null;
  }
  return isValidParentLink(item.id, item.parentId, itemById) ? item.parentId : null;
}

/**
 * Returns `rootId` followed by all descendant item IDs (children, grandchildren, ...)
 * linked via `parentId` in workspace preorder, safely guarded against cycles.
 */
export function getSubtreeIds(
  items: readonly WorkspaceItem[],
  rootId: string,
): string[] {
  const itemById = buildItemMap(items);
  if (!itemById.has(rootId)) return [];

  const childrenByParent = new Map<string, string[]>();
  for (const item of items) {
    const validParent = getValidParentId(item, itemById);
    if (validParent) {
      const list = childrenByParent.get(validParent);
      if (list) {
        list.push(item.id);
      } else {
        childrenByParent.set(validParent, [item.id]);
      }
    }
  }

  const result: string[] = [];
  const visited = new Set<string>();

  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    result.push(id);
    const kids = childrenByParent.get(id);
    if (kids) {
      for (const kidId of kids) {
        visit(kidId);
      }
    }
  };

  visit(rootId);
  return result;
}

/**
 * Ensures every linked child sits contiguously right after its parent (and nested children
 * right after their parent) while preserving the relative order of top-level rows and siblings.
 */
export function normalizeParentChildGroups(
  items: readonly WorkspaceItem[],
): WorkspaceItem[] {
  if (items.length <= 1) return [...items];

  const itemById = buildItemMap(items);
  const validParentOf = new Map<string, string>();
  const childrenByParent = new Map<string, WorkspaceItem[]>();

  for (const item of items) {
    const validParent = getValidParentId(item, itemById);
    if (validParent) {
      validParentOf.set(item.id, validParent);
      const list = childrenByParent.get(validParent);
      if (list) {
        list.push(item);
      } else {
        childrenByParent.set(validParent, [item]);
      }
    }
  }

  const result: WorkspaceItem[] = [];
  const emitted = new Set<string>();

  const emitSubtree = (node: WorkspaceItem) => {
    if (emitted.has(node.id)) return;
    emitted.add(node.id);
    result.push(node);
    const kids = childrenByParent.get(node.id);
    if (kids) {
      for (const kid of kids) {
        emitSubtree(kid);
      }
    }
  };

  for (const item of items) {
    if (!validParentOf.has(item.id)) {
      emitSubtree(item);
    }
  }

  for (const item of items) {
    if (!emitted.has(item.id)) {
      emitSubtree(item);
    }
  }

  return result;
}

interface SiblingBlock {
  rootId: string;
  items: WorkspaceItem[];
  ids: Set<string>;
  startIdx: number;
  endIdx: number;
}

/**
 * Extracts the ordered list of atomic sibling subtree blocks sharing `scopeParentId`
 * (`null` for top-level blocks, or a parent ID for direct children of that parent)
 * from an already-normalized workspace item list.
 */
function getSiblingBlocks(
  normalizedItems: readonly WorkspaceItem[],
  scopeParentId: string | null,
  itemById: ReadonlyMap<string, WorkspaceItem>,
): SiblingBlock[] {
  const blocks: SiblingBlock[] = [];
  for (let i = 0; i < normalizedItems.length; i += 1) {
    const item = normalizedItems[i];
    if (getValidParentId(item, itemById) !== scopeParentId) continue;
    const subtreeIds = getSubtreeIds(normalizedItems, item.id);
    const idSet = new Set(subtreeIds);
    const blockItems: WorkspaceItem[] = [];
    let endIdx = i;
    for (let j = i; j < normalizedItems.length; j += 1) {
      if (idSet.has(normalizedItems[j].id)) {
        blockItems.push(normalizedItems[j]);
        endIdx = j;
      } else {
        break;
      }
    }
    blocks.push({
      rootId: item.id,
      items: blockItems,
      ids: idSet,
      startIdx: i,
      endIdx,
    });
  }
  return blocks;
}

function getTopLevelAncestorId(
  itemId: string,
  itemById: ReadonlyMap<string, WorkspaceItem>,
): string {
  const visited = new Set<string>([itemId]);
  let curId = itemId;
  while (true) {
    const cur = itemById.get(curId);
    if (!cur) return curId;
    const parentId = getValidParentId(cur, itemById);
    if (!parentId || visited.has(parentId)) return curId;
    visited.add(parentId);
    curId = parentId;
  }
}

function getHighestSelectedIds(
  normalizedItems: readonly WorkspaceItem[],
  selectedSet: ReadonlySet<string>,
  itemById: ReadonlyMap<string, WorkspaceItem>,
): string[] {
  const result: string[] = [];
  for (const item of normalizedItems) {
    if (!selectedSet.has(item.id)) continue;
    let hasSelectedAncestor = false;
    const visited = new Set<string>([item.id]);
    let parentId = getValidParentId(item, itemById);
    while (parentId && !visited.has(parentId)) {
      if (selectedSet.has(parentId)) {
        hasSelectedAncestor = true;
        break;
      }
      visited.add(parentId);
      const parentItem = itemById.get(parentId);
      parentId = parentItem ? getValidParentId(parentItem, itemById) : null;
    }
    if (!hasSelectedAncestor) {
      result.push(item.id);
    }
  }
  return result;
}

function resolveSnapshotForTarget(
  target: WorkspacePipeItem | WorkspaceEquipmentItem,
  itemById: ReadonlyMap<string, WorkspaceItem>,
  defaultMaterialId: PipeMaterialId,
): { flowM3s: number; nps: NominalPipeSize; materialId: PipeMaterialId } {
  if (target.kind === 'PIPE') {
    return {
      flowM3s: Math.max(0, Number.isFinite(target.flowM3s) ? target.flowM3s : 0),
      nps: target.nps,
      materialId: normalizePipeMaterialId(target.materialId),
    };
  }
  const chain = resolveParentChain(target, itemById, defaultMaterialId, false);
  return {
    flowM3s: chain.resolvedFlowM3s,
    nps: chain.resolvedNps,
    materialId: normalizePipeMaterialId(chain.resolvedMaterialId),
  };
}

function sameIdOrder(a: readonly WorkspaceItem[], b: readonly WorkspaceItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].id !== b[i].id) return false;
  }
  return true;
}

/**
 * Inserts `toInsert` after `afterId` (or at the bottom when `afterId` is omitted).
 * When `afterId` refers to a parent with linked children, inserts right AFTER that
 * parent's entire child subtree so children are never split from their parent.
 */
function insertItemsAt(
  items: readonly WorkspaceItem[],
  toInsert: readonly WorkspaceItem[],
  afterId?: string | null,
): WorkspaceItem[] {
  if (toInsert.length === 0) return [...items];
  const next = normalizeParentChildGroups(items);
  if (afterId) {
    const idx = next.findIndex((it) => it.id === afterId);
    if (idx >= 0) {
      const subtreeSet = new Set(getSubtreeIds(next, afterId));
      let lastSubtreeIdx = idx;
      for (let i = idx; i < next.length; i += 1) {
        if (subtreeSet.has(next[i].id)) {
          lastSubtreeIdx = i;
        }
      }
      next.splice(lastSubtreeIdx + 1, 0, ...toInsert);
      return normalizeParentChildGroups(next);
    }
  }
  next.push(...toInsert);
  return normalizeParentChildGroups(next);
}

function linkItemsToParent(
  state: ProjectState,
  itemIds: readonly string[],
  parentId: string,
): ProjectState {
  const itemById = buildItemMap(state.items);
  const target = itemById.get(parentId);
  if (!target || (target.kind !== 'PIPE' && target.kind !== 'EQUIPMENT')) {
    return state;
  }

  const snap = resolveSnapshotForTarget(target, itemById, state.defaultMaterialId);
  const requestedSet = new Set(itemIds);
  if (requestedSet.size === 0) return state;

  // Determine valid items to link in workspace order, checking dynamic cycle safety
  const simulatedParentMap = new Map<string, string | null>();
  for (const item of state.items) {
    if (item.kind === 'FITTING' || item.kind === 'EQUIPMENT') {
      simulatedParentMap.set(item.id, item.parentId ?? null);
    }
  }

  const wouldCreateCycle = (childId: string, newParentId: string): boolean => {
    if (childId === newParentId) return true;
    const visited = new Set<string>([childId]);
    let curId: string | null = newParentId;
    while (curId) {
      if (curId === childId) return true;
      if (visited.has(curId)) return true;
      visited.add(curId);
      const curItem = itemById.get(curId);
      if (!curItem || curItem.kind !== 'EQUIPMENT') break;
      curId = simulatedParentMap.get(curId) ?? null;
    }
    return false;
  };

  const newlyLinkedIds: string[] = [];
  const updatedById = new Map<string, WorkspaceItem>();
  let anyChanged = false;

  for (const item of state.items) {
    if (!requestedSet.has(item.id)) continue;
    if (item.kind !== 'FITTING' && item.kind !== 'EQUIPMENT') continue;
    if (item.id === target.id) continue;
    if (wouldCreateCycle(item.id, target.id)) continue;

    simulatedParentMap.set(item.id, target.id);
    if (item.parentId !== target.id) {
      newlyLinkedIds.push(item.id);
      anyChanged = true;
    }

    if (item.kind === 'FITTING') {
      const nextNps = clampNpsForMaterial(snap.materialId, snap.nps);
      if (
        item.parentId !== target.id ||
        item.flowM3s !== snap.flowM3s ||
        item.nps !== nextNps ||
        item.materialId !== snap.materialId
      ) {
        anyChanged = true;
      }
      updatedById.set(item.id, {
        ...item,
        parentId: target.id,
        flowM3s: snap.flowM3s,
        nps: nextNps,
        materialId: snap.materialId,
      });
    } else {
      if (
        item.parentId !== target.id ||
        item.flowM3s !== snap.flowM3s ||
        item.nps !== snap.nps
      ) {
        anyChanged = true;
      }
      updatedById.set(item.id, {
        ...item,
        parentId: target.id,
        flowM3s: snap.flowM3s,
        nps: snap.nps,
      });
    }
  }

  if (!anyChanged || updatedById.size === 0) return state;

  const patchedItems = state.items.map((it) => updatedById.get(it.id) ?? it);

  // Move newly linked items (and their subtrees) to the end of target's child block
  if (newlyLinkedIds.length > 0) {
    const movingSubtreeSet = new Set<string>();
    for (const id of newlyLinkedIds) {
      for (const subId of getSubtreeIds(patchedItems, id)) {
        movingSubtreeSet.add(subId);
      }
    }
    const movingItems = patchedItems.filter((it) => movingSubtreeSet.has(it.id));
    const remaining = normalizeParentChildGroups(
      patchedItems.filter((it) => !movingSubtreeSet.has(it.id)),
    );
    const targetSubtreeSet = new Set(getSubtreeIds(remaining, target.id));
    let lastTargetIdx = remaining.findIndex((it) => it.id === target.id);
    for (let i = Math.max(0, lastTargetIdx); i < remaining.length; i += 1) {
      if (targetSubtreeSet.has(remaining[i].id)) {
        lastTargetIdx = i;
      }
    }
    if (lastTargetIdx >= 0) {
      remaining.splice(lastTargetIdx + 1, 0, ...movingItems);
      return {
        ...state,
        items: normalizeParentChildGroups(remaining),
      };
    }
  }

  return {
    ...state,
    items: normalizeParentChildGroups(patchedItems),
  };
}

function unlinkItemAfterParent(state: ProjectState, itemId: string): ProjectState {
  const itemById = buildItemMap(state.items);
  const item = itemById.get(itemId);
  if (!item || (item.kind !== 'FITTING' && item.kind !== 'EQUIPMENT')) {
    return state;
  }
  if (!item.parentId) return state;

  const validParentId = getValidParentId(item, itemById);
  const chain = resolveParentChain(item, itemById, state.defaultMaterialId, false);
  const canonicalMat = normalizePipeMaterialId(chain.resolvedMaterialId);

  const unlinkedItem: WorkspaceItem =
    item.kind === 'FITTING'
      ? {
          ...item,
          parentId: null,
          flowM3s: chain.resolvedFlowM3s,
          nps: clampNpsForMaterial(canonicalMat, chain.resolvedNps),
          materialId: canonicalMat,
        }
      : {
          ...item,
          parentId: null,
          flowM3s: chain.resolvedFlowM3s,
          nps: chain.resolvedNps,
        };

  if (!validParentId) {
    return {
      ...state,
      items: state.items.map((it) => (it.id === item.id ? unlinkedItem : it)),
    };
  }

  const enclosingRootId = getTopLevelAncestorId(validParentId, itemById);
  const movingSubtreeSet = new Set(getSubtreeIds(state.items, item.id));

  const movingItems = state.items
    .filter((it) => movingSubtreeSet.has(it.id))
    .map((it) => (it.id === item.id ? unlinkedItem : it));

  const remaining = normalizeParentChildGroups(
    state.items.filter((it) => !movingSubtreeSet.has(it.id)),
  );

  const enclosingSubtreeSet = new Set(getSubtreeIds(remaining, enclosingRootId));
  let lastParentIdx = remaining.findIndex((it) => it.id === enclosingRootId);
  for (let i = Math.max(0, lastParentIdx); i < remaining.length; i += 1) {
    if (enclosingSubtreeSet.has(remaining[i].id)) {
      lastParentIdx = i;
    }
  }

  if (lastParentIdx >= 0) {
    remaining.splice(lastParentIdx + 1, 0, ...movingItems);
  } else {
    remaining.push(...movingItems);
  }

  return {
    ...state,
    items: normalizeParentChildGroups(remaining),
  };
}

/**
 * Finds the nearest pipe at or before `afterId` (or the last pipe in the workspace)
 * to seed smart default flow / size / material values when creating new rows.
 */
export function findNearestPipeContext(
  state: ProjectState,
  afterId?: string | null,
): WorkspacePipeItem | null {
  if (state.items.length === 0) return null;
  let searchEnd = state.items.length - 1;
  if (afterId) {
    const idx = state.items.findIndex((it) => it.id === afterId);
    if (idx >= 0) {
      searchEnd = idx;
    }
  }
  for (let i = searchEnd; i >= 0; i -= 1) {
    const item = state.items[i];
    if (item.kind === 'PIPE') return item;
  }
  for (let i = state.items.length - 1; i >= 0; i -= 1) {
    const item = state.items[i];
    if (item.kind === 'PIPE') return item;
  }
  return null;
}

export function createNewPipeItem(
  state: ProjectState,
  afterId?: string | null,
  newId?: string,
): WorkspacePipeItem {
  const nearest = findNearestPipeContext(state, afterId);
  const pipeCount = state.items.filter((it) => it.kind === 'PIPE').length;
  const materialId = normalizePipeMaterialId(state.defaultMaterialId);
  const flowM3s = nearest?.flowM3s ?? 0.012;
  const nps = state.autoSizeNewPipes
    ? autoSizePipeForFlow(
        flowM3s,
        materialId,
        resolveFluid(state.fluid),
        state.pumpSettings.ashraeVelocityProfile,
        { maxFrictionRatePaPerM: state.pumpSettings.autoSizeMaxFrictionPaPerM },
      )
    : clampNpsForMaterial(materialId, nearest?.nps ?? '4"');
  return {
    kind: 'PIPE',
    id: newId ?? createUniqueId('pipe'),
    refName: '',
    name: `Pipe Run ${pipeCount + 1}`,
    quantity: 1,
    materialId,
    nps,
    flowM3s,
    lengthM: 25,
    roughnessOverrideMm: null,
    notes: '',
  };
}

export function createNewFittingItem(
  state: ProjectState,
  type: FittingType = 'ELBOW_90_STD',
  afterId?: string | null,
  parentItem?: WorkspacePipeItem | WorkspaceEquipmentItem | null,
  newId?: string,
): WorkspaceFittingItem {
  const itemById = buildItemMap(state.items);
  const parentSnap = parentItem
    ? resolveSnapshotForTarget(parentItem, itemById, state.defaultMaterialId)
    : null;
  const nearest = parentSnap ? null : findNearestPipeContext(state, afterId);
  const materialId = normalizePipeMaterialId(
    parentSnap?.materialId ?? nearest?.materialId ?? state.defaultMaterialId,
  );
  const nps = clampNpsForMaterial(materialId, parentSnap?.nps ?? nearest?.nps ?? '4"');
  const catalog = FITTINGS_CATALOG_MAP[type];
  return {
    kind: 'FITTING',
    id: newId ?? createUniqueId('fit'),
    refName: '',
    name: catalog.defaultName,
    quantity: 1,
    parentId: parentItem ? parentItem.id : null,
    flowM3s: parentSnap?.flowM3s ?? nearest?.flowM3s ?? 0.012,
    nps,
    materialId,
    type,
    connectionMode: 'AUTO',
    geometry: {},
    kOverride: null,
    notes: '',
  };
}

export function createNewEquipmentItem(
  state: ProjectState,
  category: EquipmentCategory = 'AHU',
  afterId?: string | null,
  parentItem?: WorkspacePipeItem | WorkspaceEquipmentItem | null,
  newId?: string,
): WorkspaceEquipmentItem {
  const itemById = buildItemMap(state.items);
  const parentSnap = parentItem
    ? resolveSnapshotForTarget(parentItem, itemById, state.defaultMaterialId)
    : null;
  const nearest = parentSnap ? null : findNearestPipeContext(state, afterId);
  const nps = clampNpsForMaterial(
    state.defaultMaterialId,
    parentSnap?.nps ?? nearest?.nps ?? '4"',
  );
  return {
    kind: 'EQUIPMENT',
    id: newId ?? createUniqueId('eq'),
    refName: '',
    name: 'Equipment / Valve',
    category,
    quantity: 1,
    parentId: parentItem ? parentItem.id : null,
    flowM3s: parentSnap?.flowM3s ?? nearest?.flowM3s ?? 0.012,
    nps,
    mode: 'DATASHEET_DP',
    datasheetDpPa: 0,
    needsSubmittalInput: false,
    notes: '',
  };
}

export function createNewDividerItem(
  title = 'New Section',
  color: DividerColorId = 'sky',
  newId?: string,
): WorkspaceDividerItem {
  return {
    kind: 'DIVIDER',
    id: newId ?? createUniqueId('div'),
    title,
    color,
  };
}

export type WorkspaceItemPatch =
  | Partial<Omit<WorkspacePipeItem, 'kind' | 'id'>>
  | Partial<Omit<WorkspaceFittingItem, 'kind' | 'id'>>
  | Partial<Omit<WorkspaceEquipmentItem, 'kind' | 'id'>>
  | Partial<Omit<WorkspaceDividerItem, 'kind' | 'id'>>;

export type ProjectAction =
  | { type: 'SET_METADATA'; patch: Partial<ProjectMetadata> }
  | { type: 'SET_THEME'; theme: ThemeMode }
  | { type: 'TOGGLE_THEME' }
  | { type: 'SET_UNIT_SYSTEM'; unitSystem: UnitSystem }
  | { type: 'TOGGLE_UNIT_SYSTEM' }
  | { type: 'SET_SI_FLOW_UNIT'; siFlowUnit: SiFlowUnit }
  | { type: 'SET_SI_PRESSURE_UNIT'; siPressureUnit: SiPressureUnit }
  | { type: 'SET_CUSTOM_VISCOSITY_UNIT'; customViscosityUnit: CustomViscosityUnit }
  | { type: 'SET_FLUID'; fluid: FluidConfig }
  | { type: 'SET_DEFAULT_MATERIAL'; materialId: PipeMaterialId }
  | { type: 'SET_ALL_PIPE_MATERIAL'; materialId: PipeMaterialId }
  | { type: 'SET_ITEM_COLOR'; kind: 'pipe' | 'fitting' | 'equipment'; color: ItemColorId }
  | { type: 'SET_LINK_PARENT_CHILD_QUANTITY'; enabled: boolean }
  | { type: 'SET_AUTO_SIZE_NEW_PIPES'; enabled: boolean }
  | { type: 'SET_KV_CATALOG'; kvCatalog: KvCatalogConfig }
  | { type: 'AUTO_SIZE_PIPES'; itemIds: string[] }
  | { type: 'UPDATE_PUMP_SETTINGS'; patch: Partial<PumpDesignSettings> }
  | { type: 'ADD_ITEM'; item: WorkspaceItem; afterId?: string | null }
  | { type: 'ADD_ITEMS'; items: WorkspaceItem[]; afterId?: string | null }
  | { type: 'UPDATE_ITEM'; itemId: string; patch: WorkspaceItemPatch }
  | { type: 'TOGGLE_FREEZE_ITEM'; itemId: string }
  | { type: 'SET_FROZEN_ITEMS'; itemIds: string[]; frozen: boolean }
  | { type: 'DUPLICATE_ITEM'; itemId?: string | null; newId?: string }
  | { type: 'DUPLICATE_ITEMS'; itemIds: string[]; newIds?: string[] }
  | { type: 'PASTE_ITEMS'; items: WorkspaceItem[]; afterId?: string | null }
  | { type: 'DELETE_ITEM'; itemId: string }
  | { type: 'DELETE_ITEMS'; itemIds: string[] }
  | { type: 'MOVE_ITEM'; itemId: string; direction: 'UP' | 'DOWN' }
  | { type: 'MOVE_ITEMS'; itemIds: string[]; direction: 'UP' | 'DOWN' }
  | { type: 'REORDER_ITEM'; fromIndex: number; toIndex: number }
  | { type: 'REORDER_ITEMS'; itemIds: string[]; targetIndex: number }
  | { type: 'LINK_ITEM'; itemId: string; parentId: string | null }
  | { type: 'LINK_ITEMS'; itemIds: string[]; parentId: string }
  | { type: 'UNLINK_ITEM_AFTER_PARENT'; itemId: string }
  | { type: 'CONVERT_STRAINER_TO_EQUIPMENT'; itemId: string }
  | { type: 'LOAD_PROJECT'; project: ProjectState }
  | { type: 'RESET_PROJECT' };

function shallowEqualObjects(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

function areWorkspaceItemsEqual(a: WorkspaceItem, b: WorkspaceItem): boolean {
  if (a === b) return true;
  if (a.kind !== b.kind || a.id !== b.id) return false;
  const recA = a as unknown as Record<string, unknown>;
  const recB = b as unknown as Record<string, unknown>;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(recB, key)) return false;
    if (key === 'geometry' && a.kind === 'FITTING' && b.kind === 'FITTING') {
      if (
        !shallowEqualObjects(
          (a.geometry ?? {}) as Record<string, unknown>,
          (b.geometry ?? {}) as Record<string, unknown>,
        )
      ) {
        return false;
      }
      continue;
    }
    if (recA[key] !== recB[key]) return false;
  }
  return true;
}

export function projectReducer(state: ProjectState, action: ProjectAction): ProjectState {
  switch (action.type) {
    case 'SET_METADATA': {
      const keys = Object.keys(action.patch) as Array<keyof ProjectMetadata>;
      const hasChange = keys.some(
        (key) => action.patch[key] !== undefined && action.patch[key] !== state.metadata[key],
      );
      if (!hasChange) return state;
      return {
        ...state,
        metadata: { ...state.metadata, ...action.patch },
      };
    }

    case 'SET_THEME': {
      const resolved = isValidThemeMode(action.theme) ? action.theme : 'light';
      if (state.theme === resolved) return state;
      return {
        ...state,
        theme: resolved,
      };
    }

    case 'TOGGLE_THEME':
      return {
        ...state,
        theme: isDarkTheme(state.theme) ? 'light' : 'dark',
      };

    case 'SET_UNIT_SYSTEM':
      if (state.unitSystem === action.unitSystem) return state;
      return {
        ...state,
        unitSystem: action.unitSystem,
      };

    case 'TOGGLE_UNIT_SYSTEM':
      return {
        ...state,
        unitSystem: state.unitSystem === 'SI' ? 'US' : 'SI',
      };

    case 'SET_SI_FLOW_UNIT':
      if (state.siFlowUnit === action.siFlowUnit) return state;
      return {
        ...state,
        siFlowUnit: action.siFlowUnit,
      };

    case 'SET_SI_PRESSURE_UNIT':
      if (state.siPressureUnit === action.siPressureUnit) return state;
      return {
        ...state,
        siPressureUnit: action.siPressureUnit,
      };

    case 'SET_CUSTOM_VISCOSITY_UNIT':
      if (state.customViscosityUnit === action.customViscosityUnit) return state;
      return {
        ...state,
        customViscosityUnit: action.customViscosityUnit,
      };

    case 'SET_FLUID': {
      if (
        state.fluid.mode === 'PURE_WATER' &&
        action.fluid.mode === 'PURE_WATER' &&
        state.fluid.temperatureC === action.fluid.temperatureC
      ) {
        return state;
      }
      if (
        state.fluid.mode === 'CUSTOM' &&
        action.fluid.mode === 'CUSTOM' &&
        state.fluid.name === action.fluid.name &&
        state.fluid.densityKgM3 === action.fluid.densityKgM3 &&
        state.fluid.dynamicViscosityPaS === action.fluid.dynamicViscosityPaS
      ) {
        return state;
      }
      return {
        ...state,
        fluid: action.fluid,
      };
    }

    case 'SET_DEFAULT_MATERIAL': {
      const prevDefault = normalizePipeMaterialId(state.defaultMaterialId);
      const nextMat = normalizePipeMaterialId(action.materialId);
      if (prevDefault === nextMat) return state;

      // Update pipes and unlinked fittings that matched the previous workspace default material
      const nextItems = state.items.map((item) => {
        if (item.kind === 'PIPE' && normalizePipeMaterialId(item.materialId) === prevDefault) {
          return {
            ...item,
            materialId: nextMat,
            nps: clampNpsForMaterial(nextMat, item.nps),
          };
        }
        if (
          item.kind === 'FITTING' &&
          !item.parentId &&
          normalizePipeMaterialId(item.materialId) === prevDefault
        ) {
          return {
            ...item,
            materialId: nextMat,
            nps: clampNpsForMaterial(nextMat, item.nps),
          };
        }
        return item;
      });

      return {
        ...state,
        defaultMaterialId: nextMat,
        items: nextItems,
      };
    }

    case 'SET_ALL_PIPE_MATERIAL': {
      const nextMat = normalizePipeMaterialId(action.materialId);
      const nextItems = state.items.map((item) => {
        if (item.kind === 'PIPE') {
          return {
            ...item,
            materialId: nextMat,
            nps: clampNpsForMaterial(nextMat, item.nps),
          };
        }
        if (item.kind === 'FITTING') {
          return {
            ...item,
            materialId: nextMat,
            nps: clampNpsForMaterial(nextMat, item.nps),
          };
        }
        return item;
      });

      return {
        ...state,
        defaultMaterialId: nextMat,
        items: nextItems,
      };
    }

    case 'SET_ITEM_COLOR': {
      const currentColors = state.itemColors ?? DEFAULT_ITEM_COLORS;
      if (currentColors[action.kind] === action.color) return state;
      return {
        ...state,
        itemColors: {
          ...currentColors,
          [action.kind]: action.color,
        },
      };
    }

    case 'SET_LINK_PARENT_CHILD_QUANTITY':
      if (state.linkParentChildQuantity === action.enabled) return state;
      return {
        ...state,
        linkParentChildQuantity: action.enabled,
      };

    case 'SET_AUTO_SIZE_NEW_PIPES':
      if (Boolean(state.autoSizeNewPipes) === action.enabled) return state;
      return {
        ...state,
        autoSizeNewPipes: action.enabled,
      };

    case 'SET_KV_CATALOG': {
      const current = state.kvCatalog ?? DEFAULT_KV_CATALOG_CONFIG;
      const nextOverrides: Partial<Record<KvValveCategory, KvManufacturerId>> = {};
      if (action.kvCatalog.overrides) {
        for (const [key, value] of Object.entries(action.kvCatalog.overrides)) {
          if (value) {
            nextOverrides[key as KvValveCategory] = value;
          }
        }
      }
      const nextConfig: KvCatalogConfig = {
        preset: action.kvCatalog.preset,
        overrides: nextOverrides,
      };
      if (
        current.preset === nextConfig.preset &&
        shallowEqualObjects(
          (current.overrides ?? {}) as Record<string, unknown>,
          (nextConfig.overrides ?? {}) as Record<string, unknown>,
        )
      ) {
        return state;
      }
      return {
        ...state,
        kvCatalog: nextConfig,
      };
    }

    case 'AUTO_SIZE_PIPES': {
      if (action.itemIds.length === 0) return state;
      const targetIds = new Set(action.itemIds);
      const fluid = resolveFluid(state.fluid);
      let changed = false;
      const nextItems = state.items.map((item) => {
        if (item.kind !== 'PIPE' || !targetIds.has(item.id) || item.frozen) {
          return item;
        }
        const nextNps = autoSizePipeForFlow(
          item.flowM3s,
          normalizePipeMaterialId(item.materialId),
          fluid,
          state.pumpSettings.ashraeVelocityProfile,
          {
            maxFrictionRatePaPerM: state.pumpSettings.autoSizeMaxFrictionPaPerM,
            roughnessOverrideMm: item.roughnessOverrideMm,
          },
        );
        if (nextNps === item.nps) {
          return item;
        }
        changed = true;
        return {
          ...item,
          nps: nextNps,
        };
      });
      if (!changed) return state;
      return {
        ...state,
        items: nextItems,
      };
    }

    case 'UPDATE_PUMP_SETTINGS': {
      const keys = Object.keys(action.patch) as Array<keyof PumpDesignSettings>;
      const hasChange = keys.some(
        (key) => action.patch[key] !== undefined && action.patch[key] !== state.pumpSettings[key],
      );
      if (!hasChange) return state;
      return {
        ...state,
        pumpSettings: { ...state.pumpSettings, ...action.patch },
      };
    }

    case 'ADD_ITEM':
      return {
        ...state,
        items: insertItemsAt(state.items, [action.item], action.afterId),
      };

    case 'ADD_ITEMS':
      if (action.items.length === 0) return state;
      return {
        ...state,
        items: insertItemsAt(state.items, action.items, action.afterId),
      };

    case 'UPDATE_ITEM': {
      let parentChanged = false;
      let anyChanged = false;
      const itemById = buildItemMap(state.items);

      const nextItems = state.items.map((item) => {
        if (item.id !== action.itemId) return item;

        if (item.kind === 'DIVIDER') {
          const patch = action.patch as Partial<WorkspaceDividerItem>;
          const merged: WorkspaceDividerItem = {
            ...item,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.color !== undefined ? { color: patch.color } : {}),
          };
          if (areWorkspaceItemsEqual(item, merged)) return item;
          anyChanged = true;
          return merged;
        }

        if (item.kind === 'PIPE') {
          const merged: WorkspacePipeItem = {
            ...item,
            ...(action.patch as Partial<WorkspacePipeItem>),
            kind: 'PIPE',
            id: item.id,
          };
          merged.materialId = normalizePipeMaterialId(merged.materialId);
          merged.nps = clampNpsForMaterial(merged.materialId, merged.nps);
          merged.quantity =
            merged.quantity < 1 || !Number.isFinite(merged.quantity)
              ? 1
              : Math.round(merged.quantity);
          if (merged.flowM3s < 0 || !Number.isFinite(merged.flowM3s)) {
            merged.flowM3s = 0;
          }
          if (merged.lengthM < 0 || !Number.isFinite(merged.lengthM)) {
            merged.lengthM = 0;
          }
          if (areWorkspaceItemsEqual(item, merged)) return item;
          anyChanged = true;
          return merged;
        }

        if (item.kind === 'FITTING') {
          const patch = action.patch as Partial<WorkspaceFittingItem>;
          const merged: WorkspaceFittingItem = {
            ...item,
            ...patch,
            kind: 'FITTING',
            id: item.id,
          };
          if (patch.parentId !== undefined) {
            const candidateParent = patch.parentId ?? null;
            if (candidateParent && !isValidParentLink(item.id, candidateParent, itemById)) {
              merged.parentId = item.parentId ?? null;
            } else if ((item.parentId ?? null) !== candidateParent) {
              parentChanged = true;
            }
          }
          merged.materialId = normalizePipeMaterialId(merged.materialId);
          merged.nps = clampNpsForMaterial(merged.materialId, merged.nps);
          merged.quantity =
            merged.quantity < 1 || !Number.isFinite(merged.quantity)
              ? 1
              : Math.round(merged.quantity);
          if (merged.flowM3s < 0 || !Number.isFinite(merged.flowM3s)) {
            merged.flowM3s = 0;
          }
          if (merged.geometry) {
            merged.geometry = { ...merged.geometry };
          }
          if (areWorkspaceItemsEqual(item, merged)) return item;
          anyChanged = true;
          return merged;
        }

        // EQUIPMENT
        const patch = action.patch as Partial<WorkspaceEquipmentItem>;
        const merged: WorkspaceEquipmentItem = {
          ...item,
          ...patch,
          kind: 'EQUIPMENT',
          id: item.id,
        };
        if (patch.parentId !== undefined) {
          const candidateParent = patch.parentId ?? null;
          if (candidateParent && !isValidParentLink(item.id, candidateParent, itemById)) {
            merged.parentId = item.parentId ?? null;
          } else if ((item.parentId ?? null) !== candidateParent) {
            parentChanged = true;
          }
        }
        merged.quantity =
          merged.quantity < 1 || !Number.isFinite(merged.quantity)
            ? 1
            : Math.round(merged.quantity);
        if (merged.flowM3s < 0 || !Number.isFinite(merged.flowM3s)) {
          merged.flowM3s = 0;
        }
        if (
          merged.needsSubmittalInput &&
          ((merged.mode === 'DATASHEET_DP' && (merged.datasheetDpPa ?? 0) > 0) ||
            (merged.mode === 'KV' && (merged.kv ?? 0) > 0) ||
            (merged.mode === 'CV' && (merged.cv ?? 0) > 0))
        ) {
          merged.needsSubmittalInput = false;
        }
        if (areWorkspaceItemsEqual(item, merged)) return item;
        anyChanged = true;
        return merged;
      });

      if (!anyChanged && !parentChanged) return state;

      return {
        ...state,
        items: parentChanged ? normalizeParentChildGroups(nextItems) : nextItems,
      };
    }

    case 'TOGGLE_FREEZE_ITEM': {
      let changed = false;
      const nextItems = state.items.map((item) => {
        if (item.id !== action.itemId || item.kind === 'DIVIDER') return item;
        changed = true;
        return {
          ...item,
          frozen: !item.frozen,
        };
      });
      return changed ? { ...state, items: nextItems } : state;
    }

    case 'SET_FROZEN_ITEMS': {
      const idSet = new Set(action.itemIds);
      if (idSet.size === 0) return state;
      let changed = false;
      const nextItems = state.items.map((item) => {
        if (!idSet.has(item.id) || item.kind === 'DIVIDER') return item;
        const nextFrozen = Boolean(action.frozen);
        if (Boolean(item.frozen) === nextFrozen) return item;
        changed = true;
        return {
          ...item,
          frozen: nextFrozen,
        };
      });
      return changed ? { ...state, items: nextItems } : state;
    }

    case 'DUPLICATE_ITEM': {
      if (state.items.length === 0) return state;
      const sourceIndex = action.itemId
        ? state.items.findIndex((it) => it.id === action.itemId)
        : state.items.length - 1;
      const targetIndex = sourceIndex >= 0 ? sourceIndex : state.items.length - 1;
      const source = state.items[targetIndex];
      if (!source) return state;

      let cloned: WorkspaceItem;
      if (source.kind === 'DIVIDER') {
        cloned = {
          ...source,
          id: action.newId ?? createUniqueId('div'),
          title: makeDuplicatedName(source.title, 'Section'),
        };
      } else if (source.kind === 'PIPE') {
        cloned = {
          ...source,
          id: action.newId ?? createUniqueId('pipe'),
          refName: '',
          name: makeDuplicatedName(source.name, 'Pipe Run'),
        };
      } else if (source.kind === 'FITTING') {
        cloned = {
          ...source,
          id: action.newId ?? createUniqueId('fit'),
          refName: '',
          name: makeDuplicatedName(source.name, 'Fitting'),
          geometry: { ...source.geometry },
        };
      } else {
        cloned = {
          ...source,
          id: action.newId ?? createUniqueId('eq'),
          refName: '',
          name: makeDuplicatedName(source.name, 'Equipment'),
        };
      }

      return {
        ...state,
        items: insertItemsAt(state.items, [cloned], source.id),
      };
    }

    case 'DUPLICATE_ITEMS': {
      const selectedSet = new Set(action.itemIds);
      if (selectedSet.size === 0 || state.items.length === 0) return state;

      const selectedInOrder: WorkspaceItem[] = [];
      let lastSelectedItem: WorkspaceItem | null = null;
      for (let i = 0; i < state.items.length; i += 1) {
        const item = state.items[i];
        if (selectedSet.has(item.id)) {
          selectedInOrder.push(item);
          lastSelectedItem = item;
        }
      }
      if (selectedInOrder.length === 0 || !lastSelectedItem) return state;

      const oldParentIdToNewId = new Map<string, string>();
      const assignedIds: string[] = selectedInOrder.map((source, idx) => {
        const prefix =
          source.kind === 'PIPE'
            ? 'pipe'
            : source.kind === 'FITTING'
              ? 'fit'
              : source.kind === 'EQUIPMENT'
                ? 'eq'
                : 'div';
        const providedId = action.newIds?.[idx];
        const newId =
          typeof providedId === 'string' && providedId.trim()
            ? providedId.trim()
            : createUniqueId(prefix);
        if (source.kind === 'PIPE' || source.kind === 'EQUIPMENT') {
          oldParentIdToNewId.set(source.id, newId);
        }
        return newId;
      });

      const clonedItems: WorkspaceItem[] = selectedInOrder.map((source, idx) => {
        const newId = assignedIds[idx];
        if (source.kind === 'DIVIDER') {
          return {
            ...source,
            id: newId,
            title: makeDuplicatedName(source.title, 'Section'),
          };
        }
        if (source.kind === 'PIPE') {
          return {
            ...source,
            id: newId,
            refName: '',
            name: makeDuplicatedName(source.name, 'Pipe Run'),
          };
        }
        if (source.kind === 'FITTING') {
          const remappedParentId =
            source.parentId && oldParentIdToNewId.has(source.parentId)
              ? oldParentIdToNewId.get(source.parentId)!
              : source.parentId ?? null;
          return {
            ...source,
            id: newId,
            refName: '',
            name: makeDuplicatedName(source.name, 'Fitting'),
            parentId: remappedParentId,
            geometry: { ...source.geometry },
          };
        }
        const remappedParentId =
          source.parentId && oldParentIdToNewId.has(source.parentId)
            ? oldParentIdToNewId.get(source.parentId)!
            : source.parentId ?? null;
        return {
          ...source,
          id: newId,
          refName: '',
          name: makeDuplicatedName(source.name, 'Equipment'),
          parentId: remappedParentId,
        };
      });

      return {
        ...state,
        items: insertItemsAt(state.items, clonedItems, lastSelectedItem.id),
      };
    }

    case 'PASTE_ITEMS': {
      if (action.items.length === 0) return state;

      const existingParentIds = new Set(
        state.items
          .filter((it) => it.kind === 'PIPE' || it.kind === 'EQUIPMENT')
          .map((it) => it.id),
      );
      const pastedParentIdMap = new Map<string, string>();
      const assignedIds: string[] = action.items.map((source) => {
        const prefix =
          source.kind === 'PIPE'
            ? 'pipe'
            : source.kind === 'FITTING'
              ? 'fit'
              : source.kind === 'EQUIPMENT'
                ? 'eq'
                : 'div';
        const newId = createUniqueId(prefix);
        if (source.kind === 'PIPE' || source.kind === 'EQUIPMENT') {
          pastedParentIdMap.set(source.id, newId);
        }
        return newId;
      });

      const clonedItems: WorkspaceItem[] = action.items.map((source, idx) => {
        const newId = assignedIds[idx];
        if (source.kind === 'DIVIDER') {
          return {
            ...source,
            id: newId,
          };
        }
        if (source.kind === 'PIPE') {
          return {
            ...source,
            id: newId,
            materialId: normalizePipeMaterialId(source.materialId),
          };
        }
        const resolvedParentId = source.parentId
          ? pastedParentIdMap.has(source.parentId)
            ? pastedParentIdMap.get(source.parentId)!
            : existingParentIds.has(source.parentId)
              ? source.parentId
              : null
          : null;
        if (source.kind === 'FITTING') {
          return {
            ...source,
            id: newId,
            parentId: resolvedParentId,
            materialId: normalizePipeMaterialId(source.materialId),
            geometry: { ...source.geometry },
          };
        }
        return {
          ...source,
          id: newId,
          parentId: resolvedParentId,
        };
      });

      return {
        ...state,
        items: insertItemsAt(state.items, clonedItems, action.afterId),
      };
    }

    case 'DELETE_ITEM': {
      const itemById = buildItemMap(state.items);
      const target = itemById.get(action.itemId);
      if (!target) return state;

      const deletedParentSnap =
        target.kind === 'PIPE' || target.kind === 'EQUIPMENT'
          ? resolveSnapshotForTarget(target, itemById, state.defaultMaterialId)
          : null;

      const remaining = state.items
        .filter((it) => it.id !== action.itemId)
        .map((it) => {
          // If deleting a PIPE or EQUIPMENT parent, unlink surviving children while preserving resolved values
          if (
            deletedParentSnap &&
            (it.kind === 'FITTING' || it.kind === 'EQUIPMENT') &&
            it.parentId === target.id
          ) {
            if (it.kind === 'FITTING') {
              return {
                ...it,
                parentId: null,
                flowM3s: deletedParentSnap.flowM3s,
                nps: clampNpsForMaterial(deletedParentSnap.materialId, deletedParentSnap.nps),
                materialId: deletedParentSnap.materialId,
              };
            }
            return {
              ...it,
              parentId: null,
              flowM3s: deletedParentSnap.flowM3s,
              nps: deletedParentSnap.nps,
            };
          }
          return it;
        });

      return {
        ...state,
        items: normalizeParentChildGroups(remaining),
      };
    }

    case 'DELETE_ITEMS': {
      const deleteSet = new Set(action.itemIds);
      if (deleteSet.size === 0) return state;

      const itemById = buildItemMap(state.items);
      const deletedParentSnapById = new Map<
        string,
        { flowM3s: number; nps: NominalPipeSize; materialId: PipeMaterialId }
      >();
      let foundAny = false;
      for (const it of state.items) {
        if (deleteSet.has(it.id)) {
          foundAny = true;
          if (it.kind === 'PIPE' || it.kind === 'EQUIPMENT') {
            deletedParentSnapById.set(
              it.id,
              resolveSnapshotForTarget(it, itemById, state.defaultMaterialId),
            );
          }
        }
      }
      if (!foundAny) return state;

      const remaining = state.items
        .filter((it) => !deleteSet.has(it.id))
        .map((it) => {
          if (
            (it.kind === 'FITTING' || it.kind === 'EQUIPMENT') &&
            it.parentId &&
            deletedParentSnapById.has(it.parentId)
          ) {
            const snap = deletedParentSnapById.get(it.parentId)!;
            if (it.kind === 'FITTING') {
              return {
                ...it,
                parentId: null,
                flowM3s: snap.flowM3s,
                nps: clampNpsForMaterial(snap.materialId, snap.nps),
                materialId: snap.materialId,
              };
            }
            return {
              ...it,
              parentId: null,
              flowM3s: snap.flowM3s,
              nps: snap.nps,
            };
          }
          return it;
        });

      return {
        ...state,
        items: normalizeParentChildGroups(remaining),
      };
    }

    case 'MOVE_ITEM': {
      const normalized = normalizeParentChildGroups(state.items);
      const itemById = buildItemMap(normalized);
      const item = itemById.get(action.itemId);
      if (!item) return state;

      const scope = getValidParentId(item, itemById);
      const blocks = getSiblingBlocks(normalized, scope, itemById);
      const pos = blocks.findIndex((b) => b.rootId === item.id);
      if (pos < 0) return state;

      const targetPos = action.direction === 'UP' ? pos - 1 : pos + 1;
      if (targetPos < 0 || targetPos >= blocks.length) return state;

      const spanStart = blocks[0].startIdx;
      const spanEnd = blocks[blocks.length - 1].endIdx;

      const nextBlocks = [...blocks];
      const temp = nextBlocks[targetPos];
      nextBlocks[targetPos] = nextBlocks[pos];
      nextBlocks[pos] = temp;

      const nextItems = [
        ...normalized.slice(0, spanStart),
        ...nextBlocks.flatMap((b) => b.items),
        ...normalized.slice(spanEnd + 1),
      ];

      if (sameIdOrder(nextItems, state.items)) return state;
      return {
        ...state,
        items: nextItems,
      };
    }

    case 'MOVE_ITEMS': {
      const normalized = normalizeParentChildGroups(state.items);
      const itemById = buildItemMap(normalized);
      const rawSelected = new Set(action.itemIds.filter((id) => itemById.has(id)));
      if (rawSelected.size === 0 || normalized.length <= 1) return state;

      const highestSelectedIds = getHighestSelectedIds(normalized, rawSelected, itemById);
      if (highestSelectedIds.length === 0) return state;

      const scopes = new Set<string | null>(
        highestSelectedIds.map((id) => getValidParentId(itemById.get(id)!, itemById)),
      );
      // Never split linked children away from their parent or mix across unrelated scopes
      if (scopes.size !== 1) return state;

      const [scope] = scopes;
      const blocks = getSiblingBlocks(normalized, scope, itemById);
      const selectedRootSet = new Set(highestSelectedIds);
      const selectedBlockIndices: number[] = [];
      for (let i = 0; i < blocks.length; i += 1) {
        if (selectedRootSet.has(blocks[i].rootId)) {
          selectedBlockIndices.push(i);
        }
      }
      if (selectedBlockIndices.length === 0 || selectedBlockIndices.length === blocks.length) {
        return state;
      }

      const nextBlocks = [...blocks];
      if (action.direction === 'UP') {
        if (selectedBlockIndices[0] === 0) return state;
        for (let i = 1; i < nextBlocks.length; i += 1) {
          if (selectedRootSet.has(nextBlocks[i].rootId) && !selectedRootSet.has(nextBlocks[i - 1].rootId)) {
            const temp = nextBlocks[i - 1];
            nextBlocks[i - 1] = nextBlocks[i];
            nextBlocks[i] = temp;
          }
        }
      } else {
        if (selectedBlockIndices[selectedBlockIndices.length - 1] === blocks.length - 1) {
          return state;
        }
        for (let i = nextBlocks.length - 2; i >= 0; i -= 1) {
          if (selectedRootSet.has(nextBlocks[i].rootId) && !selectedRootSet.has(nextBlocks[i + 1].rootId)) {
            const temp = nextBlocks[i + 1];
            nextBlocks[i + 1] = nextBlocks[i];
            nextBlocks[i] = temp;
          }
        }
      }

      const spanStart = blocks[0].startIdx;
      const spanEnd = blocks[blocks.length - 1].endIdx;
      const nextItems = [
        ...normalized.slice(0, spanStart),
        ...nextBlocks.flatMap((b) => b.items),
        ...normalized.slice(spanEnd + 1),
      ];

      if (sameIdOrder(nextItems, state.items)) return state;
      return {
        ...state,
        items: nextItems,
      };
    }

    case 'REORDER_ITEM': {
      const { fromIndex, toIndex } = action;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.items.length ||
        toIndex >= state.items.length
      ) {
        return state;
      }

      const movedItem = state.items[fromIndex];
      const targetItem = state.items[toIndex];
      if (!movedItem || !targetItem || movedItem.id === targetItem.id) return state;

      const normalized = normalizeParentChildGroups(state.items);
      const itemById = buildItemMap(normalized);
      const movingSubtreeSet = new Set(getSubtreeIds(normalized, movedItem.id));
      if (movingSubtreeSet.has(targetItem.id)) return state;

      const scope = getValidParentId(movedItem, itemById);
      const blocks = getSiblingBlocks(normalized, scope, itemById);
      const fromBlockIdx = blocks.findIndex((b) => b.rootId === movedItem.id);
      const toBlockIdx = blocks.findIndex((b) => b.ids.has(targetItem.id));

      // If dragging a child outside its parent's sibling block, toBlockIdx === -1 -> no-op
      if (fromBlockIdx < 0 || toBlockIdx < 0 || fromBlockIdx === toBlockIdx) {
        return state;
      }

      const nextBlocks = [...blocks];
      const [movedBlock] = nextBlocks.splice(fromBlockIdx, 1);
      nextBlocks.splice(toBlockIdx, 0, movedBlock);

      const spanStart = blocks[0].startIdx;
      const spanEnd = blocks[blocks.length - 1].endIdx;
      const nextItems = [
        ...normalized.slice(0, spanStart),
        ...nextBlocks.flatMap((b) => b.items),
        ...normalized.slice(spanEnd + 1),
      ];

      if (sameIdOrder(nextItems, state.items)) return state;
      return {
        ...state,
        items: nextItems,
      };
    }

    case 'REORDER_ITEMS': {
      const normalized = normalizeParentChildGroups(state.items);
      const itemById = buildItemMap(normalized);
      const rawSelectedSet = new Set(action.itemIds.filter((id) => itemById.has(id)));
      if (rawSelectedSet.size === 0 || normalized.length <= 1) return state;

      const rawRemaining = state.items.filter((it) => !rawSelectedSet.has(it.id));
      if (rawRemaining.length === 0) return state;

      const rawTarget = Number.isFinite(action.targetIndex) ? Math.floor(action.targetIndex) : 0;
      const clampedRawTarget = Math.max(0, Math.min(rawRemaining.length, rawTarget));

      const highestSelectedIds = getHighestSelectedIds(normalized, rawSelectedSet, itemById);
      if (highestSelectedIds.length === 0) return state;

      const scopes = new Set<string | null>(
        highestSelectedIds.map((id) => getValidParentId(itemById.get(id)!, itemById)),
      );
      if (scopes.size !== 1) return state;

      const [scope] = scopes;

      // Expand every selected parent to include its full descendant subtree
      const expandedMovingSet = new Set<string>();
      for (const rootId of highestSelectedIds) {
        for (const subId of getSubtreeIds(normalized, rootId)) {
          expandedMovingSet.add(subId);
        }
      }

      const moving = normalized.filter((it) => expandedMovingSet.has(it.id));
      const expandedRemaining = normalized.filter((it) => !expandedMovingSet.has(it.id));
      if (moving.length === 0 || expandedRemaining.length === 0) return state;

      // Map targetIndex from rawRemaining coordinate space into expandedRemaining
      const mappedTarget = rawRemaining
        .slice(0, clampedRawTarget)
        .filter((it) => !expandedMovingSet.has(it.id)).length;

      if (scope !== null) {
        // Dragging ONLY child(ren) of a single parent: allow drop strictly inside parent's sibling block
        const parentIdx = expandedRemaining.findIndex((it) => it.id === scope);
        if (parentIdx < 0) return state;
        const parentSubtreeSet = new Set(getSubtreeIds(expandedRemaining, scope));
        let lastDescendantIdx = parentIdx;
        for (let i = parentIdx; i < expandedRemaining.length; i += 1) {
          if (parentSubtreeSet.has(expandedRemaining[i].id)) {
            lastDescendantIdx = i;
          }
        }
        const minValidSlot = parentIdx + 1;
        const maxValidSlot = lastDescendantIdx + 1;
        if (mappedTarget < minValidSlot || mappedTarget > maxValidSlot) {
          return state;
        }
      }

      const spliced = [
        ...expandedRemaining.slice(0, mappedTarget),
        ...moving,
        ...expandedRemaining.slice(mappedTarget),
      ];
      const next = normalizeParentChildGroups(spliced);

      if (sameIdOrder(next, state.items)) return state;
      return {
        ...state,
        items: next,
      };
    }

    case 'LINK_ITEM': {
      if (action.parentId) {
        return linkItemsToParent(state, [action.itemId], action.parentId);
      }
      return unlinkItemAfterParent(state, action.itemId);
    }

    case 'LINK_ITEMS':
      return linkItemsToParent(state, action.itemIds, action.parentId);

    case 'UNLINK_ITEM_AFTER_PARENT':
      return unlinkItemAfterParent(state, action.itemId);

    case 'CONVERT_STRAINER_TO_EQUIPMENT': {
      let found = false;
      const nextItems = state.items.map((item) => {
        if (item.id !== action.itemId || item.kind !== 'FITTING') return item;
        found = true;
        return {
          ...item,
          lossMode: 'DATASHEET_DP' as const,
          dpOverridePa: item.dpOverridePa ?? 0,
          needsSubmittalInput: true,
          notes:
            'Switched to datasheet ΔP mode. Enter manufacturer 50% clogged (fouled) submittal ΔP.',
        };
      });
      return found ? { ...state, items: nextItems } : state;
    }

    case 'LOAD_PROJECT': {
      const incomingMeta = action.project.metadata;
      const incomingCompanyName =
        typeof incomingMeta.companyName === 'string' ? incomingMeta.companyName.trim() : '';
      const hasIncomingBranding =
        incomingCompanyName.length > 0 || Boolean(incomingMeta.companyLogoDataUrl);

      const incomingKv = action.project.kvCatalog;
      const kvCatalog: KvCatalogConfig = incomingKv
        ? {
            preset: incomingKv.preset ?? DEFAULT_KV_CATALOG_CONFIG.preset,
            overrides: incomingKv.overrides ? { ...incomingKv.overrides } : {},
          }
        : {
            preset: DEFAULT_KV_CATALOG_CONFIG.preset,
            overrides: {},
          };

      return {
        ...action.project,
        theme: state.theme,
        kvCatalog,
        metadata: {
          ...incomingMeta,
          companyName: hasIncomingBranding
            ? (incomingMeta.companyName ?? '')
            : (state.metadata.companyName ?? ''),
          companyLogoDataUrl: hasIncomingBranding
            ? (incomingMeta.companyLogoDataUrl ?? null)
            : (state.metadata.companyLogoDataUrl ?? null),
          companyLogoWidth: hasIncomingBranding
            ? (incomingMeta.companyLogoWidth ?? null)
            : (state.metadata.companyLogoWidth ?? null),
          companyLogoHeight: hasIncomingBranding
            ? (incomingMeta.companyLogoHeight ?? null)
            : (state.metadata.companyLogoHeight ?? null),
        },
        siPressureUnit: action.project.siPressureUnit === 'bar' ? 'bar' : 'kPa',
        defaultMaterialId: normalizePipeMaterialId(action.project.defaultMaterialId),
        itemColors: action.project.itemColors
          ? { ...action.project.itemColors }
          : { ...DEFAULT_ITEM_COLORS },
        items: normalizeParentChildGroups(
          action.project.items.map((it) => {
            if (it.kind === 'FITTING') {
              return {
                ...it,
                materialId: normalizePipeMaterialId(it.materialId),
                geometry: { ...it.geometry },
              };
            }
            if (it.kind === 'PIPE') {
              return {
                ...it,
                materialId: normalizePipeMaterialId(it.materialId),
              };
            }
            return { ...it };
          }),
        ),
      };
    }

    case 'RESET_PROJECT': {
      const fresh = createDefaultProject();
      return {
        ...fresh,
        theme: state.theme,
        kvCatalog: {
          preset: DEFAULT_KV_CATALOG_CONFIG.preset,
          overrides: {},
        },
        metadata: {
          ...fresh.metadata,
          companyName: state.metadata.companyName ?? '',
          companyLogoDataUrl: state.metadata.companyLogoDataUrl ?? null,
          companyLogoWidth: state.metadata.companyLogoWidth ?? null,
          companyLogoHeight: state.metadata.companyLogoHeight ?? null,
        },
      };
    }

    default:
      return state;
  }
}

/** Undo/Redo history stack wrapper around `projectReducer` (max 50 entries). */
export const MAX_HISTORY_ENTRIES = 50;

export interface HistoryEntryMeta {
  id: number;
  label: string;
  timestamp: number;
}

export interface ProjectHistoryState {
  past: ProjectState[];
  pastMeta: HistoryEntryMeta[];
  present: ProjectState;
  future: ProjectState[];
  futureMeta: HistoryEntryMeta[];
}

export type ProjectHistoryAction =
  | ProjectAction
  | { type: 'UNDO' }
  | { type: 'UNDO_STEPS'; steps: number }
  | { type: 'REDO' }
  | { type: 'REDO_STEPS'; steps: number }
  | { type: 'CLEAR_HISTORY' };

const DISPLAY_ONLY_ACTIONS: ReadonlySet<ProjectAction['type']> = new Set([
  'SET_THEME',
  'TOGGLE_THEME',
]);

let historyEntryCounter = 0;

function nextHistoryMeta(label: string): HistoryEntryMeta {
  historyEntryCounter += 1;
  return {
    id: historyEntryCounter,
    label,
    timestamp: Date.now(),
  };
}

function getKindFallback(kind: WorkspaceItem['kind']): string {
  switch (kind) {
    case 'PIPE':
      return 'Pipe';
    case 'FITTING':
      return 'Fitting';
    case 'EQUIPMENT':
      return 'Equipment';
    case 'DIVIDER':
      return 'Divider';
  }
}

function getItemLabel(item: WorkspaceItem | undefined, fallback = 'item'): string {
  if (!item) return fallback;
  if (item.kind === 'DIVIDER') {
    const title = item.title.trim();
    return title || 'Divider';
  }
  const name = item.name.trim();
  if (name) return name;
  const ref = item.refName.trim();
  if (ref) return ref;
  return getKindFallback(item.kind);
}

const ITEM_PATCH_FIELD_LABELS: Record<string, string> = {
  flowM3s: 'Flow',
  lengthM: 'Length',
  nps: 'Size',
  materialId: 'Material',
  quantity: 'Qty',
  name: 'Name',
  refName: 'Ref',
  roughnessOverrideMm: 'Roughness',
  connectionMode: 'Connection',
  lossMode: 'Loss Mode',
  mode: 'Loss Mode',
  kOverride: 'K Factor',
  kvOverride: 'Kv',
  kv: 'Kv',
  cvOverride: 'Cv',
  cv: 'Cv',
  dpOverridePa: 'dP',
  datasheetDpPa: 'dP',
  parentId: 'Parent',
  type: 'Type',
  category: 'Category',
  frozen: 'Freeze',
  notes: 'Notes',
  needsSubmittalInput: 'Submittal',
  autoKv: 'Auto Kv',
};

function describeGeometryPatch(
  prevItem: WorkspaceFittingItem,
  nextGeom: WorkspaceFittingItem['geometry'] | undefined,
): string | null {
  if (!nextGeom) return null;
  const prevGeom = prevItem.geometry ?? {};
  if (
    nextGeom.butterflyAngleDeg !== undefined &&
    nextGeom.butterflyAngleDeg !== prevGeom.butterflyAngleDeg
  ) {
    return `${nextGeom.butterflyAngleDeg}°`;
  }
  if (nextGeom.otherNps !== undefined && nextGeom.otherNps !== prevGeom.otherNps) {
    return `Size ${nextGeom.otherNps}`;
  }
  if (nextGeom.thetaDeg !== undefined && nextGeom.thetaDeg !== prevGeom.thetaDeg) {
    return `${nextGeom.thetaDeg}°`;
  }
  if (
    nextGeom.entranceProfile !== undefined &&
    nextGeom.entranceProfile !== prevGeom.entranceProfile
  ) {
    return 'Profile';
  }
  if (
    nextGeom.entranceROverD !== undefined &&
    nextGeom.entranceROverD !== prevGeom.entranceROverD
  ) {
    return 'r/d';
  }
  if (
    (nextGeom.liftCheckStyle !== undefined &&
      nextGeom.liftCheckStyle !== prevGeom.liftCheckStyle) ||
    (nextGeom.swingCheckStyle !== undefined &&
      nextGeom.swingCheckStyle !== prevGeom.swingCheckStyle)
  ) {
    return 'Style';
  }
  return null;
}

function describeUpdateItem(
  prev: ProjectState,
  itemId: string,
  patch: WorkspaceItemPatch,
): string {
  const prevItem = prev.items.find((i) => i.id === itemId);
  if (!prevItem) return 'Edited item';

  if (prevItem.kind === 'DIVIDER') {
    const divPatch = patch as Partial<WorkspaceDividerItem>;
    const titleChanged = divPatch.title !== undefined && divPatch.title !== prevItem.title;
    const colorChanged = divPatch.color !== undefined && divPatch.color !== prevItem.color;
    if (titleChanged && !colorChanged) return 'Edited Divider title';
    if (colorChanged && !titleChanged) return 'Edited Divider color';
    return 'Edited Divider';
  }

  const itemName = getItemLabel(prevItem);
  const patchRecord = patch as Record<string, unknown>;
  const prevRecord = prevItem as unknown as Record<string, unknown>;

  const changedKeys = Object.keys(patchRecord).filter(
    (key) =>
      key !== 'kind' &&
      key !== 'id' &&
      patchRecord[key] !== undefined &&
      patchRecord[key] !== prevRecord[key],
  );

  if (changedKeys.length === 1 && changedKeys[0] === 'geometry' && prevItem.kind === 'FITTING') {
    const geomDetail = describeGeometryPatch(
      prevItem,
      (patch as Partial<WorkspaceFittingItem>).geometry,
    );
    return geomDetail ? `Edited ${itemName} (${geomDetail})` : `Edited ${itemName}`;
  }

  const labels: string[] = [];
  for (const key of changedKeys) {
    if (key === 'geometry' && prevItem.kind === 'FITTING') {
      const geomDetail = describeGeometryPatch(
        prevItem,
        (patch as Partial<WorkspaceFittingItem>).geometry,
      );
      if (geomDetail) {
        labels.push(geomDetail);
      }
      continue;
    }
    const mapped = ITEM_PATCH_FIELD_LABELS[key];
    if (mapped && !labels.includes(mapped)) {
      labels.push(mapped);
    }
  }

  if (labels.length === 1) {
    return `Edited ${itemName} (${labels[0]})`;
  }
  return `Edited ${itemName}`;
}

export function describeProjectAction(
  prev: ProjectState,
  action: ProjectAction,
  next: ProjectState,
): string {
  switch (action.type) {
    case 'ADD_ITEM': {
      const item = action.item;
      if (item.kind === 'DIVIDER') {
        const title = item.title.trim();
        return title ? `Added Divider: ${title}` : 'Added Divider';
      }
      return `Added ${getItemLabel(item)}`;
    }

    case 'ADD_ITEMS': {
      const count = action.items.length;
      if (count === 1 && action.items[0]) {
        const item = action.items[0];
        if (item.kind === 'DIVIDER') {
          const title = item.title.trim();
          return title ? `Added Divider: ${title}` : 'Added Divider';
        }
        return `Added ${getItemLabel(item)}`;
      }
      const first = action.items[0];
      if (first?.kind === 'DIVIDER') {
        const title = first.title.trim();
        if (/riser/i.test(title)) return `Added ${count} items (Riser)`;
        if (/hookup/i.test(title)) return `Added ${count} items (Hookup)`;
        if (title) return `Added ${count} items (${title})`;
      }
      return `Added ${count} ${count === 1 ? 'item' : 'items'}`;
    }

    case 'UPDATE_ITEM':
      return describeUpdateItem(prev, action.itemId, action.patch);

    case 'DELETE_ITEM': {
      const target = prev.items.find((i) => i.id === action.itemId);
      return `Deleted ${getItemLabel(target)}`;
    }

    case 'DELETE_ITEMS': {
      const deleteSet = new Set(action.itemIds);
      const targets = prev.items.filter((i) => deleteSet.has(i.id));
      const count = targets.length || action.itemIds.length;
      if (count === 1 && targets[0]) {
        return `Deleted ${getItemLabel(targets[0])}`;
      }
      return `Deleted ${count} ${count === 1 ? 'item' : 'items'}`;
    }

    case 'DUPLICATE_ITEM': {
      const source = action.itemId
        ? prev.items.find((i) => i.id === action.itemId)
        : prev.items[prev.items.length - 1];
      return `Duplicated ${getItemLabel(source)}`;
    }

    case 'DUPLICATE_ITEMS': {
      const selectedSet = new Set(action.itemIds);
      const targets = prev.items.filter((i) => selectedSet.has(i.id));
      const count = targets.length || action.itemIds.length;
      if (count === 1 && targets[0]) {
        return `Duplicated ${getItemLabel(targets[0])}`;
      }
      return `Duplicated ${count} ${count === 1 ? 'item' : 'items'}`;
    }

    case 'PASTE_ITEMS': {
      const count = action.items.length;
      return `Pasted ${count} ${count === 1 ? 'item' : 'items'}`;
    }

    case 'MOVE_ITEM': {
      const target = prev.items.find((i) => i.id === action.itemId);
      const dir = action.direction === 'UP' ? 'up' : 'down';
      return `Moved ${getItemLabel(target)} ${dir}`;
    }

    case 'MOVE_ITEMS': {
      const selectedSet = new Set(action.itemIds);
      const targets = prev.items.filter((i) => selectedSet.has(i.id));
      const count = targets.length || action.itemIds.length;
      const dir = action.direction === 'UP' ? 'up' : 'down';
      if (count === 1 && targets[0]) {
        return `Moved ${getItemLabel(targets[0])} ${dir}`;
      }
      return `Moved ${count} ${count === 1 ? 'item' : 'items'} ${dir}`;
    }

    case 'REORDER_ITEM': {
      const target = prev.items[action.fromIndex];
      return `Reordered ${getItemLabel(target)}`;
    }

    case 'REORDER_ITEMS': {
      const selectedSet = new Set(action.itemIds);
      const targets = prev.items.filter((i) => selectedSet.has(i.id));
      const count = targets.length || action.itemIds.length;
      if (count === 1 && targets[0]) {
        return `Reordered ${getItemLabel(targets[0])}`;
      }
      return `Reordered ${count} ${count === 1 ? 'item' : 'items'}`;
    }

    case 'TOGGLE_FREEZE_ITEM': {
      const target = prev.items.find((i) => i.id === action.itemId);
      if (target && target.kind !== 'DIVIDER') {
        return `${target.frozen ? 'Unfroze' : 'Froze'} ${getItemLabel(target)}`;
      }
      return 'Toggled freeze state';
    }

    case 'SET_FROZEN_ITEMS': {
      const verb = action.frozen ? 'Froze' : 'Unfroze';
      const selectedSet = new Set(action.itemIds);
      const targets = prev.items.filter((i) => selectedSet.has(i.id) && i.kind !== 'DIVIDER');
      const count = targets.length || action.itemIds.length;
      if (count === 1 && targets[0]) {
        return `${verb} ${getItemLabel(targets[0])}`;
      }
      return `${verb} ${count} ${count === 1 ? 'item' : 'items'}`;
    }

    case 'LINK_ITEM': {
      const child = prev.items.find((i) => i.id === action.itemId);
      const childName = getItemLabel(child);
      if (action.parentId) {
        const parent = prev.items.find((i) => i.id === action.parentId);
        return `Linked ${childName} to ${getItemLabel(parent, 'parent')}`;
      }
      return `Unlinked ${childName}`;
    }

    case 'LINK_ITEMS': {
      const parent = prev.items.find((i) => i.id === action.parentId);
      const parentName = getItemLabel(parent, 'parent');
      if (action.itemIds.length === 1) {
        const child = prev.items.find((i) => i.id === action.itemIds[0]);
        return `Linked ${getItemLabel(child)} to ${parentName}`;
      }
      return `Linked ${action.itemIds.length} items to ${parentName}`;
    }

    case 'UNLINK_ITEM_AFTER_PARENT': {
      const child = prev.items.find((i) => i.id === action.itemId);
      return `Unlinked ${getItemLabel(child)}`;
    }

    case 'CONVERT_STRAINER_TO_EQUIPMENT': {
      const item = prev.items.find((i) => i.id === action.itemId);
      return `Switched ${getItemLabel(item, 'Y-Strainer')} to dP mode`;
    }

    case 'SET_ITEM_COLOR': {
      const kindLabel =
        action.kind === 'pipe' ? 'Pipe' : action.kind === 'fitting' ? 'Fitting' : 'Equipment';
      const colorLabel = ITEM_COLOR_PALETTE[action.color]?.label ?? action.color;
      return `Changed ${kindLabel} color to ${colorLabel}`;
    }

    case 'SET_FLUID': {
      if (action.fluid.mode === 'PURE_WATER') {
        const t = action.fluid.temperatureC;
        const formatted = Number.isInteger(t) ? `${t}` : `${Number(t.toFixed(1))}`;
        return `Changed fluid to Water ${formatted}°C`;
      }
      const name = action.fluid.name.trim() || 'Custom Fluid';
      return `Changed fluid to ${name}`;
    }

    case 'SET_UNIT_SYSTEM':
    case 'TOGGLE_UNIT_SYSTEM':
      return `Switched to ${next.unitSystem} units`;

    case 'SET_SI_FLOW_UNIT':
      return `Changed flow unit to ${action.siFlowUnit}`;

    case 'SET_SI_PRESSURE_UNIT':
      return `Changed pressure unit to ${action.siPressureUnit}`;

    case 'SET_CUSTOM_VISCOSITY_UNIT':
      return `Changed viscosity unit to ${action.customViscosityUnit}`;

    case 'SET_DEFAULT_MATERIAL':
      return 'Changed default pipe material';

    case 'SET_ALL_PIPE_MATERIAL':
      return 'Updated all pipes material';

    case 'SET_LINK_PARENT_CHILD_QUANTITY':
      return `${action.enabled ? 'Enabled' : 'Disabled'} parent-child qty link`;

    case 'SET_AUTO_SIZE_NEW_PIPES':
      return `${action.enabled ? 'Enabled' : 'Disabled'} auto-size for new pipes`;

    case 'SET_KV_CATALOG':
      return 'Updated Valve Kv Catalog';

    case 'AUTO_SIZE_PIPES': {
      const targetIds = new Set(action.itemIds);
      const changedPipes = prev.items.filter(
        (item, idx): item is WorkspacePipeItem =>
          item.kind === 'PIPE' &&
          targetIds.has(item.id) &&
          next.items[idx]?.kind === 'PIPE' &&
          next.items[idx].nps !== item.nps,
      );
      if (changedPipes.length === 1) {
        return `Auto-sized ${getItemLabel(changedPipes[0])}`;
      }
      return `Auto-sized ${changedPipes.length || action.itemIds.length} pipes`;
    }

    case 'UPDATE_PUMP_SETTINGS': {
      const patch = action.patch;
      const changedKeys = (Object.keys(patch) as Array<keyof PumpDesignSettings>).filter(
        (key) => patch[key] !== undefined && patch[key] !== prev.pumpSettings[key],
      );
      if (changedKeys.length === 1) {
        const key = changedKeys[0];
        if (key === 'safetyFactorPct') {
          return `Updated Safety Factor (${next.pumpSettings.safetyFactorPct}%)`;
        }
        if (key === 'pumpEfficiencyPct') return 'Updated Pump Efficiency';
        if (key === 'motorEfficiencyPct') return 'Updated Motor Efficiency';
        if (key === 'ashraeVelocityProfile') return 'Updated Velocity Profile';
        if (key === 'autoSizeMaxFrictionPaPerM') return 'Updated Auto-Size Friction Limit';
        if (key === 'designFlowOverrideM3s') return 'Updated Design Flow';
        if (key === 'includeMotorPower') return 'Updated Motor Power Display';
      }
      return 'Updated Pump Settings';
    }

    case 'SET_METADATA': {
      const patch = action.patch;
      const changedKeys = (Object.keys(patch) as Array<keyof ProjectMetadata>).filter(
        (key) => patch[key] !== undefined && patch[key] !== prev.metadata[key],
      );
      if (changedKeys.length === 1 && changedKeys[0] === 'projectName') {
        return 'Updated Project Name';
      }
      const brandingKeys = new Set<keyof ProjectMetadata>([
        'companyName',
        'companyLogoDataUrl',
        'companyLogoWidth',
        'companyLogoHeight',
      ]);
      if (changedKeys.length > 0 && changedKeys.every((key) => brandingKeys.has(key))) {
        return 'Updated Company Branding';
      }
      return 'Updated Project Info';
    }

    case 'LOAD_PROJECT': {
      const projectName = action.project.metadata?.projectName?.trim() || 'project';
      return `Loaded ${projectName}`;
    }

    case 'RESET_PROJECT':
      return 'Started new project';

    case 'SET_THEME':
      return `Changed theme to ${next.theme}`;

    case 'TOGGLE_THEME':
      return 'Switched theme';

    default:
      return 'Updated project';
  }
}

export function createInitialHistoryState(initial: ProjectState): ProjectHistoryState {
  return {
    past: [],
    pastMeta: [],
    present: initial,
    future: [],
    futureMeta: [],
  };
}

function applyUndoSteps(
  history: ProjectHistoryState,
  requestedSteps: number,
): ProjectHistoryState {
  if (history.past.length === 0) return history;
  const normalizedSteps = Number.isFinite(requestedSteps) ? Math.floor(requestedSteps) : 1;
  const count = Math.min(Math.max(1, normalizedSteps), history.past.length);
  const targetIdx = history.past.length - count;

  const previous = history.past[targetIdx];
  const newPast = history.past.slice(0, targetIdx);
  const newPastMeta = history.pastMeta.slice(0, targetIdx);

  const restored: ProjectState =
    previous.theme === history.present.theme
      ? previous
      : { ...previous, theme: history.present.theme };

  const skippedStates = [...history.past.slice(targetIdx + 1), history.present];
  const skippedMeta = history.pastMeta.slice(targetIdx);

  const nextFuture = [...skippedStates, ...history.future].slice(0, MAX_HISTORY_ENTRIES);
  const nextFutureMeta = [...skippedMeta, ...history.futureMeta].slice(0, MAX_HISTORY_ENTRIES);

  return {
    past: newPast,
    pastMeta: newPastMeta,
    present: restored,
    future: nextFuture,
    futureMeta: nextFutureMeta,
  };
}

function applyRedoSteps(
  history: ProjectHistoryState,
  requestedSteps: number,
): ProjectHistoryState {
  if (history.future.length === 0) return history;
  const normalizedSteps = Number.isFinite(requestedSteps) ? Math.floor(requestedSteps) : 1;
  const count = Math.min(Math.max(1, normalizedSteps), history.future.length);

  const next = history.future[count - 1];
  const newFuture = history.future.slice(count);
  const newFutureMeta = history.futureMeta.slice(count);

  const restored: ProjectState =
    next.theme === history.present.theme
      ? next
      : { ...next, theme: history.present.theme };

  const pushedStates = [history.present, ...history.future.slice(0, count - 1)];
  const pushedMeta = history.futureMeta.slice(0, count);

  const combinedPast = [...history.past, ...pushedStates];
  const combinedPastMeta = [...history.pastMeta, ...pushedMeta];

  const nextPast =
    combinedPast.length > MAX_HISTORY_ENTRIES
      ? combinedPast.slice(combinedPast.length - MAX_HISTORY_ENTRIES)
      : combinedPast;
  const nextPastMeta =
    combinedPastMeta.length > MAX_HISTORY_ENTRIES
      ? combinedPastMeta.slice(combinedPastMeta.length - MAX_HISTORY_ENTRIES)
      : combinedPastMeta;

  return {
    past: nextPast,
    pastMeta: nextPastMeta,
    present: restored,
    future: newFuture,
    futureMeta: newFutureMeta,
  };
}

export function projectHistoryReducer(
  history: ProjectHistoryState,
  action: ProjectHistoryAction,
): ProjectHistoryState {
  if (action.type === 'UNDO') {
    return applyUndoSteps(history, 1);
  }

  if (action.type === 'UNDO_STEPS') {
    return applyUndoSteps(history, action.steps);
  }

  if (action.type === 'REDO') {
    return applyRedoSteps(history, 1);
  }

  if (action.type === 'REDO_STEPS') {
    return applyRedoSteps(history, action.steps);
  }

  if (action.type === 'CLEAR_HISTORY') {
    if (
      history.past.length === 0 &&
      history.pastMeta.length === 0 &&
      history.future.length === 0 &&
      history.futureMeta.length === 0
    ) {
      return history;
    }
    return {
      past: [],
      pastMeta: [],
      present: history.present,
      future: [],
      futureMeta: [],
    };
  }

  const nextPresent = projectReducer(history.present, action);
  if (nextPresent === history.present) {
    return history;
  }

  if (DISPLAY_ONLY_ACTIONS.has(action.type)) {
    return {
      ...history,
      present: nextPresent,
    };
  }

  const entryMeta = nextHistoryMeta(
    describeProjectAction(history.present, action, nextPresent),
  );

  const nextPast =
    history.past.length >= MAX_HISTORY_ENTRIES
      ? [...history.past.slice(history.past.length - MAX_HISTORY_ENTRIES + 1), history.present]
      : [...history.past, history.present];

  const nextPastMeta =
    history.pastMeta.length >= MAX_HISTORY_ENTRIES
      ? [...history.pastMeta.slice(history.pastMeta.length - MAX_HISTORY_ENTRIES + 1), entryMeta]
      : [...history.pastMeta, entryMeta];

  return {
    past: nextPast,
    pastMeta: nextPastMeta,
    present: nextPresent,
    future: [],
    futureMeta: [],
  };
}
