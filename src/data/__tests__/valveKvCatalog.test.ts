import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KV_CATALOG_CONFIG,
  type KvCatalogConfig,
  type KvManufacturerId,
  type ProjectState,
} from '../../types';
import {
  DEFAULT_CHW_TEMP_C,
  KV_CATALOG_TABLES,
  KV_MANUFACTURERS,
  KV_MANUFACTURER_MAP,
  KV_VALVE_CATEGORIES,
  createDefaultProject,
  getAvailableButterflyAngles,
  getButterflyValveKv,
  getDefaultFittingValveKv,
  lookupExactButterflyAngleKv,
  lookupManufacturerCategoryKv,
  resolveCategoryValveKv,
  resolveFittingValveKv,
} from '../index';
import { calculateFitting, getCraneFT, resolveFluid } from '../../engine';
import {
  DIRTY_STATE_STORAGE_KEY,
  buildProjectFilename,
  loadDirtyStateFromStorage,
  parseProjectJson,
  projectReducer,
  saveDirtyStateToStorage,
  validateAndNormalizeProject,
} from '../../state';

describe('Valve Kv Catalog, 7 Manufacturers, Crane Fallback & v1.1.0 Defaults', () => {
  it('defines all 7 manufacturers, 5 valve/strainer categories, and defaults to CRANE and 7.0 C', () => {
    const expectedIds: KvManufacturerId[] = [
      'CRANE',
      'MAPLEF',
      'HERZ',
      'DANFOSS',
      'IMI_TA',
      'OVENTROP',
      'BRAY',
    ];

    expect(KV_MANUFACTURERS).toHaveLength(7);
    expect(KV_MANUFACTURERS.map((m) => m.id)).toEqual(expectedIds);
    for (const id of expectedIds) {
      expect(KV_MANUFACTURER_MAP[id]).toBeDefined();
      expect(KV_CATALOG_TABLES[id]).toBeDefined();
    }

    expect(KV_VALVE_CATEGORIES.map((c) => c.id)).toEqual([
      'VALVE_BALANCING_DRV',
      'VALVE_BUTTERFLY',
      'VALVE_BALL',
      'VALVE_LIFT_CHECK',
      'Y_STRAINER_K',
    ]);

    expect(DEFAULT_KV_CATALOG_CONFIG.preset).toBe('CRANE');
    expect(DEFAULT_KV_CATALOG_CONFIG.overrides).toEqual({});
    expect(DEFAULT_CHW_TEMP_C).toBe(7.0);

    const defProject = createDefaultProject();
    expect(defProject.fluid).toEqual({ mode: 'PURE_WATER', temperatureC: 7.0 });
    expect(defProject.kvCatalog).toEqual({ preset: 'CRANE', overrides: {} });
  });

  it('provides manufacturer-specific Kv data across all 7 manufacturers', () => {
    // 1. CRANE
    expect(lookupManufacturerCategoryKv('CRANE', 'VALVE_BALANCING_DRV', '4"')).toBe(146);
    expect(lookupManufacturerCategoryKv('CRANE', 'VALVE_BUTTERFLY', '6"', 90)).toBe(1347);
    expect(lookupManufacturerCategoryKv('CRANE', 'VALVE_LIFT_CHECK', '6"')).toBe(688);
    expect(lookupManufacturerCategoryKv('CRANE', 'Y_STRAINER_K', '4"')).toBe(180);
    expect(lookupManufacturerCategoryKv('CRANE', 'VALVE_BALL', '2"')).toBeUndefined();

    // 2. MAPLEF
    expect(lookupManufacturerCategoryKv('MAPLEF', 'VALVE_BALANCING_DRV', '4"')).toBe(213);
    expect(lookupManufacturerCategoryKv('MAPLEF', 'VALVE_BUTTERFLY', '24"', 90)).toBe(36851);
    expect(lookupManufacturerCategoryKv('MAPLEF', 'VALVE_BALL', '2"')).toBe(420);
    expect(lookupManufacturerCategoryKv('MAPLEF', 'VALVE_LIFT_CHECK', '20"')).toBe(11415);
    expect(lookupManufacturerCategoryKv('MAPLEF', 'Y_STRAINER_K', '14"')).toBe(2700);

    // 3. HERZ
    expect(lookupManufacturerCategoryKv('HERZ', 'VALVE_BALANCING_DRV', '2"')).toBe(35.26);
    expect(lookupManufacturerCategoryKv('HERZ', 'VALVE_BUTTERFLY', '4"', 90)).toBe(660);
    expect(lookupManufacturerCategoryKv('HERZ', 'Y_STRAINER_K', '4"')).toBe(197);

    // 4. DANFOSS (90 deg full-open only for butterfly; no partial-angle interpolation)
    expect(lookupManufacturerCategoryKv('DANFOSS', 'VALVE_BALANCING_DRV', '4"')).toBe(200);
    expect(lookupManufacturerCategoryKv('DANFOSS', 'VALVE_BUTTERFLY', '6"', 90)).toBe(2500);
    expect(lookupExactButterflyAngleKv('DANFOSS', '6"', 70)).toBeUndefined();
    expect(lookupExactButterflyAngleKv('CRANE', '6"', 70)).toBeUndefined();
    expect(lookupExactButterflyAngleKv('HERZ', '6"', 70)).toBeUndefined();
    expect(getAvailableButterflyAngles({ preset: 'CRANE', overrides: {} })).toEqual([90]);
    expect(getAvailableButterflyAngles({ preset: 'HERZ', overrides: {} })).toEqual([90]);
    expect(getAvailableButterflyAngles({ preset: 'DANFOSS', overrides: {} })).toEqual([90]);
    expect(getAvailableButterflyAngles({ preset: 'MAPLEF', overrides: {} })).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80, 90,
    ]);
    expect(getAvailableButterflyAngles({ preset: 'BRAY', overrides: {} })).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80, 90,
    ]);
    expect(lookupManufacturerCategoryKv('DANFOSS', 'VALVE_BALL', '2"')).toBe(243);
    expect(lookupManufacturerCategoryKv('DANFOSS', 'VALVE_LIFT_CHECK', '6"')).toBe(458);
    expect(lookupManufacturerCategoryKv('DANFOSS', 'Y_STRAINER_K', '6"')).toBe(526);

    // 5. IMI_TA
    expect(lookupManufacturerCategoryKv('IMI_TA', 'VALVE_BALANCING_DRV', '4"')).toBe(185);
    expect(lookupManufacturerCategoryKv('IMI_TA', 'VALVE_BALANCING_DRV', '12"')).toBe(1450);

    // 6. OVENTROP
    expect(lookupManufacturerCategoryKv('OVENTROP', 'VALVE_BALANCING_DRV', '2"')).toBe(38.78);
    expect(lookupManufacturerCategoryKv('OVENTROP', 'VALVE_BALL', '2"')).toBe(178);
    expect(lookupManufacturerCategoryKv('OVENTROP', 'Y_STRAINER_K', '6"')).toBe(780);

    // 7. BRAY (converted from Cv / 1.156, up to 20")
    expect(lookupManufacturerCategoryKv('BRAY', 'VALVE_BUTTERFLY', '6"', 90)).toBe(1600.3);
    expect(lookupManufacturerCategoryKv('BRAY', 'VALVE_BUTTERFLY', '16"', 90)).toBe(12081.3);
    expect(lookupManufacturerCategoryKv('BRAY', 'VALVE_BUTTERFLY', '20"', 90)).toBe(19324.4);
  });

  it('supports per-valve overrides and automatic Crane fallback when a category or size is missing', () => {
    const imiConfig: KvCatalogConfig = { preset: 'IMI_TA', overrides: {} };
    // IMI_TA publishes DRV directly
    const imiDrv = resolveCategoryValveKv('VALVE_BALANCING_DRV', '4"', imiConfig);
    expect(imiDrv.kv).toBe(185);
    expect(imiDrv.requestedManufacturer).toBe('IMI_TA');
    expect(imiDrv.resolvedManufacturer).toBe('IMI_TA');
    expect(imiDrv.usedCraneFallback).toBe(false);

    // IMI_TA does not publish Butterfly, Wafer Check, or Y-Strainer -> falls back to CRANE
    const imiBfv = resolveCategoryValveKv('VALVE_BUTTERFLY', '6"', imiConfig, 90);
    expect(imiBfv.kv).toBe(1347);
    expect(imiBfv.requestedManufacturer).toBe('IMI_TA');
    expect(imiBfv.resolvedManufacturer).toBe('CRANE');
    expect(imiBfv.usedCraneFallback).toBe(true);

    const imiStrainer = resolveCategoryValveKv('Y_STRAINER_K', '4"', imiConfig);
    expect(imiStrainer.kv).toBe(180);
    expect(imiStrainer.resolvedManufacturer).toBe('CRANE');
    expect(imiStrainer.usedCraneFallback).toBe(true);

    const imiCheck = resolveCategoryValveKv('VALVE_LIFT_CHECK', '6"', imiConfig);
    expect(imiCheck.kv).toBe(688);
    expect(imiCheck.resolvedManufacturer).toBe('CRANE');
    expect(imiCheck.usedCraneFallback).toBe(true);

    // HERZ: Y-Strainer covered up to DN200 (8"); 10" falls back to CRANE
    const herzConfig: KvCatalogConfig = { preset: 'HERZ', overrides: {} };
    const herzStrainer10 = resolveCategoryValveKv('Y_STRAINER_K', '10"', herzConfig);
    expect(herzStrainer10.kv).toBe(901);
    expect(herzStrainer10.requestedManufacturer).toBe('HERZ');
    expect(herzStrainer10.resolvedManufacturer).toBe('CRANE');
    expect(herzStrainer10.usedCraneFallback).toBe(true);

    // HERZ Ball & Wafer Check: Wafer Check falls back to CRANE; Ball is undefined in both HERZ & CRANE
    const herzCheck = resolveCategoryValveKv('VALVE_LIFT_CHECK', '6"', herzConfig);
    expect(herzCheck.kv).toBe(688);
    expect(herzCheck.resolvedManufacturer).toBe('CRANE');
    expect(herzCheck.usedCraneFallback).toBe(true);

    const herzBall = resolveCategoryValveKv('VALVE_BALL', '2"', herzConfig);
    expect(herzBall.kv).toBeUndefined();
    expect(herzBall.usedCraneFallback).toBe(false);

    // Per-valve overrides take precedence over global preset
    const mixedConfig: KvCatalogConfig = {
      preset: 'IMI_TA',
      overrides: {
        VALVE_BUTTERFLY: 'BRAY',
        VALVE_BALL: 'DANFOSS',
        Y_STRAINER_K: 'OVENTROP',
      },
    };
    expect(getDefaultFittingValveKv('VALVE_BALANCING_DRV', '4"', undefined, 90, mixedConfig)).toBe(185);
    expect(getButterflyValveKv('16"', 90, mixedConfig)).toBe(12081.3);
    expect(getDefaultFittingValveKv('VALVE_BALL', '2"', undefined, 90, mixedConfig)).toBe(243);
    expect(getDefaultFittingValveKv('Y_STRAINER_K', '6"', undefined, 90, mixedConfig)).toBe(780);
    // Oventrop strainer ends at 8" -> 10" override falls back to CRANE
    const ovStrainer10 = resolveFittingValveKv('Y_STRAINER_K', '10"', mixedConfig);
    expect(ovStrainer10.kv).toBe(901);
    expect(ovStrainer10.requestedManufacturer).toBe('OVENTROP');
    expect(ovStrainer10.resolvedManufacturer).toBe('CRANE');
    expect(ovStrainer10.usedCraneFallback).toBe(true);

    // CRANE ball valve returns undefined so engine uses Crane TP-410 K = 3 * f_T
    const fluid = resolveFluid({ mode: 'PURE_WATER', temperatureC: 7.0 });
    expect(getDefaultFittingValveKv('VALVE_BALL', '2"', undefined, 90, DEFAULT_KV_CATALOG_CONFIG)).toBeUndefined();
    const craneBallRes = calculateFitting(
      {
        id: 'ball-2',
        name: 'Ball Valve',
        quantity: 1,
        type: 'VALVE_BALL',
        connectionMode: 'AUTO',
        geometry: {},
      },
      '2"',
      'CS_SEAMLESS_A106_SCH40',
      1.15,
      fluid,
      undefined,
      DEFAULT_KV_CATALOG_CONFIG,
    );
    expect(craneBallRes.autoKv).toBeUndefined();
    expect(craneBallRes.resolvedLossMode).toBe('K');
    expect(craneBallRes.leOverD).toBe(3);
    expect(craneBallRes.kRefSection).toBeCloseTo(3 * getCraneFT('2"'), 12);

    // Overriding VALVE_BALL to DANFOSS switches engine resolution to KV mode
    const danfossBallRes = calculateFitting(
      {
        id: 'ball-2-danfoss',
        name: 'Danfoss Ball Valve',
        quantity: 1,
        type: 'VALVE_BALL',
        connectionMode: 'AUTO',
        geometry: {},
      },
      '2"',
      'CS_SEAMLESS_A106_SCH40',
      1.15,
      fluid,
      undefined,
      mixedConfig,
    );
    expect(danfossBallRes.resolvedLossMode).toBe('KV');
    expect(danfossBallRes.autoKv).toBe(243);
    expect(danfossBallRes.effectiveKv).toBe(243);
  });

  it('LOAD_PROJECT preserves current state.theme while loading metadata, settings, kvCatalog, and items', () => {
    const currentBase = createDefaultProject();
    const currentState: ProjectState = {
      ...currentBase,
      theme: 'dark-ocean',
      metadata: {
        ...currentBase.metadata,
        companyName: 'Local Firm Ltd.',
      },
    };

    const incomingBase = createDefaultProject();
    const incomingProject: ProjectState = {
      ...incomingBase,
      theme: 'light-forest',
      unitSystem: 'US',
      siFlowUnit: 'm3/h',
      siPressureUnit: 'bar',
      fluid: { mode: 'PURE_WATER', temperatureC: 12.0 },
      linkParentChildQuantity: true,
      autoSizeNewPipes: true,
      kvCatalog: {
        preset: 'DANFOSS',
        overrides: {
          VALVE_BUTTERFLY: 'BRAY',
          VALVE_BALANCING_DRV: 'IMI_TA',
        },
      },
      metadata: {
        ...incomingBase.metadata,
        projectName: 'Loaded Tower CHWP',
        projectNumber: 'T-204',
        systemTag: 'CHWP-02',
        engineer: 'Eng. Test',
        companyName: 'Project Engineering Corp',
      },
      pumpSettings: {
        ...incomingBase.pumpSettings,
        safetyFactorPct: 15,
        pumpEfficiencyPct: 80,
      },
      items: [
        {
          kind: 'DIVIDER',
          id: 'div-loaded',
          title: 'Loaded Loop',
          color: 'emerald',
        },
        {
          kind: 'PIPE',
          id: 'pipe-loaded',
          refName: 'L-1',
          name: 'Loaded Header',
          quantity: 2,
          materialId: 'SS_304_316_SCH40S',
          nps: '6"',
          flowM3s: 0.03,
          lengthM: 45,
        },
      ],
    };

    const nextState = projectReducer(currentState, {
      type: 'LOAD_PROJECT',
      project: incomingProject,
    });

    // Preserves current UI theme
    expect(nextState.theme).toBe('dark-ocean');

    // Loads incoming project metadata, settings, kvCatalog, and items
    expect(nextState.metadata.projectName).toBe('Loaded Tower CHWP');
    expect(nextState.metadata.projectNumber).toBe('T-204');
    expect(nextState.metadata.systemTag).toBe('CHWP-02');
    expect(nextState.metadata.companyName).toBe('Project Engineering Corp');
    expect(nextState.unitSystem).toBe('US');
    expect(nextState.siFlowUnit).toBe('m3/h');
    expect(nextState.siPressureUnit).toBe('bar');
    expect(nextState.fluid).toEqual({ mode: 'PURE_WATER', temperatureC: 12.0 });
    expect(nextState.linkParentChildQuantity).toBe(true);
    expect(nextState.autoSizeNewPipes).toBe(true);
    expect(nextState.kvCatalog).toEqual({
      preset: 'DANFOSS',
      overrides: {
        VALVE_BUTTERFLY: 'BRAY',
        VALVE_BALANCING_DRV: 'IMI_TA',
      },
    });
    expect(nextState.pumpSettings.safetyFactorPct).toBe(15);
    expect(nextState.pumpSettings.pumpEfficiencyPct).toBe(80);
    expect(nextState.items).toHaveLength(2);
    expect(nextState.items[0].id).toBe('div-loaded');
    expect(nextState.items[1].id).toBe('pipe-loaded');
  });

  it('builds .headflow filenames and normalizes v1, legacy .headflow.json, and v2 payloads cleanly', () => {
    const base = createDefaultProject();
    base.metadata = {
      ...base.metadata,
      systemTag: 'CHWP / 01: Primary',
      dateIso: '2026-08-20',
    };
    const filename = buildProjectFilename(base);
    expect(filename).toBe('HeadFlow_Project_CHWP_01_Primary_2026-08-20.headflow');
    expect(filename.endsWith('.headflow')).toBe(true);

    // 1. V2 payload without kvCatalog or fluid.temperatureC defaults to CRANE and 7.0 C
    const v2LegacyJson = JSON.stringify({
      schemaVersion: 2,
      metadata: { projectName: 'Legacy V2 (.headflow.json)' },
      fluid: { mode: 'PURE_WATER' },
      items: [
        {
          kind: 'PIPE',
          id: 'p-1',
          refName: '',
          name: 'Main Pipe',
          quantity: 1,
          materialId: 'CS_ERW_A53_SCH40',
          nps: '4"',
          flowM3s: 0.015,
          lengthM: 25,
        },
      ],
    });
    const v2Parsed = parseProjectJson(v2LegacyJson);
    expect(v2Parsed.ok).toBe(true);
    if (v2Parsed.ok) {
      expect(v2Parsed.state.kvCatalog).toEqual({ preset: 'CRANE', overrides: {} });
      expect(v2Parsed.state.fluid).toEqual({ mode: 'PURE_WATER', temperatureC: 7.0 });
      expect(v2Parsed.state.defaultMaterialId).toBe('CS_SEAMLESS_A106_SCH40');
      expect(
        v2Parsed.state.items[0].kind === 'PIPE' && v2Parsed.state.items[0].materialId,
      ).toBe('CS_SEAMLESS_A106_SCH40');
    }

    // 2. V2 payload with valid & invalid kvCatalog entries sanitizes cleanly
    const v2CustomKv = validateAndNormalizeProject({
      ...base,
      kvCatalog: {
        preset: 'OVENTROP',
        overrides: {
          VALVE_BUTTERFLY: 'BRAY',
          VALVE_BALL: 'UNKNOWN_MFR',
        },
      },
    });
    expect(v2CustomKv.ok).toBe(true);
    if (v2CustomKv.ok) {
      expect(v2CustomKv.state.kvCatalog).toEqual({
        preset: 'OVENTROP',
        overrides: {
          VALVE_BUTTERFLY: 'BRAY',
        },
      });
    }

    // 3. Legacy v1 payload migrates to v2 with CRANE default kvCatalog
    const v1Legacy = validateAndNormalizeProject({
      schemaVersion: 1,
      metadata: {
        projectName: 'Legacy V1 Project',
        systemTag: 'CHWP-V1',
        dateIso: '2025-05-01',
      },
      unitSystem: 'SI',
      sections: [
        {
          id: 'sec-1',
          name: 'Plant Header',
          quantity: 1,
          materialId: 'CS_ERW_A53_SCH40',
          nps: '4"',
          flowM3s: 0.012,
          lengthM: 30,
          fittings: [
            {
              id: 'fit-1',
              name: '90 Elbow',
              quantity: 2,
              type: 'ELBOW_90_LR',
              connectionMode: 'AUTO',
              geometry: {},
            },
          ],
          equipment: [],
        },
      ],
    });
    expect(v1Legacy.ok).toBe(true);
    if (v1Legacy.ok) {
      expect(v1Legacy.state.schemaVersion).toBe(2);
      expect(v1Legacy.state.kvCatalog).toEqual({ preset: 'CRANE', overrides: {} });
      expect(v1Legacy.state.fluid).toEqual({ mode: 'PURE_WATER', temperatureC: 7.0 });
      expect(v1Legacy.state.items).toHaveLength(2);
      expect(v1Legacy.state.items[0].kind).toBe('PIPE');
      expect(v1Legacy.state.items[1].kind).toBe('FITTING');
    }
  });

  it('persists and loads dirty unsaved-changes flag safely in localStorage', () => {
    const store = new Map<string, string>();
    const origWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => {
            store.set(key, val);
          },
        },
      },
      configurable: true,
    });

    try {
      expect(loadDirtyStateFromStorage()).toBeNull();
      saveDirtyStateToStorage(true);
      expect(store.get(DIRTY_STATE_STORAGE_KEY)).toBe('1');
      expect(loadDirtyStateFromStorage()).toBe(true);
      saveDirtyStateToStorage(false);
      expect(store.get(DIRTY_STATE_STORAGE_KEY)).toBe('0');
      expect(loadDirtyStateFromStorage()).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: origWindow,
        configurable: true,
      });
    }
  });
});
