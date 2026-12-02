import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../../data';
import type { ProjectState, WorkspaceItem } from '../../types';
import { calculateWorkspace } from '../circuit';
import {
  DEFAULT_WORKSPACE_FILTER,
  UNGROUPED_DIVISION_ID,
  extractFilterFacetOptions,
  filterWorkspaceItems,
  isWorkspaceFilterActive,
  type WorkspaceFilterState,
} from '../workspaceFilter';

function buildFixtureProject(): ProjectState {
  const base = createDefaultProject();
  const items: WorkspaceItem[] = [
    {
      kind: 'PIPE',
      id: 'pipe-top',
      refName: 'HDR-1',
      name: 'Plant Room Main Header',
      quantity: 1,
      materialId: 'CS_SEAMLESS_A106_SCH40',
      nps: '6"',
      flowM3s: 0.030, // 30 L/s
      lengthM: 25,
      notes: 'Primary chilled water header',
    },
    {
      kind: 'DIVIDER',
      id: 'div-gf',
      title: 'Ground Floor',
      color: 'sky',
    },
    {
      kind: 'PIPE',
      id: 'pipe-gf',
      refName: '',
      name: 'GF Branch Supply',
      quantity: 1,
      materialId: 'CS_SEAMLESS_A106_SCH40',
      nps: '4"',
      flowM3s: 0.012, // 12 L/s -> PASS
      lengthM: 40,
      notes: 'Runs through corridor ceiling',
    },
    {
      kind: 'FITTING',
      id: 'fit-gf-elbow',
      refName: '',
      name: 'Branch Entry Elbow',
      quantity: 4,
      parentId: 'pipe-gf',
      flowM3s: 0.012,
      nps: '4"',
      materialId: 'CS_SEAMLESS_A106_SCH40',
      type: 'ELBOW_90_LR',
      connectionMode: 'AUTO',
      geometry: {},
      notes: 'Welded long radius',
    },
    {
      kind: 'EQUIPMENT',
      id: 'eq-gf-ahu',
      refName: 'AHU-01',
      name: 'Lobby AHU Cooling Coil',
      category: 'AHU',
      quantity: 1,
      parentId: 'pipe-gf',
      flowM3s: 0.012,
      nps: '4"',
      mode: 'DATASHEET_DP',
      datasheetDpPa: 0,
      needsSubmittalInput: true,
      notes: 'Awaiting coil submittal',
    },
    {
      kind: 'FITTING',
      id: 'fit-gf-cv',
      refName: '',
      name: 'Coil Isolation Butterfly',
      quantity: 2,
      parentId: 'eq-gf-ahu',
      flowM3s: 0.012,
      nps: '4"',
      materialId: 'CS_SEAMLESS_A106_SCH40',
      type: 'VALVE_BUTTERFLY',
      connectionMode: 'AUTO',
      geometry: {},
    },
    {
      kind: 'DIVIDER',
      id: 'div-roof',
      title: 'Roof Level',
      color: 'violet',
    },
    {
      kind: 'PIPE',
      id: 'pipe-roof-exceed',
      refName: '',
      name: 'Roof Small Bypass',
      quantity: 1,
      materialId: 'SS_304_316_SCH40S',
      nps: '1-1/2"',
      flowM3s: 0.008, // high velocity for 1-1/2" -> EXCEED
      lengthM: 15,
    },
    {
      kind: 'PIPE',
      id: 'pipe-roof-frozen',
      refName: 'FRZ-P',
      name: 'Standby Spare Loop',
      quantity: 1,
      materialId: 'CS_SEAMLESS_A106_SCH40',
      nps: '3"',
      flowM3s: 0.006,
      lengthM: 30,
      frozen: true,
      notes: 'Future expansion standby',
    },
    {
      kind: 'FITTING',
      id: 'eq-roof-bv',
      refName: '',
      name: 'Roof Balancing Valve',
      quantity: 1,
      parentId: 'pipe-roof-frozen',
      flowM3s: 0.006,
      nps: '3"',
      materialId: 'CS_SEAMLESS_A106_SCH40',
      type: 'VALVE_BALANCING_DRV',
      connectionMode: 'AUTO',
      geometry: {},
      lossMode: 'KV',
      kvOverride: 45,
      frozen: true,
    },
  ];

  return {
    ...base,
    items,
  };
}

describe('workspaceFilter engine', () => {
  it('returns all items unchanged when filter is default and reports inactive', () => {
    const project = buildFixtureProject();
    const summary = calculateWorkspace(project);
    const snapshotIds = project.items.map((i) => i.id);
    const snapshotNetTdh = summary.netTdhPa;

    expect(isWorkspaceFilterActive(DEFAULT_WORKSPACE_FILTER)).toBe(false);

    const res = filterWorkspaceItems(project.items, summary, DEFAULT_WORKSPACE_FILTER);
    expect(res.isActive).toBe(false);
    expect(res.isSorted).toBe(false);
    expect(res.filteredItems.map((i) => i.id)).toEqual(snapshotIds);
    expect(res.contextOnlyIds.size).toBe(0);
    expect(res.matchedCount).toBe(8);
    expect(res.totalCount).toBe(8);
    expect(res.filteredDpPa).toBeCloseTo(summary.netTdhPa, 6);
    expect(res.filteredHeadM).toBeCloseTo(summary.netTdhM, 6);

    // Must not mutate input items or summary
    expect(project.items.map((i) => i.id)).toEqual(snapshotIds);
    expect(summary.netTdhPa).toBe(snapshotNetTdh);
  });

  it('supports tokenized case-insensitive search across ref, DN/NPS, material, division, and parent ref', () => {
    const project = buildFixtureProject();
    const summary = calculateWorkspace(project);

    // Search by DN100 + fitting type label
    const dnElbow = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'dn100 elbow',
      keepParentContext: false,
    });
    expect(dnElbow.matchedIds).toEqual(new Set(['fit-gf-elbow']));
    expect(dnElbow.matchedCount).toBe(1);

    // Search by NPS + stainless material
    const ssPipe = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: '1-1/2" stainless',
      keepParentContext: false,
    });
    expect(ssPipe.matchedIds).toEqual(new Set(['pipe-roof-exceed']));

    // Search by parent ref (AHU-01) finds nested child fitting
    const byParentRef = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'ahu-01 butterfly',
      keepParentContext: false,
    });
    expect(byParentRef.matchedIds).toEqual(new Set(['fit-gf-cv']));

    // Search by division title + manual ref (matches pipe FRZ-P and its linked child eq-roof-bv)
    const byDivisionAndParentRef = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'roof frz-p',
      keepParentContext: false,
    });
    expect(byDivisionAndParentRef.matchedIds).toEqual(
      new Set(['pipe-roof-frozen', 'eq-roof-bv']),
    );

    // Search by division title + pipe name
    const byDivisionAndName = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'roof standby',
      keepParentContext: false,
    });
    expect(byDivisionAndName.matchedIds).toEqual(new Set(['pipe-roof-frozen']));

    // Search by equipment category label
    const byEquipCategory = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'drv',
      keepParentContext: false,
    });
    expect(byEquipCategory.matchedIds).toEqual(new Set(['eq-roof-bv']));

    // Search by notes
    const byNotes = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'corridor',
      keepParentContext: false,
    });
    expect(byNotes.matchedIds).toEqual(new Set(['pipe-gf']));
  });

  it('preserves parent and divider context in contextOnlyIds without inflating counts or subtotals', () => {
    const project = buildFixtureProject();
    const summary = calculateWorkspace(project);

    // Match deeply nested child 'fit-gf-cv' (parent eq-gf-ahu -> pipe-gf -> div-gf)
    const filter: WorkspaceFilterState = {
      ...DEFAULT_WORKSPACE_FILTER,
      query: 'butterfly',
      keepParentContext: true,
    };
    const res = filterWorkspaceItems(project.items, summary, filter);

    expect(res.matchedIds).toEqual(new Set(['fit-gf-cv']));
    expect(res.contextOnlyIds).toEqual(new Set(['eq-gf-ahu', 'pipe-gf', 'div-gf']));
    expect(res.filteredItems.map((i) => i.id)).toEqual([
      'div-gf',
      'pipe-gf',
      'eq-gf-ahu',
      'fit-gf-cv',
    ]);
    expect(res.matchedCount).toBe(1);
    expect(res.totalCount).toBe(8);

    const fittingRes = summary.items.find((r) => r.itemId === 'fit-gf-cv');
    expect(fittingRes && fittingRes.kind === 'FITTING').toBe(true);
    if (fittingRes && fittingRes.kind === 'FITTING') {
      expect(res.filteredDpPa).toBeCloseTo(fittingRes.totalDpPa, 6);
      expect(res.filteredHeadM).toBeCloseTo(fittingRes.totalHeadM, 6);
    }

    // With keepParentContext disabled, only direct match is shown
    const flat = filterWorkspaceItems(project.items, summary, {
      ...filter,
      keepParentContext: false,
    });
    expect(flat.contextOnlyIds.size).toBe(0);
    expect(flat.filteredItems.map((i) => i.id)).toEqual(['fit-gf-cv']);
  });

  it('filters by Type, Division (including __UNGROUPED__), Pipe Size, and Status facets', () => {
    const project = buildFixtureProject();
    const summary = calculateWorkspace(project);

    // Division __UNGROUPED__
    const ungrouped = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      divisionIds: [UNGROUPED_DIVISION_ID],
    });
    expect(ungrouped.matchedIds).toEqual(new Set(['pipe-top']));
    expect(ungrouped.matchedCount).toBe(1);

    // Type = DIVIDER
    const dividersOnly = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      kinds: ['DIVIDER'],
    });
    expect(dividersOnly.matchedIds).toEqual(new Set(['div-gf', 'div-roof']));
    expect(dividersOnly.matchedCount).toBe(2);
    expect(dividersOnly.totalCount).toBe(2);
    expect(dividersOnly.filteredDpPa).toBe(0);

    // Pipe Size = 4" (includes parent pipe-gf and its 3 linked 4" children)
    const size4 = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      sizes: ['4"'],
      keepParentContext: false,
    });
    expect(size4.matchedIds).toEqual(
      new Set(['pipe-gf', 'fit-gf-elbow', 'eq-gf-ahu', 'fit-gf-cv']),
    );

    // Status = EXCEED
    const exceed = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      statuses: ['EXCEED'],
      keepParentContext: false,
    });
    expect(exceed.matchedIds).toEqual(new Set(['pipe-roof-exceed']));

    // Status = FROZEN excludes frozen items from filteredDpPa / filteredHeadM
    const frozen = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      statuses: ['FROZEN'],
      keepParentContext: false,
    });
    expect(frozen.matchedIds).toEqual(new Set(['pipe-roof-frozen', 'eq-roof-bv']));
    expect(frozen.matchedCount).toBe(2);
    expect(frozen.filteredDpPa).toBe(0);
    expect(frozen.filteredHeadM).toBe(0);

    // Status = NEEDS_SUBMITTAL
    const submittal = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      statuses: ['NEEDS_SUBMITTAL'],
      keepParentContext: false,
    });
    expect(submittal.matchedIds).toEqual(new Set(['eq-gf-ahu']));
  });

  it('extracts Excel AutoFilter facet options with live cross-filtered counts', () => {
    const project = buildFixtureProject();
    const summary = calculateWorkspace(project);

    // Unfiltered counts
    const baseFacets = extractFilterFacetOptions(
      project.items,
      summary,
      DEFAULT_WORKSPACE_FILTER,
      'SI',
    );
    expect(baseFacets.types.find((t) => t.value === 'PIPE')?.count).toBe(4);
    expect(baseFacets.types.find((t) => t.value === 'FITTING')?.count).toBe(3);
    expect(baseFacets.types.find((t) => t.value === 'EQUIPMENT')?.count).toBe(1);
    expect(baseFacets.types.find((t) => t.value === 'DIVIDER')?.count).toBe(2);

    expect(baseFacets.divisions.map((d) => [d.value, d.count])).toEqual([
      [UNGROUPED_DIVISION_ID, 1],
      ['div-gf', 4],
      ['div-roof', 3],
    ]);

    expect(baseFacets.sizes.map((s) => [s.value, s.label, s.count])).toEqual([
      ['1-1/2"', 'DN 40', 1],
      ['3"', 'DN 80', 2],
      ['4"', 'DN 100', 4],
      ['6"', 'DN 150', 1],
    ]);

    // Cross-filtered: select Type = EQUIPMENT -> Sizes should reflect only equipment items
    const eqFacets = extractFilterFacetOptions(
      project.items,
      summary,
      { ...DEFAULT_WORKSPACE_FILTER, kinds: ['EQUIPMENT'] },
      'US',
    );
    // Type facet ignores kinds filter so other types keep their counts
    expect(eqFacets.types.find((t) => t.value === 'PIPE')?.count).toBe(4);
    // Size facet reflects only EQUIPMENT (4" eq-gf-ahu)
    expect(eqFacets.sizes.find((s) => s.value === '4"')?.count).toBe(1);
    expect(eqFacets.sizes.find((s) => s.value === '3"')?.count).toBe(0);
    expect(eqFacets.sizes.find((s) => s.value === '6"')?.count).toBe(0);
    expect(eqFacets.sizes.find((s) => s.value === '4"')?.label).toBe('4"');
  });

  it('sorts filtered items deterministically for HEAD_DESC, HEAD_ASC, FLOW_DESC, VELOCITY_DESC, and NAME_ASC', () => {
    const project = buildFixtureProject();
    const summary = calculateWorkspace(project);

    const headDesc = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      sortBy: 'HEAD_DESC',
    });
    expect(headDesc.isSorted).toBe(true);
    expect(headDesc.filteredItems.every((it) => it.kind !== 'DIVIDER')).toBe(true);
    const headDescHeads = headDesc.filteredItems.map((it) => {
      const r = summary.items.find((s) => s.itemId === it.id);
      return r && r.kind !== 'DIVIDER' ? r.totalHeadM : 0;
    });
    for (let i = 1; i < headDescHeads.length; i += 1) {
      expect(headDescHeads[i - 1]).toBeGreaterThanOrEqual(headDescHeads[i]);
    }

    const headAsc = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      sortBy: 'HEAD_ASC',
    });
    const headAscHeads = headAsc.filteredItems.map((it) => {
      const r = summary.items.find((s) => s.itemId === it.id);
      return r && r.kind !== 'DIVIDER' ? r.totalHeadM : 0;
    });
    for (let i = 1; i < headAscHeads.length; i += 1) {
      expect(headAscHeads[i - 1]).toBeLessThanOrEqual(headAscHeads[i]);
    }

    const flowDesc = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      sortBy: 'FLOW_DESC',
    });
    expect(flowDesc.filteredItems[0].id).toBe('pipe-top');

    const velDesc = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      sortBy: 'VELOCITY_DESC',
    });
    expect(velDesc.filteredItems[0].id).toBe('pipe-roof-exceed');

    const nameAsc = filterWorkspaceItems(project.items, summary, {
      ...DEFAULT_WORKSPACE_FILTER,
      sortBy: 'NAME_ASC',
    });
    expect(nameAsc.filteredItems[0].id).toBe('fit-gf-elbow'); // 'Branch Entry Elbow'
  });
});
