import { getSubtreeIds } from '../../state';
import type { WorkspaceItem } from '../../types';

export interface DropTargetState {
  itemId: string;
  position: 'before' | 'after';
}

export interface DragSessionMeta {
  rawIds: string[];
  expandedSet: Set<string>;
  scope: string | null | '__MIXED__';
}

export interface WorkspaceHierarchy {
  validParentMap: Map<string, string | null>;
  nestingDepthMap: Map<string, number>;
  siblingRootsByScope: Map<string | null, string[]>;
  topLevelRootOf: Map<string, string>;
  lastItemOfSubtree: Map<string, string>;
}

export interface RowRect {
  id: string;
  top: number;
  bottom: number;
}

export interface RowDropHit {
  targetId: string;
  position: 'before' | 'after';
}

export const AUTO_SCROLL_TOP_MARGIN_PX = 80;
export const AUTO_SCROLL_BOTTOM_MARGIN_PX = 88;
export const AUTO_SCROLL_MAX_PX_PER_FRAME = 22;

export const INTERACTIVE_ROW_SELECTOR =
  'input, select, textarea, button, a, [role="button"], [role="checkbox"], [role="radio"], [contenteditable="true"], [data-no-drag="true"]';

/**
 * Returns true if the event target is inside a dedicated drag handle element.
 */
export function isDragHandleElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('[data-drag-handle="true"]'));
}

/**
 * Returns true if the event target is an interactive control that should handle
 * clicks/typing directly instead of initiating a row drag.
 */
export function isInteractiveRowElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(target.closest(INTERACTIVE_ROW_SELECTOR));
}

/**
 * Computes smooth quadratic edge auto-scroll velocity in px per 16.67ms frame.
 * Returns negative values to scroll up, positive values to scroll down, and 0
 * outside the top and bottom activation zones.
 */
export function computeAutoScrollVelocity(
  clientY: number,
  viewportHeight: number,
  stickyTopOffset: number,
  bottomObstacleHeight = 0,
): number {
  if (
    !Number.isFinite(clientY) ||
    !Number.isFinite(viewportHeight) ||
    !Number.isFinite(stickyTopOffset) ||
    !Number.isFinite(bottomObstacleHeight) ||
    viewportHeight <= 0
  ) {
    return 0;
  }

  const safeStickyTop = Math.max(0, stickyTopOffset);
  const safeObstacle = Math.max(0, bottomObstacleHeight);
  const topZoneStart = safeStickyTop + AUTO_SCROLL_TOP_MARGIN_PX;
  const bottomEdge = Math.max(safeStickyTop, viewportHeight - safeObstacle);
  const bottomZoneStart = viewportHeight - safeObstacle - AUTO_SCROLL_BOTTOM_MARGIN_PX;

  // Guard tiny viewports where top and bottom zones could overlap
  if (topZoneStart > bottomZoneStart) {
    const splitY = (safeStickyTop + bottomEdge) / 2;
    if (clientY < splitY && topZoneStart > 0) {
      const span = Math.max(1, splitY);
      const t = Math.min(1, Math.max(0, (splitY - Math.max(0, clientY)) / span));
      const speed = AUTO_SCROLL_MAX_PX_PER_FRAME * t * t;
      return speed === 0 ? 0 : -speed;
    }
    if (clientY > splitY) {
      const span = Math.max(1, bottomEdge - splitY);
      const t = Math.min(1, Math.max(0, (clientY - splitY) / span));
      const speed = AUTO_SCROLL_MAX_PX_PER_FRAME * t * t;
      return speed === 0 ? 0 : speed;
    }
    return 0;
  }

  if (clientY < topZoneStart && topZoneStart > 0) {
    const clampedY = Math.max(0, clientY);
    const t = Math.min(1, Math.max(0, (topZoneStart - clampedY) / topZoneStart));
    const speed = AUTO_SCROLL_MAX_PX_PER_FRAME * t * t;
    return speed === 0 ? 0 : -speed;
  }

  if (clientY > bottomZoneStart) {
    const t = Math.min(
      1,
      Math.max(0, (clientY - bottomZoneStart) / AUTO_SCROLL_BOTTOM_MARGIN_PX),
    );
    const speed = AUTO_SCROLL_MAX_PX_PER_FRAME * t * t;
    return speed === 0 ? 0 : speed;
  }

  return 0;
}

/**
 * Deterministic, gap-free nearest-row hit-testing along the vertical axis.
 * Handles cursor positions above the first row, inside any row, in gaps between
 * rows, and below the last row without null flicker.
 */
export function findDropRowAtY(
  clientY: number,
  rowRects: ReadonlyArray<RowRect>,
): RowDropHit | null {
  if (!Number.isFinite(clientY) || rowRects.length === 0) return null;

  const normalized: RowRect[] = [];
  for (const r of rowRects) {
    if (!Number.isFinite(r.top) || !Number.isFinite(r.bottom)) continue;
    normalized.push({
      id: r.id,
      top: Math.min(r.top, r.bottom),
      bottom: Math.max(r.top, r.bottom),
    });
  }
  if (normalized.length === 0) return null;

  normalized.sort((a, b) => a.top - b.top || a.bottom - b.bottom);

  const first = normalized[0];
  if (clientY <= first.top) {
    return { targetId: first.id, position: 'before' };
  }

  const last = normalized[normalized.length - 1];
  if (clientY >= last.bottom) {
    return { targetId: last.id, position: 'after' };
  }

  // Check if pointer falls directly inside one (or overlapping) row rect
  let containing: RowRect | null = null;
  let bestMidDist = Infinity;
  for (const r of normalized) {
    if (clientY >= r.top && clientY <= r.bottom) {
      const mid = (r.top + r.bottom) / 2;
      const dist = Math.abs(clientY - mid);
      if (dist < bestMidDist) {
        bestMidDist = dist;
        containing = r;
      }
    }
  }
  if (containing) {
    const mid = (containing.top + containing.bottom) / 2;
    return {
      targetId: containing.id,
      position: clientY < mid ? 'before' : 'after',
    };
  }

  // Otherwise pointer is inside a vertical gap between two adjacent rows
  for (let i = 0; i < normalized.length - 1; i += 1) {
    const upper = normalized[i];
    const lower = normalized[i + 1];
    if (clientY > upper.bottom && clientY < lower.top) {
      const gapMid = (upper.bottom + lower.top) / 2;
      if (clientY < gapMid) {
        return { targetId: upper.id, position: 'after' };
      }
      return { targetId: lower.id, position: 'before' };
    }
  }

  return { targetId: last.id, position: 'after' };
}

/**
 * Builds cycle-safe parent-child hierarchy maps matching workspace reducer and
 * locked drag-and-drop rules.
 */
export function buildWorkspaceHierarchy(
  items: readonly WorkspaceItem[],
): WorkspaceHierarchy {
  const itemById = new Map<string, WorkspaceItem>(items.map((it) => [it.id, it]));
  const validParentMap = new Map<string, string | null>();
  const nestingDepthMap = new Map<string, number>();
  const siblingRootsByScope = new Map<string | null, string[]>();
  const topLevelRootOf = new Map<string, string>();
  const lastItemOfSubtree = new Map<string, string>();

  const resolveValidParent = (item: WorkspaceItem): string | null => {
    if ((item.kind !== 'FITTING' && item.kind !== 'EQUIPMENT') || !item.parentId) {
      return null;
    }
    if (item.parentId === item.id) return null;
    const parent = itemById.get(item.parentId);
    if (!parent || (parent.kind !== 'PIPE' && parent.kind !== 'EQUIPMENT')) {
      return null;
    }
    const visited = new Set<string>([item.id]);
    let cur: WorkspaceItem | undefined = parent;
    while (cur && cur.kind === 'EQUIPMENT' && cur.parentId) {
      if (cur.parentId === item.id || visited.has(cur.id)) return null;
      visited.add(cur.id);
      cur = itemById.get(cur.parentId);
    }
    return item.parentId;
  };

  for (const item of items) {
    validParentMap.set(item.id, resolveValidParent(item));
  }

  for (const item of items) {
    const scope = validParentMap.get(item.id) ?? null;
    const list = siblingRootsByScope.get(scope);
    if (list) list.push(item.id);
    else siblingRootsByScope.set(scope, [item.id]);

    let depth = 0;
    let curId = item.id;
    const seen = new Set<string>([curId]);
    while (true) {
      const pId = validParentMap.get(curId) ?? null;
      if (!pId || seen.has(pId)) break;
      seen.add(pId);
      depth += 1;
      curId = pId;
    }
    nestingDepthMap.set(item.id, depth);
    topLevelRootOf.set(item.id, curId);

    const subtreeSet = new Set(getSubtreeIds(items, item.id));
    let lastId = item.id;
    for (const candidate of items) {
      if (subtreeSet.has(candidate.id)) {
        lastId = candidate.id;
      }
    }
    lastItemOfSubtree.set(item.id, lastId);
  }

  return {
    validParentMap,
    nestingDepthMap,
    siblingRootsByScope,
    topLevelRootOf,
    lastItemOfSubtree,
  };
}

/**
 * Computes the drag session scope and expanded subtree set for a dragged
 * selection, preserving locked parent-child grouping.
 */
export function buildDragSessionMeta(
  items: readonly WorkspaceItem[],
  rawIds: readonly string[],
  hierarchy: WorkspaceHierarchy,
): DragSessionMeta {
  const existingSet = new Set(items.map((it) => it.id));
  const filteredRawIds = rawIds.filter((id) => existingSet.has(id));
  const rawSet = new Set(filteredRawIds);

  const highestIds: string[] = [];
  for (const id of filteredRawIds) {
    let hasAnc = false;
    let curParent = hierarchy.validParentMap.get(id) ?? null;
    const seen = new Set<string>([id]);
    while (curParent && !seen.has(curParent)) {
      if (rawSet.has(curParent)) {
        hasAnc = true;
        break;
      }
      seen.add(curParent);
      curParent = hierarchy.validParentMap.get(curParent) ?? null;
    }
    if (!hasAnc) highestIds.push(id);
  }

  const scopes = new Set<string | null>(
    highestIds.map((id) => hierarchy.validParentMap.get(id) ?? null),
  );
  const scope: string | null | '__MIXED__' =
    scopes.size === 1 ? Array.from(scopes)[0] : '__MIXED__';

  const expandedSet = new Set<string>();
  for (const rootId of highestIds) {
    for (const subId of getSubtreeIds(items, rootId)) {
      expandedSet.add(subId);
    }
  }

  return {
    rawIds: filteredRawIds,
    expandedSet,
    scope,
  };
}

/**
 * Validates and snaps a candidate drop row/half to a legal locked-hierarchy
 * drop boundary. Returns null if the drop is invalid (e.g. dropping onto self,
 * dropping a child outside its parent's sibling scope, or mixed scopes).
 */
export function resolveValidDropTarget(
  dragMeta: DragSessionMeta,
  targetItemId: string,
  isUpperHalf: boolean,
  hierarchy: WorkspaceHierarchy,
): DropTargetState | null {
  if (dragMeta.rawIds.length === 0) return null;
  if (dragMeta.scope === '__MIXED__') return null;
  if (!hierarchy.validParentMap.has(targetItemId)) return null;
  if (dragMeta.expandedSet.has(targetItemId)) return null;

  if (dragMeta.scope !== null) {
    // Dragging linked child(ren) without parent: allow drop ONLY on siblings of the SAME parent
    let curId: string | null = targetItemId;
    let matchingSiblingRoot: string | null = null;
    const visited = new Set<string>();
    while (curId && !visited.has(curId)) {
      visited.add(curId);
      const nextParentId: string | null = hierarchy.validParentMap.get(curId) ?? null;
      if (nextParentId === dragMeta.scope) {
        matchingSiblingRoot = curId;
        break;
      }
      curId = nextParentId;
    }
    if (!matchingSiblingRoot || dragMeta.expandedSet.has(matchingSiblingRoot)) {
      return null;
    }
    if (targetItemId === matchingSiblingRoot && isUpperHalf) {
      return { itemId: matchingSiblingRoot, position: 'before' };
    }
    return {
      itemId: hierarchy.lastItemOfSubtree.get(matchingSiblingRoot) ?? matchingSiblingRoot,
      position: 'after',
    };
  }

  // Dragging top-level item(s) / parent(s): snap drop strictly to top-level block boundaries
  const targetTopRoot = hierarchy.topLevelRootOf.get(targetItemId) ?? targetItemId;
  if (dragMeta.expandedSet.has(targetTopRoot)) return null;

  if (targetItemId === targetTopRoot && isUpperHalf) {
    return { itemId: targetTopRoot, position: 'before' };
  }
  return {
    itemId: hierarchy.lastItemOfSubtree.get(targetTopRoot) ?? targetTopRoot,
    position: 'after',
  };
}

/**
 * Translates a resolved DropTargetState into the targetIndex expected by the
 * workspace reducer's REORDER_ITEMS action.
 */
export function computeReorderTargetIndex(
  items: ReadonlyArray<{ id: string }>,
  rawIds: readonly string[],
  dropTarget: DropTargetState,
): number | null {
  if (rawIds.length === 0) return null;
  const rawSet = new Set(rawIds);
  const remainingIds = items.filter((it) => !rawSet.has(it.id)).map((it) => it.id);
  const remIdx = remainingIds.indexOf(dropTarget.itemId);
  if (remIdx < 0) return null;
  return dropTarget.position === 'before' ? remIdx : remIdx + 1;
}
