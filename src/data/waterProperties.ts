import type { WaterPropertyRow } from '../types';

/** Exact ISO 80000-3 / NIST standard gravitational acceleration (m/s²). */
export const STANDARD_GRAVITY_MS2 = 9.80665;

/** Exact IEC 60534-2-1 reference water density for Specific Gravity SG = rho / 1000.0 (kg/m³). */
export const IEC_WATER_REF_DENSITY_KG_M3 = 1000.0;

/** Exact conversion factor: 1 kg/m³ = 0.062427960576 lb/ft³ (from 0.3048³ / 0.45359237). */
export const KG_M3_TO_LB_FT3 = 0.062427960576;

/** Standard default water temperature (20.0 °C) unless changed by the user or sample project. */
export const DEFAULT_CHW_TEMP_C = 20.0;
export const MIN_WATER_TEMP_C = 4.0;
export const MAX_WATER_TEMP_C = 100.0;

/** Quick-select temperature chips (°C) in the Fluid Bar. */
export const WATER_QUICK_TEMP_CHIPS_C = [5, 7, 10, 12, 20] as const;

function makeWaterRow(
  tempC: number,
  densityKgM3: number,
  dynamicViscosityPaS: number,
): WaterPropertyRow {
  const tempF = Math.round((tempC * 1.8 + 32) * 10) / 10;
  const densityLbFt3 = Math.round(densityKgM3 * KG_M3_TO_LB_FT3 * 10000) / 10000;
  const dynamicViscosityCp = Math.round(dynamicViscosityPaS * 1000 * 10000) / 10000;
  const kinematicViscosityM2S = dynamicViscosityPaS / densityKgM3;
  const specificGravity = densityKgM3 / IEC_WATER_REF_DENSITY_KG_M3;

  return {
    tempC,
    tempF,
    densityKgM3,
    densityLbFt3,
    dynamicViscosityPaS,
    dynamicViscosityCp,
    kinematicViscosityM2S,
    specificGravity,
  };
}

/**
 * Verified Pure Water Thermophysical Properties at 101.325 kPa (saturated liquid at 100 °C).
 * Sources:
 * - Density: IAPWS-95 / CIPM (Tanaka et al., 2001) / NIST Chemistry WebBook / ASHRAE Fundamentals Ch. 1 Table 3.
 * - Dynamic Viscosity: IAPWS Formulation 2008 / NIST Chemistry WebBook / ASHRAE Fundamentals Ch. 1 Table 6.
 *
 * Interpolation rule for intermediate temperatures (4 <= T <= 100 °C):
 * - Density rho(T): linear interpolation between bracketing rows.
 * - Dynamic viscosity mu(T): log-linear (Arrhenius) interpolation on ln(mu) between bracketing rows.
 */
export const WATER_PROPERTIES_TABLE: readonly WaterPropertyRow[] = [
  makeWaterRow(4, 999.97, 0.0015673),
  makeWaterRow(5, 999.97, 0.0015182),
  makeWaterRow(7, 999.90, 0.0014271), // Default CHW operating point (44.6 °F)
  makeWaterRow(10, 999.70, 0.0013059),
  makeWaterRow(12, 999.50, 0.0012340),
  makeWaterRow(15, 999.10, 0.0011376),
  makeWaterRow(20, 998.21, 0.0010016),
  makeWaterRow(25, 997.05, 0.0008900),
  makeWaterRow(30, 995.65, 0.0007972),
  makeWaterRow(40, 992.22, 0.0006527),
  makeWaterRow(50, 988.05, 0.0005465),
  makeWaterRow(60, 983.21, 0.0004660),
  makeWaterRow(70, 977.78, 0.0004039),
  makeWaterRow(80, 971.80, 0.0003540),
  makeWaterRow(90, 965.32, 0.0003142),
  makeWaterRow(100, 958.35, 0.0002816),
];
