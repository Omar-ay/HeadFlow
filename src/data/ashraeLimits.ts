import type { AshraeVelocityLimitSpec, AshraeVelocityProfile } from '../types';

/** Small-pipe threshold: NPS <= 2" (DN 50) always enforces the 1.2 m/s (4.0 ft/s) noise cap. */
export const ASHRAE_SMALL_PIPE_MAX_DN = 50;
export const ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS = 1.2;
export const ASHRAE_SMALL_PIPE_MAX_VELOCITY_FTS = 4.0;

/** Maximum recommended friction rate for pipes > DN 50 (> 2"): 400 Pa/m (4.0 ft H2O / 100 ft). */
export const ASHRAE_MAX_FRICTION_RATE_PA_PER_M = 400;
export const ASHRAE_MAX_FRICTION_RATE_FT_PER_100FT = 4.0;

/** Typical recommended design friction loss band for pipes > DN 50 (> 2"). */
export const ASHRAE_RECOMMENDED_FRICTION_RANGE = {
  minPaPerM: 100,
  typicalPaPerM: 250,
  maxPaPerM: 400,
  minFtPer100Ft: 1.0,
  typicalFtPer100Ft: 2.5,
  maxFtPer100Ft: 4.0,
} as const;

/** Low-velocity advisory threshold (air-entrainment / sedimentation risk when flow > 0). */
export const ASHRAE_MIN_VELOCITY_ADVISORY_MS = 0.6;
export const ASHRAE_MIN_VELOCITY_ADVISORY_FTS = 2.0;

/**
 * Locked 7 ASHRAE Fundamentals Ch. 22 (Pipe Design) velocity-limit profiles.
 * Note: For NPS <= 2" (DN 50), 1.2 m/s (4.0 ft/s) always overrides higher profile limits.
 */
export const ASHRAE_VELOCITY_PROFILES: readonly AshraeVelocityLimitSpec[] = [
  {
    profile: 'ANNUAL_2000H',
    label: '2,000 h/yr Operation (Max 4.3 m/s / 14.0 ft/s)',
    shortLabel: '2,000 h/yr',
    maxVelocityMs: 4.3,
    maxVelocityFts: 14.0,
    description: 'ASHRAE Fundamentals Ch. 22 erosion velocity limit for seasonal ~2,000 h/yr systems.',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
  {
    profile: 'ANNUAL_4000H',
    label: '4,000 h/yr Operation (Max 3.7 m/s / 12.0 ft/s)',
    shortLabel: '4,000 h/yr',
    maxVelocityMs: 3.7,
    maxVelocityFts: 12.0,
    description: 'ASHRAE Fundamentals Ch. 22 erosion velocity limit for standard commercial ~4,000 h/yr CHW systems.',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
  {
    profile: 'ANNUAL_8000H',
    label: '8,000 h/yr Continuous 24/7 (Max 2.4 m/s / 8.0 ft/s)',
    shortLabel: '8,000 h/yr (24/7)',
    maxVelocityMs: 2.4,
    maxVelocityFts: 8.0,
    description: 'ASHRAE Fundamentals Ch. 22 erosion velocity limit for 24/7 continuous central plant CHW operation.',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
  {
    profile: 'PUMP_DISCHARGE',
    label: 'Pump Discharge / Mains (Max 3.7 m/s / 12.0 ft/s)',
    shortLabel: 'Pump Discharge',
    maxVelocityMs: 3.7,
    maxVelocityFts: 12.0,
    recommendedMinMs: 2.5,
    recommendedMinFts: 8.0,
    description: 'Recommended hydronic pump discharge and distribution mains velocity band (2.5–3.7 m/s | 8–12 ft/s).',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
  {
    profile: 'PUMP_SUCTION',
    label: 'Pump Suction Header (Max 2.1 m/s / 7.0 ft/s)',
    shortLabel: 'Pump Suction',
    maxVelocityMs: 2.1,
    maxVelocityFts: 7.0,
    recommendedMinMs: 1.2,
    recommendedMinFts: 4.0,
    description: 'Recommended pump suction velocity band (1.2–2.1 m/s | 4–7 ft/s) to preserve NPSHa and prevent cavitation.',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
  {
    profile: 'HEADER_RISER',
    label: 'Headers & Risers (Max 3.1 m/s / 10.0 ft/s)',
    shortLabel: 'Headers / Risers',
    maxVelocityMs: 3.1,
    maxVelocityFts: 10.0,
    recommendedMinMs: 0.9,
    recommendedMinFts: 3.0,
    description: 'Recommended hydronic headers and vertical risers velocity band (0.9–3.1 m/s | 3–10 ft/s).',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
  {
    profile: 'GENERAL_SERVICE',
    label: 'General CHW Service (Max 3.1 m/s / 10.0 ft/s)',
    shortLabel: 'General Service',
    maxVelocityMs: 3.1,
    maxVelocityFts: 10.0,
    recommendedMinMs: 1.5,
    recommendedMinFts: 5.0,
    description: 'Recommended general hydronic chilled water piping velocity band (1.5–3.1 m/s | 5–10 ft/s).',
    referenceId: 'ASHRAE-F22-LIMITS',
  },
];

export const ASHRAE_VELOCITY_PROFILE_MAP: Record<AshraeVelocityProfile, AshraeVelocityLimitSpec> =
  Object.fromEntries(ASHRAE_VELOCITY_PROFILES.map((spec) => [spec.profile, spec])) as Record<
    AshraeVelocityProfile,
    AshraeVelocityLimitSpec
  >;

export interface AshraeErosionHoursRow {
  annualHours: number;
  maxVelocityMs: number;
  maxVelocityFts: number;
  conservativeMs: number;
  conservativeFts: number;
}

/**
 * Full ASHRAE Fundamentals Ch. 22 (Carrier 1960 basis) erosion velocity table for Standards Drawer display.
 */
export const ASHRAE_EROSION_HOURS_TABLE: readonly AshraeErosionHoursRow[] = [
  { annualHours: 1500, maxVelocityMs: 4.6, maxVelocityFts: 15.0, conservativeMs: 3.7, conservativeFts: 12.0 },
  { annualHours: 2000, maxVelocityMs: 4.3, maxVelocityFts: 14.0, conservativeMs: 3.5, conservativeFts: 11.5 },
  { annualHours: 3000, maxVelocityMs: 4.0, maxVelocityFts: 13.0, conservativeMs: 3.4, conservativeFts: 11.0 },
  { annualHours: 4000, maxVelocityMs: 3.7, maxVelocityFts: 12.0, conservativeMs: 3.1, conservativeFts: 10.0 },
  { annualHours: 6000, maxVelocityMs: 3.0, maxVelocityFts: 10.0, conservativeMs: 2.7, conservativeFts: 9.0 },
  { annualHours: 8000, maxVelocityMs: 2.4, maxVelocityFts: 8.0, conservativeMs: 2.4, conservativeFts: 8.0 },
];
