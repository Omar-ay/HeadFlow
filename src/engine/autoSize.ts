import {
  ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
  ASHRAE_SMALL_PIPE_MAX_DN,
  ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS,
  ASHRAE_VELOCITY_PROFILE_MAP,
} from '../data/ashraeLimits';
import {
  PIPE_MATERIAL_MAP,
  getAvailableSizesForMaterial,
  getPipeDimension,
} from '../data/pipeDimensions';
import type {
  AshraeVelocityProfile,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
} from '../types';
import { solveDarcyFrictionFactor } from './friction';

export interface AutoSizePipeOptions {
  maxFrictionRatePaPerM?: number | null;
  roughnessOverrideMm?: number | null;
}

/**
 * Selects the smallest available commercial nominal pipe size for `materialId`
 * that satisfies ASHRAE Fundamentals Ch. 22 limits:
 * - For DN <= 50 (NPS <= 2"): velocity <= min(1.2 m/s, profile max velocity)
 * - For DN > 50 (NPS > 2"): velocity <= profile max velocity AND friction rate <= effective max friction rate (default 400 Pa/m)
 *
 * Falls back to the largest available DN for the selected material if flow exceeds all sizes.
 */
export function autoSizePipeForFlow(
  flowM3s: number,
  materialId: PipeMaterialId,
  fluid: ResolvedFluid,
  ashraeVelocityProfile: AshraeVelocityProfile,
  options?: AutoSizePipeOptions,
): NominalPipeSize {
  const availableSizes = getAvailableSizesForMaterial(materialId);
  if (availableSizes.length === 0) {
    return '4"';
  }
  if (!Number.isFinite(flowM3s) || flowM3s <= 0) {
    return availableSizes[0];
  }

  const profileSpec = ASHRAE_VELOCITY_PROFILE_MAP[ashraeVelocityProfile];
  const material = PIPE_MATERIAL_MAP[materialId];
  const effectiveMaxFrictionPaPerM =
    typeof options?.maxFrictionRatePaPerM === 'number' &&
    Number.isFinite(options.maxFrictionRatePaPerM) &&
    options.maxFrictionRatePaPerM > 0
      ? options.maxFrictionRatePaPerM
      : ASHRAE_MAX_FRICTION_RATE_PA_PER_M;
  const effectiveRoughnessMm =
    typeof options?.roughnessOverrideMm === 'number' &&
    Number.isFinite(options.roughnessOverrideMm) &&
    options.roughnessOverrideMm >= 0
      ? options.roughnessOverrideMm
      : material.roughnessMm;

  for (const nps of availableSizes) {
    const dim = getPipeDimension(materialId, nps);
    if (!dim) continue;

    const idM = dim.idMm / 1000;
    const areaM2 = (Math.PI * idM * idM) / 4;
    const velocityMs = flowM3s / areaM2;

    const isSmallPipe = dim.dn <= ASHRAE_SMALL_PIPE_MAX_DN;
    const effectiveVelLimit = isSmallPipe
      ? Math.min(ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS, profileSpec.maxVelocityMs)
      : profileSpec.maxVelocityMs;

    if (velocityMs > effectiveVelLimit) {
      continue;
    }

    if (!isSmallPipe) {
      const reynolds = (fluid.densityKgM3 * velocityMs * idM) / fluid.dynamicViscosityPaS;
      const relativeRoughness = effectiveRoughnessMm / dim.idMm;
      const { darcyF } = solveDarcyFrictionFactor(reynolds, relativeRoughness);
      const qDyn = 0.5 * fluid.densityKgM3 * velocityMs * velocityMs;
      const frictionRatePaPerM = darcyF * (1 / idM) * qDyn;

      if (frictionRatePaPerM > effectiveMaxFrictionPaPerM) {
        continue;
      }
    }

    return nps;
  }

  return availableSizes[availableSizes.length - 1];
}
