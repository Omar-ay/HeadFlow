import { describe, expect, it } from 'vitest';
import {
  ASHRAE_VELOCITY_PROFILES,
  DEFAULT_SHORTCUT_BINDINGS,
  EQUIPMENT_HOOKUP_KIT_MAP,
  FITTINGS_CATALOG,
  ITEM_COLOR_IDS,
  ITEM_COLOR_PALETTE,
  PIPE_MATERIALS,
  PIPE_MATERIAL_MAP,
  SAMPLE_PROJECTS,
  buildHookupKitItems,
  buildWorkspaceHookupKitItems,
  createDefaultProject,
  getButterflyValveKv,
  getDefaultFittingValveKv,
  getPipeDimension,
  kvToKFactor,
} from '../../data';
import {
  MAX_HISTORY_ENTRIES,
  createInitialHistoryState,
  createNewPipeItem,
  describeProjectAction,
  getSubtreeIds,
  normalizeParentChildGroups,
  projectHistoryReducer,
  projectReducer,
  validateAndNormalizeProject,
} from '../../state';
import {
  DEFAULT_ITEM_COLORS,
  DEFAULT_PDF_EXPORT_OPTIONS,
  type FittingItem,
  type NominalPipeSize,
  type PipeSectionInput,
  type ProjectState,
  type RiserConfig,
  type WorkspaceDividerResult,
  type WorkspaceEquipmentResult,
  type WorkspaceFittingItem,
  type WorkspaceFittingResult,
  type WorkspaceItem,
  type WorkspacePipeResult,
} from '../../types';
import {
  CV_PER_KV,
  KV_PER_CV,
  M3S_PER_GPM,
  PA_PER_BAR,
  PA_PER_KPA,
  PA_PER_PSI,
  W_PER_HP,
  autoSizePipeForFlow,
  calculateEquipment,
  calculateFitting,
  calculateSection,
  calculateWorkspace,
  colebrookWhiteResidual,
  densityFromDisplay,
  densityToDisplay,
  diameterToDisplay,
  diameterUnitLabel,
  flowFromDisplay,
  flowToDisplay,
  flowUnitLabel,
  frictionRateFromDisplay,
  frictionRateToDisplay,
  frictionRateUnitLabel,
  generateFloorLabels,
  generateRiserItems,
  getCraneFT,
  getEffectiveRefMap,
  headMToPa,
  headToDisplay,
  headUnitLabel,
  lengthFromDisplay,
  lengthToDisplay,
  lengthUnitLabel,
  paToHeadM,
  powerToDisplay,
  powerUnitLabel,
  pressureDecimals,
  pressureFromDisplay,
  pressureToDisplay,
  pressureUnitLabel,
  resolveConnectionType,
  resolveFluid,
  roughnessFromDisplay,
  roughnessToDisplay,
  solveDarcyFrictionFactor,
  stripFloorOrdinal,
  tempFromDisplay,
  tempToDisplay,
  velocityToDisplay,
  velocityUnitLabel,
  viscosityFromDisplay,
  viscosityToDisplay,
} from '../index';

describe('Phase 0 Python-Verified Engineering Benchmarks (V2 calculateWorkspace)', () => {
  it('Benchmark Case 1: 2" (DN 50) Sch 40 CS, 7 °C Water, Threaded, FAHU + BV Kv=18', () => {
    const project = SAMPLE_PROJECTS[0].project;
    const res = calculateWorkspace(project);
    const pipe = res.items.find((it): it is WorkspacePipeResult => it.kind === 'PIPE')!;
    const fittings = res.items.filter(
      (it): it is WorkspaceFittingResult => it.kind === 'FITTING',
    );
    const equipment = res.items.filter(
      (it): it is WorkspaceEquipmentResult => it.kind === 'EQUIPMENT',
    );

    expect(res.fluid.densityKgM3).toBeCloseTo(999.9, 5);
    expect(res.fluid.dynamicViscosityPaS).toBeCloseTo(0.0014271, 7);
    expect(res.fluid.specificGravity).toBeCloseTo(0.9999, 6);

    expect(pipe.pipeDim.idIn).toBeCloseTo(2.067, 4);
    expect(pipe.pipeDim.idMm).toBeCloseTo(52.5018, 4);
    expect(pipe.areaM2).toBeCloseTo(0.0021649, 7);
    expect(pipe.relativeRoughness).toBeCloseTo(8.708273e-4, 9);
    expect(pipe.fT).toBe(0.019);

    expect(pipe.velocityMs).toBeCloseTo(1.154787, 5);
    expect(velocityToDisplay(pipe.velocityMs, 'US')).toBeCloseTo(3.7887, 3);
    expect(pipe.velocityCheck.status).toBe('PASS');
    expect(pipe.velocityHeadM).toBeCloseTo(0.067991, 5);
    expect(pipe.reynolds).toBeCloseTo(42479.37, 1);
    expect(pipe.regime).toBe('TURBULENT');
    expect(pipe.darcyF).toBeCloseTo(0.02424355, 7);
    expect(
      Math.abs(
        colebrookWhiteResidual(pipe.darcyF, pipe.reynolds, pipe.relativeRoughness),
      ),
    ).toBeLessThan(1e-12);

    expect(pipe.frictionRatePaPerM).toBeCloseTo(307.8592, 3);
    expect(
      frictionRateToDisplay(pipe.frictionRatePaPerM, res.fluid.densityKgM3, 'US'),
    ).toBeCloseTo(3.1396, 3);

    // Pipe loss
    expect(res.totalPipeDpPa / PA_PER_KPA).toBeCloseTo(9.23578, 4);
    expect(res.totalPipeDpPa / PA_PER_PSI).toBeCloseTo(1.33954, 4);
    expect(res.totalPipeHeadM).toBeCloseTo(0.94188, 4);
    expect(headToDisplay(res.totalPipeHeadM, 'US')).toBeCloseTo(3.0902, 3);

    // Fittings (Threaded, ASHRAE Table 1 + Auto Kv for Ball Valve & Y-Strainer, ΣK = 9.564938; DRV Kv=18 moved to Fittings)
    const drvIds = new Set(
      project.items
        .filter((i) => i.kind === 'FITTING' && i.type === 'VALVE_BALANCING_DRV')
        .map((i) => i.id),
    );
    const nonDrvFittings = fittings.filter((f) => !drvIds.has(f.itemId));
    const sumK = nonDrvFittings.reduce((s, f) => s + f.totalK, 0);
    expect(sumK).toBeCloseTo(9.564938, 5);
    expect(fittings.every((f) => f.resolvedConnection === 'THREADED')).toBe(true);
    expect(res.totalFittingsDpPa / PA_PER_KPA).toBeCloseTo(31.37444, 4);
    expect(res.totalFittingsDpPa / PA_PER_PSI).toBeCloseTo(4.55048, 4);
    expect(res.totalFittingsHeadM).toBeCloseTo(3.19962, 4);

    // DRV Valve (Kv = 18.0 -> 24.99750 kPa) as Fitting + FAHU-01 (35 kPa) as Equipment
    const bv = fittings.find((f) => drvIds.has(f.itemId))!;
    expect(bv.effectiveCv).toBeCloseTo(20.8098, 3);
    expect(bv.effectiveKv).toBe(18.0);
    expect(bv.totalDpPa / PA_PER_KPA).toBeCloseTo(24.9975, 4);
    expect(equipment).toHaveLength(1);
    expect(res.totalEquipmentDpPa / PA_PER_KPA).toBeCloseTo(35.0, 4);
    expect(res.totalEquipmentHeadM).toBeCloseTo(3.56936, 4);

    // Totals & Power
    expect(res.netTdhPa / PA_PER_KPA).toBeCloseTo(75.61022, 4);
    expect(res.netTdhPa / PA_PER_PSI).toBeCloseTo(10.96633, 4);
    expect(res.netTdhM).toBeCloseTo(7.71087, 4);
    expect(headToDisplay(res.netTdhM, 'US')).toBeCloseTo(25.2981, 3);

    expect(res.designTdhPa / PA_PER_KPA).toBeCloseTo(83.17124, 4);
    expect(res.designTdhM).toBeCloseTo(8.48195, 4);
    expect(headToDisplay(res.designTdhM, 'US')).toBeCloseTo(27.8279, 3);

    expect(res.hydraulicPowerW / 1000).toBeCloseTo(0.20793, 4);
    expect(res.hydraulicPowerW / W_PER_HP).toBeCloseTo(0.27884, 4);
    expect(res.shaftPowerW / 1000).toBeCloseTo(0.27724, 4);
    expect(res.shaftPowerW / W_PER_HP).toBeCloseTo(0.37178, 4);
    expect(res.motorInputPowerW / 1000).toBeCloseTo(0.30135, 4);
  });

  it('Benchmark Case 2: 8" (DN 200) Main Header, Gradual Reducer 8"->6" (30°) + HEX + Cv=450', () => {
    const project = SAMPLE_PROJECTS[1].project;
    const res = calculateWorkspace(project);
    const pipe = res.items.find((it): it is WorkspacePipeResult => it.kind === 'PIPE')!;
    const fittings = res.items.filter(
      (it): it is WorkspaceFittingResult => it.kind === 'FITTING',
    );
    const equipment = res.items.filter(
      (it): it is WorkspaceEquipmentResult => it.kind === 'EQUIPMENT',
    );

    expect(pipe.pipeDim.idIn).toBeCloseTo(7.981, 4);
    expect(pipe.pipeDim.idMm).toBeCloseTo(202.7174, 4);
    expect(pipe.velocityMs).toBeCloseTo(2.013916, 5);
    expect(pipe.velocityHeadM).toBeCloseTo(0.206791, 5);
    expect(pipe.reynolds).toBeCloseTo(286045.16, 1);
    expect(pipe.darcyF).toBeCloseTo(0.01653194, 7);
    expect(pipe.frictionRatePaPerM).toBeCloseTo(165.3645, 3);
    expect(res.totalPipeDpPa / PA_PER_KPA).toBeCloseTo(19.84374, 4);
    expect(res.totalPipeHeadM).toBeCloseTo(2.0237, 4);

    // Reducer 8" -> 6" (theta = 30 deg)
    const reducer = fittings.find((f) => f.itemId === 'bm2-fit-4')!;
    expect(reducer.beta).toBeCloseTo(0.75993, 5);
    expect(reducer.kRefSmall).toBeCloseTo(0.087482, 5);
    expect(reducer.kRefSection).toBeCloseTo(0.262317, 5);
    expect(reducer.totalDpPa / PA_PER_KPA).toBeCloseTo(0.53191, 4);

    const cvIds = new Set(
      project.items
        .filter((i) => i.kind === 'FITTING' && i.type === 'VALVE_CONTROL')
        .map((i) => i.id),
    );
    const nonCvFittings = fittings.filter((f) => !cvIds.has(f.itemId));
    const sumK = nonCvFittings.reduce((s, f) => s + f.totalK, 0);
    expect(sumK).toBeCloseTo(4.434181, 5);
    expect(res.totalFittingsDpPa / PA_PER_KPA).toBeCloseTo(45.12843, 4);
    expect(res.totalFittingsHeadM).toBeCloseTo(4.60228, 4);

    // Control Valve Cv = 450 (moved to Fittings) + HEX-01 (65 kPa) as Equipment
    const cvValve = fittings.find((f) => cvIds.has(f.itemId))!;
    expect(cvValve.effectiveCv).toBe(450.0);
    expect(cvValve.effectiveKv).toBeCloseTo(389.2399, 3);
    expect(cvValve.totalDpPa / PA_PER_KPA).toBeCloseTo(36.13712, 4);
    expect(equipment).toHaveLength(1);
    expect(res.totalEquipmentDpPa / PA_PER_KPA).toBeCloseTo(65.0, 4);

    // Totals & Power
    expect(res.netTdhPa / PA_PER_KPA).toBeCloseTo(129.97217, 4);
    expect(res.netTdhM).toBeCloseTo(13.25480, 4);
    expect(res.designTdhPa / PA_PER_KPA).toBeCloseTo(142.96938, 4);
    expect(res.designTdhM).toBeCloseTo(14.58028, 4);
    expect(res.hydraulicPowerW / 1000).toBeCloseTo(9.29301, 4);
    expect(res.hydraulicPowerW / W_PER_HP).toBeCloseTo(12.46213, 4);
    expect(res.shaftPowerW / 1000).toBeCloseTo(11.91412, 4);
    expect(res.shaftPowerW / W_PER_HP).toBeCloseTo(15.97709, 4);
    expect(res.motorInputPowerW / 1000).toBeCloseTo(12.67459, 4);
  });

  it('Benchmark Case 3: 14" (DN 350) Strict Sch 40 Header, Enlarger 12"->14" (20°) + Chiller', () => {
    const project = SAMPLE_PROJECTS[2].project;
    const res = calculateWorkspace(project);
    const pipe = res.items.find((it): it is WorkspacePipeResult => it.kind === 'PIPE')!;
    const fittings = res.items.filter(
      (it): it is WorkspaceFittingResult => it.kind === 'FITTING',
    );

    // Strict ASME B36.10M Sch 40 at 14": WT = 0.438", ID = 13.124" (NOT STD 0.375"/13.250")
    expect(pipe.pipeDim.wtIn).toBe(0.438);
    expect(pipe.pipeDim.idIn).toBeCloseTo(13.124, 4);
    expect(pipe.pipeDim.idMm).toBeCloseTo(333.3496, 4);

    expect(pipe.velocityMs).toBeCloseTo(2.291608, 5);
    expect(pipe.reynolds).toBeCloseTo(535232.33, 1);
    expect(pipe.darcyF).toBeCloseTo(0.01472233, 7);
    expect(pipe.frictionRatePaPerM).toBeCloseTo(115.9535, 3);
    expect(res.totalPipeDpPa / PA_PER_KPA).toBeCloseTo(23.19069, 4);
    expect(res.totalPipeHeadM).toBeCloseTo(2.36503, 4);

    // Enlarger 12" -> 14" (theta = 20 deg)
    const enlarger = fittings.find((f) => f.itemId === 'bm3-fit-3')!;
    expect(enlarger.beta).toBeCloseTo(0.909631, 5);
    expect(enlarger.kRefSmall).toBeCloseTo(0.013446, 5);
    expect(enlarger.kRefSection).toBeCloseTo(0.019639, 5);

    // Butterfly Valve 14" (DN 350 Auto Kv = 10185 -> K = 0.190324)
    const bfv = fittings.find((f) => f.itemId === 'bm3-fit-4')!;
    expect(bfv.autoKv).toBe(10185);
    expect(bfv.kRefSection).toBeCloseTo(0.190324, 5);

    // Rounded entrance r/d = 0.10 -> K = 0.090
    const entrance = fittings.find((f) => f.itemId === 'bm3-fit-5')!;
    expect(entrance.kRefSection).toBeCloseTo(0.09, 6);

    const sumK = fittings.reduce((s, f) => s + f.totalK, 0);
    expect(sumK).toBeCloseTo(2.200286, 5);
    expect(res.totalFittingsDpPa / PA_PER_KPA).toBeCloseTo(5.77678, 4);

    // Totals & Power
    expect(res.netTdhPa / PA_PER_KPA).toBeCloseTo(103.96748, 4);
    expect(res.netTdhM).toBeCloseTo(10.60279, 4);
    expect(res.designTdhPa / PA_PER_KPA).toBeCloseTo(114.36423, 4);
    expect(res.designTdhM).toBeCloseTo(11.66307, 4);
    expect(res.hydraulicPowerW / 1000).toBeCloseTo(22.87285, 4);
    expect(res.hydraulicPowerW / W_PER_HP).toBeCloseTo(30.67299, 4);
    expect(res.shaftPowerW / 1000).toBeCloseTo(27.89371, 4);
    expect(res.shaftPowerW / W_PER_HP).toBeCloseTo(37.40609, 4);
    expect(res.motorInputPowerW / 1000).toBeCloseTo(29.36180, 4);
  });

  it('Benchmark Case 4A: Laminar Custom Viscous Fluid in 2" SS 40S (Darcy f = 64/Re)', () => {
    const project = SAMPLE_PROJECTS[3].project;
    const res = calculateWorkspace(project);
    const pipe = res.items.find((it): it is WorkspacePipeResult => it.kind === 'PIPE')!;
    const fittings = res.items.filter(
      (it): it is WorkspaceFittingResult => it.kind === 'FITTING',
    );

    expect(res.fluid.densityKgM3).toBe(1080.0);
    expect(res.fluid.dynamicViscosityPaS).toBe(0.045);
    expect(res.fluid.specificGravity).toBeCloseTo(1.08, 6);
    expect(res.fluid.kinematicViscosityM2S).toBeCloseTo(4.166667e-5, 10);

    expect(pipe.pipeDim.standard).toBe('ASME_B36_19M_SCH40S');
    expect(pipe.roughnessMm).toBe(0.015);
    expect(pipe.velocityMs).toBeCloseTo(0.923829, 5);
    expect(pipe.reynolds).toBeCloseTo(1164.06, 1);
    expect(pipe.regime).toBe('LAMINAR');
    expect(pipe.darcyF).toBeCloseTo(0.05497976, 7);
    expect(pipe.darcyF).toBeCloseTo(64 / pipe.reynolds, 12);

    expect(pipe.frictionRatePaPerM).toBeCloseTo(482.6206, 3);
    expect(res.totalPipeDpPa / PA_PER_KPA).toBeCloseTo(24.13103, 4);
    expect(res.totalPipeHeadM).toBeCloseTo(2.27841, 4);

    // ASHRAE Table 1 90 deg Std Elbow (DN 50 Threaded) = 1.0; commercial-steel f_T(2") = 0.019 preserved!
    expect(pipe.fT).toBe(0.019);
    expect(fittings[0].fT).toBe(0.019);
    expect(fittings[0].kRefSection).toBeCloseTo(1.0, 6);
    expect(fittings[0].totalK).toBeCloseTo(2.0, 6);
    expect(res.totalFittingsDpPa / PA_PER_KPA).toBeCloseTo(0.92174, 4);

    // Totals & Power
    expect(res.netTdhPa / PA_PER_KPA).toBeCloseTo(43.05277, 4);
    expect(res.netTdhM).toBeCloseTo(4.06496, 4);
    expect(res.designTdhPa / PA_PER_KPA).toBeCloseTo(47.35804, 4);
    expect(res.designTdhM).toBeCloseTo(4.47146, 4);
    expect(res.hydraulicPowerW / 1000).toBeCloseTo(0.09472, 4);
    expect(res.hydraulicPowerW / W_PER_HP).toBeCloseTo(0.12702, 4);
    expect(res.shaftPowerW / 1000).toBeCloseTo(0.14572, 4);
    expect(res.shaftPowerW / W_PER_HP).toBeCloseTo(0.19541, 4);
    expect(res.motorInputPowerW / 1000).toBeCloseTo(0.16191, 4);
  });

  it('Benchmark Case 4B: 12" (DN 300) Boundary: ASME B36.19M SS 40S vs B36.10M CS Sch 40', () => {
    const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });
    const baseSec = (
      id: string,
      materialId: 'SS_304_316_SCH40S' | 'CS_SEAMLESS_A106_SCH40',
    ): PipeSectionInput => ({
      id,
      name: id,
      quantity: 1,
      materialId,
      nps: '12"',
      flowM3s: 0.15, // 150.0 L/s
      lengthM: 100.0,
      roughnessOverrideMm: null,
      fittings: [],
      equipment: [],
    });

    const ss40s = calculateSection(baseSec('ss12', 'SS_304_316_SCH40S'), fluid, 'ANNUAL_4000H');
    const cs40 = calculateSection(baseSec('cs12', 'CS_SEAMLESS_A106_SCH40'), fluid, 'ANNUAL_4000H');

    expect(ss40s.pipeDim.wtIn).toBe(0.375);
    expect(ss40s.pipeDim.idIn).toBeCloseTo(12.0, 4);
    expect(ss40s.pipeDim.idMm).toBeCloseTo(304.8, 4);
    expect(ss40s.velocityMs).toBeCloseTo(2.055755, 5);
    expect(ss40s.reynolds).toBeCloseTo(439024.32, 1);
    expect(ss40s.darcyF).toBeCloseTo(0.01409548, 7);
    expect(ss40s.frictionRatePaPerM).toBeCloseTo(97.709, 3);
    expect(ss40s.pipeDpPa / PA_PER_KPA).toBeCloseTo(9.7709, 4);
    expect(ss40s.pipeHeadM).toBeCloseTo(0.99645, 4);

    expect(cs40.pipeDim.wtIn).toBe(0.406);
    expect(cs40.pipeDim.idIn).toBeCloseTo(11.938, 4);
    expect(cs40.pipeDim.idMm).toBeCloseTo(303.2252, 4);
    expect(cs40.velocityMs).toBeCloseTo(2.077164, 5);
    expect(cs40.reynolds).toBeCloseTo(441304.39, 1);
    expect(cs40.darcyF).toBeCloseTo(0.0151609, 7);
    expect(cs40.frictionRatePaPerM).toBeCloseTo(107.8519, 3);
    expect(cs40.pipeDpPa / PA_PER_KPA).toBeCloseTo(10.78519, 4);
    expect(cs40.pipeHeadM).toBeCloseTo(1.09989, 4);

    const pctHigher = ((cs40.pipeDpPa - ss40s.pipeDpPa) / ss40s.pipeDpPa) * 100;
    expect(pctHigher).toBeCloseTo(10.38, 2);
  });
});

describe('V2 Auto-Naming, Parent-Child Linking, Divider Subtotals & Hookup Kits', () => {
  it('auto-names items (1P/2P, 1F/2F, 1X/2X) while honoring manual refName overrides', () => {
    const items: WorkspaceItem[] = [
      { kind: 'DIVIDER', id: 'd1', title: 'Ground Floor', color: 'sky' },
      {
        kind: 'PIPE',
        id: 'p1',
        refName: '',
        name: 'Header',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        flowM3s: 0.01,
        lengthM: 20,
      },
      {
        kind: 'PIPE',
        id: 'p2',
        refName: 'GF -> 1st',
        name: 'Riser 1',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        flowM3s: 0.01,
        lengthM: 4,
      },
      {
        kind: 'PIPE',
        id: 'p3',
        refName: '   ',
        name: 'Branch',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '2"',
        flowM3s: 0.002,
        lengthM: 10,
      },
      {
        kind: 'FITTING',
        id: 'f1',
        refName: '',
        name: 'Elbow',
        quantity: 2,
        parentId: 'p1',
        flowM3s: 0.01,
        nps: '4"',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        type: 'ELBOW_90_LR',
        connectionMode: 'AUTO',
        geometry: {},
      },
      {
        kind: 'FITTING',
        id: 'f2',
        refName: '1st',
        name: '1st (T-Line)',
        quantity: 1,
        parentId: 'p2',
        flowM3s: 0.01,
        nps: '4"',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        type: 'TEE_LINE',
        connectionMode: 'AUTO',
        geometry: {},
      },
      {
        kind: 'EQUIPMENT',
        id: 'x1',
        refName: '',
        name: 'FAHU-01',
        category: 'FAHU',
        quantity: 1,
        parentId: null,
        flowM3s: 0.002,
        nps: '2"',
        mode: 'DATASHEET_DP',
        datasheetDpPa: 30000,
      },
      {
        kind: 'EQUIPMENT',
        id: 'x2',
        refName: 'HEX-A',
        name: 'Plate HEX',
        category: 'HEX',
        quantity: 1,
        parentId: 'p1',
        flowM3s: 0.01,
        nps: '4"',
        mode: 'DATASHEET_DP',
        datasheetDpPa: 45000,
      },
    ];

    const refs = getEffectiveRefMap(items);
    expect(refs.has('d1')).toBe(false);
    expect(refs.get('p1')).toBe('1P');
    expect(refs.get('p2')).toBe('GF -> 1st');
    expect(refs.get('p3')).toBe('3P');
    expect(refs.get('f1')).toBe('1F');
    expect(refs.get('f2')).toBe('1st');
    expect(refs.get('x1')).toBe('1X');
    expect(refs.get('x2')).toBe('HEX-A');
  });

  it('inherits parent pipe flow/size/material live for linked items while keeping independent items isolated', () => {
    const base = createDefaultProject();
    const state: ProjectState = {
      ...base,
      items: [
        {
          kind: 'PIPE',
          id: 'p-main',
          refName: 'MAIN',
          name: 'Main Pipe',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '6"',
          flowM3s: 0.03,
          lengthM: 20,
        },
        {
          kind: 'FITTING',
          id: 'f-linked',
          refName: '',
          name: 'Linked Elbow',
          quantity: 2,
          parentId: 'p-main',
          // Intentionally stale own fields to prove live inheritance from parent
          flowM3s: 0.001,
          nps: '1"',
          materialId: 'SS_304_316_SCH40S',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'FITTING',
          id: 'f-indep',
          refName: '',
          name: 'Independent Elbow',
          quantity: 2,
          parentId: null,
          flowM3s: 0.005,
          nps: '3"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'FITTING',
          id: 'e-linked',
          refName: '',
          name: 'Linked Kv Valve',
          quantity: 1,
          parentId: 'p-main',
          flowM3s: 0.001, // Stale
          nps: '1"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'VALVE_BALANCING_DRV',
          connectionMode: 'AUTO',
          geometry: {},
          lossMode: 'KV',
          kvOverride: 100,
        },
      ],
    };

    const res1 = calculateWorkspace(state);
    const fLinked1 = res1.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-linked',
    )!;
    const fIndep1 = res1.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-indep',
    )!;
    const eLinked1 = res1.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'e-linked',
    )!;

    expect(fLinked1.parentId).toBe('p-main');
    expect(fLinked1.parentRef).toBe('MAIN');
    expect(fLinked1.resolvedFlowM3s).toBe(0.03);
    expect(fLinked1.resolvedNps).toBe('6"');
    expect(fLinked1.resolvedMaterialId).toBe('CS_SEAMLESS_A106_SCH40');

    expect(fIndep1.parentId).toBeNull();
    expect(fIndep1.parentRef).toBeNull();
    expect(fIndep1.resolvedFlowM3s).toBe(0.005);
    expect(fIndep1.resolvedNps).toBe('3"');

    expect(eLinked1.resolvedFlowM3s).toBe(0.03);
    expect(eLinked1.resolvedNps).toBe('6"');

    // Now double parent pipe flow -> linked items quadruple ΔP; independent item unchanged!
    const updatedState = projectReducer(state, {
      type: 'UPDATE_ITEM',
      itemId: 'p-main',
      patch: { flowM3s: 0.06 },
    });
    const res2 = calculateWorkspace(updatedState);
    const fLinked2 = res2.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-linked',
    )!;
    const fIndep2 = res2.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-indep',
    )!;
    const eLinked2 = res2.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'e-linked',
    )!;

    expect(fLinked2.totalDpPa).toBeCloseTo(fLinked1.totalDpPa * 4, 6);
    expect(eLinked2.totalDpPa).toBeCloseTo(eLinked1.totalDpPa * 4, 6);
    expect(fIndep2.totalDpPa).toBeCloseTo(fIndep1.totalDpPa, 10);

    // Deleting parent pipe unlinks children while preserving parent's latest flow/size/material
    const afterDelete = projectReducer(updatedState, {
      type: 'DELETE_ITEM',
      itemId: 'p-main',
    });
    const unlinkedFit = afterDelete.items.find((i) => i.id === 'f-linked');
    const unlinkedEq = afterDelete.items.find((i) => i.id === 'e-linked');
    expect(unlinkedFit?.kind).toBe('FITTING');
    if (unlinkedFit?.kind === 'FITTING') {
      expect(unlinkedFit.parentId).toBeNull();
      expect(unlinkedFit.flowM3s).toBe(0.06);
      expect(unlinkedFit.nps).toBe('6"');
      expect(unlinkedFit.materialId).toBe('CS_SEAMLESS_A106_SCH40');
    }
    if (unlinkedEq?.kind === 'FITTING') {
      expect(unlinkedEq.parentId).toBeNull();
      expect(unlinkedEq.flowM3s).toBe(0.06);
      expect(unlinkedEq.nps).toBe('6"');
    }
  });

  it('builds PUMP_CHW_HOOKUP with mandatory items (zero fabricated equipment ΔP) and optional reducer/enlarger', () => {
    const kitSpec = EQUIPMENT_HOOKUP_KIT_MAP.PUMP_CHW_HOOKUP;
    expect(kitSpec.targetCategory).toBe('PUMP');
    expect(kitSpec.name).toBe('Pump Hookup Kit');

    // Default enabled items (5 mandatory: iso valves, Y-strainer, flex connectors, NRV check, DRV balancing)
    const defaultItems = buildWorkspaceHookupKitItems(
      'PUMP_CHW_HOOKUP',
      'CHWP-01',
      '6"',
      0.035,
      'CS_SEAMLESS_A106_SCH40',
      'pipe-1',
    );
    expect(defaultItems).toHaveLength(5);

    const iso = defaultItems[0];
    expect(iso.kind).toBe('FITTING');
    if (iso.kind === 'FITTING') {
      expect(iso.type).toBe('VALVE_BUTTERFLY'); // DN 150 >= DN 65 -> Butterfly
      expect(iso.quantity).toBe(2);
      expect(iso.parentId).toBe('pipe-1');
    }

    const nrv = defaultItems[3];
    expect(nrv.kind).toBe('FITTING');
    if (nrv.kind === 'FITTING') {
      expect(nrv.type).toBe('VALVE_LIFT_CHECK');
      expect(nrv.geometry.liftCheckStyle).toBe('WAFER_TILTING_DISC');
    }

    // Flex connectors must be initialized to 0 Pa with needsSubmittalInput = true;
    // DRV Balancing Valve at 6" (DN 150) auto-selects editable Kv = 476 as a Fitting.
    expect(defaultItems.every((it) => it.kind === 'FITTING')).toBe(true);
    const flexConn = defaultItems[2];
    const drvValve = defaultItems[4];
    if (flexConn.kind === 'FITTING') {
      expect(flexConn.type).toBe('FLEX_CONNECTOR');
      expect(flexConn.lossMode).toBe('DATASHEET_DP');
      expect(flexConn.dpOverridePa).toBe(0);
      expect(flexConn.needsSubmittalInput).toBe(true);
    }
    if (drvValve.kind === 'FITTING') {
      expect(drvValve.type).toBe('VALVE_BALANCING_DRV');
      expect(drvValve.lossMode).toBe('KV');
      expect(drvValve.kvOverride).toBeNull();
      expect(drvValve.needsSubmittalInput).toBe(false);
    }

    // Enabling all 7 items (including optional suction reducer & discharge enlarger) yields 7 items with valid adjacent otherNps
    const allItems = buildWorkspaceHookupKitItems(
      'PUMP_CHW_HOOKUP',
      'CHWP-01',
      '6"',
      0.035,
      'CS_SEAMLESS_A106_SCH40',
      null,
      kitSpec.items.map((item) => item.id),
    );
    expect(allItems).toHaveLength(7);
    const reducer = allItems[5];
    const enlarger = allItems[6];
    expect(reducer.kind === 'FITTING' && reducer.type === 'REDUCER_GRADUAL').toBe(true);
    expect(enlarger.kind === 'FITTING' && enlarger.type === 'ENLARGER_GRADUAL').toBe(true);
    if (reducer.kind === 'FITTING' && enlarger.kind === 'FITTING') {
      expect(reducer.geometry.otherNps).toBe('5"');
      expect(enlarger.geometry.otherNps).toBe('5"');
    }

    // Verify small-pipe DN 50 auto-selects Ball Valve for isolation
    const smallItems = buildWorkspaceHookupKitItems(
      'PUMP_CHW_HOOKUP',
      'CHWP-02',
      '2"',
      0.002,
      'CS_SEAMLESS_A106_SCH40',
      null,
    );
    expect(smallItems[0].kind === 'FITTING' && smallItems[0].type === 'VALVE_BALL').toBe(true);
  });

  it('computes accurate divider subtotals and reconciles multi-division sample project', () => {
    const multiProject = SAMPLE_PROJECTS[4].project;
    const res = calculateWorkspace(multiProject);

    const dividers = res.items.filter(
      (it): it is WorkspaceDividerResult => it.kind === 'DIVIDER',
    );
    expect(dividers).toHaveLength(3);
    expect(dividers[0].title).toMatch(/Ground Floor/i);
    expect(dividers[1].title).toMatch(/Riser/i);
    expect(dividers[2].title).toMatch(/Roof Floor/i);

    expect(dividers[0].itemCount).toBe(5);
    expect(dividers[1].itemCount).toBe(4);
    expect(dividers[2].itemCount).toBe(9);

    const sumDividersPa = dividers.reduce((s, d) => s + d.subtotalDpPa, 0);
    expect(sumDividersPa).toBeCloseTo(res.netTdhPa, 8);
    expect(res.totalPipeDpPa + res.totalFittingsDpPa + res.totalEquipmentDpPa).toBeCloseTo(
      res.netTdhPa,
      10,
    );
    expect(res.designTdhPa).toBeCloseTo(res.netTdhPa * 1.1, 10);

    // Concise shortLabels present on unified 2-material PIPE_MATERIALS
    expect(PIPE_MATERIALS.map((m) => m.shortLabel)).toEqual([
      'Carbon Steel (ERW/Seamless)',
      'Stainless Steel',
    ]);
  });
});

describe('V2 Auto-Sizing & Floor-by-Floor Riser Generator', () => {
  const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

  it('autoSizePipeForFlow selects smallest DN passing ASHRAE velocity and <= 400 Pa/m friction limits', () => {
    // 2.0 L/s -> 2" (DN 50) has v = 0.924 m/s <= 1.2 m/s; 1-1/2" has v = 1.52 m/s > 1.2 m/s
    expect(autoSizePipeForFlow(0.002, 'CS_SEAMLESS_A106_SCH40', fluid, 'ANNUAL_4000H')).toBe('2"');

    // 15.0 L/s -> check selected size passes both velocity and friction <= 400 Pa/m
    const sized15 = autoSizePipeForFlow(0.015, 'CS_SEAMLESS_A106_SCH40', fluid, 'ANNUAL_4000H');
    const secCheck = calculateSection(
      {
        id: 'chk',
        name: 'chk',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: sized15,
        flowM3s: 0.015,
        lengthM: 10,
        fittings: [],
        equipment: [],
      },
      fluid,
      'ANNUAL_4000H',
    );
    expect(secCheck.velocityCheck.status).not.toBe('EXCEED');
    expect(secCheck.frictionRateCheck.status).not.toBe('EXCEED');

    // Huge flow clamps to 12" for SS 40S and 24" for CS Sch 40
    expect(autoSizePipeForFlow(5.0, 'SS_304_316_SCH40S', fluid, 'ANNUAL_4000H')).toBe('12"');
    expect(autoSizePipeForFlow(5.0, 'CS_SEAMLESS_A106_SCH40', fluid, 'ANNUAL_4000H')).toBe('24"');
  });

  it('generateFloorLabels formats basement, ground, ordinal, and level prefixes accurately', () => {
    expect(generateFloorLabels('B3', 7)).toEqual(['B3', 'B2', 'B1', 'GF', '1st', '2nd', '3rd']);
    expect(generateFloorLabels('GF', 5)).toEqual(['GF', '1st', '2nd', '3rd', '4th']);
    expect(generateFloorLabels('10th', 5)).toEqual(['10th', '11th', '12th', '13th', '14th']);
    expect(generateFloorLabels('20', 4)).toEqual(['20th', '21st', '22nd', '23rd']);
    expect(generateFloorLabels('L1', 3)).toEqual(['L1', 'L2', 'L3']);
  });

  it('generateRiserItems handles SINGLE, COMBINED_SR, SEPARATE_SR, flow reduction, and autoSizePerFloor', () => {
    const baseConfig: RiserConfig = {
      startFloor: 'GF',
      floorCount: 4,
      floorHeightM: 4.0,
      startFlowM3s: 0.02, // 20 L/s
      flowStepM3s: 0.005, // -5 L/s per floor -> 20, 15, 10, 5 L/s
      flowStepMode: 'REDUCE',
      materialId: 'CS_SEAMLESS_A106_SCH40',
      nps: '4"',
      autoSizePerFloor: true,
      directionMode: 'SINGLE',
      includeDivider: true,
      dividerTitle: 'Tower Riser',
      dividerColor: 'sky',
    };

    // 1. SINGLE mode with autoSizePerFloor: 1 divider + 4 pipes + 4 tees + reducers on size drops
    const singleItems = generateRiserItems(baseConfig, fluid, 'HEADER_RISER');
    expect(singleItems[0].kind).toBe('DIVIDER');
    expect(singleItems[1].kind).toBe('PIPE');
    expect(singleItems[2].kind).toBe('FITTING');
    if (singleItems[1].kind === 'PIPE' && singleItems[2].kind === 'FITTING') {
      expect(singleItems[1].refName).toBe('GF->1');
      expect(singleItems[1].quantity).toBe(1);
      expect(singleItems[2].refName).toBe('GF');
      expect(singleItems[2].name).toBe('GF (T-Line)');
      expect(singleItems[2].parentId).toBe(singleItems[1].id);
      expect(singleItems[2].type).toBe('TEE_LINE');
    }

    // Verify auto-sizing tapers pipe diameter as flow drops from 20 L/s to 5 L/s
    const singlePipes = singleItems.filter((it) => it.kind === 'PIPE');
    expect(singlePipes).toHaveLength(4);
    expect(singlePipes.map((p) => p.refName)).toEqual(['GF->1', '1->2', '2->3', '3->4']);
    const firstDn = getPipeDimension('CS_SEAMLESS_A106_SCH40', singlePipes[0].nps)!.dn;
    const lastDn = getPipeDimension('CS_SEAMLESS_A106_SCH40', singlePipes[3].nps)!.dn;
    expect(firstDn).toBeGreaterThan(lastDn);

    // 2. COMBINED_SR mode: qty = 2 on all pipes, tees & reducers -> exact 2x ΔP of SINGLE
    const combinedItems = generateRiserItems(
      { ...baseConfig, directionMode: 'COMBINED_SR' },
      fluid,
      'HEADER_RISER',
    );
    expect(combinedItems).toHaveLength(singleItems.length);
    const singleProject: ProjectState = { ...createDefaultProject(), items: singleItems };
    const combinedProject: ProjectState = { ...createDefaultProject(), items: combinedItems };
    const singleRes = calculateWorkspace(singleProject);
    const combinedRes = calculateWorkspace(combinedProject);
    expect(combinedRes.netTdhPa).toBeCloseTo(singleRes.netTdhPa * 2, 6);

    // 3. SEPARATE_SR mode (uniform pipe size): Supply & Return have identical subtotals
    const uniformSeparateItems = generateRiserItems(
      { ...baseConfig, autoSizePerFloor: false, directionMode: 'SEPARATE_SR' },
      fluid,
      'HEADER_RISER',
    );
    expect(uniformSeparateItems).toHaveLength(18);
    const uniformCombinedItems = generateRiserItems(
      { ...baseConfig, autoSizePerFloor: false, directionMode: 'COMBINED_SR' },
      fluid,
      'HEADER_RISER',
    );
    const uniformSepRes = calculateWorkspace({
      ...createDefaultProject(),
      items: uniformSeparateItems,
    });
    const uniformCombRes = calculateWorkspace({
      ...createDefaultProject(),
      items: uniformCombinedItems,
    });
    const sepDividers = uniformSepRes.items.filter(
      (it): it is WorkspaceDividerResult => it.kind === 'DIVIDER',
    );
    expect(sepDividers).toHaveLength(2);
    expect(sepDividers[0].title).toContain('Supply');
    expect(sepDividers[1].title).toContain('Return');
    expect(sepDividers[0].subtotalDpPa).toBeCloseTo(sepDividers[1].subtotalDpPa, 6);
    expect(uniformSepRes.netTdhPa).toBeCloseTo(uniformCombRes.netTdhPa, 6);

    // Check Return riser runs in reverse floor order (4->3 ... 1->GF) with starting-floor T-Line labels
    const firstReturnPipe = uniformSeparateItems[10];
    const firstReturnTee = uniformSeparateItems[11];
    const lastReturnPipe = uniformSeparateItems[16];
    expect(firstReturnPipe.kind === 'PIPE' && firstReturnPipe.refName).toBe('4->3');
    expect(firstReturnTee.kind === 'FITTING' && firstReturnTee.refName).toBe('4th');
    expect(firstReturnTee.kind === 'FITTING' && firstReturnTee.name).toBe('4th (T-Line)');
    expect(lastReturnPipe.kind === 'PIPE' && lastReturnPipe.refName).toBe('1->GF');
  });

  it('migrates legacy schemaVersion 1 projects seamlessly to V2 preserving exact hydraulic TDH', () => {
    const legacyV1 = {
      schemaVersion: 1,
      metadata: {
        projectName: 'Legacy V1 Project',
        projectNumber: 'L-01',
        systemTag: 'CHWP-L1',
        engineer: 'Test',
        client: 'Test',
        dateIso: '2026-01-01',
        notes: '',
      },
      unitSystem: 'SI',
      siFlowUnit: 'L/s',
      customViscosityUnit: 'cP',
      fluid: { mode: 'PURE_WATER', temperatureC: 7.0 },
      defaultMaterialId: 'CS_SEAMLESS_A106_SCH40',
      pumpSettings: {
        safetyFactorPct: 10,
        pumpEfficiencyPct: 75,
        motorEfficiencyPct: 92,
        includeMotorPower: true,
        ashraeVelocityProfile: 'ANNUAL_4000H',
        designFlowOverrideM3s: null,
      },
      sections: [
        {
          id: 'legacy-sec-1',
          name: 'Legacy Header (Qty 2)',
          quantity: 2,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '4"',
          flowM3s: 0.012,
          lengthM: 25,
          roughnessOverrideMm: null,
          fittings: [
            {
              id: 'legacy-fit-1',
              name: '90° LR Elbow',
              quantity: 3,
              type: 'ELBOW_90_LR',
              connectionMode: 'AUTO',
              geometry: {},
              kOverride: null,
            },
          ],
          equipment: [
            {
              id: 'legacy-eq-1',
              name: 'HEX-01',
              category: 'HEX',
              quantity: 1,
              mode: 'DATASHEET_DP',
              datasheetDpPa: 20000,
            },
          ],
        },
      ],
    };

    const migrated = validateAndNormalizeProject(legacyV1);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.state.schemaVersion).toBe(2);
    expect(migrated.state.theme).toBe('light');
    expect(migrated.state.items).toHaveLength(3);

    // Verify migrated flat items preserve qty * section.quantity = 6 elbows & 2*20kPa HEX
    const fitItem = migrated.state.items[1];
    const eqItem = migrated.state.items[2];
    expect(fitItem.kind === 'FITTING' && fitItem.quantity === 6 && fitItem.parentId === 'legacy-sec-1').toBe(true);
    expect(eqItem.kind === 'EQUIPMENT' && eqItem.quantity === 2 && eqItem.parentId === 'legacy-sec-1').toBe(true);

    // Verify total TDH matches V1 calculateSection(qty=2) identically
    const v1Sec = calculateSection(
      legacyV1.sections[0] as PipeSectionInput,
      resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 }),
      'ANNUAL_4000H',
    );
    const v2Summary = calculateWorkspace(migrated.state);
    expect(v2Summary.netTdhPa).toBeCloseTo(v1Sec.totalSectionDpPa, 8);
  });
});

describe('Friction Factor Solver (Darcy f, Transitional, Colebrook-White Residuals)', () => {
  it('matches bonus transitional verification point Re = 3000 in 2" Sch 40 CS', () => {
    const epsOverD = 0.04572 / 52.5018;
    const sol = solveDarcyFrictionFactor(3000, epsOverD);

    expect(sol.regime).toBe('TRANSITIONAL');
    expect(sol.darcyF).toBeCloseTo(0.03316092, 7);
    expect(sol.warning).toBeDefined();
    expect(sol.warning).toMatch(/transitional/i);
  });

  it('is C0-continuous at Re = 2300 and Re = 4000 and returns ZERO_FLOW for Re <= 0', () => {
    const epsOverD = 0.0005;
    const zero = solveDarcyFrictionFactor(0, epsOverD);
    expect(zero.regime).toBe('ZERO_FLOW');
    expect(zero.darcyF).toBe(0);

    const neg = solveDarcyFrictionFactor(-50, epsOverD);
    expect(neg.regime).toBe('ZERO_FLOW');
    expect(neg.darcyF).toBe(0);

    const at2300 = solveDarcyFrictionFactor(2300, epsOverD);
    expect(at2300.regime).toBe('TRANSITIONAL');
    expect(at2300.darcyF).toBeCloseTo(64 / 2300, 12);

    const at4000 = solveDarcyFrictionFactor(4000, epsOverD);
    expect(at4000.regime).toBe('TRANSITIONAL');
    const justAbove4000 = solveDarcyFrictionFactor(4000.0001, epsOverD);
    expect(justAbove4000.regime).toBe('TURBULENT');
    expect(Math.abs(at4000.darcyF - justAbove4000.darcyF)).toBeLessThan(1e-6);
  });

  it('converges Colebrook-White residual < 1e-12 across full Re and eps/D matrix', () => {
    const reValues = [4001, 1e4, 5e4, 2.5e5, 1e6, 1e8];
    const roughValues = [0, 1e-6, 1e-4, 1e-3, 1e-2, 0.05];

    for (const re of reValues) {
      for (const epsD of roughValues) {
        const sol = solveDarcyFrictionFactor(re, epsD);
        expect(sol.regime).toBe('TURBULENT');
        expect(sol.darcyF).toBeGreaterThan(0);
        const residual = Math.abs(colebrookWhiteResidual(sol.darcyF, re, epsD));
        expect(residual).toBeLessThan(1e-12);
      }
    }
  });
});

describe('Reducer & Enlarger Side-Invariance & Complete 19-Fitting Catalog', () => {
  const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

  it('maintains reducer & enlarger physical ΔP invariance < 1e-9 Pa from both pipe sides', () => {
    const flowM3s = 0.065;
    const smallNps: NominalPipeSize = '6"';
    const largeNps: NominalPipeSize = '8"';
    const dimSmall = getPipeDimension('CS_SEAMLESS_A106_SCH40', smallNps)!;
    const dimLarge = getPipeDimension('CS_SEAMLESS_A106_SCH40', largeNps)!;
    const vSmall = flowM3s / ((Math.PI * Math.pow(dimSmall.idMm / 1000, 2)) / 4);
    const vLarge = flowM3s / ((Math.PI * Math.pow(dimLarge.idMm / 1000, 2)) / 4);

    const cases: Array<{
      type: 'REDUCER_SUDDEN' | 'REDUCER_GRADUAL' | 'ENLARGER_SUDDEN' | 'ENLARGER_GRADUAL';
      thetaDeg?: number;
    }> = [
      { type: 'REDUCER_SUDDEN' },
      { type: 'REDUCER_GRADUAL', thetaDeg: 30 },
      { type: 'REDUCER_GRADUAL', thetaDeg: 90 },
      { type: 'ENLARGER_SUDDEN' },
      { type: 'ENLARGER_GRADUAL', thetaDeg: 20 },
      { type: 'ENLARGER_GRADUAL', thetaDeg: 60 },
    ];

    for (const tc of cases) {
      const onLarge: FittingItem = {
        id: 'fit-large',
        name: tc.type,
        quantity: 1,
        type: tc.type,
        connectionMode: 'AUTO',
        geometry: { otherNps: smallNps, thetaDeg: tc.thetaDeg },
      };
      const onSmall: FittingItem = {
        id: 'fit-small',
        name: tc.type,
        quantity: 1,
        type: tc.type,
        connectionMode: 'AUTO',
        geometry: { otherNps: largeNps, thetaDeg: tc.thetaDeg },
      };

      const resLarge = calculateFitting(onLarge, largeNps, 'CS_SEAMLESS_A106_SCH40', vLarge, fluid);
      const resSmall = calculateFitting(onSmall, smallNps, 'CS_SEAMLESS_A106_SCH40', vSmall, fluid);

      expect(resLarge.beta).toBeCloseTo(resSmall.beta!, 12);
      expect(resLarge.kRefSmall).toBeCloseTo(resSmall.kRefSmall!, 12);
      expect(resSmall.kRefSection).toBeCloseTo(resSmall.kRefSmall!, 12);
      expect(resLarge.kRefSection).toBeCloseTo(
        resLarge.kRefSmall! / Math.pow(resLarge.beta!, 4),
        12,
      );
      expect(Math.abs(resLarge.totalDpPa - resSmall.totalDpPa)).toBeLessThan(1e-9);
    }
  });

  it('calculates all 19 FittingTypes, valve sub-styles, size tiers, entrance profiles & kOverride', () => {
    expect(FITTINGS_CATALOG).toHaveLength(22);
    expect(resolveConnectionType('AUTO', '2"')).toBe('THREADED');
    expect(resolveConnectionType('AUTO', '2-1/2"')).toBe('FLANGED_WELDED');
    expect(resolveConnectionType('FLANGED_WELDED', '1"')).toBe('FLANGED_WELDED');
    expect(resolveConnectionType('THREADED', '6"')).toBe('THREADED');

    for (const entry of FITTINGS_CATALOG) {
      const item: FittingItem = {
        id: `test-${entry.type}`,
        name: entry.defaultName,
        quantity: 1,
        type: entry.type,
        connectionMode: 'AUTO',
        geometry: entry.requiresOtherNps
          ? { otherNps: '4"', thetaDeg: 30 }
          : entry.supportsEntranceProfile
            ? { entranceProfile: 'SHARP' }
            : {},
        kvOverride: entry.type === 'VALVE_CONTROL' ? 120 : null,
        ...(entry.type === 'FLEX_CONNECTOR' ? { dpOverridePa: 1500 } : {}),
      };
      const res = calculateFitting(item, '6"', 'CS_SEAMLESS_A106_SCH40', 2.0, fluid);
      expect(res.kRefSection).toBeGreaterThan(0);
      expect(res.totalDpPa).toBeGreaterThan(0);
    }

    const bfvItem: FittingItem = {
      id: 'bfv',
      name: 'BFV',
      quantity: 1,
      type: 'VALVE_BUTTERFLY',
      connectionMode: 'AUTO',
      geometry: {},
    };
    // Default Crane Fluid Systems dataset (covers 2"-12"; >=14" falls back to Crane TP-410 K)
    expect(calculateFitting(bfvItem, '6"', 'CS_SEAMLESS_A106_SCH40', 2, fluid).autoKv).toBe(1347);
    expect(calculateFitting(bfvItem, '12"', 'CS_SEAMLESS_A106_SCH40', 2, fluid).autoKv).toBe(7037);
    const bfv18Crane = calculateFitting(bfvItem, '18"', 'CS_SEAMLESS_A106_SCH40', 2, fluid);
    expect(bfv18Crane.autoKv).toBeUndefined();
    expect(bfv18Crane.resolvedLossMode).toBe('K');
    expect(bfv18Crane.leOverD).toBe(25);
    // Explicit Maplef preset preserves legacy 2"-24" Butterfly Kv tables
    const maplefCatalog = { preset: 'MAPLEF' as const, overrides: {} };
    expect(
      calculateFitting(bfvItem, '6"', 'CS_SEAMLESS_A106_SCH40', 2, fluid, undefined, maplefCatalog)
        .autoKv,
    ).toBe(1350);
    expect(
      calculateFitting(bfvItem, '12"', 'CS_SEAMLESS_A106_SCH40', 2, fluid, undefined, maplefCatalog)
        .autoKv,
    ).toBe(7051);
    expect(
      calculateFitting(bfvItem, '18"', 'CS_SEAMLESS_A106_SCH40', 2, fluid, undefined, maplefCatalog)
        .autoKv,
    ).toBe(18551);
    // Fallback to Crane 45*f_T for sizes below DN 50 (where Butterfly Kv table starts at 2")
    expect(calculateFitting(bfvItem, '1"', 'CS_SEAMLESS_A106_SCH40', 1, fluid).leOverD).toBe(45);
    expect(
      calculateFitting(bfvItem, '1"', 'CS_SEAMLESS_A106_SCH40', 1, fluid).warnings.length,
    ).toBeGreaterThan(0);

    const swingStd = calculateFitting(
      {
        id: 'sw1',
        name: 'SC',
        quantity: 1,
        type: 'VALVE_SWING_CHECK',
        connectionMode: 'AUTO',
        geometry: { swingCheckStyle: 'STANDARD' },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    const swingClr = calculateFitting(
      {
        id: 'sw2',
        name: 'SC',
        quantity: 1,
        type: 'VALVE_SWING_CHECK',
        connectionMode: 'AUTO',
        geometry: { swingCheckStyle: 'CLEARWAY' },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    expect(swingStd.kRefSection).toBe(2.0);
    expect(swingClr.leOverD).toBe(50);

    const wafer6 = calculateFitting(
      {
        id: 'wc1',
        name: 'WC',
        quantity: 1,
        type: 'VALVE_LIFT_CHECK',
        connectionMode: 'AUTO',
        geometry: { liftCheckStyle: 'WAFER_TILTING_DISC' },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    const wafer12 = calculateFitting(
      {
        id: 'wc2',
        name: 'WC',
        quantity: 1,
        type: 'VALVE_LIFT_CHECK',
        connectionMode: 'AUTO',
        geometry: { liftCheckStyle: 'WAFER_TILTING_DISC' },
      },
      '12"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    const wafer20 = calculateFitting(
      {
        id: 'wc3',
        name: 'WC',
        quantity: 1,
        type: 'VALVE_LIFT_CHECK',
        connectionMode: 'AUTO',
        geometry: { liftCheckStyle: 'WAFER_TILTING_DISC' },
      },
      '20"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    const liftGlobe = calculateFitting(
      {
        id: 'lc1',
        name: 'LC',
        quantity: 1,
        type: 'VALVE_LIFT_CHECK',
        connectionMode: 'AUTO',
        geometry: { liftCheckStyle: 'LIFT_GLOBE' },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    // Default Crane Fluid Systems wafer check (covers 2"-12"; >=14" falls back to Crane TP-410 K)
    expect(wafer6.autoKv).toBe(688);
    expect(wafer12.autoKv).toBe(3170);
    expect(wafer20.autoKv).toBeUndefined();
    expect(wafer20.resolvedLossMode).toBe('K');
    expect(wafer20.leOverD).toBe(20);
    // Explicit Maplef preset preserves legacy wafer check Kv values through 24"
    expect(
      calculateFitting(
        {
          id: 'wc3-maplef',
          name: 'WC',
          quantity: 1,
          type: 'VALVE_LIFT_CHECK',
          connectionMode: 'AUTO',
          geometry: { liftCheckStyle: 'WAFER_TILTING_DISC' },
        },
        '20"',
        'CS_SEAMLESS_A106_SCH40',
        2,
        fluid,
        undefined,
        maplefCatalog,
      ).autoKv,
    ).toBe(11415);
    expect(liftGlobe.leOverD).toBe(600);

    const entProj = calculateFitting(
      {
        id: 'e1',
        name: 'E',
        quantity: 1,
        type: 'ENTRANCE',
        connectionMode: 'AUTO',
        geometry: { entranceProfile: 'PROJECTING' },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    const entMid = calculateFitting(
      {
        id: 'e2',
        name: 'E',
        quantity: 1,
        type: 'ENTRANCE',
        connectionMode: 'AUTO',
        geometry: { entranceProfile: 'ROUNDED', entranceROverD: 0.08 },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    const entClamped = calculateFitting(
      {
        id: 'e3',
        name: 'E',
        quantity: 1,
        type: 'ENTRANCE',
        connectionMode: 'AUTO',
        geometry: { entranceProfile: 'ROUNDED', entranceROverD: 0.25 },
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    expect(entProj.kRefSection).toBe(1.0);
    expect(entMid.kRefSection).toBeCloseTo(0.12, 6);
    expect(entClamped.kRefSection).toBe(0.05);

    const manual = calculateFitting(
      {
        id: 'm1',
        name: 'Override',
        quantity: 3,
        type: 'ELBOW_90_STD',
        connectionMode: 'AUTO',
        geometry: {},
        kOverride: 1.25,
      },
      '6"',
      'CS_SEAMLESS_A106_SCH40',
      2,
      fluid,
    );
    expect(manual.kRefSection).toBe(1.25);
    expect(manual.totalK).toBe(3.75);
    expect(getCraneFT('6"')).toBe(0.015);
  });
});

describe('Fluid Interpolation, Equipment Warnings & ASHRAE Limits', () => {
  it('interpolates pure water linearly for density and Arrhenius log-linearly for viscosity, and validates custom fluid > 0', () => {
    const cold = resolveFluid({ mode: 'PURE_WATER', temperatureC: -5 });
    expect(cold.temperatureC).toBe(4);
    expect(cold.densityKgM3).toBe(999.97);

    const hot = resolveFluid({ mode: 'PURE_WATER', temperatureC: 150 });
    expect(hot.temperatureC).toBe(100);
    expect(hot.densityKgM3).toBe(958.35);

    const mid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 8.5 });
    expect(mid.densityKgM3).toBeCloseTo((999.9 + 999.7) / 2, 8);
    expect(mid.dynamicViscosityPaS).toBeCloseTo(
      Math.exp((Math.log(0.0014271) + Math.log(0.0013059)) / 2),
      10,
    );

    expect(() =>
      resolveFluid({ mode: 'CUSTOM', name: 'Bad', densityKgM3: 0, dynamicViscosityPaS: 0.001 }),
    ).toThrow(RangeError);
    expect(() =>
      resolveFluid({ mode: 'CUSTOM', name: 'Bad', densityKgM3: 1000, dynamicViscosityPaS: -0.01 }),
    ).toThrow(RangeError);
  });

  it('reconciles Cv <-> Kv conversion and warns on missing submittal input', () => {
    const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });
    const flowM3s = 0.01;
    const kv = 25;
    const cv = kv * CV_PER_KV;

    const eqKv = calculateEquipment(
      { id: 'v1', name: 'KV', category: 'HEX', quantity: 2, mode: 'KV', kv },
      flowM3s,
      fluid,
    );
    const eqCv = calculateEquipment(
      { id: 'v2', name: 'CV', category: 'AHU', quantity: 2, mode: 'CV', cv },
      flowM3s,
      fluid,
    );

    expect(Math.abs(eqKv.totalDpPa - eqCv.totalDpPa)).toBeLessThan(1e-2);
    expect(eqKv.equivalentCv).toBeCloseTo(cv, 6);
    expect(eqCv.equivalentKv).toBeCloseTo(cv * KV_PER_CV, 6);

    const needsSubmittal = calculateEquipment(
      {
        id: 'hex-pending',
        name: 'HEX Pending',
        category: 'HEX',
        quantity: 1,
        mode: 'DATASHEET_DP',
        datasheetDpPa: 0,
        needsSubmittalInput: true,
      },
      flowM3s,
      fluid,
    );
    expect(needsSubmittal.warnings.length).toBeGreaterThan(0);
    expect(needsSubmittal.warnings[0]).toMatch(/submittal/i);
  });

  it('enforces ASHRAE Ch. 22 velocity cap for <= 2", low-velocity CAUTION, and > 400 Pa/m EXCEED for > 2"', () => {
    const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

    const fastSmall = calculateSection(
      {
        id: 's1',
        name: 'Small Fast',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '2"',
        flowM3s: 0.003,
        lengthM: 10,
        fittings: [],
        equipment: [],
      },
      fluid,
      'ANNUAL_2000H',
    );
    expect(fastSmall.velocityCheck.limit).toBe(1.2);
    expect(fastSmall.velocityCheck.status).toBe('EXCEED');

    const slowPipe = calculateSection(
      {
        id: 's2',
        name: 'Slow',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '6"',
        flowM3s: 0.005,
        lengthM: 10,
        fittings: [],
        equipment: [],
      },
      fluid,
      'GENERAL_SERVICE',
    );
    expect(slowPipe.velocityCheck.status).toBe('CAUTION');

    const highFrictionLarge = calculateSection(
      {
        id: 's3',
        name: 'High Friction 4"',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        flowM3s: 0.025,
        lengthM: 20,
        fittings: [],
        equipment: [],
      },
      fluid,
      'ANNUAL_4000H',
    );
    expect(highFrictionLarge.frictionRateCheck.status).toBe('EXCEED');
    expect(ASHRAE_VELOCITY_PROFILES).toHaveLength(7);
  });
});

describe('SI <-> US Unit Conversion Round-Trip Invariance', () => {
  it('round-trips every physical quantity with < 1e-12 relative error', () => {
    const q = 0.065;
    expect(flowFromDisplay(flowToDisplay(q, 'SI', 'L/s'), 'SI', 'L/s')).toBeCloseTo(q, 14);
    expect(flowFromDisplay(flowToDisplay(q, 'SI', 'm3/h'), 'SI', 'm3/h')).toBeCloseTo(q, 14);
    expect(flowFromDisplay(flowToDisplay(q, 'US', 'L/s'), 'US', 'L/s')).toBeCloseTo(q, 14);
    expect(flowToDisplay(M3S_PER_GPM, 'US', 'L/s')).toBeCloseTo(1.0, 14);

    const len = 123.456;
    expect(lengthFromDisplay(lengthToDisplay(len, 'US'), 'US')).toBeCloseTo(len, 12);
    expect(lengthFromDisplay(lengthToDisplay(len, 'SI'), 'SI')).toBe(len);

    const pa = 131335.07;
    expect(pressureFromDisplay(pressureToDisplay(pa, 'US'), 'US')).toBeCloseTo(pa, 9);
    expect(pressureFromDisplay(pressureToDisplay(pa, 'SI'), 'SI')).toBeCloseTo(pa, 9);

    const rho = 999.9;
    expect(headMToPa(paToHeadM(pa, rho), rho)).toBeCloseTo(pa, 9);
    expect(densityFromDisplay(densityToDisplay(rho, 'US'), 'US')).toBeCloseTo(rho, 10);

    const tempC = 7.0;
    expect(tempToDisplay(tempC, 'US')).toBeCloseTo(44.6, 10);
    expect(tempFromDisplay(tempToDisplay(tempC, 'US'), 'US')).toBeCloseTo(tempC, 12);

    const mu = 0.0014271;
    expect(viscosityToDisplay(mu, 'cP')).toBeCloseTo(1.4271, 10);
    expect(viscosityFromDisplay(viscosityToDisplay(mu, 'cP'), 'cP')).toBeCloseTo(mu, 14);
    expect(viscosityFromDisplay(viscosityToDisplay(mu, 'Pa·s'), 'Pa·s')).toBe(mu);

    const epsMm = 0.04572;
    expect(roughnessToDisplay(epsMm, 'US')).toBeCloseTo(0.00015, 12);
    expect(roughnessFromDisplay(roughnessToDisplay(epsMm, 'US'), 'US')).toBeCloseTo(epsMm, 12);

    expect(diameterToDisplay(25.4, 'US')).toBeCloseTo(1.0, 12);
    expect(powerToDisplay(W_PER_HP, 'US')).toBeCloseTo(1.0, 12);
    expect(powerToDisplay(1000, 'SI')).toBe(1.0);

    expect(flowUnitLabel('SI', 'L/s')).toBe('L/s');
    expect(flowUnitLabel('SI', 'm3/h')).toBe('m³/h');
    expect(flowUnitLabel('US', 'L/s')).toBe('GPM');
    expect(lengthUnitLabel('SI')).toBe('m');
    expect(lengthUnitLabel('US')).toBe('ft');
    expect(diameterUnitLabel('SI')).toBe('mm');
    expect(diameterUnitLabel('US')).toBe('in');
    expect(velocityUnitLabel('SI')).toBe('m/s');
    expect(velocityUnitLabel('US')).toBe('ft/s');
    expect(pressureUnitLabel('SI')).toBe('kPa');
    expect(pressureUnitLabel('US')).toBe('psi');
    expect(headUnitLabel('SI')).toBe('m');
    expect(headUnitLabel('US')).toBe('ft');
    expect(frictionRateUnitLabel('SI')).toBe('Pa/m');
    expect(frictionRateUnitLabel('US')).toBe('ft/100 ft');
    expect(powerUnitLabel('SI', 'HYDRAULIC')).toBe('kW');
    expect(powerUnitLabel('US', 'HYDRAULIC')).toBe('WHP');
    expect(powerUnitLabel('US', 'SHAFT')).toBe('BHP');
    expect(powerUnitLabel('US', 'MOTOR')).toBe('HP');
  });
});

describe('V3 Parent/Child Quantity Linking, Item Freezing, Riser Linking & Bulk Reducer Actions', () => {
  const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

  it('scales linked fitting & equipment quantities by parent pipe quantity only when linkParentChildQuantity is true', () => {
    const base = createDefaultProject();
    expect(base.linkParentChildQuantity).toBe(false);

    const unlinkedState: ProjectState = {
      ...base,
      linkParentChildQuantity: false,
      items: [
        {
          kind: 'PIPE',
          id: 'p1',
          refName: 'MAIN',
          name: 'Main Header S&R',
          quantity: 2,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '4"',
          flowM3s: 0.012,
          lengthM: 25,
        },
        {
          kind: 'FITTING',
          id: 'f-linked',
          refName: '',
          name: 'Linked 90 LR Elbow',
          quantity: 2,
          parentId: 'p1',
          flowM3s: 0.012,
          nps: '4"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'FITTING',
          id: 'f-indep',
          refName: '',
          name: 'Independent 90 LR Elbow',
          quantity: 2,
          parentId: null,
          flowM3s: 0.012,
          nps: '4"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'FITTING',
          id: 'e-linked',
          refName: '',
          name: 'Linked Flex Connector',
          quantity: 2,
          parentId: 'p1',
          flowM3s: 0.012,
          nps: '4"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'FLEX_CONNECTOR',
          connectionMode: 'AUTO',
          geometry: {},
          lossMode: 'DATASHEET_DP',
          dpOverridePa: 2500,
        },
        {
          kind: 'EQUIPMENT',
          id: 'e-indep',
          refName: '',
          name: 'Independent HEX',
          category: 'HEX',
          quantity: 2,
          parentId: null,
          flowM3s: 0.012,
          nps: '4"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 10000,
        },
      ],
    };

    const resOff = calculateWorkspace(unlinkedState);
    const fLinkedOff = resOff.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-linked',
    )!;
    const fIndepOff = resOff.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-indep',
    )!;
    const eLinkedOff = resOff.items.find(
      (i): i is WorkspaceEquipmentResult => i.itemId === 'e-linked',
    )!;
    const eIndepOff = resOff.items.find(
      (i): i is WorkspaceEquipmentResult => i.itemId === 'e-indep',
    )!;

    expect(fLinkedOff.quantity).toBe(2);
    expect(fLinkedOff.parentQuantityMultiplier).toBe(1);
    expect(fLinkedOff.effectiveQuantity).toBe(2);
    expect(fLinkedOff.totalK).toBeCloseTo(2 * fLinkedOff.kRefSection, 10);
    expect(fLinkedOff.totalDpPa).toBeCloseTo(2 * fLinkedOff.unitDpPa, 10);

    expect(eLinkedOff.quantity).toBe(2);
    expect(eLinkedOff.parentQuantityMultiplier).toBe(1);
    expect(eLinkedOff.effectiveQuantity).toBe(2);
    expect(eLinkedOff.totalDpPa).toBe(5000);

    // Enable linkParentChildQuantity via reducer
    const linkedState = projectReducer(unlinkedState, {
      type: 'SET_LINK_PARENT_CHILD_QUANTITY',
      enabled: true,
    });
    expect(linkedState.linkParentChildQuantity).toBe(true);

    const resOn = calculateWorkspace(linkedState);
    const fLinkedOn = resOn.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-linked',
    )!;
    const fIndepOn = resOn.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-indep',
    )!;
    const eLinkedOn = resOn.items.find(
      (i): i is WorkspaceEquipmentResult => i.itemId === 'e-linked',
    )!;
    const eIndepOn = resOn.items.find(
      (i): i is WorkspaceEquipmentResult => i.itemId === 'e-indep',
    )!;

    // Pipe x2 + linked Fitting x2 -> effective 4 fittings!
    expect(fLinkedOn.quantity).toBe(2);
    expect(fLinkedOn.parentQuantityMultiplier).toBe(2);
    expect(fLinkedOn.effectiveQuantity).toBe(4);
    expect(fLinkedOn.totalK).toBeCloseTo(4 * fLinkedOn.kRefSection, 10);
    expect(fLinkedOn.totalDpPa).toBeCloseTo(4 * fLinkedOn.unitDpPa, 10);
    expect(fLinkedOn.totalDpPa).toBeCloseTo(fLinkedOff.totalDpPa * 2, 10);

    // Pipe x2 + linked Equipment x2 -> effective 4 equipment!
    expect(eLinkedOn.quantity).toBe(2);
    expect(eLinkedOn.parentQuantityMultiplier).toBe(2);
    expect(eLinkedOn.effectiveQuantity).toBe(4);
    expect(eLinkedOn.totalDpPa).toBe(10000);

    // Independent items remain unaffected!
    expect(fIndepOn.parentQuantityMultiplier).toBe(1);
    expect(fIndepOn.effectiveQuantity).toBe(2);
    expect(fIndepOn.totalDpPa).toBeCloseTo(fIndepOff.totalDpPa, 10);
    expect(eIndepOn.parentQuantityMultiplier).toBe(1);
    expect(eIndepOn.effectiveQuantity).toBe(2);
    expect(eIndepOn.totalDpPa).toBe(eIndepOff.totalDpPa);

    // Normalization defaults missing linkParentChildQuantity to false and preserves true
    const rawMissing = { ...unlinkedState } as Record<string, unknown>;
    delete rawMissing.linkParentChildQuantity;
    const normDefault = validateAndNormalizeProject(rawMissing);
    expect(normDefault.ok && normDefault.state.linkParentChildQuantity).toBe(false);

    const normTrue = validateAndNormalizeProject(linkedState);
    expect(normTrue.ok && normTrue.state.linkParentChildQuantity).toBe(true);
  });

  it('freezes Pipe, linked Fitting, and Equipment independently while preserving preview values and excluding from TDH, subtotals, and peak checks', () => {
    const base = createDefaultProject();
    const state: ProjectState = {
      ...base,
      items: [
        { kind: 'DIVIDER', id: 'd1', title: 'Zone A', color: 'sky' },
        {
          kind: 'PIPE',
          id: 'p-fast',
          refName: 'FAST',
          name: 'High Velocity Pipe',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '2"',
          flowM3s: 0.005, // ~2.31 m/s -> EXCEEDS 1.2 m/s small-pipe cap
          lengthM: 20,
        },
        {
          kind: 'FITTING',
          id: 'f-child',
          refName: '',
          name: 'Linked Elbow',
          quantity: 2,
          parentId: 'p-fast',
          flowM3s: 0.005,
          nps: '2"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'ELBOW_90_STD',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'PIPE',
          id: 'p-ok',
          refName: 'OK',
          name: 'Normal Pipe',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '4"',
          flowM3s: 0.01,
          lengthM: 20,
        },
        {
          kind: 'EQUIPMENT',
          id: 'e-coil',
          refName: '',
          name: 'AHU Coil',
          category: 'AHU',
          quantity: 1,
          parentId: 'p-ok',
          flowM3s: 0.01,
          nps: '4"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 30000,
        },
      ],
    };

    const baseline = calculateWorkspace(state);
    expect(baseline.overallLimitStatus).toBe('EXCEED');
    const baseDiv = baseline.items[0] as WorkspaceDividerResult;
    expect(baseDiv.itemCount).toBe(4);
    expect(baseDiv.subtotalDpPa).toBeCloseTo(baseline.netTdhPa, 8);

    // 1. Freeze parent pipe p-fast ONLY -> p-fast contributes 0, overallLimitStatus becomes PASS,
    //    but linked child f-child remains UNFROZEN and still inherits p-fast flow/size!
    const freezePipeState = projectReducer(state, {
      type: 'TOGGLE_FREEZE_ITEM',
      itemId: 'p-fast',
    });
    const resFrozenPipe = calculateWorkspace(freezePipeState);
    const pipeFastRes = resFrozenPipe.items.find(
      (i): i is WorkspacePipeResult => i.itemId === 'p-fast',
    )!;
    const pipeOkRes = resFrozenPipe.items.find(
      (i): i is WorkspacePipeResult => i.itemId === 'p-ok',
    )!;
    const fitChildRes = resFrozenPipe.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-child',
    )!;
    const divAfterPipeFreeze = resFrozenPipe.items[0] as WorkspaceDividerResult;

    expect(pipeFastRes.isFrozen).toBe(true);
    expect(pipeFastRes.unitDpPa).toBeGreaterThan(0); // preview preserved
    expect(pipeFastRes.velocityMs).toBeGreaterThan(2.0); // preview preserved
    expect(pipeFastRes.totalDpPa).toBe(0);
    expect(pipeFastRes.totalHeadM).toBe(0);

    // Linked child is NOT frozen and still inherits p-fast hydraulics
    expect(fitChildRes.isFrozen).toBe(false);
    expect(fitChildRes.resolvedFlowM3s).toBe(0.005);
    expect(fitChildRes.resolvedNps).toBe('2"');
    expect(fitChildRes.totalDpPa).toBeGreaterThan(0);

    // Peak velocity & friction rate now reflect only unfrozen p-ok!
    expect(resFrozenPipe.maxVelocityMs).toBeCloseTo(pipeOkRes.velocityMs, 10);
    expect(resFrozenPipe.maxFrictionRatePaPerM).toBeCloseTo(pipeOkRes.frictionRatePaPerM, 10);
    expect(resFrozenPipe.overallLimitStatus).toBe('PASS');
    expect(resFrozenPipe.totalPipeDpPa).toBeCloseTo(pipeOkRes.totalDpPa, 10);
    expect(divAfterPipeFreeze.itemCount).toBe(3);
    expect(divAfterPipeFreeze.subtotalDpPa).toBeCloseTo(resFrozenPipe.netTdhPa, 8);

    // 2. Freeze linked fitting f-child and equipment e-coil via SET_FROZEN_ITEMS
    const freezeMoreState = projectReducer(freezePipeState, {
      type: 'SET_FROZEN_ITEMS',
      itemIds: ['f-child', 'e-coil', 'd1'], // divider should be ignored safely
      frozen: true,
    });
    const resFrozenMore = calculateWorkspace(freezeMoreState);
    const fitFrozen = resFrozenMore.items.find(
      (i): i is WorkspaceFittingResult => i.itemId === 'f-child',
    )!;
    const eqFrozen = resFrozenMore.items.find(
      (i): i is WorkspaceEquipmentResult => i.itemId === 'e-coil',
    )!;
    const divFrozenMore = resFrozenMore.items[0] as WorkspaceDividerResult;

    expect(fitFrozen.isFrozen).toBe(true);
    expect(fitFrozen.unitDpPa).toBeGreaterThan(0);
    expect(fitFrozen.totalDpPa).toBe(0);
    expect(fitFrozen.totalHeadM).toBe(0);

    expect(eqFrozen.isFrozen).toBe(true);
    expect(eqFrozen.unitDpPa).toBe(30000);
    expect(eqFrozen.totalDpPa).toBe(0);
    expect(eqFrozen.totalHeadM).toBe(0);

    expect(resFrozenMore.totalFittingsDpPa).toBe(0);
    expect(resFrozenMore.totalEquipmentDpPa).toBe(0);
    expect(resFrozenMore.netTdhPa).toBeCloseTo(pipeOkRes.totalDpPa, 10);
    expect(divFrozenMore.itemCount).toBe(1);
    expect(divFrozenMore.subtotalDpPa).toBeCloseTo(pipeOkRes.totalDpPa, 10);

    // Storage normalization preserves frozen flags on PIPE, FITTING, and EQUIPMENT
    const normalized = validateAndNormalizeProject(freezeMoreState);
    expect(normalized.ok).toBe(true);
    if (normalized.ok) {
      const pNorm = normalized.state.items.find((i) => i.id === 'p-fast');
      const fNorm = normalized.state.items.find((i) => i.id === 'f-child');
      const eNorm = normalized.state.items.find((i) => i.id === 'e-coil');
      expect(pNorm?.kind === 'PIPE' && pNorm.frozen).toBe(true);
      expect(fNorm?.kind === 'FITTING' && fNorm.frozen).toBe(true);
      expect(eNorm?.kind === 'EQUIPMENT' && eNorm.frozen).toBe(true);
    }

    // Unfreezing via TOGGLE_FREEZE_ITEM restores original contribution
    const unfrozenPipeState = projectReducer(freezePipeState, {
      type: 'TOGGLE_FREEZE_ITEM',
      itemId: 'p-fast',
    });
    const resRestored = calculateWorkspace(unfrozenPipeState);
    expect(resRestored.netTdhPa).toBeCloseTo(baseline.netTdhPa, 8);
    expect(resRestored.overallLimitStatus).toBe('EXCEED');
  });

  it('generateRiserItems COMBINED_SR yields effective tee qty 2 whether linkParentChildQuantity is true or false', () => {
    const config: RiserConfig = {
      startFloor: 'GF',
      floorCount: 3,
      floorHeightM: 4.0,
      startFlowM3s: 0.015,
      flowStepM3s: 0.003,
      flowStepMode: 'REDUCE',
      materialId: 'CS_SEAMLESS_A106_SCH40',
      nps: '4"',
      autoSizePerFloor: true,
      directionMode: 'COMBINED_SR',
      includeDivider: true,
      dividerTitle: 'Core Riser',
      dividerColor: 'sky',
    };

    const itemsOff = generateRiserItems(config, fluid, 'HEADER_RISER', undefined, false);
    const itemsOn = generateRiserItems(config, fluid, 'HEADER_RISER', undefined, true);

    const teesOff = itemsOff.filter((i) => i.kind === 'FITTING');
    const teesOn = itemsOn.filter((i) => i.kind === 'FITTING');
    expect(teesOff.every((t) => t.quantity === 2)).toBe(true);
    expect(teesOn.every((t) => t.quantity === 1)).toBe(true);

    const summaryOff = calculateWorkspace({
      ...createDefaultProject(),
      linkParentChildQuantity: false,
      items: itemsOff,
    });
    const summaryOn = calculateWorkspace({
      ...createDefaultProject(),
      linkParentChildQuantity: true,
      items: itemsOn,
    });

    const teeResultsOff = summaryOff.items.filter(
      (i): i is WorkspaceFittingResult => i.kind === 'FITTING',
    );
    const teeResultsOn = summaryOn.items.filter(
      (i): i is WorkspaceFittingResult => i.kind === 'FITTING',
    );
    expect(teeResultsOff.every((t) => t.effectiveQuantity === 2)).toBe(true);
    expect(teeResultsOn.every((t) => t.effectiveQuantity === 2 && t.parentQuantityMultiplier === 2)).toBe(true);
    expect(summaryOn.netTdhPa).toBeCloseTo(summaryOff.netTdhPa, 8);
  });

  it('handles bulk reducer actions: DELETE_ITEMS, DUPLICATE_ITEMS, PASTE_ITEMS, MOVE_ITEMS, REORDER_ITEMS, and ADD_ITEM bottom append', () => {
    const base = createDefaultProject();
    const state: ProjectState = {
      ...base,
      items: [
        { kind: 'DIVIDER', id: 'd1', title: 'Plant', color: 'sky' },
        {
          kind: 'PIPE',
          id: 'p1',
          refName: 'P1',
          name: 'Pipe 1',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '6"',
          flowM3s: 0.03,
          lengthM: 20,
        },
        {
          kind: 'FITTING',
          id: 'f1',
          refName: '',
          name: 'Elbow 1',
          quantity: 2,
          parentId: 'p1',
          flowM3s: 0.001, // Stale to verify snapshot on delete
          nps: '1"',
          materialId: 'SS_304_316_SCH40S',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'EQUIPMENT',
          id: 'e1',
          refName: '',
          name: 'HEX 1',
          category: 'HEX',
          quantity: 1,
          parentId: 'p1',
          flowM3s: 0.001,
          nps: '1"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 40000,
        },
        {
          kind: 'PIPE',
          id: 'p2',
          refName: 'P2',
          name: 'Pipe 2',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '4"',
          flowM3s: 0.015,
          lengthM: 15,
        },
      ],
    };

    // 1. ADD_ITEM without afterId appends at the bottom
    const appended = projectReducer(state, {
      type: 'ADD_ITEM',
      item: {
        kind: 'PIPE',
        id: 'p3',
        refName: '',
        name: 'Pipe 3',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '3"',
        flowM3s: 0.008,
        lengthM: 10,
      },
    });
    expect(appended.items[appended.items.length - 1].id).toBe('p3');

    // 2. DUPLICATE_ITEMS clones in workspace order, remaps internal parentId, inserts after last selected
    const duplicated = projectReducer(state, {
      type: 'DUPLICATE_ITEMS',
      itemIds: ['e1', 'p1', 'f1'], // intentionally out of order
      newIds: ['p1-copy', 'f1-copy', 'e1-copy'],
    });
    expect(duplicated.items.map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'f1',
      'e1',
      'p1-copy',
      'f1-copy',
      'e1-copy',
      'p2',
    ]);
    const dupFit = duplicated.items.find((i) => i.id === 'f1-copy');
    const dupEq = duplicated.items.find((i) => i.id === 'e1-copy');
    expect(dupFit?.kind === 'FITTING' && dupFit.parentId).toBe('p1-copy');
    expect(dupEq?.kind === 'EQUIPMENT' && dupEq.parentId).toBe('p1-copy');

    // Duplicating only a child keeps its link to the original external parent pipe
    const dupChildOnly = projectReducer(state, {
      type: 'DUPLICATE_ITEMS',
      itemIds: ['f1'],
      newIds: ['f1-only-copy'],
    });
    const dupOnlyFit = dupChildOnly.items.find((i) => i.id === 'f1-only-copy');
    expect(dupOnlyFit?.kind === 'FITTING' && dupOnlyFit.parentId).toBe('p1');

    // 3. PASTE_ITEMS creates fresh unique IDs, remaps internal parentId, clears stale external parentId, appends at bottom
    const clipboard: WorkspaceItem[] = [
      state.items[1], // p1
      state.items[2], // f1 (parentId: 'p1' -> should remap to pasted p1)
      {
        kind: 'FITTING',
        id: 'stale-fit',
        refName: '',
        name: 'Stale Parent Fitting',
        quantity: 1,
        parentId: 'non-existent-pipe',
        flowM3s: 0.01,
        nps: '4"',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        type: 'ELBOW_45',
        connectionMode: 'AUTO',
        geometry: {},
      },
    ];
    const pasted = projectReducer(state, {
      type: 'PASTE_ITEMS',
      items: clipboard,
    });
    expect(pasted.items).toHaveLength(state.items.length + 3);
    const pastedPipe = pasted.items[5];
    const pastedChild = pasted.items[6];
    const pastedStale = pasted.items[7];
    expect(pastedPipe.id).not.toBe('p1');
    expect(pastedChild.id).not.toBe('f1');
    expect(pastedChild.kind === 'FITTING' && pastedChild.parentId).toBe(pastedPipe.id);
    expect(pastedStale.kind === 'FITTING' && pastedStale.parentId).toBeNull();

    // 4. DELETE_ITEMS deletes all listed IDs and snapshots deleted pipe values onto surviving children
    const deleted = projectReducer(state, {
      type: 'DELETE_ITEMS',
      itemIds: ['p1', 'e1'],
    });
    expect(deleted.items.map((i) => i.id)).toEqual(['d1', 'f1', 'p2']);
    const survivingFit = deleted.items[1];
    expect(survivingFit.kind).toBe('FITTING');
    if (survivingFit.kind === 'FITTING') {
      expect(survivingFit.parentId).toBeNull();
      expect(survivingFit.flowM3s).toBe(0.03);
      expect(survivingFit.nps).toBe('6"');
      expect(survivingFit.materialId).toBe('CS_SEAMLESS_A106_SCH40');
    }

    // 5. MOVE_ITEMS respects locked parent-child grouping & no-ops at boundaries
    // Moving all children of p1 UP cannot cross above parent p1 -> no-op
    const childrenBlockedUp = projectReducer(state, {
      type: 'MOVE_ITEMS',
      itemIds: ['f1', 'e1'],
      direction: 'UP',
    });
    expect(childrenBlockedUp).toBe(state);

    // Moving a single child e1 UP swaps within p1's sibling block
    const childMovedWithinParent = projectReducer(state, {
      type: 'MOVE_ITEMS',
      itemIds: ['e1'],
      direction: 'UP',
    });
    expect(childMovedWithinParent.items.map((i) => i.id)).toEqual(['d1', 'p1', 'e1', 'f1', 'p2']);

    // Moving parent p1 (with or without partial children) moves its ENTIRE subtree atomically past p2
    const movedDown = projectReducer(state, {
      type: 'MOVE_ITEMS',
      itemIds: ['p1', 'f1'],
      direction: 'DOWN',
    });
    expect(movedDown.items.map((i) => i.id)).toEqual(['d1', 'p2', 'p1', 'f1', 'e1']);

    // Boundary & mixed-scope no-ops
    const atTopNoOp = projectReducer(state, {
      type: 'MOVE_ITEMS',
      itemIds: ['d1', 'f1'],
      direction: 'UP',
    });
    expect(atTopNoOp).toBe(state);
    const atBottomNoOp = projectReducer(state, {
      type: 'MOVE_ITEMS',
      itemIds: ['p2'],
      direction: 'DOWN',
    });
    expect(atBottomNoOp).toBe(state);

    // 6. REORDER_ITEMS moves parent subtrees atomically & locks children inside parent block
    const singleParentReorderedAfterP2 = projectReducer(state, {
      type: 'REORDER_ITEMS',
      itemIds: ['p1'],
      targetIndex: 4, // after p2 in rawRemaining [d1, f1, e1, p2]
    });
    expect(singleParentReorderedAfterP2.items.map((i) => i.id)).toEqual([
      'd1',
      'p2',
      'p1',
      'f1',
      'e1',
    ]);

    const multiReorderedDown = projectReducer(state, {
      type: 'REORDER_ITEMS',
      itemIds: ['p1', 'f1'],
      targetIndex: 3, // after p2 in rawRemaining [d1, e1, p2]
    });
    expect(multiReorderedDown.items.map((i) => i.id)).toEqual(['d1', 'p2', 'p1', 'f1', 'e1']);

    // Mixed scope (linked child e1 + unrelated top-level p2) refused without splitting child from parent
    const mixedScopeBlocked = projectReducer(state, {
      type: 'REORDER_ITEMS',
      itemIds: ['e1', 'p2'],
      targetIndex: 1,
    });
    expect(mixedScopeBlocked).toBe(state);

    // Reordering independent top-level p2 above p1's group works cleanly
    const topLevelReorderedUp = projectReducer(state, {
      type: 'REORDER_ITEMS',
      itemIds: ['p2'],
      targetIndex: 1,
    });
    expect(topLevelReorderedUp.items.map((i) => i.id)).toEqual(['d1', 'p2', 'p1', 'f1', 'e1']);
  });
});

describe('V4 Features: SI bar Pressure, Unified Carbon Steel, 10-Color Palette, Selectable Kits, Riser Reducers/Enlargers, Equipment Parents, Locked Grouping & Undo/Redo', () => {
  const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

  it('1. supports SI pressure unit kPa | bar with exact round-trip conversion, decimals & normalization', () => {
    const pa = 123456.789;
    expect(pressureToDisplay(pa, 'SI')).toBeCloseTo(123.456789, 9);
    expect(pressureToDisplay(pa, 'SI', 'kPa')).toBeCloseTo(123.456789, 9);
    expect(pressureToDisplay(pa, 'SI', 'bar')).toBeCloseTo(1.23456789, 9);
    expect(pressureToDisplay(pa, 'US', 'bar')).toBeCloseTo(pa / PA_PER_PSI, 9);

    expect(pressureFromDisplay(pressureToDisplay(pa, 'SI', 'bar'), 'SI', 'bar')).toBeCloseTo(pa, 9);
    expect(pressureFromDisplay(1.5, 'SI', 'bar')).toBe(1.5 * PA_PER_BAR);
    expect(pressureFromDisplay(150, 'SI', 'kPa')).toBe(150 * PA_PER_KPA);

    expect(pressureUnitLabel('SI')).toBe('kPa');
    expect(pressureUnitLabel('SI', 'kPa')).toBe('kPa');
    expect(pressureUnitLabel('SI', 'bar')).toBe('bar');
    expect(pressureUnitLabel('US', 'bar')).toBe('psi');

    expect(pressureDecimals('SI')).toBe(2);
    expect(pressureDecimals('SI', 'kPa')).toBe(2);
    expect(pressureDecimals('SI', 'bar')).toBe(3);
    expect(pressureDecimals('US', 'bar')).toBe(2);

    const base = createDefaultProject();
    expect(base.siPressureUnit).toBe('kPa');

    const barState = projectReducer(base, { type: 'SET_SI_PRESSURE_UNIT', siPressureUnit: 'bar' });
    expect(barState.siPressureUnit).toBe('bar');
    // No-op when same value
    expect(projectReducer(barState, { type: 'SET_SI_PRESSURE_UNIT', siPressureUnit: 'bar' })).toBe(
      barState,
    );

    const missingField = { ...base } as Record<string, unknown>;
    delete missingField.siPressureUnit;
    const normDefault = validateAndNormalizeProject(missingField);
    expect(normDefault.ok && normDefault.state.siPressureUnit).toBe('kPa');

    const normBar = validateAndNormalizeProject(barState);
    expect(normBar.ok && normBar.state.siPressureUnit).toBe('bar');
  });

  it('2. merges Carbon Steel ERW & Seamless into ONE material while normalizing legacy CS_ERW_A53_SCH40 cleanly', () => {
    expect(PIPE_MATERIALS).toHaveLength(2);
    expect(PIPE_MATERIALS[0].id).toBe('CS_SEAMLESS_A106_SCH40');
    expect(PIPE_MATERIALS[0].shortLabel).toBe('Carbon Steel (ERW/Seamless)');
    expect(PIPE_MATERIALS[0].shortName).toBe('Carbon Steel (ERW/Seamless) Sch 40');
    expect(PIPE_MATERIALS[0].name).toBe('Carbon Steel Sch 40 - ERW / Seamless (ASTM A53 / A106)');
    expect(PIPE_MATERIALS[0].astmSpec).toBe('ASTM A53 / A106');
    expect(PIPE_MATERIALS[1].id).toBe('SS_304_316_SCH40S');
    expect(PIPE_MATERIALS[1].shortLabel).toBe('Stainless Steel');

    expect(PIPE_MATERIAL_MAP.CS_ERW_A53_SCH40).toBe(PIPE_MATERIALS[0]);
    expect(PIPE_MATERIAL_MAP.CS_SEAMLESS_A106_SCH40).toBe(PIPE_MATERIALS[0]);
    expect(PIPE_MATERIAL_MAP.SS_304_316_SCH40S).toBe(PIPE_MATERIALS[1]);

    // Storage normalization migrates legacy CS_ERW_A53_SCH40 to CS_SEAMLESS_A106_SCH40
    const base = createDefaultProject();
    const legacyPayload = {
      ...base,
      defaultMaterialId: 'CS_ERW_A53_SCH40',
      items: [
        {
          kind: 'PIPE',
          id: 'p-erw',
          refName: '',
          name: 'Legacy ERW Pipe',
          quantity: 1,
          materialId: 'CS_ERW_A53_SCH40',
          nps: '4"',
          flowM3s: 0.012,
          lengthM: 25,
        },
        {
          kind: 'FITTING',
          id: 'f-erw',
          refName: '',
          name: 'Legacy ERW Elbow',
          quantity: 2,
          parentId: 'p-erw',
          flowM3s: 0.012,
          nps: '4"',
          materialId: 'CS_ERW_A53_SCH40',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
      ],
    };
    const norm = validateAndNormalizeProject(legacyPayload);
    expect(norm.ok).toBe(true);
    if (norm.ok) {
      expect(norm.state.defaultMaterialId).toBe('CS_SEAMLESS_A106_SCH40');
      expect(norm.state.items[0].kind === 'PIPE' && norm.state.items[0].materialId).toBe(
        'CS_SEAMLESS_A106_SCH40',
      );
      expect(norm.state.items[1].kind === 'FITTING' && norm.state.items[1].materialId).toBe(
        'CS_SEAMLESS_A106_SCH40',
      );
    }
  });

  it('3. provides 10-color high-contrast palette, selectable itemColors, SET_ITEM_COLOR, and PdfExportOptions defaults', () => {
    expect(ITEM_COLOR_IDS).toEqual([
      'sky',
      'blue',
      'indigo',
      'teal',
      'emerald',
      'amber',
      'orange',
      'rose',
      'violet',
      'slate',
    ]);
    for (const id of ITEM_COLOR_IDS) {
      const tokens = ITEM_COLOR_PALETTE[id];
      expect(tokens.id).toBe(id);
      expect(tokens.swatchBg.length).toBeGreaterThan(0);
      expect(tokens.barFill.length).toBeGreaterThan(0);
      expect(tokens.rowLeftBorder).toContain('dark:');
      expect(tokens.rowBg).toContain('dark:');
      expect(tokens.refBadgeText).toContain('dark:');
      expect(tokens.dividerBar).toContain('dark:');
      expect(tokens.dividerText).toContain('dark:');
    }

    const base = createDefaultProject();
    expect(base.itemColors).toEqual(DEFAULT_ITEM_COLORS);
    expect(base.itemColors).toEqual({ pipe: 'blue', fitting: 'orange', equipment: 'teal' });

    const updated = projectReducer(base, {
      type: 'SET_ITEM_COLOR',
      kind: 'pipe',
      color: 'indigo',
    });
    expect(updated.itemColors).toEqual({ pipe: 'indigo', fitting: 'orange', equipment: 'teal' });
    // No-op when same color
    expect(
      projectReducer(updated, { type: 'SET_ITEM_COLOR', kind: 'pipe', color: 'indigo' }),
    ).toBe(updated);

    // Storage normalizes all 10 colors on both itemColors and dividers
    const withNewDivider: ProjectState = {
      ...updated,
      items: [
        { kind: 'DIVIDER', id: 'd-orange', title: 'Orange Zone', color: 'orange' },
        ...updated.items,
      ],
    };
    const norm = validateAndNormalizeProject(withNewDivider);
    expect(norm.ok).toBe(true);
    if (norm.ok) {
      expect(norm.state.itemColors.pipe).toBe('indigo');
      expect(norm.state.items[0].kind === 'DIVIDER' && norm.state.items[0].color).toBe('orange');
    }

    // PDF export options default all 11 toggles (branding + 10 sections) to true
    expect(Object.values(DEFAULT_PDF_EXPORT_OPTIONS)).toEqual(Array(11).fill(true));
  });

  it('4. allows unchecking ANY item (including mandatory items) in hookup kits when enabledItemIds is provided', () => {
    // Omitting enabledItemIds uses defaultEnabled (5 items for PUMP_CHW_HOOKUP)
    const defaults = buildWorkspaceHookupKitItems(
      'PUMP_CHW_HOOKUP',
      'CHWP-01',
      '6"',
      0.035,
      'CS_SEAMLESS_A106_SCH40',
    );
    expect(defaults).toHaveLength(5);

    // Explicitly selecting ONLY optional reducer + Y-strainer excludes mandatory iso-valves, flex, NRV, DRV
    const customSubset = buildWorkspaceHookupKitItems(
      'PUMP_CHW_HOOKUP',
      'CHWP-01',
      '6"',
      0.035,
      'CS_SEAMLESS_A106_SCH40',
      'eq-pump-1',
      ['y-strainer', 'suction-reducer'],
    );
    expect(customSubset).toHaveLength(2);
    expect(customSubset[0].kind === 'FITTING' && customSubset[0].type).toBe('Y_STRAINER_K');
    expect(customSubset[1].kind === 'FITTING' && customSubset[1].type).toBe('REDUCER_GRADUAL');
    expect(customSubset.every((it) => it.parentId === 'eq-pump-1')).toBe(true);

    // Empty enabledItemIds returns 0 items (all unchecked)
    const empty = buildWorkspaceHookupKitItems(
      'FAHU_CHW_HOOKUP',
      'FAHU-01',
      '2"',
      0.002,
      'CS_SEAMLESS_A106_SCH40',
      null,
      [],
    );
    expect(empty).toHaveLength(0);

    // Legacy buildHookupKitItems also strictly respects enabledItemIds
    const legacySubset = buildHookupKitItems('AHU_CHW_HOOKUP', 'AHU-01', '4"', ['control-valve']);
    expect(legacySubset.fittings).toHaveLength(1);
    expect(legacySubset.fittings[0].type).toBe('VALVE_CONTROL');
    expect(legacySubset.equipment).toHaveLength(0);
  });

  it('5. generates V4 riser naming (ordinal-stripped pipes, starting-floor T-Lines) and auto-size reducers/enlargers (1R..nR, 1EN..nEN)', () => {
    expect(stripFloorOrdinal('1st')).toBe('1');
    expect(stripFloorOrdinal('2nd')).toBe('2');
    expect(stripFloorOrdinal('3rd')).toBe('3');
    expect(stripFloorOrdinal('11th')).toBe('11');
    expect(stripFloorOrdinal('GF')).toBe('GF');
    expect(stripFloorOrdinal('B1')).toBe('B1');
    expect(stripFloorOrdinal('L1')).toBe('L1');

    // Pipe & T-Line naming from 1st, GF, B1, L1
    const from1 = generateRiserItems(
      {
        startFloor: '1',
        floorCount: 3,
        floorHeightM: 4,
        startFlowM3s: 0.01,
        flowStepM3s: 0,
        flowStepMode: 'REDUCE',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        autoSizePerFloor: false,
        directionMode: 'SINGLE',
        includeDivider: false,
      },
      fluid,
      'HEADER_RISER',
    );
    expect(from1.filter((i) => i.kind === 'PIPE').map((p) => p.refName)).toEqual([
      '1->2',
      '2->3',
      '3->4',
    ]);
    expect(from1.filter((i) => i.kind === 'FITTING').map((f) => [f.refName, f.name])).toEqual([
      ['1st', '1st (T-Line)'],
      ['2nd', '2nd (T-Line)'],
      ['3rd', '3rd (T-Line)'],
    ]);

    const fromB1 = generateRiserItems(
      {
        startFloor: 'B1',
        floorCount: 3,
        floorHeightM: 4,
        startFlowM3s: 0.01,
        flowStepM3s: 0,
        flowStepMode: 'REDUCE',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        autoSizePerFloor: false,
        directionMode: 'SINGLE',
        includeDivider: false,
      },
      fluid,
      'HEADER_RISER',
    );
    expect(fromB1.filter((i) => i.kind === 'PIPE').map((p) => p.refName)).toEqual([
      'B1->GF',
      'GF->1',
      '1->2',
    ]);

    const fromL1 = generateRiserItems(
      {
        startFloor: 'L1',
        floorCount: 2,
        floorHeightM: 4,
        startFlowM3s: 0.01,
        flowStepM3s: 0,
        flowStepMode: 'REDUCE',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        autoSizePerFloor: false,
        directionMode: 'SINGLE',
        includeDivider: false,
      },
      fluid,
      'HEADER_RISER',
    );
    expect(fromL1.filter((i) => i.kind === 'PIPE').map((p) => p.refName)).toEqual([
      'L1->L2',
      'L2->L3',
    ]);

    // Auto-size SEPARATE_SR with reducing flow -> Supply gets 1R, 2R... and Return gets 1EN, 2EN...
    const sepAuto = generateRiserItems(
      {
        startFloor: 'GF',
        floorCount: 4,
        floorHeightM: 4,
        startFlowM3s: 0.03, // 30, 21, 12, 3 L/s -> multiple size transitions
        flowStepM3s: 0.009,
        flowStepMode: 'REDUCE',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        autoSizePerFloor: true,
        directionMode: 'SEPARATE_SR',
        includeDivider: true,
        dividerTitle: 'Auto Riser',
      },
      fluid,
      'HEADER_RISER',
    );

    const reducers = sepAuto.filter(
      (it): it is WorkspaceFittingItem =>
        it.kind === 'FITTING' && it.type === 'REDUCER_GRADUAL',
    );
    const enlargers = sepAuto.filter(
      (it): it is WorkspaceFittingItem =>
        it.kind === 'FITTING' && it.type === 'ENLARGER_GRADUAL',
    );
    expect(reducers.length).toBeGreaterThanOrEqual(2);
    expect(enlargers.length).toBe(reducers.length);
    expect(reducers.map((r) => r.refName)).toEqual(reducers.map((_, idx) => `${idx + 1}R`));
    expect(enlargers.map((e) => e.refName)).toEqual(enlargers.map((_, idx) => `${idx + 1}EN`));

    // Verify each transition fitting sits right after its floor's T-Line and links to upstream pipe
    for (let i = 0; i < sepAuto.length; i += 1) {
      const it = sepAuto[i];
      if (it.kind === 'FITTING' && (it.type === 'REDUCER_GRADUAL' || it.type === 'ENLARGER_GRADUAL')) {
        const prevTee = sepAuto[i - 1];
        const prevPipe = sepAuto[i - 2];
        const nextPipe = sepAuto[i + 1];
        expect(prevTee?.kind === 'FITTING' && prevTee.type === 'TEE_LINE').toBe(true);
        expect(prevPipe?.kind).toBe('PIPE');
        expect(nextPipe?.kind).toBe('PIPE');
        if (prevPipe?.kind === 'PIPE' && nextPipe?.kind === 'PIPE') {
          expect(it.parentId).toBe(prevPipe.id);
          expect(it.geometry.otherNps).toBe(nextPipe.nps);
          expect(it.geometry.thetaDeg).toBe(30);
          expect(it.name).toBe(it.type === 'REDUCER_GRADUAL' ? 'Reducer' : 'Enlarger');
        }
      }
    }

    // Verify COMBINED_SR with linkParentChildQuantity on/off yields identical TDH including reducers
    const combOff = generateRiserItems(
      {
        startFloor: 'GF',
        floorCount: 4,
        floorHeightM: 4,
        startFlowM3s: 0.03,
        flowStepM3s: 0.009,
        flowStepMode: 'REDUCE',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        autoSizePerFloor: true,
        directionMode: 'COMBINED_SR',
        includeDivider: true,
      },
      fluid,
      'HEADER_RISER',
      undefined,
      false,
    );
    const combOn = generateRiserItems(
      {
        startFloor: 'GF',
        floorCount: 4,
        floorHeightM: 4,
        startFlowM3s: 0.03,
        flowStepM3s: 0.009,
        flowStepMode: 'REDUCE',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        autoSizePerFloor: true,
        directionMode: 'COMBINED_SR',
        includeDivider: true,
      },
      fluid,
      'HEADER_RISER',
      undefined,
      true,
    );
    const resCombOff = calculateWorkspace({
      ...createDefaultProject(),
      linkParentChildQuantity: false,
      items: combOff,
    });
    const resCombOn = calculateWorkspace({
      ...createDefaultProject(),
      linkParentChildQuantity: true,
      items: combOn,
    });
    expect(resCombOn.netTdhPa).toBeCloseTo(resCombOff.netTdhPa, 8);
  });

  it('6. resolves Pipe OR Equipment parent chains (Pipe -> Equipment -> Fitting/Equipment) with cumulative qty & cycle protection', () => {
    const base = createDefaultProject();
    const state: ProjectState = {
      ...base,
      linkParentChildQuantity: true,
      items: [
        {
          kind: 'PIPE',
          id: 'p1',
          refName: '1P',
          name: 'SS Branch Pipe',
          quantity: 2,
          materialId: 'SS_304_316_SCH40S',
          nps: '4"',
          flowM3s: 0.015,
          lengthM: 20,
        },
        {
          kind: 'EQUIPMENT',
          id: 'eq1',
          refName: '1X',
          name: 'AHU-01',
          category: 'AHU',
          quantity: 3,
          parentId: 'p1',
          // Stale values to confirm live inheritance from p1
          flowM3s: 0.001,
          nps: '1"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 25000,
        },
        {
          kind: 'FITTING',
          id: 'f1',
          refName: '1F',
          name: 'AHU Isolation Butterfly',
          quantity: 2,
          parentId: 'eq1',
          // Stale values to confirm transitive inheritance p1 -> eq1 -> f1
          flowM3s: 0.001,
          nps: '1"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'VALVE_BUTTERFLY',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'EQUIPMENT',
          id: 'eq2',
          refName: '2X',
          name: 'AHU Secondary Plate HEX',
          category: 'HEX',
          quantity: 1,
          parentId: 'eq1',
          flowM3s: 0.001,
          nps: '1"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 15000,
        },
      ],
    };

    const res = calculateWorkspace(state);
    const eq1Res = res.items.find((i): i is WorkspaceEquipmentResult => i.itemId === 'eq1')!;
    const f1Res = res.items.find((i): i is WorkspaceFittingResult => i.itemId === 'f1')!;
    const eq2Res = res.items.find((i): i is WorkspaceEquipmentResult => i.itemId === 'eq2')!;

    expect(eq1Res.parentId).toBe('p1');
    expect(eq1Res.parentRef).toBe('1P');
    expect(eq1Res.parentKind).toBe('PIPE');
    expect(eq1Res.resolvedFlowM3s).toBe(0.015);
    expect(eq1Res.resolvedNps).toBe('4"');
    expect(eq1Res.resolvedMaterialId).toBe('SS_304_316_SCH40S');
    expect(eq1Res.parentQuantityMultiplier).toBe(2);
    expect(eq1Res.effectiveQuantity).toBe(6);

    expect(f1Res.parentId).toBe('eq1');
    expect(f1Res.parentRef).toBe('1X');
    expect(f1Res.parentKind).toBe('EQUIPMENT');
    expect(f1Res.resolvedFlowM3s).toBe(0.015);
    expect(f1Res.resolvedNps).toBe('4"');
    expect(f1Res.resolvedMaterialId).toBe('SS_304_316_SCH40S');
    // Cumulative parent chain multiplier: p1 (2) * eq1 (3) = 6 -> f1 qty (2) * 6 = 12!
    expect(f1Res.parentQuantityMultiplier).toBe(6);
    expect(f1Res.effectiveQuantity).toBe(12);

    expect(eq2Res.parentId).toBe('eq1');
    expect(eq2Res.parentRef).toBe('1X');
    expect(eq2Res.resolvedFlowM3s).toBe(0.015);
    expect(eq2Res.parentQuantityMultiplier).toBe(6);
    expect(eq2Res.effectiveQuantity).toBe(6);

    // Deleting intermediate Equipment parent eq1 snapshots p1's resolved flow/NPS/material onto f1 & eq2!
    const afterDeleteEq1 = projectReducer(state, { type: 'DELETE_ITEM', itemId: 'eq1' });
    const unlinkedF1 = afterDeleteEq1.items.find((i) => i.id === 'f1');
    const unlinkedEq2 = afterDeleteEq1.items.find((i) => i.id === 'eq2');
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.parentId).toBeNull();
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.flowM3s).toBe(0.015);
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.nps).toBe('4"');
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.materialId).toBe('SS_304_316_SCH40S');
    expect(unlinkedEq2?.kind === 'EQUIPMENT' && unlinkedEq2.parentId).toBeNull();
    expect(unlinkedEq2?.kind === 'EQUIPMENT' && unlinkedEq2.flowM3s).toBe(0.015);

    // Cycle safety: mutual cycle eqA <-> eqB never hangs engine or storage normalization
    const cyclicState: ProjectState = {
      ...base,
      items: [
        {
          kind: 'EQUIPMENT',
          id: 'eqA',
          refName: '',
          name: 'A',
          category: 'CUSTOM',
          quantity: 1,
          parentId: 'eqB',
          flowM3s: 0.01,
          nps: '4"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 5000,
        },
        {
          kind: 'EQUIPMENT',
          id: 'eqB',
          refName: '',
          name: 'B',
          category: 'CUSTOM',
          quantity: 1,
          parentId: 'eqA',
          flowM3s: 0.02,
          nps: '6"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 6000,
        },
      ],
    };
    const cyclicCalc = calculateWorkspace(cyclicState);
    expect(cyclicCalc.netTdhPa).toBe(11000);
    const normCyclic = validateAndNormalizeProject(cyclicState);
    expect(normCyclic.ok).toBe(true);
    if (normCyclic.ok) {
      const a = normCyclic.state.items.find((i) => i.id === 'eqA');
      const b = normCyclic.state.items.find((i) => i.id === 'eqB');
      // Cycle must be broken cleanly
      const stillCyclic =
        a?.kind === 'EQUIPMENT' &&
        b?.kind === 'EQUIPMENT' &&
        a.parentId === 'eqB' &&
        b.parentId === 'eqA';
      expect(stillCyclic).toBe(false);
    }
  });

  it('7. enforces locked parent-child grouping on MOVE/REORDER/ADD/LINK_ITEMS/UNLINK_ITEM_AFTER_PARENT', () => {
    const base = createDefaultProject();
    const state: ProjectState = {
      ...base,
      items: [
        { kind: 'DIVIDER', id: 'd1', title: 'Zone 1', color: 'sky' },
        {
          kind: 'PIPE',
          id: 'p1',
          refName: '1P',
          name: 'Pipe 1',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '6"',
          flowM3s: 0.03,
          lengthM: 20,
        },
        {
          kind: 'FITTING',
          id: 'f1',
          refName: '1F',
          name: 'Elbow 1',
          quantity: 2,
          parentId: 'p1',
          flowM3s: 0.03,
          nps: '6"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'ELBOW_90_LR',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'EQUIPMENT',
          id: 'e1',
          refName: '1X',
          name: 'HEX 1',
          category: 'HEX',
          quantity: 1,
          parentId: 'p1',
          flowM3s: 0.03,
          nps: '6"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 30000,
        },
        {
          kind: 'FITTING',
          id: 'f2',
          refName: '2F',
          name: 'HEX Strainer',
          quantity: 1,
          parentId: 'e1',
          flowM3s: 0.03,
          nps: '6"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'Y_STRAINER_K',
          connectionMode: 'AUTO',
          geometry: {},
        },
        {
          kind: 'PIPE',
          id: 'p2',
          refName: '2P',
          name: 'Pipe 2',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '4"',
          flowM3s: 0.015,
          lengthM: 15,
        },
        {
          kind: 'FITTING',
          id: 'f-indep',
          refName: '3F',
          name: 'Independent Valve',
          quantity: 1,
          parentId: null,
          flowM3s: 0.005,
          nps: '2"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'VALVE_BALL',
          connectionMode: 'AUTO',
          geometry: {},
        },
      ],
    };

    // getSubtreeIds captures nested hierarchy p1 -> [f1, e1 -> f2]
    expect(getSubtreeIds(state.items, 'p1')).toEqual(['p1', 'f1', 'e1', 'f2']);
    expect(getSubtreeIds(state.items, 'e1')).toEqual(['e1', 'f2']);

    // normalizeParentChildGroups repairs split children
    const scrambled = [
      state.items[0], // d1
      state.items[1], // p1
      state.items[5], // p2 (splitting p1 from its children)
      state.items[2], // f1
      state.items[4], // f2 (before its parent e1!)
      state.items[3], // e1
      state.items[6], // f-indep
    ];
    expect(normalizeParentChildGroups(scrambled).map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'f1',
      'e1',
      'f2',
      'p2',
      'f-indep',
    ]);

    // MOVE_ITEM on child f1 UP above parent p1 -> NO-OP
    expect(projectReducer(state, { type: 'MOVE_ITEM', itemId: 'f1', direction: 'UP' })).toBe(state);
    // MOVE_ITEM on child e1 DOWN past last sibling of p1 -> NO-OP
    expect(projectReducer(state, { type: 'MOVE_ITEM', itemId: 'e1', direction: 'DOWN' })).toBe(
      state,
    );
    // MOVE_ITEM on nested child f2 UP or DOWN (sole child of e1) -> NO-OP
    expect(projectReducer(state, { type: 'MOVE_ITEM', itemId: 'f2', direction: 'UP' })).toBe(state);
    expect(projectReducer(state, { type: 'MOVE_ITEM', itemId: 'f2', direction: 'DOWN' })).toBe(
      state,
    );
    // MOVE_ITEM on child f1 DOWN swaps with sibling block [e1, f2] inside p1!
    const swapSibling = projectReducer(state, {
      type: 'MOVE_ITEM',
      itemId: 'f1',
      direction: 'DOWN',
    });
    expect(swapSibling.items.map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'e1',
      'f2',
      'f1',
      'p2',
      'f-indep',
    ]);
    // MOVE_ITEM on parent p1 DOWN moves entire subtree [p1, f1, e1, f2] past p2!
    const moveParentDown = projectReducer(state, {
      type: 'MOVE_ITEM',
      itemId: 'p1',
      direction: 'DOWN',
    });
    expect(moveParentDown.items.map((i) => i.id)).toEqual([
      'd1',
      'p2',
      'p1',
      'f1',
      'e1',
      'f2',
      'f-indep',
    ]);

    // REORDER_ITEM refuses dropping child f1 outside p1's block (e.g. onto d1 or p2)
    expect(projectReducer(state, { type: 'REORDER_ITEM', fromIndex: 2, toIndex: 0 })).toBe(state);
    expect(projectReducer(state, { type: 'REORDER_ITEM', fromIndex: 2, toIndex: 5 })).toBe(state);
    // REORDER_ITEM allows child f1 onto sibling e1 inside p1
    const reorderChildInside = projectReducer(state, {
      type: 'REORDER_ITEM',
      fromIndex: 2,
      toIndex: 3,
    });
    expect(reorderChildInside.items.map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'e1',
      'f2',
      'f1',
      'p2',
      'f-indep',
    ]);
    // REORDER_ITEM on parent p1 moves entire subtree after p2
    const reorderParent = projectReducer(state, {
      type: 'REORDER_ITEM',
      fromIndex: 1,
      toIndex: 5,
    });
    expect(reorderParent.items.map((i) => i.id)).toEqual([
      'd1',
      'p2',
      'p1',
      'f1',
      'e1',
      'f2',
      'f-indep',
    ]);

    // REORDER_ITEMS refuses dragging child f1 outside p1's block
    expect(
      projectReducer(state, { type: 'REORDER_ITEMS', itemIds: ['f1'], targetIndex: 0 }),
    ).toBe(state);
    expect(
      projectReducer(state, { type: 'REORDER_ITEMS', itemIds: ['f1'], targetIndex: 6 }),
    ).toBe(state);

    // Smart insertItemsAt: ADD_ITEM after parent p1 places new item AFTER p1's entire subtree [f1, e1, f2]
    const addedAfterParent = projectReducer(state, {
      type: 'ADD_ITEM',
      afterId: 'p1',
      item: {
        kind: 'PIPE',
        id: 'p-new',
        refName: '',
        name: 'Inserted Pipe',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        flowM3s: 0.01,
        lengthM: 10,
      },
    });
    expect(addedAfterParent.items.map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'f1',
      'e1',
      'f2',
      'p-new',
      'p2',
      'f-indep',
    ]);

    // UNLINK_ITEM_AFTER_PARENT unlinks f1, snapshots p1 values, and relocates right after p1's remaining block!
    const unlinkedF1State = projectReducer(state, {
      type: 'UNLINK_ITEM_AFTER_PARENT',
      itemId: 'f1',
    });
    expect(unlinkedF1State.items.map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'e1',
      'f2',
      'f1',
      'p2',
      'f-indep',
    ]);
    const unlinkedF1 = unlinkedF1State.items.find((i) => i.id === 'f1');
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.parentId).toBeNull();
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.flowM3s).toBe(0.03);
    expect(unlinkedF1?.kind === 'FITTING' && unlinkedF1.nps).toBe('6"');

    // LINK_ITEMS links independent f-indep to Equipment e1, snapshots resolved values, moves into e1's group,
    // and rejects self-link / cycles / PIPE targets!
    const linkedBulk = projectReducer(state, {
      type: 'LINK_ITEMS',
      itemIds: ['f-indep', 'e1', 'p2'], // e1 self-link rejected, p2 is PIPE ignored, f-indep linked to e1
      parentId: 'e1',
    });
    expect(linkedBulk.items.map((i) => i.id)).toEqual([
      'd1',
      'p1',
      'f1',
      'e1',
      'f2',
      'f-indep',
      'p2',
    ]);
    const linkedIndep = linkedBulk.items.find((i) => i.id === 'f-indep');
    expect(linkedIndep?.kind === 'FITTING' && linkedIndep.parentId).toBe('e1');
    expect(linkedIndep?.kind === 'FITTING' && linkedIndep.flowM3s).toBe(0.03);
    expect(linkedIndep?.kind === 'FITTING' && linkedIndep.nps).toBe('6"');

    // Reject descendant cycle: cannot link e1 to its own child f2 or Equipment grandchild
    const withChildEq = projectReducer(state, {
      type: 'ADD_ITEM',
      item: {
        kind: 'EQUIPMENT',
        id: 'e-child',
        refName: '',
        name: 'Child Hex',
        category: 'HEX',
        quantity: 1,
        parentId: 'e1',
        flowM3s: 0.03,
        nps: '6"',
        mode: 'DATASHEET_DP',
        datasheetDpPa: 10000,
      },
    });
    const cycleAttempt = projectReducer(withChildEq, {
      type: 'LINK_ITEMS',
      itemIds: ['e1'],
      parentId: 'e-child',
    });
    expect(cycleAttempt).toBe(withChildEq);
  });

  it('8. tracks Undo/Redo history (max 50 entries, ignores no-ops, preserves theme across undo/redo) & shortcuts', () => {
    expect(DEFAULT_SHORTCUT_BINDINGS.undo).toEqual({
      ctrl: true,
      alt: false,
      shift: false,
      meta: false,
      key: 'Z',
    });
    expect(DEFAULT_SHORTCUT_BINDINGS.redo).toEqual({
      ctrl: true,
      alt: false,
      shift: false,
      meta: false,
      key: 'Y',
    });

    const initial = createDefaultProject();
    let hist = createInitialHistoryState(initial);
    expect(hist.past).toHaveLength(0);
    expect(hist.future).toHaveLength(0);

    // Edit 1: switch SI pressure unit to bar
    hist = projectHistoryReducer(hist, { type: 'SET_SI_PRESSURE_UNIT', siPressureUnit: 'bar' });
    expect(hist.present.siPressureUnit).toBe('bar');
    expect(hist.past).toHaveLength(1);
    expect(hist.future).toHaveLength(0);

    // No-op action should NOT push to past
    const afterNoOp = projectHistoryReducer(hist, {
      type: 'SET_SI_PRESSURE_UNIT',
      siPressureUnit: 'bar',
    });
    expect(afterNoOp).toBe(hist);

    // Edit 2: change pipe item color to emerald
    hist = projectHistoryReducer(hist, { type: 'SET_ITEM_COLOR', kind: 'pipe', color: 'emerald' });
    expect(hist.present.itemColors.pipe).toBe('emerald');
    expect(hist.past).toHaveLength(2);

    // Pure display-only SET_THEME should NOT push to past or clear future
    hist = projectHistoryReducer(hist, { type: 'UNDO' });
    expect(hist.present.itemColors.pipe).toBe(DEFAULT_ITEM_COLORS.pipe);
    expect(hist.past).toHaveLength(1);
    expect(hist.future).toHaveLength(1);

    hist = projectHistoryReducer(hist, { type: 'SET_THEME', theme: 'dark' });
    expect(hist.present.theme).toBe('dark');
    expect(hist.past).toHaveLength(1);
    expect(hist.future).toHaveLength(1);

    // Redo restores emerald AND preserves dark theme!
    hist = projectHistoryReducer(hist, { type: 'REDO' });
    expect(hist.present.itemColors.pipe).toBe('emerald');
    expect(hist.present.theme).toBe('dark');
    expect(hist.past).toHaveLength(2);
    expect(hist.future).toHaveLength(0);

    // Undo twice back to initial (preserving dark theme)
    hist = projectHistoryReducer(hist, { type: 'UNDO' });
    hist = projectHistoryReducer(hist, { type: 'UNDO' });
    expect(hist.present.siPressureUnit).toBe('kPa');
    expect(hist.present.theme).toBe('dark');
    expect(hist.past).toHaveLength(0);
    expect(hist.future).toHaveLength(2);

    // New edit clears future
    hist = projectHistoryReducer(hist, {
      type: 'UPDATE_PUMP_SETTINGS',
      patch: { safetyFactorPct: 15 },
    });
    expect(hist.future).toHaveLength(0);
    expect(hist.past).toHaveLength(1);

    // Cap past history strictly at MAX_HISTORY_ENTRIES (50)
    for (let i = 1; i <= 65; i += 1) {
      hist = projectHistoryReducer(hist, {
        type: 'UPDATE_PUMP_SETTINGS',
        patch: { safetyFactorPct: i },
      });
    }
    expect(hist.past).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(hist.pastMeta).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(hist.present.pumpSettings.safetyFactorPct).toBe(65);
  });

  it('9. records descriptive pastMeta/futureMeta labels and supports multi-step UNDO_STEPS & REDO_STEPS', () => {
    const initial = createDefaultProject();
    let hist = createInitialHistoryState(initial);
    expect(hist.pastMeta).toHaveLength(0);
    expect(hist.futureMeta).toHaveLength(0);

    // 1. SET_SI_PRESSURE_UNIT
    hist = projectHistoryReducer(hist, {
      type: 'SET_SI_PRESSURE_UNIT',
      siPressureUnit: 'bar',
    });
    expect(hist.pastMeta[0].label).toBe('Changed pressure unit to bar');

    // 2. SET_ITEM_COLOR
    hist = projectHistoryReducer(hist, {
      type: 'SET_ITEM_COLOR',
      kind: 'pipe',
      color: 'emerald',
    });
    expect(hist.pastMeta[1].label).toBe('Changed Pipe color to Pine Emerald');

    // 3. ADD_ITEM (Pipe, Fitting, Divider)
    hist = projectHistoryReducer(hist, {
      type: 'ADD_ITEM',
      item: {
        kind: 'PIPE',
        id: 'hist-pipe-1',
        refName: '2P',
        name: 'CHW Main',
        quantity: 1,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '4"',
        flowM3s: 0.015,
        lengthM: 30,
      },
    });
    expect(hist.pastMeta[2].label).toBe('Added CHW Main');

    // 4. UPDATE_ITEM (Flow)
    hist = projectHistoryReducer(hist, {
      type: 'UPDATE_ITEM',
      itemId: 'hist-pipe-1',
      patch: { flowM3s: 0.02 },
    });
    expect(hist.pastMeta[3].label).toBe('Edited CHW Main (Flow)');

    // 5. ADD_ITEM (Butterfly Valve) + UPDATE_ITEM (70 deg) + DELETE_ITEM
    hist = projectHistoryReducer(hist, {
      type: 'ADD_ITEM',
      item: {
        kind: 'FITTING',
        id: 'hist-bfv-1',
        refName: '1F',
        name: 'Butterfly Valve',
        quantity: 1,
        parentId: 'hist-pipe-1',
        flowM3s: 0.02,
        nps: '4"',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        type: 'VALVE_BUTTERFLY',
        connectionMode: 'AUTO',
        geometry: { butterflyAngleDeg: 90 },
      },
    });
    expect(hist.pastMeta[4].label).toBe('Added Butterfly Valve');

    hist = projectHistoryReducer(hist, {
      type: 'UPDATE_ITEM',
      itemId: 'hist-bfv-1',
      patch: { geometry: { butterflyAngleDeg: 70 } },
    });
    expect(hist.pastMeta[5].label).toBe('Edited Butterfly Valve (70°)');

    hist = projectHistoryReducer(hist, {
      type: 'DELETE_ITEM',
      itemId: 'hist-bfv-1',
    });
    expect(hist.pastMeta[6].label).toBe('Deleted Butterfly Valve');
    expect(hist.past).toHaveLength(7);
    expect(hist.pastMeta).toHaveLength(7);

    // Display-only theme change must be preserved across UNDO_STEPS & REDO_STEPS
    hist = projectHistoryReducer(hist, { type: 'SET_THEME', theme: 'dark-ocean' });
    expect(hist.present.theme).toBe('dark-ocean');
    expect(hist.past).toHaveLength(7);
    expect(hist.pastMeta).toHaveLength(7);

    // UNDO_STEPS 4 steps back: reverts DELETE_ITEM, UPDATE_ITEM(70°), ADD_ITEM(bfv), UPDATE_ITEM(Flow)
    // Restores state right after ADD_ITEM(CHW Main) where flowM3s === 0.015
    hist = projectHistoryReducer(hist, { type: 'UNDO_STEPS', steps: 4 });
    expect(hist.present.theme).toBe('dark-ocean');
    expect(hist.present.items.find((i) => i.id === 'hist-pipe-1')).toMatchObject({
      flowM3s: 0.015,
    });
    expect(hist.present.items.some((i) => i.id === 'hist-bfv-1')).toBe(false);
    expect(hist.past).toHaveLength(3);
    expect(hist.pastMeta.map((m) => m.label)).toEqual([
      'Changed pressure unit to bar',
      'Changed Pipe color to Pine Emerald',
      'Added CHW Main',
    ]);
    expect(hist.future).toHaveLength(4);
    expect(hist.futureMeta.map((m) => m.label)).toEqual([
      'Edited CHW Main (Flow)',
      'Added Butterfly Valve',
      'Edited Butterfly Valve (70°)',
      'Deleted Butterfly Valve',
    ]);

    // REDO_STEPS 3 steps forward: restores state right after UPDATE_ITEM(70°)
    hist = projectHistoryReducer(hist, { type: 'REDO_STEPS', steps: 3 });
    expect(hist.present.theme).toBe('dark-ocean');
    expect(hist.present.items.find((i) => i.id === 'hist-pipe-1')).toMatchObject({
      flowM3s: 0.02,
    });
    expect(hist.present.items.find((i) => i.id === 'hist-bfv-1')).toMatchObject({
      geometry: { butterflyAngleDeg: 70 },
    });
    expect(hist.past).toHaveLength(6);
    expect(hist.pastMeta).toHaveLength(6);
    expect(hist.future).toHaveLength(1);
    expect(hist.futureMeta.map((m) => m.label)).toEqual(['Deleted Butterfly Valve']);

    // Verify additional descriptive labels & monotonic IDs
    const ids = hist.pastMeta.map((m) => m.id);
    for (let i = 1; i < ids.length; i += 1) {
      expect(ids[i]).toBeGreaterThan(ids[i - 1]);
    }

    hist = projectHistoryReducer(hist, {
      type: 'ADD_ITEM',
      item: { kind: 'DIVIDER', id: 'hist-div-1', title: 'Roof', color: 'sky' },
    });
    expect(hist.pastMeta[hist.pastMeta.length - 1].label).toBe('Added Divider: Roof');

    hist = projectHistoryReducer(hist, {
      type: 'UPDATE_ITEM',
      itemId: 'hist-div-1',
      patch: { title: 'Roof Plant' },
    });
    expect(hist.pastMeta[hist.pastMeta.length - 1].label).toBe('Edited Divider title');

    // No-op dispatches (e.g. NumericInput blur re-emitting the same value) must NOT push history entries
    const beforeNoOps = hist;
    hist = projectHistoryReducer(hist, {
      type: 'UPDATE_PUMP_SETTINGS',
      patch: { safetyFactorPct: 15 },
    });
    expect(hist.pastMeta[hist.pastMeta.length - 1].label).toBe('Updated Safety Factor (15%)');
    expect(projectHistoryReducer(hist, { type: 'UPDATE_PUMP_SETTINGS', patch: { safetyFactorPct: 15 } })).toBe(hist);
    expect(projectHistoryReducer(hist, { type: 'SET_METADATA', patch: { projectName: hist.present.metadata.projectName } })).toBe(hist);
    expect(projectHistoryReducer(hist, { type: 'SET_FLUID', fluid: { ...hist.present.fluid } })).toBe(hist);
    expect(projectHistoryReducer(hist, { type: 'UPDATE_ITEM', itemId: 'hist-pipe-1', patch: { flowM3s: 0.02 } })).toBe(hist);
    expect(projectHistoryReducer(hist, { type: 'UPDATE_ITEM', itemId: 'hist-div-1', patch: { title: 'Roof Plant' } })).toBe(hist);
    expect(hist.past.length).toBe(beforeNoOps.past.length + 1);
    expect(hist.pastMeta.length).toBe(beforeNoOps.pastMeta.length + 1);

    // Enforce MAX_HISTORY_ENTRIES cap on past and pastMeta symmetrically
    for (let i = 1; i <= 55; i += 1) {
      hist = projectHistoryReducer(hist, {
        type: 'UPDATE_PUMP_SETTINGS',
        patch: { safetyFactorPct: i },
      });
    }
    expect(hist.past).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(hist.pastMeta).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(hist.pastMeta[hist.pastMeta.length - 1].label).toBe('Updated Safety Factor (55%)');
  });
});

describe('ASHRAE Ch. 22 Tables 1 & 2 K-Factors & Unbranded Auto-Selected Valve Kv', () => {
  const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

  it('matches ASHRAE Ch. 22 Table 1 (Screwed) & Table 2 (Flanged) K factors with interpolation and clamping', () => {
    const kFor = (
      type: FittingItem['type'],
      nps: NominalPipeSize,
      connectionMode: FittingItem['connectionMode'] = 'AUTO',
      geometry: FittingItem['geometry'] = {},
    ) =>
      calculateFitting(
        { id: 't', name: 't', quantity: 1, type, connectionMode, geometry },
        nps,
        'CS_SEAMLESS_A106_SCH40',
        2.0,
        fluid,
      ).kRefSection;

    // Table 1 Screwed at DN 50 (2")
    expect(kFor('ELBOW_90_STD', '2"')).toBeCloseTo(1.0, 6);
    expect(kFor('ELBOW_90_LR', '2"')).toBeCloseTo(0.42, 6);
    expect(kFor('ELBOW_45', '2"')).toBeCloseTo(0.31, 6);
    expect(kFor('RETURN_BEND_180', '2"')).toBeCloseTo(1.0, 6);
    expect(kFor('TEE_LINE', '2"')).toBeCloseTo(0.9, 6);
    expect(kFor('TEE_BRANCH', '2"')).toBeCloseTo(1.4, 6);
    expect(kFor('VALVE_GLOBE', '2"')).toBeCloseTo(7.0, 6);
    expect(kFor('VALVE_GATE', '2"')).toBeCloseTo(0.17, 6);
    expect(kFor('VALVE_SWING_CHECK', '2"')).toBeCloseTo(2.3, 6);

    // Table 2 Flanged/Welded at DN 200 (8")
    expect(kFor('ELBOW_90_STD', '8"')).toBeCloseTo(0.27, 6);
    expect(kFor('ELBOW_90_LR', '8"')).toBeCloseTo(0.16, 6);
    expect(kFor('ELBOW_45', '8"')).toBeCloseTo(0.17, 6);
    expect(kFor('RETURN_BEND_180', '8"')).toBeCloseTo(0.15, 6);
    expect(kFor('TEE_LINE', '8"')).toBeCloseTo(0.1, 6);
    expect(kFor('TEE_BRANCH', '8"')).toBeCloseTo(0.58, 6);
    expect(kFor('VALVE_GLOBE', '8"')).toBeCloseTo(5.7, 6);
    expect(kFor('VALVE_GATE', '8"')).toBeCloseTo(0.08, 6);
    expect(kFor('VALVE_SWING_CHECK', '8"')).toBeCloseTo(2.0, 6);

    // Interpolated intermediate sizes: DN 90 (3-1/2" flanged between 80 & 100) and DN 125 (5" flanged between 100 & 150)
    expect(kFor('ELBOW_90_STD', '3-1/2"')).toBeCloseTo(0.325, 6);
    expect(kFor('ELBOW_90_LR', '5"')).toBeCloseTo(0.2, 6);

    // Clamped above max Table 2 DN 300 at DN 350 (14")
    expect(kFor('ELBOW_90_STD', '14"')).toBeCloseTo(0.24, 6);
    expect(kFor('ELBOW_90_LR', '14"')).toBeCloseTo(0.13, 6);

    // Table 1 Entrance profiles
    expect(kFor('ENTRANCE', '4"', 'AUTO', { entranceProfile: 'SHARP' })).toBeCloseTo(0.5, 6);
    expect(kFor('ENTRANCE', '4"', 'AUTO', { entranceProfile: 'PROJECTING' })).toBeCloseTo(1.0, 6);
    expect(
      kFor('ENTRANCE', '4"', 'AUTO', { entranceProfile: 'ROUNDED', entranceROverD: 0.15 }),
    ).toBeCloseTo(0.05, 6);
  });

  it('auto-selects unbranded valve Kv by size and opening angle, updates linked fittings live on resize, preserves overrides, and auto-migrates legacy equipment valves/strainers/flex', () => {
    // Default catalog is Crane Fluid Systems (v1.1.0)
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '1/2"')).toBe(2.14);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '2"')).toBe(31.3);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '6"')).toBe(380);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '12"')).toBe(1521);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '16"')).toBeUndefined();

    // Crane D171 ball valve has no published Kv -> returns undefined so engine uses K = 3 * f_T
    expect(getDefaultFittingValveKv('VALVE_BALL', '2"')).toBeUndefined();
    expect(getDefaultFittingValveKv('VALVE_BUTTERFLY', '8"')).toBe(2675);
    expect(getButterflyValveKv('4"', 90)).toBe(512);
    // Crane publishes 90 deg only; requesting 70/50 falls back to 90 deg full-open Kv
    expect(getButterflyValveKv('4"', 70)).toBe(512);
    expect(getButterflyValveKv('4"', 50)).toBe(512);
    expect(getButterflyValveKv('24"', 80)).toBeUndefined();
    expect(getButterflyValveKv('24"', 90)).toBeUndefined();
    expect(getDefaultFittingValveKv('VALVE_LIFT_CHECK', '8"', 'WAFER_TILTING_DISC')).toBe(1315);
    expect(getDefaultFittingValveKv('Y_STRAINER_K', '4"')).toBe(180);

    // Explicit Maplef preset preserves legacy v1.0 Kv tables verbatim
    const maplefCatalog = { preset: 'MAPLEF' as const, overrides: {} };
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '1/2"', undefined, 90, maplefCatalog)).toBe(2.2);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '2"', undefined, 90, maplefCatalog)).toBe(43.2);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '6"', undefined, 90, maplefCatalog)).toBe(476);
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '12"', undefined, 90, maplefCatalog)).toBe(1743);
    expect(getDefaultFittingValveKv('VALVE_BALL', '2"', undefined, 90, maplefCatalog)).toBe(420);
    expect(getDefaultFittingValveKv('VALVE_BUTTERFLY', '8"', undefined, 90, maplefCatalog)).toBe(2680);
    expect(getButterflyValveKv('4"', 90, maplefCatalog)).toBe(513);
    expect(getButterflyValveKv('4"', 70, maplefCatalog)).toBe(311);
    expect(getButterflyValveKv('4"', 50, maplefCatalog)).toBe(119);
    expect(getButterflyValveKv('24"', 80, maplefCatalog)).toBe(33535);
    expect(getButterflyValveKv('24"', 90, maplefCatalog)).toBe(36851);
    expect(
      getDefaultFittingValveKv('VALVE_LIFT_CHECK', '8"', 'WAFER_TILTING_DISC', 90, maplefCatalog),
    ).toBe(1432);
    expect(getDefaultFittingValveKv('Y_STRAINER_K', '4"', undefined, 90, maplefCatalog)).toBe(245);

    const pipeDim8 = getPipeDimension('CS_SEAMLESS_A106_SCH40', '8"')!;
    const bfvRes = calculateFitting(
      {
        id: 'bfv-8',
        name: 'BFV',
        quantity: 1,
        type: 'VALVE_BUTTERFLY',
        connectionMode: 'AUTO',
        geometry: {},
      },
      '8"',
      'CS_SEAMLESS_A106_SCH40',
      2.0,
      fluid,
    );
    expect(bfvRes.resolvedLossMode).toBe('KV');
    expect(bfvRes.autoKv).toBe(2675);
    expect(bfvRes.effectiveKv).toBe(2675);
    expect(bfvRes.isAutoKv).toBe(true);
    expect(bfvRes.kRefSection).toBeCloseTo(kvToKFactor(2675, pipeDim8.idMm), 10);

    // Crane publishes 90 deg full-open only -> 70 deg falls back safely to 90 deg (2675)
    const bfvCraneAngleFallback = calculateFitting(
      {
        id: 'bfv-8-70-crane',
        name: 'BFV 70 deg',
        quantity: 1,
        type: 'VALVE_BUTTERFLY',
        connectionMode: 'AUTO',
        geometry: { butterflyAngleDeg: 70 },
      },
      '8"',
      'CS_SEAMLESS_A106_SCH40',
      2.0,
      fluid,
    );
    expect(bfvCraneAngleFallback.effectiveKv).toBe(2675);
    expect(bfvCraneAngleFallback.velocityRefNote).toContain('90° open');

    // Manufacturers with published opening angles (e.g. Maplef) throttle at 70 deg (Kv = 1626 at 8")
    const bfvThrottled = calculateFitting(
      {
        id: 'bfv-8-70',
        name: 'BFV 70 deg',
        quantity: 1,
        type: 'VALVE_BUTTERFLY',
        connectionMode: 'AUTO',
        geometry: { butterflyAngleDeg: 70 },
      },
      '8"',
      'CS_SEAMLESS_A106_SCH40',
      2.0,
      fluid,
      undefined,
      maplefCatalog,
    );
    expect(bfvThrottled.effectiveKv).toBe(1626);
    expect(bfvThrottled.totalDpPa).toBeGreaterThan(bfvRes.totalDpPa * 2.5);

    // Linked DRV Balancing Valve with kvOverride=null updates live when parent pipe resizes;
    // manual DRV Balancing Valve with kvOverride=120 stays fixed.
    const base = createDefaultProject();
    expect(base.fluid).toEqual({ mode: 'PURE_WATER', temperatureC: 7.0 });
    expect(base.kvCatalog).toEqual({ preset: 'CRANE', overrides: {} });
    const state: ProjectState = {
      ...base,
      items: [
        {
          kind: 'PIPE',
          id: 'p1',
          refName: '1P',
          name: 'Main',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '4"',
          flowM3s: 0.015,
          lengthM: 20,
        },
        {
          kind: 'FITTING',
          id: 'drv-auto',
          refName: '1F',
          name: 'DRV Auto',
          quantity: 1,
          parentId: 'p1',
          flowM3s: 0.015,
          nps: '4"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'VALVE_BALANCING_DRV',
          connectionMode: 'AUTO',
          geometry: {},
          lossMode: 'KV',
          kvOverride: null,
        },
        {
          kind: 'FITTING',
          id: 'drv-manual',
          refName: '2F',
          name: 'DRV Manual',
          quantity: 1,
          parentId: 'p1',
          flowM3s: 0.015,
          nps: '4"',
          materialId: 'CS_SEAMLESS_A106_SCH40',
          type: 'VALVE_BALANCING_DRV',
          connectionMode: 'AUTO',
          geometry: {},
          lossMode: 'KV',
          kvOverride: 120,
        },
      ],
    };

    const res4 = calculateWorkspace(state);
    const auto4 = res4.items.find((i) => i.itemId === 'drv-auto') as WorkspaceFittingResult;
    const man4 = res4.items.find((i) => i.itemId === 'drv-manual') as WorkspaceFittingResult;
    expect(auto4.effectiveKv).toBe(146);
    expect(man4.effectiveKv).toBe(120);

    const resized = projectReducer(state, {
      type: 'UPDATE_ITEM',
      itemId: 'p1',
      patch: { nps: '6"' },
    });
    const res6 = calculateWorkspace(resized);
    const auto6 = res6.items.find((i) => i.itemId === 'drv-auto') as WorkspaceFittingResult;
    const man6 = res6.items.find((i) => i.itemId === 'drv-manual') as WorkspaceFittingResult;
    expect(auto6.effectiveKv).toBe(380);
    expect(man6.effectiveKv).toBe(120);

    // Switching catalog preset to MAPLEF updates auto-selected DRV Kv live while preserving manual override
    const switchedToMaplef = projectReducer(resized, {
      type: 'SET_KV_CATALOG',
      kvCatalog: maplefCatalog,
    });
    const res6Maplef = calculateWorkspace(switchedToMaplef);
    const auto6Maplef = res6Maplef.items.find((i) => i.itemId === 'drv-auto') as WorkspaceFittingResult;
    const man6Maplef = res6Maplef.items.find((i) => i.itemId === 'drv-manual') as WorkspaceFittingResult;
    expect(auto6Maplef.effectiveKv).toBe(476);
    expect(man6Maplef.effectiveKv).toBe(120);

    // Auto-migration of legacy saved V2 Equipment items (CONTROL_VALVE, BALANCING_VALVE, STRAINER, FLEX_CONNECTOR)
    const legacySavedPayload = {
      ...base,
      items: [
        ...base.items,
        {
          kind: 'EQUIPMENT',
          id: 'leg-cv',
          refName: '',
          name: 'Legacy Ctrl',
          category: 'CONTROL_VALVE',
          quantity: 1,
          parentId: 'pipe-1',
          flowM3s: 0.012,
          nps: '4"',
          mode: 'CV',
          cv: 180,
        },
        {
          kind: 'EQUIPMENT',
          id: 'leg-drv',
          refName: '',
          name: 'Legacy DRV',
          category: 'BALANCING_VALVE',
          quantity: 1,
          parentId: 'pipe-1',
          flowM3s: 0.012,
          nps: '4"',
          mode: 'KV',
          kv: 213,
          autoKv: true,
        },
        {
          kind: 'EQUIPMENT',
          id: 'leg-str',
          refName: '',
          name: 'Legacy Fouled Strainer',
          category: 'STRAINER',
          quantity: 1,
          parentId: 'pipe-1',
          flowM3s: 0.012,
          nps: '4"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 14000,
        },
        {
          kind: 'EQUIPMENT',
          id: 'leg-flex',
          refName: '',
          name: 'Legacy Flex',
          category: 'FLEX_CONNECTOR',
          quantity: 2,
          parentId: 'pipe-1',
          flowM3s: 0.012,
          nps: '4"',
          mode: 'DATASHEET_DP',
          datasheetDpPa: 1500,
        },
      ],
    };
    const migrated = validateAndNormalizeProject(legacySavedPayload);
    expect(migrated.ok).toBe(true);
    if (migrated.ok) {
      const cvItem = migrated.state.items.find((it) => it.id === 'leg-cv');
      const drvItem = migrated.state.items.find((it) => it.id === 'leg-drv');
      const strItem = migrated.state.items.find((it) => it.id === 'leg-str');
      const flexItem = migrated.state.items.find((it) => it.id === 'leg-flex');
      expect(cvItem?.kind === 'FITTING' && cvItem.type === 'VALVE_CONTROL' && cvItem.lossMode === 'CV' && cvItem.cvOverride === 180).toBe(true);
      expect(drvItem?.kind === 'FITTING' && drvItem.type === 'VALVE_BALANCING_DRV' && drvItem.lossMode === 'KV' && drvItem.kvOverride === null).toBe(true);
      expect(strItem?.kind === 'FITTING' && strItem.type === 'Y_STRAINER_K' && strItem.lossMode === 'DATASHEET_DP' && strItem.dpOverridePa === 14000).toBe(true);
      expect(flexItem?.kind === 'FITTING' && flexItem.type === 'FLEX_CONNECTOR' && flexItem.lossMode === 'DATASHEET_DP' && flexItem.dpOverridePa === 1500).toBe(true);
    }
  });
});

describe('Normal Pipe Auto-Sizing, Custom Friction Limit & New Pipe Toggle', () => {
  const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });

  it('respects custom maxFrictionRatePaPerM and roughnessOverrideMm in autoSizePipeForFlow', () => {
    const flowM3s = 0.015; // 15 L/s -> 4" default at 400 Pa/m
    const standardNps = autoSizePipeForFlow(flowM3s, 'CS_SEAMLESS_A106_SCH40', fluid, 'ANNUAL_4000H');
    expect(standardNps).toBe('4"');

    // Stricter friction cap (120 Pa/m) forces upsizing to 5"
    const strictNps = autoSizePipeForFlow(flowM3s, 'CS_SEAMLESS_A106_SCH40', fluid, 'ANNUAL_4000H', {
      maxFrictionRatePaPerM: 120,
    });
    expect(strictNps).toBe('5"');

    // Severe roughness override (e.g. heavily fouled 3 mm wall) at 400 Pa/m also forces upsizing
    const roughNps = autoSizePipeForFlow(flowM3s, 'CS_SEAMLESS_A106_SCH40', fluid, 'ANNUAL_4000H', {
      roughnessOverrideMm: 3.0,
    });
    expect(roughNps).toBe('5"');
  });

  it('round-trips frictionRateFromDisplay in SI and US units', () => {
    const paPerM = 250;
    expect(frictionRateFromDisplay(frictionRateToDisplay(paPerM, fluid.densityKgM3, 'SI'), fluid.densityKgM3, 'SI')).toBeCloseTo(paPerM, 10);
    expect(frictionRateFromDisplay(frictionRateToDisplay(paPerM, fluid.densityKgM3, 'US'), fluid.densityKgM3, 'US')).toBeCloseTo(paPerM, 10);
    expect(frictionRateFromDisplay(2.5, 0, 'US')).toBe(0);
  });

  it('AUTO_SIZE_PIPES resizes unfrozen pipes, skips frozen pipes, prevents no-op undo entries, and logs descriptive labels', () => {
    const base = createDefaultProject();
    const state: ProjectState = {
      ...base,
      pumpSettings: {
        ...base.pumpSettings,
        ashraeVelocityProfile: 'ANNUAL_4000H',
        autoSizeMaxFrictionPaPerM: null,
      },
      items: [
        {
          kind: 'PIPE',
          id: 'p-1',
          refName: 'P-1',
          name: 'Main Supply',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '2"', // undersized for 15 L/s
          flowM3s: 0.015,
          lengthM: 20,
          roughnessOverrideMm: null,
        },
        {
          kind: 'PIPE',
          id: 'p-2',
          refName: 'P-2',
          name: 'Frozen Branch',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '2"', // undersized, but frozen
          flowM3s: 0.015,
          lengthM: 10,
          roughnessOverrideMm: null,
          frozen: true,
        },
      ],
    };

    const next = projectReducer(state, { type: 'AUTO_SIZE_PIPES', itemIds: ['p-1', 'p-2'] });
    expect(next).not.toBe(state);
    expect(next.items[0].kind === 'PIPE' && next.items[0].nps).toBe('4"');
    expect(next.items[1].kind === 'PIPE' && next.items[1].nps).toBe('2"');
    expect(describeProjectAction(state, { type: 'AUTO_SIZE_PIPES', itemIds: ['p-1', 'p-2'] }, next)).toBe(
      'Auto-sized Main Supply',
    );

    // Repeating AUTO_SIZE_PIPES when already optimal returns exact same state (no-op)
    const noop = projectReducer(next, { type: 'AUTO_SIZE_PIPES', itemIds: ['p-1', 'p-2'] });
    expect(noop).toBe(next);

    // History reducer does not push duplicate entry on no-op
    const h0 = createInitialHistoryState(state);
    const h1 = projectHistoryReducer(h0, { type: 'AUTO_SIZE_PIPES', itemIds: ['p-1', 'p-2'] });
    expect(h1.past).toHaveLength(1);
    const h2 = projectHistoryReducer(h1, { type: 'AUTO_SIZE_PIPES', itemIds: ['p-1', 'p-2'] });
    expect(h2.past).toHaveLength(1);
  });

  it('SET_AUTO_SIZE_NEW_PIPES defaults off and auto-sizes newly created pipes only when enabled', () => {
    const base = createDefaultProject();
    expect(Boolean(base.autoSizeNewPipes)).toBe(false);

    const stateUndersizedPrev: ProjectState = {
      ...base,
      items: [
        {
          kind: 'PIPE',
          id: 'p-prev',
          refName: 'P-1',
          name: 'Header',
          quantity: 1,
          materialId: 'CS_SEAMLESS_A106_SCH40',
          nps: '2"',
          flowM3s: 0.015,
          lengthM: 15,
          roughnessOverrideMm: null,
        },
      ],
    };

    // When OFF, inherits nearest pipe NPS ('2"')
    const pipeWhenOff = createNewPipeItem(stateUndersizedPrev, 'p-prev', 'p-new-off');
    expect(pipeWhenOff.nps).toBe('2"');

    // When ON, auto-sizes using inherited flow (0.015 m3/s -> '4"')
    const enabledState = projectReducer(stateUndersizedPrev, {
      type: 'SET_AUTO_SIZE_NEW_PIPES',
      enabled: true,
    });
    expect(enabledState.autoSizeNewPipes).toBe(true);
    const pipeWhenOn = createNewPipeItem(enabledState, 'p-prev', 'p-new-on');
    expect(pipeWhenOn.nps).toBe('4"');
  });
});
