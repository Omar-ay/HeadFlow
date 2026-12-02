import {
  DEFAULT_CHW_TEMP_C,
  IEC_WATER_REF_DENSITY_KG_M3,
  MAX_WATER_TEMP_C,
  MIN_WATER_TEMP_C,
  WATER_PROPERTIES_TABLE,
} from '../data/waterProperties';
import type { FluidConfig, ResolvedFluid } from '../types';

/**
 * Resolves fluid thermophysical properties into canonical SI units.
 *
 * - PURE_WATER: Clamps temperature to 4..100 °C, linearly interpolates density rho(T),
 *   and uses Arrhenius log-linear interpolation on ln(mu(T)) across WATER_PROPERTIES_TABLE
 *   (IAPWS-95 / CIPM / IAPWS-2008 / ASHRAE Fundamentals Ch. 1).
 * - CUSTOM: Validates densityKgM3 > 0 and dynamicViscosityPaS > 0 strictly.
 * - Specific Gravity: SG = rho / 1000.0 (exact IEC 60534-2-1 reference density).
 */
export function resolveFluid(config: FluidConfig): ResolvedFluid {
  if (config.mode === 'CUSTOM') {
    const { densityKgM3, dynamicViscosityPaS, name } = config;
    if (!Number.isFinite(densityKgM3) || densityKgM3 <= 0) {
      throw new RangeError(
        `Custom fluid density must be a finite number strictly greater than 0 kg/m³ (received ${densityKgM3}).`,
      );
    }
    if (!Number.isFinite(dynamicViscosityPaS) || dynamicViscosityPaS <= 0) {
      throw new RangeError(
        `Custom fluid dynamic viscosity must be a finite number strictly greater than 0 Pa·s (received ${dynamicViscosityPaS}).`,
      );
    }

    const label = name && name.trim().length > 0 ? name.trim() : 'Custom Fluid';
    return {
      label,
      mode: 'CUSTOM',
      densityKgM3,
      dynamicViscosityPaS,
      kinematicViscosityM2S: dynamicViscosityPaS / densityKgM3,
      specificGravity: densityKgM3 / IEC_WATER_REF_DENSITY_KG_M3,
      referenceId: 'ISA-IEC-CVKV',
    };
  }

  const rawTemp = Number.isFinite(config.temperatureC)
    ? config.temperatureC
    : DEFAULT_CHW_TEMP_C;
  const clampedTemp = Math.min(MAX_WATER_TEMP_C, Math.max(MIN_WATER_TEMP_C, rawTemp));

  const table = WATER_PROPERTIES_TABLE;
  let densityKgM3 = table[0].densityKgM3;
  let dynamicViscosityPaS = table[0].dynamicViscosityPaS;

  if (clampedTemp <= table[0].tempC) {
    densityKgM3 = table[0].densityKgM3;
    dynamicViscosityPaS = table[0].dynamicViscosityPaS;
  } else if (clampedTemp >= table[table.length - 1].tempC) {
    const last = table[table.length - 1];
    densityKgM3 = last.densityKgM3;
    dynamicViscosityPaS = last.dynamicViscosityPaS;
  } else {
    for (let i = 0; i < table.length - 1; i += 1) {
      const low = table[i];
      const high = table[i + 1];
      if (clampedTemp === low.tempC) {
        densityKgM3 = low.densityKgM3;
        dynamicViscosityPaS = low.dynamicViscosityPaS;
        break;
      }
      if (clampedTemp === high.tempC) {
        densityKgM3 = high.densityKgM3;
        dynamicViscosityPaS = high.dynamicViscosityPaS;
        break;
      }
      if (clampedTemp > low.tempC && clampedTemp < high.tempC) {
        const frac = (clampedTemp - low.tempC) / (high.tempC - low.tempC);
        // Linear interpolation for density rho(T)
        densityKgM3 = low.densityKgM3 + frac * (high.densityKgM3 - low.densityKgM3);
        // Arrhenius log-linear interpolation on ln(mu(T))
        const lnMuLow = Math.log(low.dynamicViscosityPaS);
        const lnMuHigh = Math.log(high.dynamicViscosityPaS);
        dynamicViscosityPaS = Math.exp(lnMuLow + frac * (lnMuHigh - lnMuLow));
        break;
      }
    }
  }

  const formattedTemp = Number(clampedTemp.toFixed(1));
  return {
    label: `Pure Water @ ${formattedTemp} °C`,
    mode: 'PURE_WATER',
    temperatureC: clampedTemp,
    densityKgM3,
    dynamicViscosityPaS,
    kinematicViscosityM2S: dynamicViscosityPaS / densityKgM3,
    specificGravity: densityKgM3 / IEC_WATER_REF_DENSITY_KG_M3,
    referenceId: 'IAPWS-95-NIST',
  };
}
