import type {
  AshraeVelocityProfile,
  EquipmentCategory,
  EquipmentLossMode,
  FittingGeometry,
  FittingLossMode,
  FittingType,
  NominalPipeSize,
  PipeMaterialId,
  PipeStandardSpec,
  ProjectState,
} from './project';

export interface PipeMaterialSpec {
  id: PipeMaterialId;
  /** Full standard specification name (used in Standards & References). */
  name: string;
  /** Technical shorthand with ASTM/Schedule code. */
  shortName: string;
  /** Concise clutter-free workspace dropdown label. */
  shortLabel: string;
  standardSpec: PipeStandardSpec;
  astmSpec: string;
  asmeCitation: string;
  /** Canonical absolute surface roughness in mm. */
  roughnessMm: number;
  /** Canonical absolute surface roughness in ft. */
  roughnessFt: number;
  roughnessNote: string;
  minNps: NominalPipeSize;
  maxNps: NominalPipeSize;
  boundaryNote?: string;
}

export interface WaterPropertyRow {
  tempC: number;
  tempF: number;
  densityKgM3: number;
  densityLbFt3: number;
  dynamicViscosityPaS: number;
  dynamicViscosityCp: number;
  kinematicViscosityM2S: number;
  specificGravity: number;
}

export type FittingCategory =
  | 'ELBOWS_BENDS'
  | 'TEES'
  | 'REDUCERS_ENLARGERS'
  | 'ENTRANCE_EXIT'
  | 'VALVES'
  | 'STRAINERS';

export type FittingKModel =
  | 'LE_OVER_D_FT'
  | 'SIZE_BANDED_FT'
  | 'REDUCER_FORMULA'
  | 'ENLARGER_FORMULA'
  | 'ENTRANCE_PROFILE'
  | 'FIXED_K';

export interface SizeBandLeOverD {
  minDn: number;
  maxDn: number;
  npsRangeLabel: string;
  leOverD: number;
}

export interface RoundedEntranceKPoint {
  rOverD: number;
  k: number;
}

export interface FittingCatalogEntry {
  type: FittingType;
  label: string;
  shortLabel: string;
  category: FittingCategory;
  defaultName: string;
  kModel: FittingKModel;
  defaultLossMode: FittingLossMode;
  allowedLossModes: readonly FittingLossMode[];
  supportsButterflyAngle?: boolean;
  leOverDThreaded?: number;
  leOverDFlanged?: number;
  fixedK?: number;
  sizeBands?: readonly SizeBandLeOverD[];
  supportsConnectionOverride: boolean;
  requiresOtherNps: boolean;
  supportsTheta: boolean;
  supportsEntranceProfile: boolean;
  supportsLiftCheckStyle: boolean;
  supportsSwingCheckStyle: boolean;
  formulaSummary: string;
  citation: string;
  standardRefId: string;
  advisoryNote?: string;
}

export interface AshraeVelocityLimitSpec {
  profile: AshraeVelocityProfile;
  label: string;
  shortLabel: string;
  maxVelocityMs: number;
  maxVelocityFts: number;
  recommendedMinMs?: number;
  recommendedMinFts?: number;
  description: string;
  referenceId: string;
}

export type StandardsDrawerTab =
  | 'PIPE_DIMENSIONS'
  | 'FLUID_PROPERTIES'
  | 'FRICTION_LIMITS'
  | 'FITTINGS_K'
  | 'EQUIPMENT_PUMP'
  | 'WHERE_USED';

export interface StandardReferenceEntry {
  id: string;
  shortCode: string;
  standardTitle: string;
  edition: string;
  sectionOrTable: string;
  summary: string;
  equationsOrConstants: string[];
  whereUsed: string[];
  drawerTab: StandardsDrawerTab;
}

export interface WhereUsedMapping {
  uiArea: string;
  fieldOrColumn: string;
  standardRefIds: string[];
  notes: string;
}

export type HookupKitId =
  | 'PUMP_CHW_HOOKUP'
  | 'FAHU_CHW_HOOKUP'
  | 'AHU_CHW_HOOKUP'
  | 'HEX_CHW_HOOKUP'
  | 'CHILLER_EVAP_HOOKUP';

export type HookupKitLocation =
  | 'SUPPLY'
  | 'RETURN'
  | 'SUPPLY_AND_RETURN'
  | 'SUCTION'
  | 'DISCHARGE'
  | 'SUCTION_AND_DISCHARGE';

export interface HookupKitFittingSpec {
  id: string;
  kind: 'FITTING';
  label: string;
  nameSuffix: string;
  location: HookupKitLocation;
  quantity: number;
  /**
   * AUTO_ISOLATION_VALVE resolves to VALVE_BALL for NPS <= 2" (DN 50)
   * and VALVE_BUTTERFLY for NPS >= 2-1/2" (DN 65).
   */
  fittingType: FittingType | 'AUTO_ISOLATION_VALVE';
  defaultGeometry?: FittingGeometry;
  defaultLossMode?: FittingLossMode;
  defaultDpPa?: number;
  requiresUserDatasheetInput?: boolean;
  mandatory: boolean;
  defaultEnabled: boolean;
  notes: string;
  standardRefId: string;
}

export interface HookupKitEquipmentSpec {
  id: string;
  kind: 'EQUIPMENT';
  label: string;
  nameSuffix: string;
  location: HookupKitLocation;
  quantity: number;
  category: EquipmentCategory;
  defaultMode: EquipmentLossMode;
  /** Always true for kit equipment items: initializes datasheetDpPa = 0 with zero fabricated assumptions. */
  requiresUserDatasheetInput: true;
  mandatory: boolean;
  defaultEnabled: boolean;
  notes: string;
  standardRefId: string;
}

export type HookupKitItemSpec = HookupKitFittingSpec | HookupKitEquipmentSpec;

export interface EquipmentHookupKitSpec {
  id: HookupKitId;
  targetCategory: EquipmentCategory;
  name: string;
  shortLabel: string;
  description: string;
  defaultTagPrefix: string;
  standardBasis: string;
  items: readonly HookupKitItemSpec[];
}

export interface SampleProjectSpec {
  id: string;
  name: string;
  shortName: string;
  description: string;
  highlights: string[];
  benchmarkSummary: string;
  project: ProjectState;
}
