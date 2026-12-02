import type {
  ButterflyOpeningAngle,
  FittingType,
  LiftCheckStyle,
  NominalPipeSize,
} from '../types';

/**
 * Unbranded valve & strainer Kv tables (m3/h at 1 bar) by nominal pipe size.
 * Intermediate non-tabulated sizes (e.g. 3-1/2" / DN 90) are linearly interpolated.
 */

export const BUTTERFLY_OPENING_ANGLES: readonly ButterflyOpeningAngle[] = [
  10, 20, 30, 40, 50, 60, 70, 80, 90,
];

/** Concentric Butterfly Valve Kv by pipe size and disc opening angle (10 deg to 90 deg full open). */
export const BUTTERFLY_VALVE_ANGLE_KV_TABLE: Partial<
  Record<NominalPipeSize, Record<ButterflyOpeningAngle, number>>
> = {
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
export const BUTTERFLY_VALVE_KV_TABLE: Partial<Record<NominalPipeSize, number>> =
  Object.fromEntries(
    Object.entries(BUTTERFLY_VALVE_ANGLE_KV_TABLE).map(([nps, angles]) => [nps, angles[90]]),
  ) as Partial<Record<NominalPipeSize, number>>;

/** Fixed-Orifice DRV Balancing Valve full-open Kvs (DN 15 to DN 300). */
export const DRV_BALANCING_KV_TABLE: Partial<Record<NominalPipeSize, number>> = {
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
export const BALL_VALVE_KV_TABLE: Partial<Record<NominalPipeSize, number>> = {
  '1/2"': 31.0,
  '3/4"': 45.4,
  '1"': 63.2,
  '1-1/4"': 101.8,
  '1-1/2"': 375.0,
  '2"': 420.0,
};

/** Double-Door Wafer Check Valve Kv (DN 50 to DN 600). */
export const DOUBLE_DOOR_CHECK_KV_TABLE: Partial<Record<NominalPipeSize, number>> = {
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
export const Y_STRAINER_KV_TABLE: Partial<Record<NominalPipeSize, number>> = {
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

/**
 * Returns the tabulated Concentric Butterfly Valve Kv for the specified NPS and disc angle (default 90 deg),
 * or undefined if the size is smaller than DN 50 (2").
 */
export function getButterflyValveKv(
  nps: NominalPipeSize,
  angleDeg: ButterflyOpeningAngle = 90,
): number | undefined {
  const row = BUTTERFLY_VALVE_ANGLE_KV_TABLE[nps];
  if (!row) return undefined;
  return row[angleDeg] ?? row[90];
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
): number | undefined {
  switch (type) {
    case 'VALVE_BALL':
      return BALL_VALVE_KV_TABLE[nps];
    case 'VALVE_BUTTERFLY':
      return getButterflyValveKv(nps, butterflyAngleDeg);
    case 'VALVE_LIFT_CHECK':
      return (liftCheckStyle ?? 'WAFER_TILTING_DISC') === 'WAFER_TILTING_DISC'
        ? DOUBLE_DOOR_CHECK_KV_TABLE[nps]
        : undefined;
    case 'VALVE_BALANCING_DRV':
      return DRV_BALANCING_KV_TABLE[nps];
    case 'Y_STRAINER_K':
      return Y_STRAINER_KV_TABLE[nps];
    default:
      return undefined;
  }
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
