import type {
  FittingCatalogEntry,
  FittingCategory,
  FittingType,
  NominalPipeSize,
  RoundedEntranceKPoint,
  SizeBandLeOverD,
  SwingCheckStyle,
} from '../types';

/**
 * Locked Crane Technical Paper No. 410 (2009/2018), Appendix A, p. A-26
 * Clean Commercial Steel Fully Turbulent Friction Factor (f_T).
 *
 * CRITICAL CRANE RULE: In K = (L_e/D) * f_T, f_T is ALWAYS the clean commercial steel f_T
 * for the nominal pipe size regardless of pipe material (including Stainless Steel 40S).
 */
export const CRANE_FT_TABLE: Record<NominalPipeSize, number> = {
  '1/2"': 0.027,
  '3/4"': 0.025,
  '1"': 0.023,
  '1-1/4"': 0.022,
  '1-1/2"': 0.021,
  '2"': 0.019,
  '2-1/2"': 0.018,
  '3"': 0.018,
  '3-1/2"': 0.017,
  '4"': 0.017,
  '5"': 0.016,
  '6"': 0.015,
  '8"': 0.014,
  '10"': 0.014,
  '12"': 0.013,
  '14"': 0.013,
  '16"': 0.013,
  '18"': 0.012,
  '20"': 0.012,
  '24"': 0.012,
};

/** Auto-connection threshold: NPS <= 2" (DN 50) -> THREADED; NPS >= 2-1/2" (DN 65) -> FLANGED_WELDED. */
export const THREADED_MAX_DN = 50;

/** ASHRAE Fundamentals Ch. 22 Table 1 (p. 22.2) Pipe Entrance fixed K factors. */
export const ENTRANCE_FIXED_K = {
  SHARP: 0.5,
  PROJECTING: 1.0,
} as const;

/** ASHRAE Ch. 22 Table 1 Bell Mouth (0.05) & Crane TP-410 p. A-29 Rounded Pipe Entrance K vs r/d (linearly interpolated, clamped at 0.05 for r/d >= 0.15). */
export const ROUNDED_ENTRANCE_K_TABLE: readonly RoundedEntranceKPoint[] = [
  { rOverD: 0.02, k: 0.28 },
  { rOverD: 0.04, k: 0.24 },
  { rOverD: 0.06, k: 0.15 },
  { rOverD: 0.1, k: 0.09 },
  { rOverD: 0.15, k: 0.05 },
];

export type AshraeTableFittingType =
  | 'ELBOW_90_STD'
  | 'ELBOW_90_LR'
  | 'ELBOW_45'
  | 'RETURN_BEND_180'
  | 'TEE_LINE'
  | 'TEE_BRANCH'
  | 'VALVE_GLOBE'
  | 'VALVE_GATE'
  | 'VALVE_SWING_CHECK';

/**
 * ASHRAE Handbook - Fundamentals Ch. 22, Table 1 (p. 22.2):
 * K Factors - Screwed Pipe Fittings (by nominal pipe size DN in mm).
 */
export const ASHRAE_TABLE1_SCREWED_K: Record<AshraeTableFittingType, Record<number, number>> = {
  ELBOW_90_STD: { 15: 2.1, 20: 1.7, 25: 1.5, 32: 1.3, 40: 1.2, 50: 1.0, 65: 0.85, 80: 0.8, 100: 0.7 },
  ELBOW_90_LR: { 20: 0.92, 25: 0.78, 32: 0.65, 40: 0.54, 50: 0.42, 65: 0.35, 80: 0.31, 100: 0.24 },
  ELBOW_45: { 15: 0.37, 20: 0.35, 25: 0.34, 32: 0.33, 40: 0.32, 50: 0.31, 65: 0.3, 80: 0.29, 100: 0.28 },
  RETURN_BEND_180: { 15: 2.1, 20: 1.7, 25: 1.5, 32: 1.3, 40: 1.2, 50: 1.0, 65: 0.85, 80: 0.8, 100: 0.7 },
  TEE_LINE: { 15: 0.9, 20: 0.9, 25: 0.9, 32: 0.9, 40: 0.9, 50: 0.9, 65: 0.9, 80: 0.9, 100: 0.9 },
  TEE_BRANCH: { 15: 2.4, 20: 2.1, 25: 1.8, 32: 1.7, 40: 1.6, 50: 1.4, 65: 1.3, 80: 1.2, 100: 1.1 },
  VALVE_GLOBE: { 15: 14, 20: 10, 25: 9, 32: 8.5, 40: 8, 50: 7, 65: 6.5, 80: 6, 100: 5.7 },
  VALVE_GATE: { 15: 0.33, 20: 0.28, 25: 0.24, 32: 0.22, 40: 0.19, 50: 0.17, 65: 0.16, 80: 0.14, 100: 0.12 },
  VALVE_SWING_CHECK: { 15: 5.5, 20: 3.7, 25: 3.0, 32: 2.7, 40: 2.5, 50: 2.3, 65: 2.2, 80: 2.1, 100: 2.0 },
};

/**
 * ASHRAE Handbook - Fundamentals Ch. 22, Table 2 (p. 22.2):
 * K Factors - Flanged Welded Pipe Fittings (by nominal pipe size DN in mm).
 */
export const ASHRAE_TABLE2_FLANGED_K: Record<AshraeTableFittingType, Record<number, number>> = {
  ELBOW_90_STD: { 25: 0.43, 32: 0.41, 40: 0.4, 50: 0.38, 65: 0.35, 80: 0.34, 100: 0.31, 150: 0.29, 200: 0.27, 250: 0.25, 300: 0.24 },
  ELBOW_90_LR: { 25: 0.41, 32: 0.37, 40: 0.35, 50: 0.3, 65: 0.28, 80: 0.25, 100: 0.22, 150: 0.18, 200: 0.16, 250: 0.14, 300: 0.13 },
  ELBOW_45: { 25: 0.22, 32: 0.22, 40: 0.21, 50: 0.2, 65: 0.19, 80: 0.18, 100: 0.18, 150: 0.17, 200: 0.17, 250: 0.16, 300: 0.16 },
  RETURN_BEND_180: { 25: 0.43, 32: 0.38, 40: 0.35, 50: 0.3, 65: 0.27, 80: 0.25, 100: 0.22, 150: 0.18, 200: 0.15, 250: 0.14, 300: 0.13 },
  TEE_LINE: { 25: 0.26, 32: 0.25, 40: 0.23, 50: 0.2, 65: 0.18, 80: 0.17, 100: 0.15, 150: 0.12, 200: 0.1, 250: 0.09, 300: 0.08 },
  TEE_BRANCH: { 25: 1.0, 32: 0.95, 40: 0.9, 50: 0.84, 65: 0.79, 80: 0.76, 100: 0.7, 150: 0.62, 200: 0.58, 250: 0.53, 300: 0.5 },
  VALVE_GLOBE: { 25: 13, 32: 12, 40: 10, 50: 9, 65: 8, 80: 7, 100: 6.5, 150: 6, 200: 5.7, 250: 5.7, 300: 5.7 },
  VALVE_GATE: { 50: 0.34, 65: 0.27, 80: 0.22, 100: 0.16, 150: 0.1, 200: 0.08, 250: 0.06, 300: 0.05 },
  VALVE_SWING_CHECK: { 25: 2.0, 32: 2.0, 40: 2.0, 50: 2.0, 65: 2.0, 80: 2.0, 100: 2.0, 150: 2.0, 200: 2.0, 250: 2.0, 300: 2.0 },
};

/**
 * Looks up K from an ASHRAE Ch. 22 Table 1 or Table 2 map by DN (mm).
 * Clamps below minimum or above maximum tabulated DN, and linearly interpolates
 * intermediate sizes (e.g., DN 90 / 3-1/2" and DN 125 / 5").
 */
export function lookupAshraeFittingK(dn: number, table: Record<number, number>): number {
  const exact = table[dn];
  if (exact !== undefined) return exact;

  const keys = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  if (keys.length === 0) return 0;
  if (dn <= keys[0]) return table[keys[0]];
  if (dn >= keys[keys.length - 1]) return table[keys[keys.length - 1]];

  for (let i = 0; i < keys.length - 1; i += 1) {
    const lo = keys[i];
    const hi = keys[i + 1];
    if (dn > lo && dn < hi) {
      const frac = (dn - lo) / (hi - lo);
      return table[lo] + frac * (table[hi] - table[lo]);
    }
  }
  return table[keys[keys.length - 1]];
}

/** Crane TP-410 p. A-28 Butterfly Valve (concentric, full open) size-banded L_e/D. */
export const BUTTERFLY_VALVE_SIZE_BANDS: readonly SizeBandLeOverD[] = [
  { minDn: 15, maxDn: 200, npsRangeLabel: '2"–8" (DN 50–200)', leOverD: 45 },
  { minDn: 250, maxDn: 350, npsRangeLabel: '10"–14" (DN 250–350)', leOverD: 35 },
  { minDn: 400, maxDn: 600, npsRangeLabel: '16"–24" (DN 400–600)', leOverD: 25 },
];

/** Crane TP-410 p. A-28 Tilting-Disc / HVAC Wafer Check Valve (5° seat) size-banded L_e/D. */
export const WAFER_TILTING_DISC_CHECK_SIZE_BANDS: readonly SizeBandLeOverD[] = [
  { minDn: 15, maxDn: 200, npsRangeLabel: '2"–8" (DN 50–200)', leOverD: 40 },
  { minDn: 250, maxDn: 350, npsRangeLabel: '10"–14" (DN 250–350)', leOverD: 30 },
  { minDn: 400, maxDn: 600, npsRangeLabel: '16"–24" (DN 400–600)', leOverD: 20 },
];

/** Crane TP-410 p. A-27 Globe-pattern Lift Check Valve L_e/D. */
export const LIFT_GLOBE_CHECK_LE_OVER_D = 600;

/** Crane TP-410 p. A-27 Swing Check Valve L_e/D by sub-style. */
export const SWING_CHECK_LE_OVER_D: Record<SwingCheckStyle, number> = {
  STANDARD: 100,
  CLEARWAY: 50,
};

/** Quick cone-angle selector chips (°) for gradual reducers and enlargers. */
export const REDUCER_ENLARGER_THETA_CHIPS_DEG = [15, 30, 45, 60] as const;

export const FITTING_CATEGORY_LABELS: Record<FittingCategory, string> = {
  ELBOWS_BENDS: 'Elbows & Bends',
  TEES: 'Tees',
  REDUCERS_ENLARGERS: 'Reducers & Enlargers',
  ENTRANCE_EXIT: 'Entrance & Exit',
  VALVES: 'Valves',
  STRAINERS: 'Strainers & Connectors',
};

/**
 * Complete catalog of all 22 fitting, valve, strainer, and connector types.
 */
export const FITTINGS_CATALOG: readonly FittingCatalogEntry[] = [
  {
    type: 'ELBOW_90_STD',
    label: '90° Standard / Short Radius Elbow (r/D = 1.0)',
    shortLabel: '90° Std Elbow',
    category: 'ELBOWS_BENDS',
    defaultName: '90° Std Elbow',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 30,
    leOverDFlanged: 20,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded (DN 15-100): K = 2.1..0.70 | Flanged/Welded (DN 25-300): K = 0.43..0.24',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, 90° Ell Regular)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'ELBOW_90_LR',
    label: '90° Long Radius Elbow (r/D = 1.5)',
    shortLabel: '90° LR Elbow',
    category: 'ELBOWS_BENDS',
    defaultName: '90° LR Elbow',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 20,
    leOverDFlanged: 14,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded (DN 20-100): K = 0.92..0.24 | Flanged/Welded (DN 25-300): K = 0.41..0.13',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, 90° Ell Long)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'ELBOW_45',
    label: '45° Standard Elbow',
    shortLabel: '45° Elbow',
    category: 'ELBOWS_BENDS',
    defaultName: '45° Elbow',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 16,
    leOverDFlanged: 16,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded (DN 15-100): K = 0.37..0.28 | Flanged/Welded (DN 25-300): K = 0.22..0.16',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, 45° Ell)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'RETURN_BEND_180',
    label: '180° Return Bend',
    shortLabel: '180° Return Bend',
    category: 'ELBOWS_BENDS',
    defaultName: '180° Return Bend',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 50,
    leOverDFlanged: 30,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded: K = 2.1..0.70 | Flanged/Welded LR: K = 0.43..0.13',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, Return Bend)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'TEE_LINE',
    label: 'Tee - Line / Through Flow',
    shortLabel: 'Tee (Run)',
    category: 'TEES',
    defaultName: 'Tee - Run Flow',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 20,
    leOverDFlanged: 20,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded: K = 0.90 | Flanged/Welded (DN 25-300): K = 0.26..0.08',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, Tee-Line)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'TEE_BRANCH',
    label: 'Tee - 90° Branch Flow',
    shortLabel: 'Tee (Branch)',
    category: 'TEES',
    defaultName: 'Tee - Branch Flow',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 60,
    leOverDFlanged: 60,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded (DN 15-100): K = 2.4..1.1 | Flanged/Welded (DN 25-300): K = 1.0..0.50',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, Tee-Branch)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'REDUCER_SUDDEN',
    label: 'Sudden Contraction / Reducer (θ = 180°)',
    shortLabel: 'Sudden Reducer',
    category: 'REDUCERS_ENLARGERS',
    defaultName: 'Sudden Reducer',
    kModel: 'REDUCER_FORMULA',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    supportsConnectionOverride: false,
    requiresOtherNps: true,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'K₁ = 0.5·(1 - β²) ref v_small; K₂ = K₁/β⁴ ref v_large',
    citation: 'Crane TP-410 p. A-26, Formula 2 (Sudden Contraction, θ = 180°)',
    standardRefId: 'CRANE-TP410-RED-ENL',
  },
  {
    type: 'REDUCER_GRADUAL',
    label: 'Gradual Concentric Reducer',
    shortLabel: 'Gradual Reducer',
    category: 'REDUCERS_ENLARGERS',
    defaultName: 'Concentric Reducer',
    kModel: 'REDUCER_FORMULA',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    supportsConnectionOverride: false,
    requiresOtherNps: true,
    supportsTheta: true,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary:
      'θ ≤ 45°: K₁ = 0.8·sin(θ/2)·(1 - β²) | 45° < θ ≤ 180°: K₁ = 0.5·(1 - β²)·√sin(θ/2); K₂ = K₁/β⁴',
    citation: 'Crane TP-410 p. A-26, Formulas 1 & 2 (Concentric Contraction)',
    standardRefId: 'CRANE-TP410-RED-ENL',
  },
  {
    type: 'ENLARGER_SUDDEN',
    label: 'Sudden Expansion / Enlarger (θ = 180°)',
    shortLabel: 'Sudden Enlarger',
    category: 'REDUCERS_ENLARGERS',
    defaultName: 'Sudden Enlarger',
    kModel: 'ENLARGER_FORMULA',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    supportsConnectionOverride: false,
    requiresOtherNps: true,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'K₁ = (1 - β²)² ref v_small; K₂ = K₁/β⁴ ref v_large',
    citation: 'Crane TP-410 p. A-26, Formula 4 (Borda-Carnot Sudden Enlargement)',
    standardRefId: 'CRANE-TP410-RED-ENL',
  },
  {
    type: 'ENLARGER_GRADUAL',
    label: 'Gradual Concentric Enlarger',
    shortLabel: 'Gradual Enlarger',
    category: 'REDUCERS_ENLARGERS',
    defaultName: 'Concentric Enlarger',
    kModel: 'ENLARGER_FORMULA',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    supportsConnectionOverride: false,
    requiresOtherNps: true,
    supportsTheta: true,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary:
      'θ ≤ 45°: K₁ = 2.6·sin(θ/2)·(1 - β²)² | 45° < θ ≤ 180°: K₁ = (1 - β²)²; K₂ = K₁/β⁴',
    citation: 'Crane TP-410 p. A-26, Formulas 3 & 4 (Concentric Enlargement)',
    standardRefId: 'CRANE-TP410-RED-ENL',
  },
  {
    type: 'ENTRANCE',
    label: 'Pipe Entrance (Vessel / Header)',
    shortLabel: 'Pipe Entrance',
    category: 'ENTRANCE_EXIT',
    defaultName: 'Pipe Entrance',
    kModel: 'ENTRANCE_PROFILE',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    supportsConnectionOverride: false,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: true,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Projecting: K = 1.00 | Sharp: K = 0.50 | Bell Mouth / Rounded r/d: K = 0.28..0.05',
    citation: 'ASHRAE Ch. 22 Table 1 (p. 22.2) & Crane TP-410 p. A-29 (Pipe Entrance)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'EXIT',
    label: 'Pipe Exit (Into Vessel / Header)',
    shortLabel: 'Pipe Exit',
    category: 'ENTRANCE_EXIT',
    defaultName: 'Pipe Exit',
    kModel: 'FIXED_K',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    fixedK: 1.0,
    supportsConnectionOverride: false,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'K = 1.0 (all exit profiles)',
    citation: 'Crane TP-410 p. A-29 (Pipe Exit)',
    standardRefId: 'CRANE-TP410-FITTINGS',
  },
  {
    type: 'VALVE_GATE',
    label: 'Gate Valve (Full Open)',
    shortLabel: 'Gate Valve',
    category: 'VALVES',
    defaultName: 'Gate Valve',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 8,
    leOverDFlanged: 8,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded (DN 15-100): K = 0.33..0.12 | Flanged/Welded (DN 50-300): K = 0.34..0.05',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, Gate Valve)',
    standardRefId: 'CRANE-TP410-VALVES',
  },
  {
    type: 'VALVE_GLOBE',
    label: 'Globe Valve (Full Open)',
    shortLabel: 'Globe Valve',
    category: 'VALVES',
    defaultName: 'Globe Valve',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 340,
    leOverDFlanged: 340,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Threaded (DN 15-100): K = 14..5.7 | Flanged/Welded (DN 25-300): K = 13..5.7',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, Globe Valve)',
    standardRefId: 'CRANE-TP410-VALVES',
  },
  {
    type: 'VALVE_BUTTERFLY',
    label: 'Butterfly Valve',
    shortLabel: 'Butterfly Valve',
    category: 'VALVES',
    defaultName: 'Butterfly Valve',
    kModel: 'SIZE_BANDED_FT',
    defaultLossMode: 'KV',
    allowedLossModes: ['KV', 'CV', 'K'],
    supportsButterflyAngle: true,
    sizeBands: BUTTERFLY_VALVE_SIZE_BANDS,
    supportsConnectionOverride: false,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'DN 50-600: Auto Kv by opening angle (10°-90°, default 90°: 98..36851) -> dP = SG*(Q/Kv)^2',
    citation: 'Tabulated Concentric Butterfly Valve Kv (10°-90° opening) & IEC 60534-2-1',
    standardRefId: 'ISA-IEC-CVKV',
    advisoryNote: 'Butterfly valves are typically used for NPS >= 2" (DN 50); use Full-Port Ball Valve for smaller pipes.',
  },
  {
    type: 'VALVE_BALL',
    label: 'Ball Valve (Full Port)',
    shortLabel: 'Ball Valve',
    category: 'VALVES',
    defaultName: 'Ball Valve (Full Port)',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'KV',
    allowedLossModes: ['KV', 'CV', 'K'],
    leOverDThreaded: 3,
    leOverDFlanged: 3,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'DN 15-50: Auto Kv (31..420) | > DN 50: K = 3·f_T',
    citation: 'Tabulated Full-Port Ball Valve Kv (DN 15-50) & Crane TP-410 p. A-28',
    standardRefId: 'ISA-IEC-CVKV',
  },
  {
    type: 'VALVE_SWING_CHECK',
    label: 'Swing Check Valve (Full Open)',
    shortLabel: 'Swing Check',
    category: 'VALVES',
    defaultName: 'Swing Check Valve',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'K',
    allowedLossModes: ['K'],
    leOverDThreaded: 100,
    leOverDFlanged: 100,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: true,
    formulaSummary: 'Standard: Threaded K = 5.5..2.0, Flanged K = 2.0 | Clearway: K = 50·f_T',
    citation: 'ASHRAE Ch. 22 Tables 1 & 2 (p. 22.2, Swing Check Valve) & Crane TP-410 p. A-27',
    standardRefId: 'CRANE-TP410-VALVES',
  },
  {
    type: 'VALVE_LIFT_CHECK',
    label: 'Wafer / Lift Check Valve',
    shortLabel: 'Wafer / Lift Check',
    category: 'VALVES',
    defaultName: 'Wafer Check Valve',
    kModel: 'SIZE_BANDED_FT',
    defaultLossMode: 'KV',
    allowedLossModes: ['KV', 'CV', 'K'],
    sizeBands: WAFER_TILTING_DISC_CHECK_SIZE_BANDS,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: true,
    supportsSwingCheckStyle: false,
    formulaSummary:
      'Double-Door Wafer Check (DN 50-600): Auto Kv (63..17573) | Globe Lift Check: K = 600·f_T',
    citation: 'Tabulated Double-Door Wafer Check Valve Kv & Crane TP-410 p. A-27',
    standardRefId: 'ISA-IEC-CVKV',
  },
  {
    type: 'VALVE_BALANCING_DRV',
    label: 'Balancing Valve (DRV)',
    shortLabel: 'DRV Valve',
    category: 'VALVES',
    defaultName: 'DRV Balancing Valve',
    kModel: 'FIXED_K',
    defaultLossMode: 'KV',
    allowedLossModes: ['KV', 'CV', 'DATASHEET_DP', 'K'],
    supportsConnectionOverride: false,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'DN 15-300: Auto full-open Kv (2.2..1743) | Editable Kv / Cv / Datasheet dP',
    citation: 'Tabulated Fixed-Orifice DRV Balancing Valve Kv & IEC 60534-2-1',
    standardRefId: 'ISA-IEC-CVKV',
  },
  {
    type: 'VALVE_CONTROL',
    label: 'Control Valve (2-Way / PICV)',
    shortLabel: 'Ctrl Valve',
    category: 'VALVES',
    defaultName: 'Motorized Control Valve',
    kModel: 'FIXED_K',
    defaultLossMode: 'KV',
    allowedLossModes: ['KV', 'CV', 'DATASHEET_DP', 'K'],
    supportsConnectionOverride: false,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Submittal Kv / Cv (IEC 60534-2-1 / ANSI-ISA-75.01) or Datasheet dP',
    citation: 'ANSI/ISA-75.01 & IEC 60534-2-1 Control Valve Flow Coefficient',
    standardRefId: 'ISA-IEC-CVKV',
    advisoryNote: 'Enter valve authority Kv, Cv, or manufacturer submittal pressure drop before final pump selection.',
  },
  {
    type: 'Y_STRAINER_K',
    label: 'Y-Strainer',
    shortLabel: 'Y-Strainer',
    category: 'STRAINERS',
    defaultName: 'Y-Strainer',
    kModel: 'LE_OVER_D_FT',
    defaultLossMode: 'KV',
    allowedLossModes: ['KV', 'CV', 'DATASHEET_DP', 'K'],
    leOverDThreaded: 250,
    leOverDFlanged: 250,
    supportsConnectionOverride: true,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'DN 50-350 Clean Screen: Auto Kv (68..2700) | Other sizes: K = 250·f_T | Editable dP for fouled design',
    citation: 'Tabulated Clean Y-Strainer Kv (DN 50-350) & HVAC screening basis (250·f_T)',
    standardRefId: 'ISA-IEC-CVKV',
    advisoryNote:
      'Auto Kv models a clean screen only. Switch Method to dP if you want to enter a manufacturer fouled (50% clogged) pressure drop.',
  },
  {
    type: 'FLEX_CONNECTOR',
    label: 'Flexible Connector',
    shortLabel: 'Flex Conn',
    category: 'STRAINERS',
    defaultName: 'Flexible Connector',
    kModel: 'FIXED_K',
    defaultLossMode: 'DATASHEET_DP',
    allowedLossModes: ['DATASHEET_DP', 'K', 'KV'],
    fixedK: 0,
    supportsConnectionOverride: false,
    requiresOtherNps: false,
    supportsTheta: false,
    supportsEntranceProfile: false,
    supportsLiftCheckStyle: false,
    supportsSwingCheckStyle: false,
    formulaSummary: 'Manufacturer submittal dP (default 0 until entered) or optional K / Kv',
    citation: 'ASHRAE HVAC Systems & Equipment Ch. 44 (Flexible Connector Submittal dP)',
    standardRefId: 'ASHRAE-S44-PUMPS',
    advisoryNote: 'Initialized to 0 pressure drop until manufacturer submittal dP (typically 1-5 kPa) or K is entered.',
  },
];

export const FITTINGS_CATALOG_MAP: Record<FittingType, FittingCatalogEntry> =
  Object.fromEntries(FITTINGS_CATALOG.map((entry) => [entry.type, entry])) as Record<
    FittingType,
    FittingCatalogEntry
  >;
