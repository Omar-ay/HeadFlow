import type {
  EquipmentCategory,
  EquipmentHookupKitSpec,
  EquipmentItem,
  FittingGeometry,
  FittingItem,
  FittingType,
  HookupKitId,
  KvCatalogConfig,
  NominalPipeSize,
  PipeMaterialId,
  WorkspaceEquipmentItem,
  WorkspaceFittingItem,
} from '../types';
import { getAvailableSizesForMaterial, getDnForNps } from './pipeDimensions';
import { getDefaultFittingValveKv } from './valveKvCatalog';

/**
 * ASHRAE / HVAC standard isolation valve sizing rule:
 * - NPS <= 2" (DN 50): Full-Port Ball Valve (VALVE_BALL)
 * - NPS >= 2-1/2" (DN 65): Concentric Butterfly Valve (VALVE_BUTTERFLY)
 */
export function resolveIsolationValveType(
  nps: NominalPipeSize,
): 'VALVE_BALL' | 'VALVE_BUTTERFLY' {
  return getDnForNps(nps) <= 50 ? 'VALVE_BALL' : 'VALVE_BUTTERFLY';
}

function resolveAdjacentNozzleNps(
  nps: NominalPipeSize,
  materialId: PipeMaterialId,
): NominalPipeSize {
  const sizes = getAvailableSizesForMaterial(materialId);
  const idx = sizes.indexOf(nps);
  if (idx > 0) {
    return sizes[idx - 1];
  }
  return sizes.length > 1 ? sizes[1] : nps;
}

export const EQUIPMENT_HOOKUP_KITS: readonly EquipmentHookupKitSpec[] = [
  {
    id: 'PUMP_CHW_HOOKUP',
    targetCategory: 'PUMP',
    name: 'Pump Hookup Kit',
    shortLabel: 'Pump Hookup Kit',
    description:
      'ASHRAE-standard Centrifugal CHW Pump suction & discharge trim assembly (Isolation Valves, Suction Y-Strainer, Flexible Connectors, Discharge NRV Check Valve, Discharge DRV Balancing Valve, plus optional Suction Reducer & Discharge Enlarger).',
    defaultTagPrefix: 'CHWP-01',
    standardBasis: 'ASHRAE HVAC Systems & Equipment Ch. 44 / Crane TP-410',
    items: [
      {
        id: 'iso-valves',
        kind: 'FITTING',
        label: '2x Isolation Valves (Suction & Discharge)',
        nameSuffix: 'Isolation Valve (Suction & Discharge)',
        location: 'SUCTION_AND_DISCHARGE',
        quantity: 2,
        fittingType: 'AUTO_ISOLATION_VALVE',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected by pipe size: Butterfly Valve >= DN 65 (2-1/2"), Full-Port Ball Valve <= DN 50 (2"). Crane TP-410 K computed automatically.',
        standardRefId: 'CRANE-TP410-VALVES',
      },
      {
        id: 'y-strainer',
        kind: 'FITTING',
        label: '1x Y-Strainer (Suction)',
        nameSuffix: 'Y-Strainer (Suction)',
        location: 'SUCTION',
        quantity: 1,
        fittingType: 'Y_STRAINER_K',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Clean basket K = 250·f_T computed automatically. For final CHWP sizing, consider replacing with manufacturer fouled (50% clogged) datasheet ΔP.',
        standardRefId: 'CRANE-TP410-STRAINER',
      },
      {
        id: 'flex-connectors',
        kind: 'FITTING',
        label: '2x Flexible Connectors (Suction & Discharge)',
        nameSuffix: 'Flexible Connector (Suction & Discharge)',
        location: 'SUCTION_AND_DISCHARGE',
        quantity: 2,
        fittingType: 'FLEX_CONNECTOR',
        defaultLossMode: 'DATASHEET_DP',
        defaultDpPa: 0,
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'ACTION REQUIRED: Enter manufacturer submittal ΔP per connector (initialized to 0: zero assumed loss).',
        standardRefId: 'ASHRAE-S44-PUMPS',
      },
      {
        id: 'nrv-check',
        kind: 'FITTING',
        label: '1x NRV Check Valve (Discharge)',
        nameSuffix: 'NRV Check Valve (Discharge)',
        location: 'DISCHARGE',
        quantity: 1,
        fittingType: 'VALVE_LIFT_CHECK',
        defaultGeometry: { liftCheckStyle: 'WAFER_TILTING_DISC' },
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Non-return tilting-disc / wafer check valve on pump discharge (Auto Kv computed automatically).',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'drv-balancing',
        kind: 'FITTING',
        label: '1x DRV Balancing Valve (Discharge)',
        nameSuffix: 'DRV Balancing Valve (Discharge)',
        location: 'DISCHARGE',
        quantity: 1,
        fittingType: 'VALVE_BALANCING_DRV',
        defaultLossMode: 'KV',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected full-open DRV Kv by pipe size (editable). Verify against approved valve submittal.',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'suction-reducer',
        kind: 'FITTING',
        label: '1x Suction Concentric Reducer (Optional)',
        nameSuffix: 'Suction Concentric Reducer',
        location: 'SUCTION',
        quantity: 1,
        fittingType: 'REDUCER_GRADUAL',
        defaultGeometry: { thetaDeg: 30 },
        mandatory: false,
        defaultEnabled: false,
        notes:
          'Optional transition from suction header size to pump suction nozzle. Verify connected nozzle NPS and cone angle.',
        standardRefId: 'CRANE-TP410-RED-ENL',
      },
      {
        id: 'discharge-enlarger',
        kind: 'FITTING',
        label: '1x Discharge Concentric Enlarger (Optional)',
        nameSuffix: 'Discharge Concentric Enlarger',
        location: 'DISCHARGE',
        quantity: 1,
        fittingType: 'ENLARGER_GRADUAL',
        defaultGeometry: { thetaDeg: 30 },
        mandatory: false,
        defaultEnabled: false,
        notes:
          'Optional transition from pump discharge nozzle to discharge header size. Verify connected nozzle NPS and cone angle.',
        standardRefId: 'CRANE-TP410-RED-ENL',
      },
    ],
  },
  {
    id: 'FAHU_CHW_HOOKUP',
    targetCategory: 'FAHU',
    name: 'FAHU Standard CHW Hookup Kit',
    shortLabel: 'FAHU Hookup Kit',
    description:
      'ASHRAE-standard Fresh Air Handling Unit chilled water coil supply & return valve/fitting assembly (Isolation Valves, DRV Balancing Valve, Flexible Connectors, Y-Strainer, and Mandatory 2-Way Motorized Control Valve).',
    defaultTagPrefix: 'FAHU-01',
    standardBasis: 'ASHRAE Standard 90.1 / ASHRAE HVAC Systems & Equipment Ch. 13 & Crane TP-410',
    items: [
      {
        id: 'iso-valves',
        kind: 'FITTING',
        label: '2x Isolation Valves (Supply & Return)',
        nameSuffix: 'Isolation Valve (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'AUTO_ISOLATION_VALVE',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected by pipe size: Butterfly Valve >= DN 65 (2-1/2"), Full-Port Ball Valve <= DN 50 (2"). Crane TP-410 K computed automatically.',
        standardRefId: 'CRANE-TP410-VALVES',
      },
      {
        id: 'y-strainer',
        kind: 'FITTING',
        label: '1x Y-Strainer (Supply Inlet)',
        nameSuffix: 'Y-Strainer (Supply)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'Y_STRAINER_K',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Clean basket K = 250·f_T computed automatically. For final CHWP sizing, consider replacing with manufacturer fouled (50% clogged) datasheet ΔP.',
        standardRefId: 'CRANE-TP410-STRAINER',
      },
      {
        id: 'drv-balancing',
        kind: 'FITTING',
        label: '1x DRV Balancing Valve (Supply)',
        nameSuffix: 'DRV Balancing Valve (Supply)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'VALVE_BALANCING_DRV',
        defaultLossMode: 'KV',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected full-open DRV Kv by pipe size (editable). Verify against approved valve submittal.',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'flex-connectors',
        kind: 'FITTING',
        label: '2x Flexible Connectors (Supply & Return)',
        nameSuffix: 'Flexible Connector (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'FLEX_CONNECTOR',
        defaultLossMode: 'DATASHEET_DP',
        defaultDpPa: 0,
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'ACTION REQUIRED: Enter manufacturer submittal ΔP per connector (initialized to 0: zero assumed loss).',
        standardRefId: 'ASHRAE-S44-PUMPS',
      },
      {
        id: 'control-valve',
        kind: 'FITTING',
        label: '1x Motorized 2-Way Control Valve (Mandatory)',
        nameSuffix: 'Motorized 2-Way Control Valve',
        location: 'RETURN',
        quantity: 1,
        fittingType: 'VALVE_CONTROL',
        defaultLossMode: 'KV',
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Mandatory per ASHRAE 90.1 / Ch. 13. ACTION REQUIRED: Enter manufacturer submittal Kv/Cv or ΔP (initialized to 0: zero assumed loss).',
        standardRefId: 'ISA-IEC-CVKV',
      },
    ],
  },
  {
    id: 'AHU_CHW_HOOKUP',
    targetCategory: 'AHU',
    name: 'AHU Standard CHW Hookup Kit',
    shortLabel: 'AHU Hookup Kit',
    description:
      'ASHRAE-standard Air Handling Unit chilled water coil supply & return valve/fitting assembly (Isolation Valves, DRV Balancing Valve, Flexible Connectors, Y-Strainer, and Mandatory 2-Way Motorized Control Valve).',
    defaultTagPrefix: 'AHU-01',
    standardBasis: 'ASHRAE Standard 90.1 / ASHRAE HVAC Systems & Equipment Ch. 13 & Crane TP-410',
    items: [
      {
        id: 'iso-valves',
        kind: 'FITTING',
        label: '2x Isolation Valves (Supply & Return)',
        nameSuffix: 'Isolation Valve (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'AUTO_ISOLATION_VALVE',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected by pipe size: Butterfly Valve >= DN 65 (2-1/2"), Full-Port Ball Valve <= DN 50 (2"). Crane TP-410 K computed automatically.',
        standardRefId: 'CRANE-TP410-VALVES',
      },
      {
        id: 'y-strainer',
        kind: 'FITTING',
        label: '1x Y-Strainer (Supply Inlet)',
        nameSuffix: 'Y-Strainer (Supply)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'Y_STRAINER_K',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Clean basket K = 250·f_T computed automatically. For final CHWP sizing, consider replacing with manufacturer fouled (50% clogged) datasheet ΔP.',
        standardRefId: 'CRANE-TP410-STRAINER',
      },
      {
        id: 'drv-balancing',
        kind: 'FITTING',
        label: '1x DRV Balancing Valve (Supply)',
        nameSuffix: 'DRV Balancing Valve (Supply)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'VALVE_BALANCING_DRV',
        defaultLossMode: 'KV',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected full-open DRV Kv by pipe size (editable). Verify against approved valve submittal.',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'flex-connectors',
        kind: 'FITTING',
        label: '2x Flexible Connectors (Supply & Return)',
        nameSuffix: 'Flexible Connector (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'FLEX_CONNECTOR',
        defaultLossMode: 'DATASHEET_DP',
        defaultDpPa: 0,
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'ACTION REQUIRED: Enter manufacturer submittal ΔP per connector (initialized to 0: zero assumed loss).',
        standardRefId: 'ASHRAE-S44-PUMPS',
      },
      {
        id: 'control-valve',
        kind: 'FITTING',
        label: '1x Motorized 2-Way Control Valve (Mandatory)',
        nameSuffix: 'Motorized 2-Way Control Valve',
        location: 'RETURN',
        quantity: 1,
        fittingType: 'VALVE_CONTROL',
        defaultLossMode: 'KV',
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Mandatory per ASHRAE 90.1 / Ch. 13. ACTION REQUIRED: Enter manufacturer submittal Kv/Cv or ΔP (initialized to 0: zero assumed loss).',
        standardRefId: 'ISA-IEC-CVKV',
      },
    ],
  },
  {
    id: 'HEX_CHW_HOOKUP',
    targetCategory: 'HEX',
    name: 'HEX Standard CHW Hookup Kit',
    shortLabel: 'HEX Hookup Kit',
    description:
      'ASHRAE-standard Plate Heat Exchanger (HEX) chilled water hookup assembly (Isolation Valves, DRV Balancing Valve, Flexible Connectors, Mandatory Plate-Protection Y-Strainer, plus toggleable Motorized 2-Way Control Valve and Check Valve).',
    defaultTagPrefix: 'HEX-01',
    standardBasis: 'ASHRAE HVAC Systems & Equipment Ch. 13 & Ch. 44 / Crane TP-410',
    items: [
      {
        id: 'iso-valves',
        kind: 'FITTING',
        label: '2x Isolation Valves (Supply & Return)',
        nameSuffix: 'Isolation Valve (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'AUTO_ISOLATION_VALVE',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected by pipe size: Butterfly Valve >= DN 65 (2-1/2"), Full-Port Ball Valve <= DN 50 (2"). Crane TP-410 K computed automatically.',
        standardRefId: 'CRANE-TP410-VALVES',
      },
      {
        id: 'y-strainer',
        kind: 'FITTING',
        label: '1x Y-Strainer (Supply Inlet - Plate Protection)',
        nameSuffix: 'Y-Strainer (Supply Inlet)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'Y_STRAINER_K',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Mandatory to protect narrow plate heat exchanger channels. Clean basket K = 250·f_T computed automatically; verify against fouled datasheet ΔP.',
        standardRefId: 'CRANE-TP410-STRAINER',
      },
      {
        id: 'drv-balancing',
        kind: 'FITTING',
        label: '1x DRV Balancing Valve (Supply)',
        nameSuffix: 'DRV Balancing Valve (Supply)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'VALVE_BALANCING_DRV',
        defaultLossMode: 'KV',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected full-open DRV Kv by pipe size (editable). Verify against approved valve submittal.',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'flex-connectors',
        kind: 'FITTING',
        label: '2x Flexible Connectors (Supply & Return)',
        nameSuffix: 'Flexible Connector (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'FLEX_CONNECTOR',
        defaultLossMode: 'DATASHEET_DP',
        defaultDpPa: 0,
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'ACTION REQUIRED: Enter manufacturer submittal ΔP per connector (initialized to 0: zero assumed loss).',
        standardRefId: 'ASHRAE-S44-PUMPS',
      },
      {
        id: 'control-valve',
        kind: 'FITTING',
        label: '1x Motorized 2-Way Control Valve (Optional - Checked)',
        nameSuffix: 'Motorized 2-Way Control Valve',
        location: 'RETURN',
        quantity: 1,
        fittingType: 'VALVE_CONTROL',
        defaultLossMode: 'KV',
        requiresUserDatasheetInput: true,
        mandatory: false,
        defaultEnabled: true,
        notes:
          'ACTION REQUIRED: Enter manufacturer submittal Kv/Cv or ΔP (initialized to 0: zero assumed loss).',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'check-valve',
        kind: 'FITTING',
        label: '1x Check Valve (Optional - Unchecked)',
        nameSuffix: 'Check Valve (Return)',
        location: 'RETURN',
        quantity: 1,
        fittingType: 'VALVE_SWING_CHECK',
        defaultGeometry: { swingCheckStyle: 'STANDARD' },
        mandatory: false,
        defaultEnabled: false,
        notes:
          'Optional backflow prevention check valve (Crane TP-410 K = 100·f_T computed automatically; editable to Clearway or Wafer Check).',
        standardRefId: 'CRANE-TP410-VALVES',
      },
    ],
  },
  {
    id: 'CHILLER_EVAP_HOOKUP',
    targetCategory: 'CHILLER_EVAP',
    name: 'Chiller Evaporator Standard CHW Hookup Kit',
    shortLabel: 'Chiller Evap Hookup Kit',
    description:
      'ASHRAE-standard Chiller Evaporator chilled water hookup assembly (Isolation Valves, DRV Balancing Valve, Flexible Connectors, Mandatory Tube-Protection Y-Strainer, plus toggleable Motorized Isolation Valve and Wafer Check Valve).',
    defaultTagPrefix: 'CH-01',
    standardBasis: 'ASHRAE HVAC Systems & Equipment Ch. 43 & Ch. 44 / Crane TP-410',
    items: [
      {
        id: 'iso-valves',
        kind: 'FITTING',
        label: '2x Isolation Valves (Supply & Return)',
        nameSuffix: 'Isolation Valve (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'AUTO_ISOLATION_VALVE',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected by pipe size: Butterfly Valve >= DN 65 (2-1/2"), Full-Port Ball Valve <= DN 50 (2"). Crane TP-410 K computed automatically.',
        standardRefId: 'CRANE-TP410-VALVES',
      },
      {
        id: 'y-strainer',
        kind: 'FITTING',
        label: '1x Y-Strainer (Supply Inlet - Tube Protection)',
        nameSuffix: 'Y-Strainer (Evaporator Inlet)',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'Y_STRAINER_K',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Mandatory upstream of chiller evaporator to protect heat transfer tubes. Clean basket K = 250·f_T computed automatically; verify fouled datasheet ΔP.',
        standardRefId: 'CRANE-TP410-STRAINER',
      },
      {
        id: 'drv-balancing',
        kind: 'FITTING',
        label: '1x DRV Balancing / Flow-Measuring Valve',
        nameSuffix: 'DRV Balancing Valve (Outlet)',
        location: 'RETURN',
        quantity: 1,
        fittingType: 'VALVE_BALANCING_DRV',
        defaultLossMode: 'KV',
        mandatory: true,
        defaultEnabled: true,
        notes:
          'Auto-selected full-open DRV Kv by pipe size (editable). Verify against approved valve submittal.',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'flex-connectors',
        kind: 'FITTING',
        label: '2x Flexible Connectors (Supply & Return)',
        nameSuffix: 'Flexible Connector (Supply & Return)',
        location: 'SUPPLY_AND_RETURN',
        quantity: 2,
        fittingType: 'FLEX_CONNECTOR',
        defaultLossMode: 'DATASHEET_DP',
        defaultDpPa: 0,
        requiresUserDatasheetInput: true,
        mandatory: true,
        defaultEnabled: true,
        notes:
          'ACTION REQUIRED: Enter manufacturer submittal ΔP per connector (initialized to 0: zero assumed loss).',
        standardRefId: 'ASHRAE-S44-PUMPS',
      },
      {
        id: 'control-valve',
        kind: 'FITTING',
        label: '1x Motorized 2-Way Isolation Valve (Optional - Checked)',
        nameSuffix: 'Motorized 2-Way Isolation Valve',
        location: 'SUPPLY',
        quantity: 1,
        fittingType: 'VALVE_CONTROL',
        defaultLossMode: 'KV',
        requiresUserDatasheetInput: true,
        mandatory: false,
        defaultEnabled: true,
        notes:
          'Automated chiller staging isolation valve. ACTION REQUIRED: Enter manufacturer submittal Kv/Cv or ΔP (initialized to 0: zero assumed loss).',
        standardRefId: 'ISA-IEC-CVKV',
      },
      {
        id: 'check-valve',
        kind: 'FITTING',
        label: '1x Wafer Tilting-Disc Check Valve (Optional - Unchecked)',
        nameSuffix: 'Wafer Check Valve (Outlet)',
        location: 'RETURN',
        quantity: 1,
        fittingType: 'VALVE_LIFT_CHECK',
        defaultGeometry: { liftCheckStyle: 'WAFER_TILTING_DISC' },
        mandatory: false,
        defaultEnabled: false,
        notes:
          'Optional non-slam check valve for multi-chiller headers (Crane TP-410 40/30/20·f_T computed automatically).',
        standardRefId: 'CRANE-TP410-VALVES',
      },
    ],
  },
];

export const EQUIPMENT_HOOKUP_KIT_MAP: Record<HookupKitId, EquipmentHookupKitSpec> =
  Object.fromEntries(EQUIPMENT_HOOKUP_KITS.map((kit) => [kit.id, kit])) as Record<
    HookupKitId,
    EquipmentHookupKitSpec
  >;

export function getHookupKitForCategory(
  category: EquipmentCategory,
): EquipmentHookupKitSpec | undefined {
  return EQUIPMENT_HOOKUP_KITS.find((kit) => kit.targetCategory === category);
}

/**
 * Generates V2 flat workspace items (WorkspaceFittingItem | WorkspaceEquipmentItem)
 * for a chosen hookup kit, preserving kit order, setting parentId when linked, and strictly
 * initializing manufacturer-dependent equipment items to datasheetDpPa = 0 (ZERO ASSUMPTIONS).
 */
export function buildWorkspaceHookupKitItems(
  kitId: HookupKitId,
  tag: string,
  nps: NominalPipeSize,
  flowM3s: number,
  materialId: PipeMaterialId,
  parentId?: string | null,
  enabledItemIds?: ReadonlySet<string> | readonly string[],
  idFactory?: () => string,
  kvCatalog?: KvCatalogConfig,
): (WorkspaceFittingItem | WorkspaceEquipmentItem)[] {
  const kit = EQUIPMENT_HOOKUP_KIT_MAP[kitId];
  const resolvedTag = tag.trim() || kit.defaultTagPrefix;
  const enabledSet = enabledItemIds ? new Set(enabledItemIds) : null;
  const safeFlow = Math.max(0, Number.isFinite(flowM3s) ? flowM3s : 0);
  const resolvedParentId = parentId ?? null;
  let seq = 0;
  const nextId = () =>
    idFactory ? idFactory() : `kit-${kitId.toLowerCase()}-${Date.now()}-${++seq}`;

  const result: (WorkspaceFittingItem | WorkspaceEquipmentItem)[] = [];

  for (const item of kit.items) {
    const isIncluded = enabledSet ? enabledSet.has(item.id) : item.defaultEnabled;
    if (!isIncluded) continue;

    const itemName = `${resolvedTag} - ${item.nameSuffix}`;

    if (item.kind === 'FITTING') {
      const resolvedType: FittingType =
        item.fittingType === 'AUTO_ISOLATION_VALVE'
          ? resolveIsolationValveType(nps)
          : item.fittingType;

      const geometry: FittingGeometry = item.defaultGeometry ? { ...item.defaultGeometry } : {};
      if (
        (resolvedType === 'REDUCER_GRADUAL' ||
          resolvedType === 'REDUCER_SUDDEN' ||
          resolvedType === 'ENLARGER_GRADUAL' ||
          resolvedType === 'ENLARGER_SUDDEN') &&
        !geometry.otherNps
      ) {
        geometry.otherNps = resolveAdjacentNozzleNps(nps, materialId);
      }

      const lossMode = item.defaultLossMode;
      const autoDrvKv =
        resolvedType === 'VALVE_BALANCING_DRV'
          ? getDefaultFittingValveKv('VALVE_BALANCING_DRV', nps, undefined, 90, kvCatalog)
          : undefined;

      result.push({
        kind: 'FITTING',
        id: nextId(),
        refName: '',
        name: itemName,
        quantity: item.quantity,
        parentId: resolvedParentId,
        flowM3s: safeFlow,
        nps,
        materialId,
        type: resolvedType,
        connectionMode: 'AUTO',
        geometry,
        ...(lossMode ? { lossMode } : {}),
        kOverride: null,
        kvOverride: null,
        cvOverride: null,
        ...(item.defaultDpPa !== undefined ? { dpOverridePa: item.defaultDpPa } : {}),
        needsSubmittalInput: Boolean(
          item.requiresUserDatasheetInput &&
            !(resolvedType === 'VALVE_BALANCING_DRV' && autoDrvKv !== undefined),
        ),
        notes: item.notes,
      });
    } else {
      result.push({
        kind: 'EQUIPMENT',
        id: nextId(),
        refName: '',
        name: itemName,
        category: item.category,
        quantity: item.quantity,
        parentId: resolvedParentId,
        flowM3s: safeFlow,
        nps,
        mode: item.defaultMode,
        datasheetDpPa: 0,
        needsSubmittalInput: true,
        notes: item.notes,
      });
    }
  }

  return result;
}

/**
 * Legacy V1 helper retained for compatibility: generates FittingItem[] and EquipmentItem[].
 */
export function buildHookupKitItems(
  kitId: HookupKitId,
  equipmentTag: string,
  nps: NominalPipeSize,
  enabledItemIds?: ReadonlySet<string> | readonly string[],
  idFactory?: () => string,
  kvCatalog?: KvCatalogConfig,
): { fittings: FittingItem[]; equipment: EquipmentItem[] } {
  const flat = buildWorkspaceHookupKitItems(
    kitId,
    equipmentTag,
    nps,
    0,
    'CS_SEAMLESS_A106_SCH40',
    null,
    enabledItemIds,
    idFactory,
    kvCatalog,
  );
  const fittings: FittingItem[] = [];
  const equipment: EquipmentItem[] = [];
  for (const item of flat) {
    if (item.kind === 'FITTING') {
      fittings.push({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        type: item.type,
        connectionMode: item.connectionMode,
        geometry: { ...item.geometry },
        ...(item.lossMode ? { lossMode: item.lossMode } : {}),
        kOverride: item.kOverride ?? null,
        kvOverride: item.kvOverride ?? null,
        cvOverride: item.cvOverride ?? null,
        ...(item.dpOverridePa !== undefined ? { dpOverridePa: item.dpOverridePa } : {}),
        ...(item.needsSubmittalInput !== undefined
          ? { needsSubmittalInput: item.needsSubmittalInput }
          : {}),
        notes: item.notes,
      });
    } else {
      equipment.push({
        id: item.id,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        mode: item.mode,
        datasheetDpPa: item.datasheetDpPa,
        cv: item.cv,
        kv: item.kv,
        needsSubmittalInput: item.needsSubmittalInput,
        notes: item.notes,
      });
    }
  }
  return { fittings, equipment };
}
