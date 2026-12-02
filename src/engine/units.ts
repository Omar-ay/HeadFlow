import {
  KG_M3_TO_LB_FT3,
  STANDARD_GRAVITY_MS2,
} from '../data/waterProperties';
import type {
  CustomViscosityUnit,
  SiFlowUnit,
  SiPressureUnit,
  UnitSystem,
} from '../types';

/** Exact SI & US Customary engineering conversion constants. */
export const PA_PER_KPA = 1000;
export const PA_PER_BAR = 100000;
export const PA_PER_PSI = 6894.757293168;
export const M_PER_FT = 0.3048;
export const MM_PER_IN = 25.4;
export const MM_PER_FT = 304.8;
export const M3S_PER_GPM = 0.003785411784 / 60;
export const M3S_PER_LS = 0.001;
export const M3S_PER_M3H = 1 / 3600;
export const W_PER_HP = 745.6998715822702;
export const CV_PER_KV = 1.15609923;
export const KV_PER_CV = 0.86497766;
export const PA_S_PER_CP = 0.001;

export type PowerKind = 'HYDRAULIC' | 'SHAFT' | 'MOTOR';

export function flowToDisplay(
  m3s: number,
  unitSystem: UnitSystem,
  siFlowUnit: SiFlowUnit,
): number {
  if (unitSystem === 'US') {
    return m3s / M3S_PER_GPM;
  }
  return siFlowUnit === 'm3/h' ? m3s / M3S_PER_M3H : m3s / M3S_PER_LS;
}

export function flowFromDisplay(
  value: number,
  unitSystem: UnitSystem,
  siFlowUnit: SiFlowUnit,
): number {
  if (unitSystem === 'US') {
    return value * M3S_PER_GPM;
  }
  return siFlowUnit === 'm3/h' ? value * M3S_PER_M3H : value * M3S_PER_LS;
}

export function flowUnitLabel(
  unitSystem: UnitSystem,
  siFlowUnit: SiFlowUnit,
): string {
  if (unitSystem === 'US') {
    return 'GPM';
  }
  return siFlowUnit === 'm3/h' ? 'm³/h' : 'L/s';
}

export function lengthToDisplay(m: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? m / M_PER_FT : m;
}

export function lengthFromDisplay(value: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? value * M_PER_FT : value;
}

export function lengthUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'ft' : 'm';
}

export function diameterToDisplay(mm: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? mm / MM_PER_IN : mm;
}

export function diameterUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'in' : 'mm';
}

export function velocityToDisplay(ms: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? ms / M_PER_FT : ms;
}

export function velocityUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'ft/s' : 'm/s';
}

export function pressureToDisplay(
  pa: number,
  unitSystem: UnitSystem,
  siPressureUnit: SiPressureUnit = 'kPa',
): number {
  if (unitSystem === 'US') {
    return pa / PA_PER_PSI;
  }
  return siPressureUnit === 'bar' ? pa / PA_PER_BAR : pa / PA_PER_KPA;
}

export function pressureFromDisplay(
  value: number,
  unitSystem: UnitSystem,
  siPressureUnit: SiPressureUnit = 'kPa',
): number {
  if (unitSystem === 'US') {
    return value * PA_PER_PSI;
  }
  return siPressureUnit === 'bar' ? value * PA_PER_BAR : value * PA_PER_KPA;
}

export function pressureUnitLabel(
  unitSystem: UnitSystem,
  siPressureUnit: SiPressureUnit = 'kPa',
): string {
  if (unitSystem === 'US') {
    return 'psi';
  }
  return siPressureUnit === 'bar' ? 'bar' : 'kPa';
}

export function pressureDecimals(
  unitSystem: UnitSystem,
  siPressureUnit: SiPressureUnit = 'kPa',
): number {
  return unitSystem === 'SI' && siPressureUnit === 'bar' ? 3 : 2;
}

export function headToDisplay(m: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? m / M_PER_FT : m;
}

export function headUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'ft' : 'm';
}

export function frictionRateToDisplay(
  paPerM: number,
  densityKgM3: number,
  unitSystem: UnitSystem,
): number {
  if (unitSystem === 'SI') {
    return paPerM;
  }
  if (densityKgM3 <= 0 || !Number.isFinite(densityKgM3)) {
    return 0;
  }
  // (Pa/m) / (rho * g) = dimensionless head/length (m/m == ft/ft); * 100 -> ft / 100 ft
  return (paPerM / (densityKgM3 * STANDARD_GRAVITY_MS2)) * 100;
}

export function frictionRateFromDisplay(
  displayVal: number,
  densityKgM3: number,
  unitSystem: UnitSystem,
): number {
  if (unitSystem === 'SI') {
    return displayVal;
  }
  if (densityKgM3 <= 0 || !Number.isFinite(densityKgM3)) {
    return 0;
  }
  return (displayVal / 100) * densityKgM3 * STANDARD_GRAVITY_MS2;
}

export function frictionRateUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'ft/100 ft' : 'Pa/m';
}

export function powerToDisplay(watts: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? watts / W_PER_HP : watts / 1000;
}

export function powerUnitLabel(unitSystem: UnitSystem, kind: PowerKind): string {
  if (unitSystem === 'SI') {
    return 'kW';
  }
  if (kind === 'HYDRAULIC') return 'WHP';
  if (kind === 'SHAFT') return 'BHP';
  return 'HP';
}

export function tempToDisplay(tempC: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? tempC * 1.8 + 32 : tempC;
}

export function tempFromDisplay(value: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? (value - 32) / 1.8 : value;
}

export function tempUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? '°F' : '°C';
}

export function densityToDisplay(kgM3: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? kgM3 * KG_M3_TO_LB_FT3 : kgM3;
}

export function densityFromDisplay(value: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? value / KG_M3_TO_LB_FT3 : value;
}

export function densityUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'lb/ft³' : 'kg/m³';
}

export function viscosityToDisplay(paS: number, unit: CustomViscosityUnit): number {
  return unit === 'cP' ? paS / PA_S_PER_CP : paS;
}

export function viscosityFromDisplay(value: number, unit: CustomViscosityUnit): number {
  return unit === 'cP' ? value * PA_S_PER_CP : value;
}

export function roughnessToDisplay(mm: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? mm / MM_PER_FT : mm;
}

export function roughnessFromDisplay(value: number, unitSystem: UnitSystem): number {
  return unitSystem === 'US' ? value * MM_PER_FT : value;
}

export function roughnessUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'US' ? 'ft' : 'mm';
}

export function paToHeadM(pa: number, densityKgM3: number): number {
  if (densityKgM3 <= 0 || !Number.isFinite(densityKgM3)) {
    return 0;
  }
  return pa / (densityKgM3 * STANDARD_GRAVITY_MS2);
}

export function headMToPa(headM: number, densityKgM3: number): number {
  if (densityKgM3 <= 0 || !Number.isFinite(densityKgM3)) {
    return 0;
  }
  return headM * densityKgM3 * STANDARD_GRAVITY_MS2;
}
