import type {
  ConnectionType,
  DividerColorId,
  FittingLossMode,
  NominalPipeSize,
  PipeMaterialId,
  PipeStandardSpec,
} from './project';

export type FlowRegime = 'ZERO_FLOW' | 'LAMINAR' | 'TRANSITIONAL' | 'TURBULENT';
export type LimitStatus = 'PASS' | 'CAUTION' | 'EXCEED';

export interface ResolvedFluid {
  label: string;
  mode: 'PURE_WATER' | 'CUSTOM';
  temperatureC?: number;
  densityKgM3: number;
  dynamicViscosityPaS: number;
  kinematicViscosityM2S: number;
  /** Specific Gravity = rho / 1000.0 (exact IEC 60534-2-1 rho_0 = 1000.0 kg/m³). */
  specificGravity: number;
  referenceId: string;
}

export interface PipeDimensionRow {
  standard: PipeStandardSpec;
  nps: NominalPipeSize;
  /** Clean nominal diameter integer in mm (e.g. 15, 20, 25, ..., 300, ..., 600). */
  dn: number;
  odIn: number;
  /** Exact canonical OD in mm = odIn * 25.4 (ensures bit-for-bit SI <-> US invariance). */
  odMm: number;
  /** ASME printed rounded metric OD in mm (for Standards Drawer reference display). */
  odMmPub?: number;
  wtIn: number;
  /** Exact canonical WT in mm = wtIn * 25.4. */
  wtMm: number;
  /** ASME printed rounded metric WT in mm (for Standards Drawer reference display). */
  wtMmPub?: number;
  idIn: number;
  /** Exact canonical ID in mm = (odIn - 2 * wtIn) * 25.4. */
  idMm: number;
  strictSch40Note?: string;
}

export interface FittingResult {
  itemId: string;
  resolvedConnection: ConnectionType;
  /** Active calculation method resolved for this fitting ('K' | 'KV' | 'CV' | 'DATASHEET_DP'). */
  resolvedLossMode: FittingLossMode;
  /** Crane TP-410 p. A-26 clean commercial steel fully turbulent friction factor. */
  fT: number;
  leOverD?: number;
  /** Auto-selected valve Kv ((m3/h)/sqrt(bar)) when K is derived from tabulated Kv. */
  autoKv?: number;
  /** Effective valve Kv used in calculation (manual override, auto-selected, or converted from Cv). */
  effectiveKv?: number;
  /** Effective valve Cv used in calculation (manual override or converted from Kv). */
  effectiveCv?: number;
  /** True when effectiveKv comes from the size-dependent auto catalog (no manual override). */
  isAutoKv?: boolean;
  /** Diameter ratio beta = d_small / d_large (0 < beta < 1) for reducers & enlargers. */
  beta?: number;
  /** Crane K1 referenced to the smaller pipe velocity v_small. */
  kRefSmall?: number;
  /** Effective unit K referenced to the current section/item velocity. */
  kRefSection: number;
  /** Explicit velocity-head reference description (e.g. "Ref: smaller pipe ID (beta=0.760) -> K_sec"). */
  velocityRefNote: string;
  /** quantity * kRefSection */
  totalK: number;
  unitDpPa: number;
  /** quantity * unitDpPa */
  totalDpPa: number;
  /** totalDpPa / (rho * g) in meters of flowing fluid */
  totalHeadM: number;
  standardRefId: string;
  warnings: string[];
}

export interface EquipmentResult {
  itemId: string;
  unitDpPa: number;
  /** quantity * unitDpPa */
  totalDpPa: number;
  /** totalDpPa / (rho * g) in meters of flowing fluid */
  totalHeadM: number;
  /** Equivalent US Cv when mode is 'CV' or 'KV'. */
  equivalentCv?: number;
  /** Equivalent SI Kv when mode is 'CV' or 'KV'. */
  equivalentKv?: number;
  standardRefId: string;
  warnings: string[];
}

export interface AshraeLimitCheck {
  value: number;
  limit: number;
  status: LimitStatus;
  message: string;
  referenceId: string;
}

export interface PipeSectionResult {
  sectionId: string;
  pipeDim: PipeDimensionRow;
  roughnessMm: number;
  /** Relative roughness eps / D (dimensionless). */
  relativeRoughness: number;
  areaM2: number;
  velocityMs: number;
  /** Velocity head v² / (2g) in meters of fluid. */
  velocityHeadM: number;
  reynolds: number;
  regime: FlowRegime;
  /** Darcy friction factor f (explicitly Darcy f = 4 * Fanning f_F). */
  darcyF: number;
  /** Crane TP-410 clean commercial steel fully turbulent friction factor f_T for this NPS. */
  fT: number;
  frictionRatePaPerM: number;
  pipeDpPa: number;
  pipeHeadM: number;
  fittings: FittingResult[];
  fittingsDpPa: number;
  fittingsHeadM: number;
  equipment: EquipmentResult[];
  equipmentDpPa: number;
  equipmentHeadM: number;
  /** Unit section pressure drop (Qty = 1): pipeDpPa + fittingsDpPa + equipmentDpPa. */
  unitSectionDpPa: number;
  unitSectionHeadM: number;
  /** Quantity-weighted total section pressure drop: section.quantity * unitSectionDpPa. */
  totalSectionDpPa: number;
  totalSectionHeadM: number;
  velocityCheck: AshraeLimitCheck;
  frictionRateCheck: AshraeLimitCheck;
  warnings: string[];
}

export interface CircuitSummaryResult {
  fluid: ResolvedFluid;
  sections: PipeSectionResult[];
  designFlowM3s: number;
  totalPipeDpPa: number;
  totalPipeHeadM: number;
  totalFittingsDpPa: number;
  totalFittingsHeadM: number;
  totalEquipmentDpPa: number;
  totalEquipmentHeadM: number;
  netTdhPa: number;
  netTdhM: number;
  safetyFactorPct: number;
  safetyMarginPa: number;
  safetyMarginM: number;
  designTdhPa: number;
  designTdhM: number;
  hydraulicPowerW: number;
  shaftPowerW: number;
  motorInputPowerW: number;
  maxVelocityMs: number;
  maxFrictionRatePaPerM: number;
  overallLimitStatus: LimitStatus;
  activeReferenceIds: string[];
}

/** V2 Flat Workspace evaluated Pipe item result. */
export interface WorkspacePipeResult {
  kind: 'PIPE';
  itemId: string;
  effectiveRef: string;
  quantity: number;
  isFrozen: boolean;
  pipeDim: PipeDimensionRow;
  roughnessMm: number;
  relativeRoughness: number;
  areaM2: number;
  velocityMs: number;
  velocityHeadM: number;
  reynolds: number;
  regime: FlowRegime;
  darcyF: number;
  fT: number;
  frictionRatePaPerM: number;
  /** Unit straight pipe pressure drop (Qty = 1) in Pa. */
  unitDpPa: number;
  /** Unit straight pipe head loss (Qty = 1) in m. */
  unitHeadM: number;
  /** Quantity-weighted total straight pipe pressure drop: quantity * unitDpPa (0 when frozen). */
  totalDpPa: number;
  /** Quantity-weighted total straight pipe head loss in m (0 when frozen). */
  totalHeadM: number;
  velocityCheck: AshraeLimitCheck;
  frictionRateCheck: AshraeLimitCheck;
  warnings: string[];
}

/** V2 Flat Workspace evaluated Fitting item result. */
export interface WorkspaceFittingResult {
  kind: 'FITTING';
  itemId: string;
  effectiveRef: string;
  quantity: number;
  /** Effective evaluated quantity: quantity * parentQuantityMultiplier. */
  effectiveQuantity: number;
  /** Multiplier from ancestor chain quantities when linkParentChildQuantity is enabled (1 otherwise). */
  parentQuantityMultiplier: number;
  isFrozen: boolean;
  /** Resolved parent pipe or equipment ID when linked; null when independent. */
  parentId: string | null;
  /** Resolved parent effective ref label (e.g. "1P", "1X", or "GF->1") when linked. */
  parentRef: string | null;
  /** Resolved immediate parent kind when linked; null when independent. */
  parentKind?: 'PIPE' | 'EQUIPMENT' | null;
  resolvedFlowM3s: number;
  resolvedNps: NominalPipeSize;
  resolvedMaterialId: PipeMaterialId;
  pipeDim: PipeDimensionRow;
  velocityMs: number;
  resolvedConnection: ConnectionType;
  resolvedLossMode: FittingLossMode;
  fT: number;
  leOverD?: number;
  autoKv?: number;
  effectiveKv?: number;
  effectiveCv?: number;
  isAutoKv?: boolean;
  beta?: number;
  kRefSmall?: number;
  kRefSection: number;
  velocityRefNote: string;
  totalK: number;
  unitDpPa: number;
  totalDpPa: number;
  totalHeadM: number;
  standardRefId: string;
  warnings: string[];
}

/** V2 Flat Workspace evaluated Equipment/Valve item result. */
export interface WorkspaceEquipmentResult {
  kind: 'EQUIPMENT';
  itemId: string;
  effectiveRef: string;
  quantity: number;
  /** Effective evaluated quantity: quantity * parentQuantityMultiplier. */
  effectiveQuantity: number;
  /** Multiplier from ancestor chain quantities when linkParentChildQuantity is enabled (1 otherwise). */
  parentQuantityMultiplier: number;
  isFrozen: boolean;
  /** Resolved parent pipe or equipment ID when linked; null when independent. */
  parentId: string | null;
  /** Resolved parent effective ref label when linked. */
  parentRef: string | null;
  /** Resolved immediate parent kind when linked; null when independent. */
  parentKind?: 'PIPE' | 'EQUIPMENT' | null;
  resolvedFlowM3s: number;
  resolvedNps: NominalPipeSize;
  resolvedMaterialId?: PipeMaterialId;
  unitDpPa: number;
  totalDpPa: number;
  totalHeadM: number;
  equivalentCv?: number;
  equivalentKv?: number;
  standardRefId: string;
  warnings: string[];
}

/** V2 Flat Workspace Divider summary result (subtotals items after it until next divider). */
export interface WorkspaceDividerResult {
  kind: 'DIVIDER';
  itemId: string;
  title: string;
  color: DividerColorId;
  subtotalDpPa: number;
  subtotalHeadM: number;
  itemCount: number;
}

export type WorkspaceItemResult =
  | WorkspacePipeResult
  | WorkspaceFittingResult
  | WorkspaceEquipmentResult
  | WorkspaceDividerResult;

/** V2 Complete Flat Workspace hydraulic summary result. */
export interface WorkspaceSummaryResult {
  fluid: ResolvedFluid;
  items: WorkspaceItemResult[];
  designFlowM3s: number;
  /** Qty-weighted total straight pipe pressure drop in Pa. */
  totalPipeDpPa: number;
  totalPipeHeadM: number;
  /** Qty-weighted total fittings pressure drop in Pa. */
  totalFittingsDpPa: number;
  totalFittingsHeadM: number;
  /** Qty-weighted total equipment pressure drop in Pa. */
  totalEquipmentDpPa: number;
  totalEquipmentHeadM: number;
  /** Net TDH in Pa: totalPipeDpPa + totalFittingsDpPa + totalEquipmentDpPa. */
  netTdhPa: number;
  netTdhM: number;
  safetyFactorPct: number;
  safetyMarginPa: number;
  safetyMarginM: number;
  designTdhPa: number;
  designTdhM: number;
  /** Hydraulic (water) power in Watts: Q * designTdhPa = rho * g * Q * designTdhM. */
  hydraulicPowerW: number;
  /** Shaft / brake power in Watts: hydraulicPowerW / (pumpEfficiencyPct / 100). */
  shaftPowerW: number;
  /** Electrical motor input power in Watts: shaftPowerW / (motorEfficiencyPct / 100). */
  motorInputPowerW: number;
  maxVelocityMs: number;
  maxFrictionRatePaPerM: number;
  overallLimitStatus: LimitStatus;
  /** Dynamic list of standard reference IDs actually exercised by this calculation. */
  activeReferenceIds: string[];
}
