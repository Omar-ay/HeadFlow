import {
  ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
  ASHRAE_MIN_VELOCITY_ADVISORY_MS,
  ASHRAE_SMALL_PIPE_MAX_DN,
  ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS,
  ASHRAE_VELOCITY_PROFILE_MAP,
} from '../data/ashraeLimits';
import {
  PIPE_MATERIAL_MAP,
  getPipeDimension,
  getPipeDimensionByStandard,
} from '../data/pipeDimensions';
import { STANDARD_GRAVITY_MS2 } from '../data/waterProperties';
import type {
  AshraeLimitCheck,
  AshraeVelocityProfile,
  KvCatalogConfig,
  PipeSectionInput,
  PipeSectionResult,
  ResolvedFluid,
} from '../types';
import { calculateEquipment } from './equipment';
import { calculateFitting, getCraneFT } from './fittings';
import { solveDarcyFrictionFactor } from './friction';
import { paToHeadM } from './units';

/**
 * Evaluates full hydraulic performance for a single pipe section:
 * - Exact ASME B36.10M Sch 40 / B36.19M Sch 40S inner diameter lookup
 * - Darcy-Weisbach pipe friction loss (Laminar / Transitional / Colebrook-White Turbulent)
 * - Crane TP-410 minor fittings & valves loss sum
 * - Equipment & Cv/Kv valve loss sum
 * - Unit (Qty = 1) vs Quantity-weighted (section.quantity * unit) totals
 * - ASHRAE Fundamentals Ch. 22 velocity and friction rate limit checks
 */
export function calculateSection(
  section: PipeSectionInput,
  fluid: ResolvedFluid,
  ashraeVelocityProfile: AshraeVelocityProfile,
  kvCatalog?: KvCatalogConfig,
): PipeSectionResult {
  const warnings: string[] = [];

  let pipeDim = getPipeDimension(section.materialId, section.nps);
  if (!pipeDim) {
    pipeDim = getPipeDimensionByStandard('ASME_B36_10M_SCH40', section.nps)!;
    warnings.push(
      `ASME B36.19M Schedule 40S is defined strictly through NPS 12" (DN 300); using ASME B36.10M Schedule 40 dimensions for ${section.nps}.`,
    );
  }

  const material = PIPE_MATERIAL_MAP[section.materialId];
  const hasRoughnessOverride =
    section.roughnessOverrideMm !== null &&
    section.roughnessOverrideMm !== undefined &&
    Number.isFinite(section.roughnessOverrideMm) &&
    section.roughnessOverrideMm >= 0;
  const roughnessMm = hasRoughnessOverride
    ? (section.roughnessOverrideMm as number)
    : material.roughnessMm;

  const idM = pipeDim.idMm / 1000;
  const relativeRoughness = roughnessMm / pipeDim.idMm;
  const areaM2 = (Math.PI * idM * idM) / 4;

  const flowM3s = Math.max(0, Number.isFinite(section.flowM3s) ? section.flowM3s : 0);
  const lengthM = Math.max(0, Number.isFinite(section.lengthM) ? section.lengthM : 0);
  const secQty = Math.max(
    0,
    Math.floor(Number.isFinite(section.quantity) ? section.quantity : 1),
  );

  const velocityMs = flowM3s / areaM2;
  const velocityHeadM = (velocityMs * velocityMs) / (2 * STANDARD_GRAVITY_MS2);
  const qDyn = 0.5 * fluid.densityKgM3 * velocityMs * velocityMs;
  const reynolds =
    flowM3s > 0
      ? (fluid.densityKgM3 * velocityMs * idM) / fluid.dynamicViscosityPaS
      : 0;

  const frictionSolution = solveDarcyFrictionFactor(reynolds, relativeRoughness);
  if (frictionSolution.warning) {
    warnings.push(frictionSolution.warning);
  }

  const darcyF = frictionSolution.darcyF;
  const fT = getCraneFT(section.nps, pipeDim.idMm);

  const frictionRatePaPerM = flowM3s > 0 ? darcyF * (1 / idM) * qDyn : 0;
  const pipeDpPa = frictionRatePaPerM * lengthM;
  const pipeHeadM = paToHeadM(pipeDpPa, fluid.densityKgM3);

  const fittings = section.fittings.map((fitting) =>
    calculateFitting(fitting, section.nps, section.materialId, velocityMs, fluid, undefined, kvCatalog),
  );
  const fittingsDpPa = fittings.reduce((sum, f) => sum + f.totalDpPa, 0);
  const fittingsHeadM = paToHeadM(fittingsDpPa, fluid.densityKgM3);

  const equipment = section.equipment.map((item) =>
    calculateEquipment(item, flowM3s, fluid),
  );
  const equipmentDpPa = equipment.reduce((sum, e) => sum + e.totalDpPa, 0);
  const equipmentHeadM = paToHeadM(equipmentDpPa, fluid.densityKgM3);

  const unitSectionDpPa = pipeDpPa + fittingsDpPa + equipmentDpPa;
  const unitSectionHeadM = paToHeadM(unitSectionDpPa, fluid.densityKgM3);

  const totalSectionDpPa = secQty * unitSectionDpPa;
  const totalSectionHeadM = paToHeadM(totalSectionDpPa, fluid.densityKgM3);

  // ASHRAE Fundamentals Ch. 22 Velocity Check
  const isSmallPipe = pipeDim.dn <= ASHRAE_SMALL_PIPE_MAX_DN;
  const profileSpec = ASHRAE_VELOCITY_PROFILE_MAP[ashraeVelocityProfile];
  const effectiveVelocityLimitMs = isSmallPipe
    ? Math.min(ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS, profileSpec.maxVelocityMs)
    : profileSpec.maxVelocityMs;

  let velocityCheck: AshraeLimitCheck;
  if (velocityMs > effectiveVelocityLimitMs) {
    velocityCheck = {
      value: velocityMs,
      limit: effectiveVelocityLimitMs,
      status: 'EXCEED',
      message: isSmallPipe
        ? `Velocity ${velocityMs.toFixed(2)} m/s exceeds ASHRAE Ch. 22 small-pipe noise cap of ${effectiveVelocityLimitMs.toFixed(1)} m/s (4.0 ft/s) for NPS ≤ 2".`
        : `Velocity ${velocityMs.toFixed(2)} m/s exceeds ASHRAE Ch. 22 ${profileSpec.shortLabel} limit of ${effectiveVelocityLimitMs.toFixed(1)} m/s.`,
      referenceId: 'ASHRAE-F22-LIMITS',
    };
  } else if (flowM3s > 0 && velocityMs < ASHRAE_MIN_VELOCITY_ADVISORY_MS) {
    velocityCheck = {
      value: velocityMs,
      limit: effectiveVelocityLimitMs,
      status: 'CAUTION',
      message: `Low velocity (${velocityMs.toFixed(2)} m/s < 0.6 m/s / 2.0 ft/s): risk of air entrapment or sedimentation (ASHRAE Ch. 22).`,
      referenceId: 'ASHRAE-F22-LIMITS',
    };
  } else {
    velocityCheck = {
      value: velocityMs,
      limit: effectiveVelocityLimitMs,
      status: 'PASS',
      message:
        flowM3s === 0
          ? 'Zero flow.'
          : isSmallPipe
            ? `Within ASHRAE Ch. 22 small-pipe noise cap (≤ ${effectiveVelocityLimitMs.toFixed(1)} m/s).`
            : `Within ASHRAE Ch. 22 ${profileSpec.shortLabel} velocity limit (≤ ${effectiveVelocityLimitMs.toFixed(1)} m/s).`,
      referenceId: 'ASHRAE-F22-LIMITS',
    };
  }

  // ASHRAE Fundamentals Ch. 22 Friction Rate Check (<= 400 Pa/m for NPS > 2")
  let frictionRateCheck: AshraeLimitCheck;
  if (frictionRatePaPerM > ASHRAE_MAX_FRICTION_RATE_PA_PER_M) {
    if (isSmallPipe) {
      frictionRateCheck = {
        value: frictionRatePaPerM,
        limit: ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
        status: 'CAUTION',
        message: `Friction rate ${frictionRatePaPerM.toFixed(1)} Pa/m exceeds 400 Pa/m (4.0 ft/100 ft); note pipes ≤ 2" (DN 50) are velocity-governed (≤ 1.2 m/s) per ASHRAE Ch. 22.`,
        referenceId: 'ASHRAE-F22-LIMITS',
      };
    } else {
      frictionRateCheck = {
        value: frictionRatePaPerM,
        limit: ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
        status: 'EXCEED',
        message: `Friction rate ${frictionRatePaPerM.toFixed(1)} Pa/m exceeds ASHRAE Ch. 22 maximum of 400 Pa/m (4.0 ft/100 ft) for pipes > 2" (DN 50).`,
        referenceId: 'ASHRAE-F22-LIMITS',
      };
    }
  } else {
    frictionRateCheck = {
      value: frictionRatePaPerM,
      limit: ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
      status: 'PASS',
      message:
        flowM3s === 0
          ? 'Zero flow.'
          : 'Within ASHRAE Ch. 22 max friction rate (≤ 400 Pa/m / 4.0 ft/100 ft).',
      referenceId: 'ASHRAE-F22-LIMITS',
    };
  }

  return {
    sectionId: section.id,
    pipeDim,
    roughnessMm,
    relativeRoughness,
    areaM2,
    velocityMs,
    velocityHeadM,
    reynolds,
    regime: frictionSolution.regime,
    darcyF,
    fT,
    frictionRatePaPerM,
    pipeDpPa,
    pipeHeadM,
    fittings,
    fittingsDpPa,
    fittingsHeadM,
    equipment,
    equipmentDpPa,
    equipmentHeadM,
    unitSectionDpPa,
    unitSectionHeadM,
    totalSectionDpPa,
    totalSectionHeadM,
    velocityCheck,
    frictionRateCheck,
    warnings,
  };
}
