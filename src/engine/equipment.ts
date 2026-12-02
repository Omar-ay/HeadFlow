import type { EquipmentItem, EquipmentResult, ResolvedFluid } from '../types';
import {
  CV_PER_KV,
  KV_PER_CV,
  M3S_PER_GPM,
  M3S_PER_M3H,
  PA_PER_BAR,
  PA_PER_PSI,
  paToHeadM,
} from './units';

/**
 * Calculates pressure drop and head loss for an equipment item or control/balancing valve.
 *
 * Modes:
 * - DATASHEET_DP: Direct manufacturer submittal pressure drop in Pa.
 * - CV (ANSI/ISA-75.01): dP_psi = SG * (Q_GPM / Cv)^2 -> dP_Pa = dP_psi * PA_PER_PSI.
 * - KV (IEC 60534-2-1): dP_bar = SG * (Q_m3h / Kv)^2 -> dP_Pa = dP_bar * PA_PER_BAR.
 *
 * Emits a warning when needsSubmittalInput is true and datasheetDpPa === 0 (or missing Cv/Kv).
 */
export function calculateEquipment(
  item: EquipmentItem,
  sectionFlowM3s: number,
  fluid: ResolvedFluid,
): EquipmentResult {
  const qty = Math.max(0, Math.floor(Number.isFinite(item.quantity) ? item.quantity : 0));
  const flowM3s = Math.max(0, Number.isFinite(sectionFlowM3s) ? sectionFlowM3s : 0);
  const warnings: string[] = [];

  let unitDpPa = 0;
  let equivalentCv: number | undefined;
  let equivalentKv: number | undefined;
  let standardRefId = 'ASHRAE-S44-PUMPS';

  if (item.mode === 'DATASHEET_DP') {
    const rawDp = item.datasheetDpPa ?? 0;
    unitDpPa = Number.isFinite(rawDp) && rawDp >= 0 ? rawDp : 0;
    standardRefId = 'ASHRAE-S44-PUMPS';
    if (item.needsSubmittalInput && unitDpPa === 0) {
      warnings.push(
        'Manufacturer submittal ΔP not yet entered (currently 0 Pa); enter datasheet pressure drop before final pump selection.',
      );
    }
  } else if (item.mode === 'CV') {
    standardRefId = 'ISA-IEC-CVKV';
    const cv = item.cv ?? 0;
    if (!Number.isFinite(cv) || cv <= 0) {
      unitDpPa = 0;
      warnings.push(
        item.needsSubmittalInput
          ? 'Manufacturer valve Cv submittal not yet entered (must be > 0).'
          : 'Valve Cv must be > 0 to compute pressure drop.',
      );
    } else {
      const qGpm = flowM3s / M3S_PER_GPM;
      const dpPsi = fluid.specificGravity * Math.pow(qGpm / cv, 2);
      unitDpPa = dpPsi * PA_PER_PSI;
      equivalentCv = cv;
      equivalentKv = cv * KV_PER_CV;
    }
  } else if (item.mode === 'KV') {
    standardRefId = 'ISA-IEC-CVKV';
    const kv = item.kv ?? 0;
    if (!Number.isFinite(kv) || kv <= 0) {
      unitDpPa = 0;
      warnings.push(
        item.needsSubmittalInput
          ? 'Manufacturer valve Kv submittal not yet entered (must be > 0).'
          : 'Valve Kv must be > 0 to compute pressure drop.',
      );
    } else {
      const qM3h = flowM3s / M3S_PER_M3H;
      const dpBar = fluid.specificGravity * Math.pow(qM3h / kv, 2);
      unitDpPa = dpBar * PA_PER_BAR;
      equivalentKv = kv;
      equivalentCv = kv * CV_PER_KV;
    }
  }

  const totalDpPa = qty * unitDpPa;
  const totalHeadM = paToHeadM(totalDpPa, fluid.densityKgM3);

  return {
    itemId: item.id,
    unitDpPa,
    totalDpPa,
    totalHeadM,
    ...(equivalentCv !== undefined ? { equivalentCv } : {}),
    ...(equivalentKv !== undefined ? { equivalentKv } : {}),
    standardRefId,
    warnings,
  };
}
