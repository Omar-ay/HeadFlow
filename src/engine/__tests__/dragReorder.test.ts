import { describe, expect, it } from 'vitest';
import {
  AUTO_SCROLL_BOTTOM_MARGIN_PX,
  AUTO_SCROLL_MAX_PX_PER_FRAME,
  AUTO_SCROLL_TOP_MARGIN_PX,
  buildDragSessionMeta,
  buildWorkspaceHierarchy,
  computeAutoScrollVelocity,
  computeReorderTargetIndex,
  findDropRowAtY,
  resolveValidDropTarget,
  type RowRect,
} from '../../components/workspace/dragReorderUtils';
import { createDefaultProject } from '../../data';
import { projectReducer } from '../../state';
import type {
  WorkspaceDividerItem,
  WorkspaceEquipmentItem,
  WorkspaceFittingItem,
  WorkspaceItem,
  WorkspacePipeItem,
} from '../../types';

function makePipe(id: string, name = id): WorkspacePipeItem {
  return {
    kind: 'PIPE',
    id,
    refName: '',
    name,
    quantity: 1,
    materialId: 'CS_SEAMLESS_A106_SCH40',
    nps: '4"',
    flowM3s: 0.01,
    lengthM: 10,
  };
}

function makeFitting(
  id: string,
  parentId: string | null = null,
  name = id,
): WorkspaceFittingItem {
  return {
    kind: 'FITTING',
    id,
    refName: '',
    name,
    parentId,
    quantity: 1,
    type: 'ELBOW_90_STD',
    connectionMode: 'AUTO',
    geometry: {},
    materialId: 'CS_SEAMLESS_A106_SCH40',
    nps: '4"',
    flowM3s: 0.01,
  };
}

function makeEquipment(
  id: string,
  parentId: string | null = null,
  name = id,
): WorkspaceEquipmentItem {
  return {
    kind: 'EQUIPMENT',
    id,
    refName: '',
    name,
    category: 'HEX',
    parentId,
    quantity: 1,
    mode: 'DATASHEET_DP',
    datasheetDpPa: 25000,
    nps: '4"',
    flowM3s: 0.01,
  };
}

function makeDivider(id: string, title = id): WorkspaceDividerItem {
  return {
    kind: 'DIVIDER',
    id,
    title,
    color: 'sky',
  };
}

describe('computeAutoScrollVelocity', () => {
  const viewportHeight = 900;
  const stickyTopOffset = 96;
  const topZoneStart = stickyTopOffset + AUTO_SCROLL_TOP_MARGIN_PX; // 176
  const bottomZoneStart = viewportHeight - AUTO_SCROLL_BOTTOM_MARGIN_PX; // 812

  it('returns 0 outside top and bottom edge zones', () => {
    expect(computeAutoScrollVelocity(450, viewportHeight, stickyTopOffset)).toBe(0);
    expect(computeAutoScrollVelocity(topZoneStart, viewportHeight, stickyTopOffset)).toBe(0);
    expect(computeAutoScrollVelocity(bottomZoneStart, viewportHeight, stickyTopOffset)).toBe(0);
  });

  it('returns smooth negative quadratic speeds in the top zone down to max speed at clientY <= 0', () => {
    const justInside = computeAutoScrollVelocity(topZoneStart - 10, viewportHeight, stickyTopOffset);
    const midTop = computeAutoScrollVelocity(stickyTopOffset, viewportHeight, stickyTopOffset);
    const nearZero = computeAutoScrollVelocity(10, viewportHeight, stickyTopOffset);
    const atZero = computeAutoScrollVelocity(0, viewportHeight, stickyTopOffset);
    const aboveViewport = computeAutoScrollVelocity(-40, viewportHeight, stickyTopOffset);

    expect(justInside).toBeLessThan(0);
    expect(midTop).toBeLessThan(justInside);
    expect(nearZero).toBeLessThan(midTop);
    expect(atZero).toBe(-AUTO_SCROLL_MAX_PX_PER_FRAME);
    expect(aboveViewport).toBe(-AUTO_SCROLL_MAX_PX_PER_FRAME);
    expect(AUTO_SCROLL_MAX_PX_PER_FRAME).toBeGreaterThanOrEqual(20);
    expect(AUTO_SCROLL_MAX_PX_PER_FRAME).toBeLessThanOrEqual(24);
  });

  it('returns smooth positive quadratic speeds in the bottom zone up to max speed near edge', () => {
    const justInside = computeAutoScrollVelocity(bottomZoneStart + 10, viewportHeight, stickyTopOffset);
    const midBottom = computeAutoScrollVelocity(bottomZoneStart + 44, viewportHeight, stickyTopOffset);
    const atEdge = computeAutoScrollVelocity(viewportHeight, viewportHeight, stickyTopOffset);
    const belowViewport = computeAutoScrollVelocity(viewportHeight + 50, viewportHeight, stickyTopOffset);

    expect(justInside).toBeGreaterThan(0);
    expect(midBottom).toBeGreaterThan(justInside);
    expect(midBottom).toBeCloseTo(AUTO_SCROLL_MAX_PX_PER_FRAME * 0.25, 6);
    expect(atEdge).toBe(AUTO_SCROLL_MAX_PX_PER_FRAME);
    expect(belowViewport).toBe(AUTO_SCROLL_MAX_PX_PER_FRAME);
  });

  it('shifts the bottom activation zone upward when a bottom obstacle height is provided', () => {
    const obstacle = 72;
    const shiftedStart = viewportHeight - obstacle - AUTO_SCROLL_BOTTOM_MARGIN_PX; // 740
    expect(computeAutoScrollVelocity(shiftedStart, viewportHeight, stickyTopOffset, obstacle)).toBe(0);

    const insideShifted = computeAutoScrollVelocity(
      shiftedStart + 44,
      viewportHeight,
      stickyTopOffset,
      obstacle,
    );
    expect(insideShifted).toBeCloseTo(AUTO_SCROLL_MAX_PX_PER_FRAME * 0.25, 6);

    const onObstacle = computeAutoScrollVelocity(
      viewportHeight - obstacle,
      viewportHeight,
      stickyTopOffset,
      obstacle,
    );
    expect(onObstacle).toBe(AUTO_SCROLL_MAX_PX_PER_FRAME);
  });

  it('handles invalid inputs and tiny viewports gracefully without NaN', () => {
    expect(computeAutoScrollVelocity(Number.NaN, viewportHeight, stickyTopOffset)).toBe(0);
    expect(computeAutoScrollVelocity(100, 0, stickyTopOffset)).toBe(0);

    const tinyUp = computeAutoScrollVelocity(10, 140, 60, 0);
    const tinyDown = computeAutoScrollVelocity(130, 140, 60, 0);
    expect(Number.isFinite(tinyUp)).toBe(true);
    expect(Number.isFinite(tinyDown)).toBe(true);
    expect(tinyUp).toBeLessThan(0);
    expect(tinyDown).toBeGreaterThan(0);
  });
});

describe('findDropRowAtY', () => {
  const rows: RowRect[] = [
    { id: 'r1', top: 100, bottom: 140 }, // mid 120
    { id: 'r2', top: 148, bottom: 188 }, // gap 140..148 (mid 144), row mid 168
    { id: 'r3', top: 196, bottom: 236 }, // gap 188..196 (mid 192), row mid 216
  ];

  it('returns null when rowRects is empty or clientY is non-finite', () => {
    expect(findDropRowAtY(150, [])).toBeNull();
    expect(findDropRowAtY(Number.NaN, rows)).toBeNull();
  });

  it('snaps above the first row and below the last row deterministically', () => {
    expect(findDropRowAtY(20, rows)).toEqual({ targetId: 'r1', position: 'before' });
    expect(findDropRowAtY(100, rows)).toEqual({ targetId: 'r1', position: 'before' });
    expect(findDropRowAtY(236, rows)).toEqual({ targetId: 'r3', position: 'after' });
    expect(findDropRowAtY(500, rows)).toEqual({ targetId: 'r3', position: 'after' });
  });

  it('splits each row at its vertical midpoint into before / after', () => {
    expect(findDropRowAtY(119, rows)).toEqual({ targetId: 'r1', position: 'before' });
    expect(findDropRowAtY(120, rows)).toEqual({ targetId: 'r1', position: 'after' });
    expect(findDropRowAtY(167, rows)).toEqual({ targetId: 'r2', position: 'before' });
    expect(findDropRowAtY(168, rows)).toEqual({ targetId: 'r2', position: 'after' });
  });

  it('handles vertical gaps between rows without null flicker', () => {
    // Gap between r1 (bottom 140) and r2 (top 148) has midpoint 144
    expect(findDropRowAtY(141, rows)).toEqual({ targetId: 'r1', position: 'after' });
    expect(findDropRowAtY(143.9, rows)).toEqual({ targetId: 'r1', position: 'after' });
    expect(findDropRowAtY(144, rows)).toEqual({ targetId: 'r2', position: 'before' });
    expect(findDropRowAtY(147, rows)).toEqual({ targetId: 'r2', position: 'before' });

    // Every single integer Y from 0 to 300 yields a non-null deterministic target
    for (let y = 0; y <= 300; y += 1) {
      expect(findDropRowAtY(y, rows)).not.toBeNull();
    }
  });

  it('sorts unsorted input rects without mutating the input array', () => {
    const unsorted: RowRect[] = [rows[2], rows[0], rows[1]];
    const copyBefore = [...unsorted];
    expect(findDropRowAtY(50, unsorted)).toEqual({ targetId: 'r1', position: 'before' });
    expect(findDropRowAtY(300, unsorted)).toEqual({ targetId: 'r3', position: 'after' });
    expect(unsorted).toEqual(copyBefore);
  });
});

describe('locked parent-child drop validation and REORDER_ITEMS integration', () => {
  // Hierarchy:
  // div-1 (top-level)
  // pipe-1 (top-level)
  //   fit-1 (child of pipe-1)
  //   eq-1 (child of pipe-1)
  //     fit-1a (grandchild of eq-1)
  //   fit-2 (child of pipe-1)
  // pipe-2 (top-level)
  //   fit-3 (child of pipe-2)
  const items: WorkspaceItem[] = [
    makeDivider('div-1'),
    makePipe('pipe-1'),
    makeFitting('fit-1', 'pipe-1'),
    makeEquipment('eq-1', 'pipe-1'),
    makeFitting('fit-1a', 'eq-1'),
    makeFitting('fit-2', 'pipe-1'),
    makePipe('pipe-2'),
    makeFitting('fit-3', 'pipe-2'),
  ];

  const hierarchy = buildWorkspaceHierarchy(items);

  it('builds accurate parent, depth, topLevelRootOf, and lastItemOfSubtree maps', () => {
    expect(hierarchy.validParentMap.get('pipe-1')).toBeNull();
    expect(hierarchy.validParentMap.get('eq-1')).toBe('pipe-1');
    expect(hierarchy.validParentMap.get('fit-1a')).toBe('eq-1');

    expect(hierarchy.nestingDepthMap.get('pipe-1')).toBe(0);
    expect(hierarchy.nestingDepthMap.get('eq-1')).toBe(1);
    expect(hierarchy.nestingDepthMap.get('fit-1a')).toBe(2);

    expect(hierarchy.topLevelRootOf.get('fit-1a')).toBe('pipe-1');
    expect(hierarchy.topLevelRootOf.get('fit-3')).toBe('pipe-2');

    expect(hierarchy.lastItemOfSubtree.get('pipe-1')).toBe('fit-2');
    expect(hierarchy.lastItemOfSubtree.get('eq-1')).toBe('fit-1a');
    expect(hierarchy.lastItemOfSubtree.get('pipe-2')).toBe('fit-3');
  });

  it('snaps top-level drags strictly to top-level block boundaries and blocks self/descendant drops', () => {
    const meta = buildDragSessionMeta(items, ['pipe-1'], hierarchy);
    expect(meta.scope).toBeNull();
    expect(Array.from(meta.expandedSet)).toEqual(['pipe-1', 'fit-1', 'eq-1', 'fit-1a', 'fit-2']);

    // Dropping on self or any descendant is rejected
    expect(resolveValidDropTarget(meta, 'pipe-1', true, hierarchy)).toBeNull();
    expect(resolveValidDropTarget(meta, 'fit-1a', false, hierarchy)).toBeNull();
    expect(resolveValidDropTarget(meta, 'fit-2', true, hierarchy)).toBeNull();

    // Hovering upper half of pipe-2 snaps before pipe-2
    expect(resolveValidDropTarget(meta, 'pipe-2', true, hierarchy)).toEqual({
      itemId: 'pipe-2',
      position: 'before',
    });

    // Hovering anywhere on fit-3 (a child of pipe-2) snaps after pipe-2's entire subtree (fit-3)
    expect(resolveValidDropTarget(meta, 'fit-3', true, hierarchy)).toEqual({
      itemId: 'fit-3',
      position: 'after',
    });
    expect(resolveValidDropTarget(meta, 'fit-3', false, hierarchy)).toEqual({
      itemId: 'fit-3',
      position: 'after',
    });

    // Hovering lower half of pipe-2 snaps after pipe-2's subtree (fit-3), never splitting pipe-2 from fit-3
    expect(resolveValidDropTarget(meta, 'pipe-2', false, hierarchy)).toEqual({
      itemId: 'fit-3',
      position: 'after',
    });
  });

  it('restricts linked child drags to siblings of the exact same parent', () => {
    const meta = buildDragSessionMeta(items, ['fit-1'], hierarchy);
    expect(meta.scope).toBe('pipe-1');

    // Dropping onto parent, another top-level pipe, divider, or another parent's child is rejected
    expect(resolveValidDropTarget(meta, 'pipe-1', false, hierarchy)).toBeNull();
    expect(resolveValidDropTarget(meta, 'div-1', true, hierarchy)).toBeNull();
    expect(resolveValidDropTarget(meta, 'pipe-2', true, hierarchy)).toBeNull();
    expect(resolveValidDropTarget(meta, 'fit-3', false, hierarchy)).toBeNull();

    // Dropping onto grandchild fit-1a resolves to sibling root eq-1's subtree boundary
    expect(resolveValidDropTarget(meta, 'fit-1a', true, hierarchy)).toEqual({
      itemId: 'fit-1a',
      position: 'after',
    });

    // Dropping onto upper half of sibling eq-1 snaps before eq-1
    expect(resolveValidDropTarget(meta, 'eq-1', true, hierarchy)).toEqual({
      itemId: 'eq-1',
      position: 'before',
    });

    // Dropping onto lower half of sibling eq-1 snaps after eq-1's subtree (fit-1a), never splitting eq-1 from fit-1a
    expect(resolveValidDropTarget(meta, 'eq-1', false, hierarchy)).toEqual({
      itemId: 'fit-1a',
      position: 'after',
    });
  });

  it('rejects mixed-scope multi-selection drags', () => {
    const meta = buildDragSessionMeta(items, ['pipe-1', 'fit-3'], hierarchy);
    expect(meta.scope).toBe('__MIXED__');
    expect(resolveValidDropTarget(meta, 'div-1', true, hierarchy)).toBeNull();
    expect(resolveValidDropTarget(meta, 'pipe-2', false, hierarchy)).toBeNull();
  });

  it('treats selecting a parent + its own linked child as dragging the parent subtree cleanly', () => {
    const meta = buildDragSessionMeta(items, ['pipe-1', 'fit-1'], hierarchy);
    expect(meta.scope).toBeNull();

    const target = resolveValidDropTarget(meta, 'fit-3', false, hierarchy);
    expect(target).toEqual({ itemId: 'fit-3', position: 'after' });

    const targetIdx = computeReorderTargetIndex(items, meta.rawIds, target!);
    expect(targetIdx).not.toBeNull();

    const baseProject = createDefaultProject();
    const state = { ...baseProject, items };
    const nextState = projectReducer(state, {
      type: 'REORDER_ITEMS',
      itemIds: meta.rawIds,
      targetIndex: targetIdx!,
    });

    expect(nextState.items.map((it) => it.id)).toEqual([
      'div-1',
      'pipe-2',
      'fit-3',
      'pipe-1',
      'fit-1',
      'eq-1',
      'fit-1a',
      'fit-2',
    ]);
  });

  it('reorders a child equipment + its nested grandchild cleanly inside its parent via REORDER_ITEMS', () => {
    const meta = buildDragSessionMeta(items, ['eq-1'], hierarchy);
    const target = resolveValidDropTarget(meta, 'fit-1', true, hierarchy);
    expect(target).toEqual({ itemId: 'fit-1', position: 'before' });

    const targetIdx = computeReorderTargetIndex(items, meta.rawIds, target!);
    expect(targetIdx).not.toBeNull();

    const baseProject = createDefaultProject();
    const state = { ...baseProject, items };
    const nextState = projectReducer(state, {
      type: 'REORDER_ITEMS',
      itemIds: meta.rawIds,
      targetIndex: targetIdx!,
    });

    expect(nextState.items.map((it) => it.id)).toEqual([
      'div-1',
      'pipe-1',
      'eq-1',
      'fit-1a',
      'fit-1',
      'fit-2',
      'pipe-2',
      'fit-3',
    ]);
  });
});
