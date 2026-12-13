export type UnitSystem = 'SI' | 'US';
export type SiFlowUnit = 'L/s' | 'm3/h';
export type SiPressureUnit = 'kPa' | 'bar';
export type CustomViscosityUnit = 'cP' | 'Pa·s';
export type ThemeMode =
  | 'light'
  | 'light-forest'
  | 'light-aurora'
  | 'light-cobalt'
  | 'dark'
  | 'dark-ocean'
  | 'dark-volt'
  | 'dark-ember';

export type ItemColorId =
  | 'sky'
  | 'blue'
  | 'indigo'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'rose'
  | 'violet'
  | 'slate';

export type DividerColorId = ItemColorId;

export interface ItemColorScheme {
  pipe: ItemColorId;
  fitting: ItemColorId;
  equipment: ItemColorId;
}

export const DEFAULT_ITEM_COLORS: ItemColorScheme = {
  pipe: 'blue',
  fitting: 'orange',
  equipment: 'teal',
};

export type PdfDivisionColumnKey =
  | 'division'
  | 'items'
  | 'pipeDp'
  | 'fittingsDp'
  | 'equipmentDp'
  | 'subtotalDp'
  | 'subtotalHead'
  | 'sharePct';

export type PdfPipeColumnKey =
  | 'division'
  | 'ref'
  | 'name'
  | 'qty'
  | 'material'
  | 'pipeSize'
  | 'id'
  | 'flow'
  | 'length'
  | 'velocity'
  | 'reRegime'
  | 'darcyF'
  | 'frictionRate'
  | 'unitDp'
  | 'totalDp'
  | 'totalHead'
  | 'ashrae';

export type PdfFittingColumnKey =
  | 'division'
  | 'ref'
  | 'name'
  | 'linkedPipe'
  | 'type'
  | 'connection'
  | 'geometry'
  | 'pipeSize'
  | 'qty'
  | 'unitK'
  | 'totalK'
  | 'unitDp'
  | 'totalDp'
  | 'totalHead'
  | 'stdRef';

export type PdfEquipmentColumnKey =
  | 'division'
  | 'ref'
  | 'name'
  | 'linkedPipe'
  | 'category'
  | 'modeInput'
  | 'flow'
  | 'qty'
  | 'unitDp'
  | 'totalDp'
  | 'totalHead'
  | 'notes';

export interface PdfScheduleColumns {
  divisions: Record<PdfDivisionColumnKey, boolean>;
  pipes: Record<PdfPipeColumnKey, boolean>;
  fittings: Record<PdfFittingColumnKey, boolean>;
  equipment: Record<PdfEquipmentColumnKey, boolean>;
}

export const DEFAULT_PDF_SCHEDULE_COLUMNS: PdfScheduleColumns = {
  divisions: {
    division: true,
    items: true,
    pipeDp: true,
    fittingsDp: true,
    equipmentDp: true,
    subtotalDp: true,
    subtotalHead: true,
    sharePct: true,
  },
  pipes: {
    division: true,
    ref: true,
    name: true,
    qty: true,
    material: true,
    pipeSize: true,
    id: true,
    flow: true,
    length: true,
    velocity: true,
    reRegime: true,
    darcyF: true,
    frictionRate: true,
    unitDp: true,
    totalDp: true,
    totalHead: true,
    ashrae: true,
  },
  fittings: {
    division: true,
    ref: true,
    name: true,
    linkedPipe: true,
    type: true,
    connection: true,
    geometry: true,
    pipeSize: true,
    qty: true,
    unitK: true,
    totalK: true,
    unitDp: true,
    totalDp: true,
    totalHead: true,
    stdRef: true,
  },
  equipment: {
    division: true,
    ref: true,
    name: true,
    linkedPipe: true,
    category: true,
    modeInput: true,
    flow: true,
    qty: true,
    unitDp: true,
    totalDp: true,
    totalHead: true,
    notes: true,
  },
};

export interface PdfExportOptions {
  includeCompanyBranding: boolean;
  includeExecutiveKpis: boolean;
  includeProjectBasis: boolean;
  includeDivisions: boolean;
  includePipes: boolean;
  includeFittings: boolean;
  includeEquipment: boolean;
  includeDesignFlowAndLimits: boolean;
  includePower: boolean;
  includeTdhSummary: boolean;
  includeReferences: boolean;
  scheduleColumns?: PdfScheduleColumns;
}

export const DEFAULT_PDF_EXPORT_OPTIONS: PdfExportOptions = {
  includeCompanyBranding: true,
  includeExecutiveKpis: true,
  includeProjectBasis: true,
  includeDivisions: true,
  includePipes: true,
  includeFittings: true,
  includeEquipment: true,
  includeDesignFlowAndLimits: true,
  includePower: true,
  includeTdhSummary: true,
  includeReferences: true,
};

export type KvManufacturerId =
  | 'CRANE'
  | 'MAPLEF'
  | 'HERZ'
  | 'DANFOSS'
  | 'IMI_TA'
  | 'OVENTROP'
  | 'BRAY';

export type KvValveCategory =
  | 'VALVE_BALANCING_DRV'
  | 'VALVE_BUTTERFLY'
  | 'VALVE_BALL'
  | 'VALVE_LIFT_CHECK'
  | 'Y_STRAINER_K';

export interface KvCatalogConfig {
  preset: KvManufacturerId;
  overrides?: Partial<Record<KvValveCategory, KvManufacturerId>>;
}

export const DEFAULT_KV_CATALOG_CONFIG: KvCatalogConfig = {
  preset: 'CRANE',
  overrides: {},
};

export interface AutosavePreferences {
  enabled: boolean;
  intervalMinutes: number;
}

export const DEFAULT_AUTOSAVE_PREFERENCES: AutosavePreferences = {
  enabled: true,
  intervalMinutes: 5,
};

export type PipeMaterialId =
  | 'CS_SEAMLESS_A106_SCH40'
  | 'CS_ERW_A53_SCH40'
  | 'SS_304_316_SCH40S';

export type PipeStandardSpec = 'ASME_B36_10M_SCH40' | 'ASME_B36_19M_SCH40S';

/**
 * Exact verified 20 commercial ASME B36.10M Schedule 40 nominal pipe sizes (1/2" through 24").
 * Note: NPS 22" has no ASME B36.10M Schedule 40 definition and is excluded.
 * Legacy non-preferred sizes 7" and 9" are omitted.
 */
export type NominalPipeSize =
  | '1/2"'
  | '3/4"'
  | '1"'
  | '1-1/4"'
  | '1-1/2"'
  | '2"'
  | '2-1/2"'
  | '3"'
  | '3-1/2"'
  | '4"'
  | '5"'
  | '6"'
  | '8"'
  | '10"'
  | '12"'
  | '14"'
  | '16"'
  | '18"'
  | '20"'
  | '24"';

export type FluidConfig =
  | {
      mode: 'PURE_WATER';
      /** Pure water temperature in °C (default 7.0 °C / 44.6 °F, valid 4..100 °C). */
      temperatureC: number;
    }
  | {
      mode: 'CUSTOM';
      name: string;
      /** Canonical SI density (kg/m³), strictly > 0. */
      densityKgM3: number;
      /** Canonical SI dynamic viscosity (Pa·s), strictly > 0. */
      dynamicViscosityPaS: number;
    };

export type ConnectionType = 'THREADED' | 'FLANGED_WELDED';

/**
 * AUTO resolves to THREADED for NPS <= 2" (DN 50) and FLANGED_WELDED for NPS >= 2-1/2" (DN 65).
 */
export type ConnectionMode = 'AUTO' | ConnectionType;

export type FittingLossMode = 'K' | 'KV' | 'CV' | 'DATASHEET_DP';

export type ButterflyOpeningAngle = 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90;

export type FittingType =
  | 'ELBOW_90_STD'
  | 'ELBOW_90_LR'
  | 'ELBOW_45'
  | 'RETURN_BEND_180'
  | 'TEE_LINE'
  | 'TEE_BRANCH'
  | 'REDUCER_SUDDEN'
  | 'REDUCER_GRADUAL'
  | 'ENLARGER_SUDDEN'
  | 'ENLARGER_GRADUAL'
  | 'ENTRANCE'
  | 'EXIT'
  | 'VALVE_GATE'
  | 'VALVE_GLOBE'
  | 'VALVE_BUTTERFLY'
  | 'VALVE_BALL'
  | 'VALVE_SWING_CHECK'
  | 'VALVE_LIFT_CHECK'
  | 'VALVE_BALANCING_DRV'
  | 'VALVE_CONTROL'
  | 'Y_STRAINER_K'
  | 'FLEX_CONNECTOR';

export type EntranceProfile = 'SHARP' | 'PROJECTING' | 'ROUNDED';

/**
 * Crane TP-410 p. A-27 & A-28 check valve sub-styles:
 * - WAFER_TILTING_DISC: 5° seat tilting-disc / HVAC wafer check (40/30/20 f_T by size band)
 * - LIFT_GLOBE: Globe-pattern lift check valve (600 f_T)
 */
export type LiftCheckStyle = 'WAFER_TILTING_DISC' | 'LIFT_GLOBE';

/**
 * Crane TP-410 p. A-27 swing check valve sub-styles:
 * - STANDARD: Conventional swing check (100 f_T)
 * - CLEARWAY: Full-port clearway swing check (50 f_T)
 */
export type SwingCheckStyle = 'STANDARD' | 'CLEARWAY';

export interface FittingGeometry {
  /** Connected pipe nominal size for Reducers & Enlargers (must differ from section/item NPS). */
  otherNps?: NominalPipeSize;
  /** Total included cone angle theta in degrees (1..180 deg, default 30 deg) for gradual reducers/enlargers. */
  thetaDeg?: number;
  /** Entrance profile for ENTRANCE fitting. */
  entranceProfile?: EntranceProfile;
  /** Rounded entrance radius-to-diameter ratio r/d (e.g. 0.02, 0.04, 0.06, 0.10, 0.15). */
  entranceROverD?: number;
  /** Check valve sub-style for VALVE_LIFT_CHECK (default 'WAFER_TILTING_DISC'). */
  liftCheckStyle?: LiftCheckStyle;
  /** Check valve sub-style for VALVE_SWING_CHECK (default 'STANDARD'). */
  swingCheckStyle?: SwingCheckStyle;
  /** Butterfly valve disc opening angle in degrees (default 90 = full open). */
  butterflyAngleDeg?: ButterflyOpeningAngle;
}

/** Legacy V1 nested fitting item (retained for engine reuse & v1 JSON migration). */
export interface FittingItem {
  id: string;
  /** User-editable Name/Tag (required on every fitting). */
  name: string;
  /** User-editable Quantity >= 1 (integer). */
  quantity: number;
  type: FittingType;
  connectionMode: ConnectionMode;
  geometry: FittingGeometry;
  /** Preferred hydraulic calculation method ('K' | 'KV' | 'CV' | 'DATASHEET_DP'); defaults to catalog defaultLossMode. */
  lossMode?: FittingLossMode;
  /** Optional manual unit K override (referenced to pipe velocity). */
  kOverride?: number | null;
  /** Optional manual Kv override ((m3/h)/sqrt(bar)) when lossMode === 'KV'. */
  kvOverride?: number | null;
  /** Optional manual Cv override (US GPM/sqrt(psi)) when lossMode === 'CV'. */
  cvOverride?: number | null;
  /** Optional submittal ΔP override (canonical SI Pa) when lossMode === 'DATASHEET_DP'. */
  dpOverridePa?: number | null;
  /** Flag set when manufacturer submittal ΔP or Kv/Cv still needs user entry. */
  needsSubmittalInput?: boolean;
  notes?: string;
}

export type EquipmentCategory =
  | 'PUMP'
  | 'HEX'
  | 'FAHU'
  | 'AHU'
  | 'CHILLER_EVAP'
  | 'FCU'
  | 'CUSTOM';

export type EquipmentLossMode = 'DATASHEET_DP' | 'CV' | 'KV';

/** Legacy V1 nested equipment item (retained for engine reuse & v1 JSON migration). */
export interface EquipmentItem {
  id: string;
  /** User-editable Name/Tag (required on every equipment/valve item). */
  name: string;
  category: EquipmentCategory;
  /** User-editable Quantity >= 1 (integer). */
  quantity: number;
  mode: EquipmentLossMode;
  /** Canonical SI pressure drop (Pa) when mode === 'DATASHEET_DP'. */
  datasheetDpPa?: number;
  /** US flow coefficient (US GPM / sqrt(psi)) when mode === 'CV'. */
  cv?: number;
  /** SI flow factor ((m³/h) / sqrt(bar)) when mode === 'KV'. */
  kv?: number;
  /** When true and mode === 'KV', tracks the size-dependent auto-selected Kv live. */
  autoKv?: boolean;
  /** Flag set by hookup kits when manufacturer submittal ΔP or Kv/Cv still needs user entry. */
  needsSubmittalInput?: boolean;
  notes?: string;
}

/** Legacy V1 pipe section input (retained for engine reuse & v1 JSON migration). */
export interface PipeSectionInput {
  id: string;
  /** User-editable Name/Tag (required on every section). */
  name: string;
  /** User-editable Quantity >= 1 (e.g., 2 for identical supply + return run). */
  quantity: number;
  materialId: PipeMaterialId;
  nps: NominalPipeSize;
  /** Canonical SI volumetric flow rate (m³/s). */
  flowM3s: number;
  /** Canonical SI straight pipe length (m). */
  lengthM: number;
  /** Optional per-section absolute roughness override in mm. */
  roughnessOverrideMm?: number | null;
  fittings: FittingItem[];
  equipment: EquipmentItem[];
  notes?: string;
}

/** V2 Flat Workspace: independent Pipe row. */
export interface WorkspacePipeItem {
  kind: 'PIPE';
  id: string;
  /** Optional manual ref label (e.g. "GF -> 1st"); empty uses auto 1P, 2P... */
  refName: string;
  name: string;
  quantity: number;
  materialId: PipeMaterialId;
  nps: NominalPipeSize;
  /** Canonical SI volumetric flow rate (m³/s). */
  flowM3s: number;
  /** Canonical SI straight pipe length (m). */
  lengthM: number;
  /** Optional per-pipe absolute roughness override in mm. */
  roughnessOverrideMm?: number | null;
  /** When true, excluded from TDH, divider subtotals, and peak velocity/friction checks while retaining preview values. */
  frozen?: boolean;
  notes?: string;
}

/** V2 Flat Workspace: independent-by-default Fitting row, optionally parent-linked to a Pipe or Equipment. */
export interface WorkspaceFittingItem {
  kind: 'FITTING';
  id: string;
  /** Optional manual ref label; empty uses auto 1F, 2F... */
  refName: string;
  name: string;
  quantity: number;
  /** Optional WorkspacePipeItem or WorkspaceEquipmentItem id; when set, inherits parent resolved flowM3s, nps, and materialId live. */
  parentId?: string | null;
  flowM3s: number;
  nps: NominalPipeSize;
  materialId: PipeMaterialId;
  type: FittingType;
  connectionMode: ConnectionMode;
  geometry: FittingGeometry;
  /** Preferred hydraulic calculation method ('K' | 'KV' | 'CV' | 'DATASHEET_DP'); defaults to catalog defaultLossMode. */
  lossMode?: FittingLossMode;
  /** Optional manual unit K override (referenced to resolved pipe velocity). */
  kOverride?: number | null;
  /** Optional manual Kv override ((m3/h)/sqrt(bar)) when lossMode === 'KV'. */
  kvOverride?: number | null;
  /** Optional manual Cv override (US GPM/sqrt(psi)) when lossMode === 'CV'. */
  cvOverride?: number | null;
  /** Optional submittal ΔP override (canonical SI Pa) when lossMode === 'DATASHEET_DP'. */
  dpOverridePa?: number | null;
  /** Flag set when manufacturer submittal ΔP or Kv/Cv still needs user entry. */
  needsSubmittalInput?: boolean;
  /** When true, excluded from TDH and divider subtotals while retaining preview values. */
  frozen?: boolean;
  notes?: string;
}

/** V2 Flat Workspace: independent-by-default Equipment/Valve row, optionally parent-linked to a Pipe or Equipment. */
export interface WorkspaceEquipmentItem {
  kind: 'EQUIPMENT';
  id: string;
  /** Optional manual ref label; empty uses auto 1X, 2X... */
  refName: string;
  name: string;
  category: EquipmentCategory;
  quantity: number;
  /** Optional WorkspacePipeItem or WorkspaceEquipmentItem id; when set, inherits parent resolved flowM3s and nps live. */
  parentId?: string | null;
  flowM3s: number;
  nps: NominalPipeSize;
  mode: EquipmentLossMode;
  /** Canonical SI pressure drop (Pa) when mode === 'DATASHEET_DP'. */
  datasheetDpPa?: number;
  /** US flow coefficient (US GPM / sqrt(psi)) when mode === 'CV'. */
  cv?: number;
  /** SI flow factor ((m³/h) / sqrt(bar)) when mode === 'KV'. */
  kv?: number;
  /** When true and mode === 'KV', tracks the size-dependent auto-selected Kv live. */
  autoKv?: boolean;
  /** Flag set by hookup kits when manufacturer submittal ΔP or Kv/Cv still needs user entry. */
  needsSubmittalInput?: boolean;
  /** When true, excluded from TDH and divider subtotals while retaining preview values. */
  frozen?: boolean;
  notes?: string;
}

/** V2 Flat Workspace: colored Divider header row summarizing items below it until the next divider. */
export interface WorkspaceDividerItem {
  kind: 'DIVIDER';
  id: string;
  title: string;
  color: DividerColorId;
}

export type WorkspaceItem =
  | WorkspacePipeItem
  | WorkspaceFittingItem
  | WorkspaceEquipmentItem
  | WorkspaceDividerItem;

export type WorkspaceItemKind = WorkspaceItem['kind'];

export type RiserDirectionMode = 'SINGLE' | 'COMBINED_SR' | 'SEPARATE_SR';
export type RiserFlowStepMode = 'REDUCE' | 'INCREASE';

export interface RiserConfig {
  /** Starting floor label (e.g. 'B2', 'GF', '1st', '5th'). */
  startFloor: string;
  /** Number of floor-to-floor vertical segments (>= 1). */
  floorCount: number;
  /** Floor-to-floor pipe length in canonical SI meters. */
  floorHeightM: number;
  /** Starting volumetric flow rate in canonical SI m³/s. */
  startFlowM3s: number;
  /** Per-floor flow step in canonical SI m³/s. */
  flowStepM3s: number;
  /** Whether flow reduces or increases per floor along the riser. */
  flowStepMode: RiserFlowStepMode;
  /** Pipe material for generated riser pipes & linked tees. */
  materialId: PipeMaterialId;
  /** Fixed nominal pipe size (used when autoSizePerFloor is false). */
  nps: NominalPipeSize;
  /** When true, each floor segment auto-sizes to pass ASHRAE velocity and friction limits. */
  autoSizePerFloor: boolean;
  /** Single run (qty=1), combined S&R (qty=2), or separate Supply & Return divisions. */
  directionMode: RiserDirectionMode;
  /** Include top divider row (for SINGLE / COMBINED_SR; SEPARATE_SR always emits Supply & Return dividers). */
  includeDivider: boolean;
  /** Optional divider title (default 'CHW Riser'). */
  dividerTitle?: string;
  /** Optional divider color (default 'sky'). */
  dividerColor?: DividerColorId;
}

/**
 * ASHRAE Fundamentals Ch. 22 (Pipe Design) velocity-limit profiles.
 * Note: For NPS <= 2" (DN 50), the small-pipe noise cap of 1.2 m/s (4.0 ft/s) always overrides higher profile limits.
 */
export type AshraeVelocityProfile =
  | 'ANNUAL_2000H'
  | 'ANNUAL_4000H'
  | 'ANNUAL_8000H'
  | 'PUMP_DISCHARGE'
  | 'PUMP_SUCTION'
  | 'HEADER_RISER'
  | 'GENERAL_SERVICE';

export interface PumpDesignSettings {
  /** Design safety factor percentage (default 10; 0 allowed). */
  safetyFactorPct: number;
  /** Pump hydraulic efficiency percentage (default 75). */
  pumpEfficiencyPct: number;
  /** Motor electrical efficiency percentage (default 92). */
  motorEfficiencyPct: number;
  /** Whether to compute and display motor electrical input power (default true). */
  includeMotorPower: boolean;
  ashraeVelocityProfile: AshraeVelocityProfile;
  /** Optional custom friction rate ceiling for pipe auto-sizing in Pa/m (null/undefined uses 400 Pa/m). */
  autoSizeMaxFrictionPaPerM?: number | null;
  /** Optional design flow override in m³/s; defaults to max item flow (primary header flow). */
  designFlowOverrideM3s?: number | null;
}

export interface ProjectMetadata {
  projectName: string;
  projectNumber: string;
  /** Pump / system tag, e.g. "CHWP-01". */
  systemTag: string;
  engineer: string;
  client: string;
  /** Company / engineering firm performing the calculation (used on Excel & PDF exports). */
  companyName?: string;
  /** Normalized base64 PNG/JPEG data URL for the company logo (used on Excel & PDF exports). */
  companyLogoDataUrl?: string | null;
  /** Natural pixel width of the normalized company logo. */
  companyLogoWidth?: number | null;
  /** Natural pixel height of the normalized company logo. */
  companyLogoHeight?: number | null;
  /** ISO date string YYYY-MM-DD. */
  dateIso: string;
  notes: string;
}

export interface ProjectState {
  schemaVersion: 2;
  theme: ThemeMode;
  metadata: ProjectMetadata;
  unitSystem: UnitSystem;
  siFlowUnit: SiFlowUnit;
  /** SI display pressure unit ('kPa' default or 'bar'). */
  siPressureUnit: SiPressureUnit;
  /** Ergonomic viscosity input unit for custom fluid entry (default 'cP'; 1 cP = 0.001 Pa·s). */
  customViscosityUnit: CustomViscosityUnit;
  fluid: FluidConfig;
  defaultMaterialId: PipeMaterialId;
  /** User-selectable color theme per workspace item type. */
  itemColors: ItemColorScheme;
  /** When true, linked Fitting and Equipment quantities multiply by their parent chain quantities. */
  linkParentChildQuantity: boolean;
  /** When true, newly added normal pipes auto-size to active velocity and friction limits (default false). */
  autoSizeNewPipes?: boolean;
  kvCatalog?: KvCatalogConfig;
  pumpSettings: PumpDesignSettings;
  items: WorkspaceItem[];
}
