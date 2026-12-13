import {
  DEFAULT_KV_CATALOG_CONFIG,
  type ButterflyOpeningAngle,
  type FittingType,
  type KvCatalogConfig,
  type KvManufacturerId,
  type KvValveCategory,
  type LiftCheckStyle,
  type NominalPipeSize,
} from '../types';

/**
 * Multi-manufacturer valve & strainer Kv tables (m3/h at 1 bar) by nominal pipe size.
 * Only publicly available manufacturer datasheet sizes/categories are tabulated;
 * missing entries fall back cleanly to Crane Fluid Systems, then to Crane TP-410 K factors.
 */

export const KV_CATALOG_DISCLAIMER =
  'Manufacturer Kv values are compiled from publicly available technical datasheets for preliminary design reference only. HeadFlow is not affiliated with, sponsored by, or endorsed by any listed manufacturer. Verify final selections against the latest official submittal.';

export const BUTTERFLY_OPENING_ANGLES: readonly ButterflyOpeningAngle[] = [
  10, 20, 30, 40, 50, 60, 70, 80, 90,
];

export interface KvValveCategoryMeta {
  id: KvValveCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export const KV_VALVE_CATEGORIES: readonly KvValveCategoryMeta[] = [
  {
    id: 'VALVE_BALANCING_DRV',
    label: 'DRV Balancing Valve (Full Open Kvs)',
    shortLabel: 'DRV Balancing',
    description: 'Double regulating commissioning valve at 100% open Kvs.',
  },
  {
    id: 'VALVE_BUTTERFLY',
    label: 'Concentric Butterfly Valve (10..90 deg)',
    shortLabel: 'Butterfly Valve',
    description: 'Lugged / wafer concentric butterfly valve across disc angles 10 deg to 90 deg.',
  },
  {
    id: 'VALVE_BALL',
    label: 'Full-Port Ball Valve',
    shortLabel: 'Ball Valve',
    description: 'Full-bore isolation ball valve (DN 15 to DN 50).',
  },
  {
    id: 'VALVE_LIFT_CHECK',
    label: 'Double-Door Wafer Check Valve',
    shortLabel: 'Wafer Check',
    description: 'Spring-assisted double-door / tilting-disc wafer check valve.',
  },
  {
    id: 'Y_STRAINER_K',
    label: 'Y-Strainer (Clean Screen)',
    shortLabel: 'Y-Strainer',
    description: 'Clean-basket Y-strainer Kv; switch fitting method to dP for fouled allowance.',
  },
] as const;

export const KV_VALVE_CATEGORY_LABELS: Record<KvValveCategory, string> = Object.fromEntries(
  KV_VALVE_CATEGORIES.map((c) => [c.id, c.label]),
) as Record<KvValveCategory, string>;

export interface KvManufacturerMeta {
  id: KvManufacturerId;
  name: string;
  region: string;
  seriesByCategory: Partial<Record<KvValveCategory, string>>;
  notes: string;
}

export const KV_MANUFACTURERS: readonly KvManufacturerMeta[] = [
  {
    id: 'CRANE',
    name: 'Crane Fluid Systems',
    region: 'UK / Global',
    seriesByCategory: {
      VALVE_BALANCING_DRV: 'D921 (DN15-50) / DM921 (DN65-300)',
      VALVE_BUTTERFLY: 'F612 / F615 (DN50-300)',
      VALVE_LIFT_CHECK: 'FM463 / FM466 Wafer Double-Door',
      Y_STRAINER_K: 'D297 (DN15-50) / FM276 (DN50-300)',
    },
    notes:
      'Default baseline catalog. D171 ball valves have no published Kv and use Crane TP-410 K = 3 * f_T.',
  },
  {
    id: 'MAPLEF',
    name: 'Maplef',
    region: 'Canada',
    seriesByCategory: {
      VALVE_BALANCING_DRV: 'DRV Series (DN15-300)',
      VALVE_BUTTERFLY: 'Concentric BFV (DN50-600)',
      VALVE_BALL: 'Full-Port Ball (DN15-50)',
      VALVE_LIFT_CHECK: 'Double-Door Wafer Check (DN50-600)',
      Y_STRAINER_K: 'Y-Strainer Clean Screen (DN50-350)',
    },
    notes:
      'Legacy HeadFlow v1.0 reference dataset covering all five categories through DN600 where tabulated.',
  },
  {
    id: 'HERZ',
    name: 'HERZ Armaturen',
    region: 'Austria / Global',
    seriesByCategory: {
      VALVE_BALANCING_DRV: 'STROMAX 4217 GM / 4218 GF',
      VALVE_BUTTERFLY: '4219 (DN50-300)',
      Y_STRAINER_K: '4111 (DN15-200)',
    },
    notes:
      'Tabulates DRV, Butterfly, and Y-Strainer (up to DN200); Ball and Wafer Check fall back to Crane.',
  },
  {
    id: 'DANFOSS',
    name: 'Danfoss',
    region: 'Denmark / Global',
    seriesByCategory: {
      VALVE_BALANCING_DRV: 'LENO MSV-BD / MSV-F2',
      VALVE_BUTTERFLY: 'SYLAX / VFY (DN50-300)',
      VALVE_BALL: 'BVR Full Bore PN40 (DN15-50)',
      VALVE_LIFT_CHECK: 'NVD 802 / Socla 802 (DN50-200)',
      Y_STRAINER_K: 'FVF Normal Screen (DN15-300)',
    },
    notes:
      '90 deg full-open SYLAX/VFY and all 5 categories; NVD 802 DN250-300 falls back to Crane.',
  },
  {
    id: 'IMI_TA',
    name: 'IMI Hydronic (TA)',
    region: 'Sweden / Global',
    seriesByCategory: {
      VALVE_BALANCING_DRV: 'STAD / STAF-SG',
    },
    notes:
      'Specializes in STAD / STAF-SG balancing valves; remaining categories fall back to Crane.',
  },
  {
    id: 'OVENTROP',
    name: 'Oventrop',
    region: 'Germany / Global',
    seriesByCategory: {
      VALVE_BALANCING_DRV: 'Hydrocontrol VTR / VFR-VFC',
      VALVE_BALL: 'Optibal (DN15-50)',
      Y_STRAINER_K: 'Bronze / CI Strainer (DN15-200)',
    },
    notes:
      'Tabulates Hydrocontrol DRV, Optibal Ball, and Strainer (up to DN200); Butterfly and Wafer Check fall back to Crane.',
  },
  {
    id: 'BRAY',
    name: 'Bray Controls',
    region: 'USA / Global',
    seriesByCategory: {
      VALVE_BUTTERFLY: 'Series 30/31 (DN50-500, Cv/1.156)',
    },
    notes:
      'Series 30/31 Butterfly Valves (2" to 20") converted from published ANSI/ISA Cv using Kv = Cv / 1.156.',
  },
] as const;

export const KV_MANUFACTURER_MAP: Record<KvManufacturerId, KvManufacturerMeta> =
  Object.fromEntries(KV_MANUFACTURERS.map((m) => [m.id, m])) as Record<
    KvManufacturerId,
    KvManufacturerMeta
  >;

type NpsKvTable = Partial<Record<NominalPipeSize, number>>;
type ButterflyAngleKvTable = Partial<
  Record<NominalPipeSize, Partial<Record<ButterflyOpeningAngle, number>>>
>;

export interface ManufacturerKvTables {
  VALVE_BALANCING_DRV?: NpsKvTable;
  VALVE_BUTTERFLY?: ButterflyAngleKvTable;
  VALVE_BALL?: NpsKvTable;
  VALVE_LIFT_CHECK?: NpsKvTable;
  Y_STRAINER_K?: NpsKvTable;
}

function roundKv(value: number): number {
  return value < 10 ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
}

function buildButterflyTableFullOpenOnly(kv90Table: NpsKvTable): ButterflyAngleKvTable {
  const result: ButterflyAngleKvTable = {};
  for (const [nps, kv90] of Object.entries(kv90Table) as [NominalPipeSize, number][]) {
    result[nps] = { 90: kv90 };
  }
  return result;
}

function interpolateButterflyRowMidpoint(
  low: Record<ButterflyOpeningAngle, number>,
  high: Record<ButterflyOpeningAngle, number>,
  applyRounding = false,
): Record<ButterflyOpeningAngle, number> {
  const row = {} as Record<ButterflyOpeningAngle, number>;
  for (const angle of BUTTERFLY_OPENING_ANGLES) {
    const mid = (low[angle] + high[angle]) / 2;
    row[angle] = applyRounding ? roundKv(mid) : mid;
  }
  return row;
}

function buildBrayButterflyTable(): ButterflyAngleKvTable {
  const cvTable: Partial<Record<NominalPipeSize, Record<ButterflyOpeningAngle, number>>> = {
    '2"': { 90: 144, 80: 114, 70: 84, 60: 61, 50: 43, 40: 27, 30: 16, 20: 7, 10: 1 },
    '2-1/2"': { 90: 282, 80: 223, 70: 163, 60: 107, 50: 67, 40: 43, 30: 24, 20: 11, 10: 1.5 },
    '3"': { 90: 461, 80: 364, 70: 267, 60: 154, 50: 96, 40: 61, 30: 35, 20: 15, 10: 2 },
    '4"': { 90: 841, 80: 701, 70: 496, 60: 274, 50: 171, 40: 109, 30: 62, 20: 27, 10: 3 },
    '5"': { 90: 1376, 80: 1146, 70: 775, 60: 428, 50: 268, 40: 170, 30: 98, 20: 43, 10: 5 },
    '6"': { 90: 1850, 80: 1542, 70: 1025, 60: 567, 50: 354, 40: 225, 30: 129, 20: 56, 10: 6 },
    '8"': { 90: 3316, 80: 2842, 70: 1862, 60: 1081, 50: 680, 40: 421, 30: 241, 20: 102, 10: 12 },
    '10"': { 90: 5430, 80: 4525, 70: 2948, 60: 1710, 50: 1076, 40: 667, 30: 382, 20: 162, 10: 19 },
    '12"': { 90: 8077, 80: 6731, 70: 4393, 60: 2563, 50: 1594, 40: 1005, 30: 555, 20: 235, 10: 27 },
    '14"': { 90: 10538, 80: 8874, 70: 5939, 60: 3384, 50: 2149, 40: 1320, 30: 756, 20: 299, 10: 34 },
    '16"': { 90: 13966, 80: 11761, 70: 7867, 60: 4483, 50: 2847, 40: 1749, 30: 1001, 20: 397, 10: 45 },
    '18"': { 90: 17214, 80: 14496, 70: 10065, 60: 5736, 50: 3643, 40: 2237, 30: 1281, 20: 507, 10: 58 },
    '20"': { 90: 22339, 80: 18812, 70: 12535, 60: 7144, 50: 4536, 40: 2786, 30: 1595, 20: 632, 10: 72 },
  };

  const kvTable: Partial<Record<NominalPipeSize, Record<ButterflyOpeningAngle, number>>> = {};
  for (const [nps, angles] of Object.entries(cvTable) as [
    NominalPipeSize,
    Record<ButterflyOpeningAngle, number>,
  ][]) {
    const row = {} as Record<ButterflyOpeningAngle, number>;
    for (const angle of BUTTERFLY_OPENING_ANGLES) {
      row[angle] = roundKv(angles[angle] / 1.156);
    }
    kvTable[nps] = row;
  }

  if (kvTable['3"'] && kvTable['4"']) {
    kvTable['3-1/2"'] = interpolateButterflyRowMidpoint(kvTable['3"'], kvTable['4"'], true);
  }

  return kvTable;
}

// ---------------------------------------------------------------------------
// 1) CRANE FLUID SYSTEMS (Default)
// ---------------------------------------------------------------------------
const CRANE_DRV_KV_TABLE: NpsKvTable = {
  '1/2"': 2.14,
  '3/4"': 3.61,
  '1"': 6.37,
  '1-1/4"': 12.3,
  '1-1/2"': 21.3,
  '2"': 31.3,
  '2-1/2"': 85,
  '3"': 111,
  '3-1/2"': 128.5,
  '4"': 146,
  '5"': 250,
  '6"': 380,
  '8"': 600,
  '10"': 1211,
  '12"': 1521,
};

const CRANE_BUTTERFLY_ANGLE_KV_TABLE: ButterflyAngleKvTable = buildButterflyTableFullOpenOnly({
  '2"': 98,
  '2-1/2"': 167,
  '3"': 258,
  '3-1/2"': 385,
  '4"': 512,
  '5"': 872,
  '6"': 1347,
  '8"': 2675,
  '10"': 4555,
  '12"': 7037,
});

const CRANE_Y_STRAINER_KV_TABLE: NpsKvTable = {
  '1/2"': 4.4,
  '3/4"': 9.5,
  '1"': 16.5,
  '1-1/4"': 24.5,
  '1-1/2"': 30.8,
  '2"': 58,
  '2-1/2"': 89,
  '3"': 127,
  '3-1/2"': 153.5,
  '4"': 180,
  '5"': 268,
  '6"': 356,
  '8"': 630,
  '10"': 901,
  '12"': 1247,
};

const CRANE_DOUBLE_DOOR_CHECK_KV_TABLE: NpsKvTable = {
  '2"': 44,
  '2-1/2"': 102,
  '3"': 128,
  '3-1/2"': 165.5,
  '4"': 203,
  '5"': 445.5,
  '6"': 688,
  '8"': 1315,
  '10"': 2242.5,
  '12"': 3170,
};

// ---------------------------------------------------------------------------
// 2) MAPLEF (Legacy HeadFlow v1.0 dataset preserved verbatim)
// ---------------------------------------------------------------------------

/** Concentric Butterfly Valve Kv by pipe size and disc opening angle (10 deg to 90 deg full open). */
export const BUTTERFLY_VALVE_ANGLE_KV_TABLE: ButterflyAngleKvTable = {
  '2"': { 10: 0.05, 20: 3, 30: 6, 40: 13, 50: 23, 60: 38, 70: 60, 80: 90, 90: 98 },
  '2-1/2"': { 10: 0.09, 20: 5, 30: 10, 40: 21, 50: 38, 60: 64, 70: 102, 80: 152, 90: 168 },
  '3"': { 10: 0.17, 20: 8, 30: 15, 40: 33, 50: 60, 60: 99, 70: 156, 80: 235, 90: 258 },
  '3-1/2"': {
    10: 0.215,
    20: 11.5,
    30: 23,
    40: 50,
    50: 89.5,
    60: 148,
    70: 233.5,
    80: 351,
    90: 385.5,
  },
  '4"': { 10: 0.26, 20: 15, 30: 31, 40: 67, 50: 119, 60: 197, 70: 311, 80: 467, 90: 513 },
  '5"': { 10: 0.43, 20: 25, 30: 52, 40: 114, 50: 203, 60: 335, 70: 530, 80: 795, 90: 874 },
  '6"': { 10: 0.68, 20: 38, 30: 81, 40: 175, 50: 313, 60: 517, 70: 819, 80: 1228, 90: 1350 },
  '8"': { 10: 1.71, 20: 76, 30: 161, 40: 349, 50: 621, 60: 1027, 70: 1626, 80: 2439, 90: 2680 },
  '10"': {
    10: 2.56,
    20: 129,
    30: 274,
    40: 593,
    50: 1057,
    60: 1751,
    70: 2769,
    80: 4153,
    90: 4564,
  },
  '12"': {
    10: 3.42,
    20: 200,
    30: 423,
    40: 916,
    50: 1633,
    60: 2703,
    70: 4278,
    80: 6416,
    90: 7051,
  },
  '14"': {
    10: 5.13,
    20: 289,
    30: 611,
    40: 1324,
    50: 2360,
    60: 3904,
    70: 6179,
    80: 9268,
    90: 10185,
  },
  '16"': {
    10: 6.84,
    20: 397,
    30: 840,
    40: 1821,
    50: 3245,
    60: 5369,
    70: 8497,
    80: 12746,
    90: 14007,
  },
  '18"': {
    10: 9.4,
    20: 526,
    30: 1113,
    40: 2412,
    50: 4297,
    60: 7111,
    70: 11255,
    80: 16882,
    90: 18551,
  },
  '20"': {
    10: 11.97,
    20: 676,
    30: 1408,
    40: 3101,
    50: 5526,
    60: 9144,
    70: 14471,
    80: 21706,
    90: 23853,
  },
  '24"': {
    10: 18.8,
    20: 1044,
    30: 2211,
    40: 4791,
    50: 8538,
    60: 14126,
    70: 22356,
    80: 33535,
    90: 36851,
  },
};

/** Concentric Butterfly Valve full-open 90 deg Kv (DN 50 to DN 600). */
export const BUTTERFLY_VALVE_KV_TABLE: NpsKvTable = Object.fromEntries(
  Object.entries(BUTTERFLY_VALVE_ANGLE_KV_TABLE)
    .filter(([, angles]) => angles?.[90] !== undefined)
    .map(([nps, angles]) => [nps, angles[90] as number]),
) as NpsKvTable;

/** Fixed-Orifice DRV Balancing Valve full-open Kvs (DN 15 to DN 300). */
export const DRV_BALANCING_KV_TABLE: NpsKvTable = {
  '1/2"': 2.2,
  '3/4"': 4.6,
  '1"': 8.5,
  '1-1/4"': 16.7,
  '1-1/2"': 26.1,
  '2"': 43.2,
  '2-1/2"': 104,
  '3"': 116,
  '3-1/2"': 164.5,
  '4"': 213,
  '5"': 333,
  '6"': 476,
  '8"': 768,
  '10"': 1153,
  '12"': 1743,
};

/** Full-Port Ball Valve Kv (DN 15 to DN 50). */
export const BALL_VALVE_KV_TABLE: NpsKvTable = {
  '1/2"': 31.0,
  '3/4"': 45.4,
  '1"': 63.2,
  '1-1/4"': 101.8,
  '1-1/2"': 375.0,
  '2"': 420.0,
};

/** Double-Door Wafer Check Valve Kv (DN 50 to DN 600). */
export const DOUBLE_DOOR_CHECK_KV_TABLE: NpsKvTable = {
  '2"': 63,
  '2-1/2"': 109,
  '3"': 172,
  '3-1/2"': 230.5,
  '4"': 289,
  '5"': 476,
  '6"': 750,
  '8"': 1432,
  '10"': 2330,
  '12"': 3676,
  '14"': 5274,
  '16"': 7306,
  '18"': 9246,
  '20"': 11415,
  '24"': 17573,
};

/** Y-Strainer clean screen Kv at 1 bar (DN 50 to DN 350). */
export const Y_STRAINER_KV_TABLE: NpsKvTable = {
  '2"': 68,
  '2-1/2"': 90,
  '3"': 145,
  '3-1/2"': 195,
  '4"': 245,
  '5"': 370,
  '6"': 550,
  '8"': 850,
  '10"': 1500,
  '12"': 2200,
  '14"': 2700,
};

// ---------------------------------------------------------------------------
// 3) HERZ ARMATUREN
// ---------------------------------------------------------------------------
const HERZ_DRV_KV_TABLE: NpsKvTable = {
  '1/2"': 3.49,
  '3/4"': 6.11,
  '1"': 9.22,
  '1-1/4"': 18.83,
  '1-1/2"': 23.29,
  '2"': 35.26,
  '2-1/2"': 75,
  '3"': 110,
  '3-1/2"': 137.5,
  '4"': 165,
  '5"': 241,
  '6"': 372,
  '8"': 704,
  '10"': 812,
  '12"': 1383,
};

const HERZ_BUTTERFLY_ANGLE_KV_TABLE: ButterflyAngleKvTable = buildButterflyTableFullOpenOnly({
  '2"': 91,
  '2-1/2"': 206,
  '3"': 436,
  '3-1/2"': 548,
  '4"': 660,
  '5"': 1300,
  '6"': 2100,
  '8"': 4100,
  '10"': 6090,
  '12"': 9570,
});

const HERZ_Y_STRAINER_KV_TABLE: NpsKvTable = {
  '1/2"': 3.1,
  '3/4"': 7.1,
  '1"': 12.0,
  '1-1/4"': 21.5,
  '1-1/2"': 30.0,
  '2"': 51.0,
  '2-1/2"': 70.0,
  '3"': 114.0,
  '3-1/2"': 155.5,
  '4"': 197.0,
  '5"': 271.0,
  '6"': 349.0,
  '8"': 449.0,
};

// ---------------------------------------------------------------------------
// 4) DANFOSS
// ---------------------------------------------------------------------------
const DANFOSS_DRV_KV_TABLE: NpsKvTable = {
  '1/2"': 3.0,
  '3/4"': 6.0,
  '1"': 9.5,
  '1-1/4"': 18.0,
  '1-1/2"': 26.0,
  '2"': 40.0,
  '2-1/2"': 93.4,
  '3"': 122.3,
  '3-1/2"': 161.2,
  '4"': 200.0,
  '5"': 304.4,
  '6"': 400.8,
  '8"': 685.6,
  '10"': 952.3,
  '12"': 1380.2,
};

const DANFOSS_BUTTERFLY_ANGLE_KV_TABLE: ButterflyAngleKvTable = buildButterflyTableFullOpenOnly({
  '2"': 174,
  '2-1/2"': 275,
  '3"': 496,
  '3-1/2"': 689.5,
  '4"': 883,
  '5"': 1212,
  '6"': 2500,
  '8"': 3948,
  '10"': 5635,
  '12"': 8520,
});

const DANFOSS_BALL_KV_TABLE: NpsKvTable = {
  '1/2"': 15,
  '3/4"': 28,
  '1"': 39,
  '1-1/4"': 84,
  '1-1/2"': 156,
  '2"': 243,
};

const DANFOSS_Y_STRAINER_KV_TABLE: NpsKvTable = {
  '1/2"': 5.3,
  '3/4"': 9.5,
  '1"': 16.5,
  '1-1/4"': 20.0,
  '1-1/2"': 33.0,
  '2"': 54.0,
  '2-1/2"': 95.0,
  '3"': 140.0,
  '3-1/2"': 170.5,
  '4"': 201.0,
  '5"': 340.0,
  '6"': 526.0,
  '8"': 870.0,
  '10"': 1260.0,
  '12"': 1735.0,
};

const DANFOSS_DOUBLE_DOOR_CHECK_KV_TABLE: NpsKvTable = {
  '2"': 42,
  '2-1/2"': 72,
  '3"': 116,
  '3-1/2"': 164,
  '4"': 212,
  '5"': 302,
  '6"': 458,
  '8"': 546,
};

// ---------------------------------------------------------------------------
// 5) IMI HYDRONIC (TA)
// ---------------------------------------------------------------------------
const IMI_TA_DRV_KV_TABLE: NpsKvTable = {
  '1/2"': 2.52,
  '3/4"': 5.7,
  '1"': 8.7,
  '1-1/4"': 14.2,
  '1-1/2"': 19.2,
  '2"': 33.0,
  '2-1/2"': 85,
  '3"': 123,
  '3-1/2"': 154,
  '4"': 185,
  '5"': 294,
  '6"': 400,
  '8"': 765,
  '10"': 1185,
  '12"': 1450,
};

// ---------------------------------------------------------------------------
// 6) OVENTROP
// ---------------------------------------------------------------------------
const OVENTROP_DRV_KV_TABLE: NpsKvTable = {
  '1/2"': 3.88,
  '3/4"': 5.71,
  '1"': 8.89,
  '1-1/4"': 19.45,
  '1-1/2"': 27.51,
  '2"': 38.78,
  '2-1/2"': 98,
  '3"': 122,
  '3-1/2"': 161.5,
  '4"': 201,
  '5"': 293,
  '6"': 404,
  '8"': 815,
  '10"': 1200,
  '12"': 1600,
};

const OVENTROP_BALL_KV_TABLE: NpsKvTable = {
  '1/2"': 23,
  '3/4"': 36,
  '1"': 62,
  '1-1/4"': 79,
  '1-1/2"': 124,
  '2"': 178,
};

const OVENTROP_Y_STRAINER_KV_TABLE: NpsKvTable = {
  '1/2"': 4.5,
  '3/4"': 8.5,
  '1"': 14.5,
  '1-1/4"': 24.0,
  '1-1/2"': 38.0,
  '2"': 55.0,
  '2-1/2"': 95,
  '3"': 155,
  '3-1/2"': 202.5,
  '4"': 250,
  '5"': 500,
  '6"': 780,
  '8"': 1250,
};

// ---------------------------------------------------------------------------
// 7) BRAY CONTROLS
// ---------------------------------------------------------------------------
const BRAY_BUTTERFLY_ANGLE_KV_TABLE: ButterflyAngleKvTable = buildBrayButterflyTable();

// ---------------------------------------------------------------------------
// Unified Catalog Map & Resolution Logic
// ---------------------------------------------------------------------------

export const KV_CATALOG_TABLES: Record<KvManufacturerId, ManufacturerKvTables> = {
  CRANE: {
    VALVE_BALANCING_DRV: CRANE_DRV_KV_TABLE,
    VALVE_BUTTERFLY: CRANE_BUTTERFLY_ANGLE_KV_TABLE,
    VALVE_LIFT_CHECK: CRANE_DOUBLE_DOOR_CHECK_KV_TABLE,
    Y_STRAINER_K: CRANE_Y_STRAINER_KV_TABLE,
  },
  MAPLEF: {
    VALVE_BALANCING_DRV: DRV_BALANCING_KV_TABLE,
    VALVE_BUTTERFLY: BUTTERFLY_VALVE_ANGLE_KV_TABLE,
    VALVE_BALL: BALL_VALVE_KV_TABLE,
    VALVE_LIFT_CHECK: DOUBLE_DOOR_CHECK_KV_TABLE,
    Y_STRAINER_K: Y_STRAINER_KV_TABLE,
  },
  HERZ: {
    VALVE_BALANCING_DRV: HERZ_DRV_KV_TABLE,
    VALVE_BUTTERFLY: HERZ_BUTTERFLY_ANGLE_KV_TABLE,
    Y_STRAINER_K: HERZ_Y_STRAINER_KV_TABLE,
  },
  DANFOSS: {
    VALVE_BALANCING_DRV: DANFOSS_DRV_KV_TABLE,
    VALVE_BUTTERFLY: DANFOSS_BUTTERFLY_ANGLE_KV_TABLE,
    VALVE_BALL: DANFOSS_BALL_KV_TABLE,
    VALVE_LIFT_CHECK: DANFOSS_DOUBLE_DOOR_CHECK_KV_TABLE,
    Y_STRAINER_K: DANFOSS_Y_STRAINER_KV_TABLE,
  },
  IMI_TA: {
    VALVE_BALANCING_DRV: IMI_TA_DRV_KV_TABLE,
  },
  OVENTROP: {
    VALVE_BALANCING_DRV: OVENTROP_DRV_KV_TABLE,
    VALVE_BALL: OVENTROP_BALL_KV_TABLE,
    Y_STRAINER_K: OVENTROP_Y_STRAINER_KV_TABLE,
  },
  BRAY: {
    VALVE_BUTTERFLY: BRAY_BUTTERFLY_ANGLE_KV_TABLE,
  },
};

export interface KvResolutionResult {
  kv?: number;
  requestedManufacturer: KvManufacturerId;
  resolvedManufacturer: KvManufacturerId;
  usedCraneFallback: boolean;
  seriesLabel?: string;
}

export function fittingTypeToKvCategory(
  type: FittingType,
  liftCheckStyle: LiftCheckStyle = 'WAFER_TILTING_DISC',
): KvValveCategory | undefined {
  switch (type) {
    case 'VALVE_BALANCING_DRV':
      return 'VALVE_BALANCING_DRV';
    case 'VALVE_BUTTERFLY':
      return 'VALVE_BUTTERFLY';
    case 'VALVE_BALL':
      return 'VALVE_BALL';
    case 'VALVE_LIFT_CHECK':
      return liftCheckStyle === 'WAFER_TILTING_DISC' ? 'VALVE_LIFT_CHECK' : undefined;
    case 'Y_STRAINER_K':
      return 'Y_STRAINER_K';
    default:
      return undefined;
  }
}

export function lookupExactButterflyAngleKv(
  manufacturerId: KvManufacturerId,
  nps: NominalPipeSize,
  angleDeg: ButterflyOpeningAngle,
): number | undefined {
  const row = KV_CATALOG_TABLES[manufacturerId]?.VALVE_BUTTERFLY?.[nps];
  if (!row) return undefined;
  return row[angleDeg];
}

export function getAvailableButterflyAngles(
  kvCatalog: KvCatalogConfig = DEFAULT_KV_CATALOG_CONFIG,
  nps?: NominalPipeSize,
): readonly ButterflyOpeningAngle[] {
  const requestedMfr: KvManufacturerId =
    kvCatalog?.overrides?.VALVE_BUTTERFLY ?? kvCatalog?.preset ?? 'CRANE';

  let table = KV_CATALOG_TABLES[requestedMfr]?.VALVE_BUTTERFLY;
  if (!table || (nps && !table[nps])) {
    table = KV_CATALOG_TABLES.CRANE.VALVE_BUTTERFLY;
  }
  if (!table) return [90];

  const rows = nps
    ? table[nps]
      ? [table[nps]]
      : []
    : (Object.values(table).filter(Boolean) as Partial<
        Record<ButterflyOpeningAngle, number>
      >[]);

  const available = BUTTERFLY_OPENING_ANGLES.filter((angle) =>
    rows.some((row) => row?.[angle] !== undefined),
  );
  return available.length > 0 ? available : [90];
}

export function lookupManufacturerCategoryKv(
  manufacturerId: KvManufacturerId,
  category: KvValveCategory,
  nps: NominalPipeSize,
  butterflyAngleDeg: ButterflyOpeningAngle = 90,
): number | undefined {
  const tables = KV_CATALOG_TABLES[manufacturerId];
  if (!tables) return undefined;

  if (category === 'VALVE_BUTTERFLY') {
    const row = tables.VALVE_BUTTERFLY?.[nps];
    if (!row) return undefined;
    return row[butterflyAngleDeg] ?? row[90];
  }

  return tables[category]?.[nps];
}

/**
 * Resolves Kv ((m3/h)/sqrt(bar)) for a valve/strainer category and NPS under the active
 * KvCatalogConfig, falling back to Crane Fluid Systems whenever the requested manufacturer
 * does not tabulate that category or size.
 */
export function resolveCategoryValveKv(
  category: KvValveCategory,
  nps: NominalPipeSize,
  kvCatalog: KvCatalogConfig = DEFAULT_KV_CATALOG_CONFIG,
  butterflyAngleDeg: ButterflyOpeningAngle = 90,
): KvResolutionResult {
  const requestedManufacturer: KvManufacturerId =
    kvCatalog?.overrides?.[category] ?? kvCatalog?.preset ?? 'CRANE';

  const directKv = lookupManufacturerCategoryKv(
    requestedManufacturer,
    category,
    nps,
    butterflyAngleDeg,
  );
  if (directKv !== undefined) {
    return {
      kv: directKv,
      requestedManufacturer,
      resolvedManufacturer: requestedManufacturer,
      usedCraneFallback: false,
      seriesLabel: KV_MANUFACTURER_MAP[requestedManufacturer].seriesByCategory[category],
    };
  }

  if (requestedManufacturer !== 'CRANE') {
    const craneKv = lookupManufacturerCategoryKv('CRANE', category, nps, butterflyAngleDeg);
    if (craneKv !== undefined) {
      return {
        kv: craneKv,
        requestedManufacturer,
        resolvedManufacturer: 'CRANE',
        usedCraneFallback: true,
        seriesLabel: KV_MANUFACTURER_MAP.CRANE.seriesByCategory[category],
      };
    }
  }

  return {
    kv: undefined,
    requestedManufacturer,
    resolvedManufacturer: requestedManufacturer,
    usedCraneFallback: false,
  };
}

/**
 * Resolves Kv ((m3/h)/sqrt(bar)) for a FittingType and NPS under the active KvCatalogConfig,
 * returning resolution metadata including whether Crane fallback was used.
 */
export function resolveFittingValveKv(
  type: FittingType,
  nps: NominalPipeSize,
  kvCatalog: KvCatalogConfig = DEFAULT_KV_CATALOG_CONFIG,
  liftCheckStyle: LiftCheckStyle = 'WAFER_TILTING_DISC',
  butterflyAngleDeg: ButterflyOpeningAngle = 90,
): KvResolutionResult {
  const category = fittingTypeToKvCategory(type, liftCheckStyle);
  if (!category) {
    const fallbackMfr = kvCatalog?.preset ?? 'CRANE';
    return {
      kv: undefined,
      requestedManufacturer: fallbackMfr,
      resolvedManufacturer: fallbackMfr,
      usedCraneFallback: false,
    };
  }
  return resolveCategoryValveKv(category, nps, kvCatalog, butterflyAngleDeg);
}

/**
 * Returns the tabulated Concentric Butterfly Valve Kv for the specified NPS and disc angle (default 90 deg),
 * or undefined if neither the active manufacturer nor Crane tabulates the size.
 */
export function getButterflyValveKv(
  nps: NominalPipeSize,
  angleDeg: ButterflyOpeningAngle = 90,
  kvCatalog: KvCatalogConfig = DEFAULT_KV_CATALOG_CONFIG,
): number | undefined {
  return resolveFittingValveKv(
    'VALVE_BUTTERFLY',
    nps,
    kvCatalog,
    'WAFER_TILTING_DISC',
    angleDeg,
  ).kv;
}

/**
 * Returns the default auto-selected Kv ((m3/h)/sqrt(bar)) for a Fitting valve/strainer type and NPS,
 * or undefined when no tabulated Kv applies.
 */
export function getDefaultFittingValveKv(
  type: FittingType,
  nps: NominalPipeSize,
  liftCheckStyle?: LiftCheckStyle,
  butterflyAngleDeg: ButterflyOpeningAngle = 90,
  kvCatalog: KvCatalogConfig = DEFAULT_KV_CATALOG_CONFIG,
): number | undefined {
  return resolveFittingValveKv(
    type,
    nps,
    kvCatalog,
    liftCheckStyle ?? 'WAFER_TILTING_DISC',
    butterflyAngleDeg,
  ).kv;
}

/**
 * Exact hydraulic identity converting IEC Kv ((m3/h) / sqrt(bar)) to dimensionless K
 * referenced to the pipe internal diameter idMm (at reference density rho0 = 1000 kg/m3):
 *   dP = 1e5 * (Q_m3h / Kv)^2 = K * (1/2) * 1000 * v^2
 *   => K = ((200 * 3600^2 * pi^2) / 16) * 1e-12 * idMm^4 / Kv^2
 */
const KV_TO_K_CONST = ((200 * 3600 * 3600 * Math.PI * Math.PI) / 16) * 1e-12;

export function kvToKFactor(kv: number, idMm: number): number {
  if (!Number.isFinite(kv) || kv <= 0 || !Number.isFinite(idMm) || idMm <= 0) {
    return 0;
  }
  return (KV_TO_K_CONST * Math.pow(idMm, 4)) / (kv * kv);
}
