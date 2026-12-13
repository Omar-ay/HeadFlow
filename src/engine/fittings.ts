import {
  ASHRAE_TABLE1_SCREWED_K,
  ASHRAE_TABLE2_FLANGED_K,
  BUTTERFLY_VALVE_SIZE_BANDS,
  CRANE_FT_TABLE,
  ENTRANCE_FIXED_K,
  FITTINGS_CATALOG_MAP,
  LIFT_GLOBE_CHECK_LE_OVER_D,
  ROUNDED_ENTRANCE_K_TABLE,
  SWING_CHECK_LE_OVER_D,
  THREADED_MAX_DN,
  WAFER_TILTING_DISC_CHECK_SIZE_BANDS,
  lookupAshraeFittingK,
} from '../data/fittingsCatalog';
import {
  getAvailableButterflyAngles,
  getDefaultFittingValveKv,
  kvToKFactor,
} from '../data/valveKvCatalog';
import {
  CARBON_STEEL_ROUGHNESS_MM,
  getDnForNps,
  getPipeDimension,
  getPipeDimensionByStandard,
} from '../data/pipeDimensions';
import type {
  ConnectionMode,
  ConnectionType,
  FittingItem,
  FittingLossMode,
  FittingResult,
  KvCatalogConfig,
  NominalPipeSize,
  PipeMaterialId,
  ResolvedFluid,
  SizeBandLeOverD,
} from '../types';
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
 * Resolves fitting connection type:
 * AUTO -> THREADED for NPS <= 2" (DN 50), FLANGED_WELDED for NPS >= 2-1/2" (DN 65).
 */
export function resolveConnectionType(
  mode: ConnectionMode,
  nps: NominalPipeSize,
): ConnectionType {
  if (mode === 'THREADED' || mode === 'FLANGED_WELDED') {
    return mode;
  }
  return getDnForNps(nps) <= THREADED_MAX_DN ? 'THREADED' : 'FLANGED_WELDED';
}

/**
 * Returns the locked Crane TP-410 p. A-26 clean commercial steel fully turbulent
 * friction factor f_T for the nominal pipe size (ALWAYS commercial steel regardless of pipe material).
 * Falls back to the Nikuradse fully-rough formula only if a non-standard idMm is supplied
 * for a size not in CRANE_FT_TABLE.
 */
export function getCraneFT(nps: NominalPipeSize, idMm?: number): number {
  const tabulated = CRANE_FT_TABLE[nps];
  if (tabulated !== undefined) {
    return tabulated;
  }
  if (idMm !== undefined && Number.isFinite(idMm) && idMm > 0) {
    return 1 / Math.pow(2 * Math.log10((3.7 * idMm) / CARBON_STEEL_ROUGHNESS_MM), 2);
  }
  return 0.015;
}

function lookupSizeBandLeOverD(
  dn: number,
  bands: readonly SizeBandLeOverD[],
): number {
  for (const band of bands) {
    if (dn >= band.minDn && dn <= band.maxDn) {
      return band.leOverD;
    }
  }
  return dn < bands[0].minDn ? bands[0].leOverD : bands[bands.length - 1].leOverD;
}

function interpolateRoundedEntranceK(rOverD: number): number {
  if (!Number.isFinite(rOverD) || rOverD <= 0) {
    return ENTRANCE_FIXED_K.SHARP;
  }
  const table = ROUNDED_ENTRANCE_K_TABLE;
  const first = table[0];
  const last = table[table.length - 1];

  if (rOverD >= last.rOverD) {
    return last.k;
  }
  if (rOverD < first.rOverD) {
    const frac = rOverD / first.rOverD;
    return ENTRANCE_FIXED_K.SHARP + frac * (first.k - ENTRANCE_FIXED_K.SHARP);
  }

  for (let i = 0; i < table.length - 1; i += 1) {
    const low = table[i];
    const high = table[i + 1];
    if (rOverD === low.rOverD) return low.k;
    if (rOverD === high.rOverD) return high.k;
    if (rOverD > low.rOverD && rOverD < high.rOverD) {
      const frac = (rOverD - low.rOverD) / (high.rOverD - low.rOverD);
      return low.k + frac * (high.k - low.k);
    }
  }

  return last.k;
}

function computeFittingKFactor(
  fitting: FittingItem,
  sectionNps: NominalPipeSize,
  sectionMaterialId: PipeMaterialId,
  dn: number,
  fT: number,
  resolvedConnection: ConnectionType,
  sectionDim: { idMm: number } | undefined,
  warnings: string[],
): {
  kRefSection: number;
  leOverD?: number;
  beta?: number;
  kRefSmall?: number;
  velocityRefNote: string;
} {
  let leOverD: number | undefined;
  let beta: number | undefined;
  let kRefSmall: number | undefined;
  let kRefSection = 0;
  let velocityRefNote = 'Ref: section pipe velocity';
  const connLabel = resolvedConnection === 'THREADED' ? 'Threaded' : 'Flanged/Welded';

  switch (fitting.type) {
    case 'ELBOW_90_STD':
    case 'ELBOW_90_LR':
    case 'ELBOW_45':
    case 'RETURN_BEND_180':
    case 'TEE_LINE':
    case 'TEE_BRANCH':
    case 'VALVE_GATE':
    case 'VALVE_GLOBE': {
      const table =
        resolvedConnection === 'THREADED'
          ? ASHRAE_TABLE1_SCREWED_K[fitting.type]
          : ASHRAE_TABLE2_FLANGED_K[fitting.type];
      kRefSection = lookupAshraeFittingK(dn, table);
      velocityRefNote = `K = ${kRefSection.toFixed(3)} (${connLabel}, DN ${dn})`;
      break;
    }
    case 'VALVE_BALL': {
      leOverD = 3;
      kRefSection = leOverD * fT;
      velocityRefNote = 'K = 3·f_T (full port, β=1)';
      break;
    }
    case 'VALVE_BUTTERFLY': {
      leOverD = lookupSizeBandLeOverD(dn, BUTTERFLY_VALVE_SIZE_BANDS);
      kRefSection = leOverD * fT;
      velocityRefNote = `K = ${leOverD}·f_T (concentric butterfly size band)`;
      break;
    }
    case 'VALVE_SWING_CHECK': {
      const swingStyle = fitting.geometry?.swingCheckStyle ?? 'STANDARD';
      if (swingStyle === 'CLEARWAY') {
        leOverD = SWING_CHECK_LE_OVER_D.CLEARWAY;
        kRefSection = leOverD * fT;
        velocityRefNote = 'K = 50·f_T (clearway 100%-port swing check)';
      } else {
        const table =
          resolvedConnection === 'THREADED'
            ? ASHRAE_TABLE1_SCREWED_K.VALVE_SWING_CHECK
            : ASHRAE_TABLE2_FLANGED_K.VALVE_SWING_CHECK;
        kRefSection = lookupAshraeFittingK(dn, table);
        velocityRefNote = `K = ${kRefSection.toFixed(3)} (Standard swing check, ${connLabel}, DN ${dn})`;
      }
      break;
    }
    case 'VALVE_LIFT_CHECK': {
      const liftStyle = fitting.geometry?.liftCheckStyle ?? 'WAFER_TILTING_DISC';
      if (liftStyle === 'LIFT_GLOBE') {
        leOverD = LIFT_GLOBE_CHECK_LE_OVER_D;
        kRefSection = leOverD * fT;
        velocityRefNote = 'K = 600·f_T (globe-pattern lift check)';
      } else {
        leOverD = lookupSizeBandLeOverD(dn, WAFER_TILTING_DISC_CHECK_SIZE_BANDS);
        kRefSection = leOverD * fT;
        velocityRefNote = `K = ${leOverD}·f_T (wafer tilting-disc 5° seat check)`;
      }
      break;
    }
    case 'Y_STRAINER_K': {
      leOverD = 250;
      kRefSection = leOverD * fT;
      velocityRefNote = 'K = 250·f_T (clean basket screening estimate)';
      break;
    }
    case 'VALVE_BALANCING_DRV':
    case 'VALVE_CONTROL':
    case 'FLEX_CONNECTOR': {
      kRefSection = 0;
      velocityRefNote = 'Enter manual K or switch Method to Kv / Cv / ΔP';
      break;
    }
    case 'EXIT': {
      kRefSection = 1.0;
      velocityRefNote = 'K = 1.0 (pipe exit, ref: section velocity)';
      break;
    }
    case 'ENTRANCE': {
      const profile = fitting.geometry?.entranceProfile ?? 'SHARP';
      if (profile === 'PROJECTING') {
        kRefSection = ENTRANCE_FIXED_K.PROJECTING;
        velocityRefNote = 'K = 1.00 (inward-projecting entrance)';
      } else if (profile === 'SHARP') {
        kRefSection = ENTRANCE_FIXED_K.SHARP;
        velocityRefNote = 'K = 0.50 (sharp-edged flush entrance)';
      } else {
        const rOverD = fitting.geometry?.entranceROverD ?? 0.1;
        kRefSection = interpolateRoundedEntranceK(rOverD);
        velocityRefNote = `K = ${kRefSection.toFixed(3)} (rounded entrance r/d = ${rOverD.toFixed(2)})`;
      }
      break;
    }
    case 'REDUCER_SUDDEN':
    case 'REDUCER_GRADUAL':
    case 'ENLARGER_SUDDEN':
    case 'ENLARGER_GRADUAL': {
      const otherNps = fitting.geometry?.otherNps;
      if (!otherNps || otherNps === sectionNps) {
        beta = 1;
        kRefSmall = 0;
        kRefSection = 0;
        velocityRefNote = 'Connected pipe size must differ from section NPS';
        warnings.push(
          'Reducer/Enlarger connected pipe size (otherNps) is missing or equal to section NPS; K set to 0.',
        );
        break;
      }

      const otherDim =
        getPipeDimension(sectionMaterialId, otherNps) ??
        getPipeDimensionByStandard('ASME_B36_10M_SCH40', otherNps);

      if (!sectionDim || !otherDim) {
        beta = 1;
        kRefSmall = 0;
        kRefSection = 0;
        velocityRefNote = 'Pipe dimension lookup unavailable';
        warnings.push('Unable to resolve pipe IDs for reducer/enlarger.');
        break;
      }

      const dSec = sectionDim.idMm;
      const dOther = otherDim.idMm;
      const dSmall = Math.min(dSec, dOther);
      const dLarge = Math.max(dSec, dOther);
      beta = dSmall / dLarge;
      const oneMinusBeta2 = 1 - beta * beta;

      const isSudden =
        fitting.type === 'REDUCER_SUDDEN' || fitting.type === 'ENLARGER_SUDDEN';
      const isReducer =
        fitting.type === 'REDUCER_SUDDEN' || fitting.type === 'REDUCER_GRADUAL';
      const rawTheta = fitting.geometry?.thetaDeg ?? 30;
      const thetaDeg = isSudden
        ? 180
        : Math.min(180, Math.max(1, Number.isFinite(rawTheta) ? rawTheta : 30));
      const sinHalfTheta = Math.sin(((thetaDeg / 2) * Math.PI) / 180);

      let k1: number;
      if (isReducer) {
        if (thetaDeg <= 45) {
          k1 = 0.8 * sinHalfTheta * oneMinusBeta2;
        } else {
          k1 = 0.5 * oneMinusBeta2 * Math.sqrt(sinHalfTheta);
        }
      } else {
        if (thetaDeg <= 45) {
          k1 = 2.6 * sinHalfTheta * oneMinusBeta2 * oneMinusBeta2;
        } else {
          k1 = oneMinusBeta2 * oneMinusBeta2;
        }
      }

      kRefSmall = k1;
      const sectionIsSmaller = dSec <= dOther;
      if (sectionIsSmaller) {
        kRefSection = k1;
        velocityRefNote = `Ref: smaller pipe ${sectionNps} (β=${beta.toFixed(3)}, θ=${thetaDeg}°) -> K_sec = K₁`;
      } else {
        kRefSection = k1 / Math.pow(beta, 4);
        velocityRefNote = `Ref: smaller pipe ${otherNps} (β=${beta.toFixed(3)}, θ=${thetaDeg}°) -> K_sec = K₁/β⁴`;
      }
      break;
    }
  }

  return { kRefSection, leOverD, beta, kRefSmall, velocityRefNote };
}

/**
 * Calculates minor pressure drop and head loss for a single fitting or inline valve
 * using its active loss method (K factor, IEC Kv, ANSI/ISA Cv, or Datasheet ΔP).
 */
export function calculateFitting(
  fitting: FittingItem,
  sectionNps: NominalPipeSize,
  sectionMaterialId: PipeMaterialId,
  sectionVelocityMs: number,
  fluid: ResolvedFluid,
  flowM3s?: number,
  kvCatalog?: KvCatalogConfig,
): FittingResult {
  const catalogEntry = FITTINGS_CATALOG_MAP[fitting.type];
  const resolvedConnection = resolveConnectionType(fitting.connectionMode, sectionNps);
  const sectionDim =
    getPipeDimension(sectionMaterialId, sectionNps) ??
    getPipeDimensionByStandard('ASME_B36_10M_SCH40', sectionNps);
  const fT = getCraneFT(sectionNps, sectionDim?.idMm);
  const dn = getDnForNps(sectionNps);

  const qty = Math.max(0, Math.floor(Number.isFinite(fitting.quantity) ? fitting.quantity : 0));
  const v = Number.isFinite(sectionVelocityMs) ? sectionVelocityMs : 0;
  const qDyn = 0.5 * fluid.densityKgM3 * v * v;
  const resolvedFlowM3s =
    flowM3s !== undefined && Number.isFinite(flowM3s)
      ? Math.max(0, flowM3s)
      : sectionDim && sectionDim.idMm > 0
        ? Math.max(0, v) * ((Math.PI * Math.pow(sectionDim.idMm / 1000, 2)) / 4)
        : 0;
  const warnings: string[] = [];

  const hasManualK =
    fitting.kOverride !== null &&
    fitting.kOverride !== undefined &&
    Number.isFinite(fitting.kOverride) &&
    fitting.kOverride >= 0;

  // Determine requested mode (defaulting to catalog defaultLossMode; Globe lift check defaults to K = 600*fT)
  const liftStyle = fitting.geometry?.liftCheckStyle ?? 'WAFER_TILTING_DISC';
  let resolvedLossMode: FittingLossMode = fitting.lossMode ?? (hasManualK ? 'K' : catalogEntry.defaultLossMode);
  if (!catalogEntry.allowedLossModes.includes(resolvedLossMode)) {
    resolvedLossMode = catalogEntry.defaultLossMode;
  }
  if (fitting.type === 'VALVE_LIFT_CHECK' && liftStyle === 'LIFT_GLOBE' && !fitting.lossMode) {
    resolvedLossMode = 'K';
  }

  let leOverD: number | undefined;
  let autoKv: number | undefined;
  let effectiveKv: number | undefined;
  let effectiveCv: number | undefined;
  let isAutoKv: boolean | undefined;
  let beta: number | undefined;
  let kRefSmall: number | undefined;
  let kRefSection = 0;
  let unitDpPa = 0;
  let velocityRefNote = 'Ref: section pipe velocity';
  let standardRefId = catalogEntry.standardRefId;

  // Size advisories
  if (fitting.type === 'VALVE_BUTTERFLY' && dn < 50) {
    warnings.push(
      'Butterfly valves are typically used for NPS >= 2" (DN 50). Consider a Full-Port Ball Valve for smaller pipes.',
    );
  } else if (
    fitting.type === 'VALVE_LIFT_CHECK' &&
    liftStyle === 'WAFER_TILTING_DISC' &&
    dn < 50
  ) {
    warnings.push('Wafer check valves are typically sized for NPS >= 2" (DN 50).');
  }

  if (resolvedLossMode === 'KV') {
    const manualKv =
      fitting.kvOverride !== null &&
      fitting.kvOverride !== undefined &&
      Number.isFinite(fitting.kvOverride) &&
      fitting.kvOverride > 0
        ? fitting.kvOverride
        : undefined;
    const rawAngleDeg = fitting.geometry?.butterflyAngleDeg ?? 90;
    const availableAngles =
      fitting.type === 'VALVE_BUTTERFLY'
        ? getAvailableButterflyAngles(kvCatalog, sectionNps)
        : [90];
    const resolvedAngleDeg = availableAngles.includes(rawAngleDeg) ? rawAngleDeg : 90;
    const catalogKv = getDefaultFittingValveKv(
      fitting.type,
      sectionNps,
      liftStyle,
      resolvedAngleDeg,
      kvCatalog,
    );
    const activeKv = manualKv ?? catalogKv;

    if (activeKv !== undefined && activeKv > 0) {
      autoKv = catalogKv;
      effectiveKv = activeKv;
      effectiveCv = activeKv * CV_PER_KV;
      isAutoKv = manualKv === undefined;
      standardRefId = 'ISA-IEC-CVKV';

      const qM3h = resolvedFlowM3s / M3S_PER_M3H;
      const dpBar = fluid.specificGravity * Math.pow(qM3h / activeKv, 2);
      unitDpPa = dpBar * PA_PER_BAR;
      kRefSection = sectionDim && sectionDim.idMm > 0 ? kvToKFactor(activeKv, sectionDim.idMm) : 0;

      if (fitting.type === 'VALVE_BUTTERFLY') {
        velocityRefNote = `${isAutoKv ? 'Auto ' : ''}Kv = ${activeKv} (${resolvedAngleDeg}° open, DN ${dn})`;
      } else {
        velocityRefNote = `${isAutoKv ? 'Auto ' : ''}Kv = ${activeKv} (DN ${dn})`;
      }
    } else if (
      fitting.type === 'VALVE_BALL' ||
      fitting.type === 'VALVE_BUTTERFLY' ||
      fitting.type === 'VALVE_LIFT_CHECK' ||
      fitting.type === 'Y_STRAINER_K'
    ) {
      // Tabulated Kv doesn't cover this size -> clean fallback to Crane K factor
      resolvedLossMode = 'K';
      const kRes = computeFittingKFactor(
        fitting,
        sectionNps,
        sectionMaterialId,
        dn,
        fT,
        resolvedConnection,
        sectionDim,
        warnings,
      );
      kRefSection = kRes.kRefSection;
      leOverD = kRes.leOverD;
      beta = kRes.beta;
      kRefSmall = kRes.kRefSmall;
      velocityRefNote = kRes.velocityRefNote;
      unitDpPa = kRefSection * qDyn;
      standardRefId =
        fitting.type === 'Y_STRAINER_K' ? 'CRANE-TP410-STRAINER' : 'CRANE-TP410-VALVES';
    } else {
      // Control valve or oversized DRV without Kv entry
      standardRefId = 'ISA-IEC-CVKV';
      unitDpPa = 0;
      kRefSection = 0;
      velocityRefNote = 'Enter manufacturer submittal Kv (> 0)';
      warnings.push(
        fitting.needsSubmittalInput
          ? 'Manufacturer valve Kv submittal not yet entered (currently 0 Pa).'
          : 'Enter Kv > 0 to compute pressure drop for this size.',
      );
    }
  } else if (resolvedLossMode === 'CV') {
    standardRefId = 'ISA-IEC-CVKV';
    const cv = fitting.cvOverride ?? 0;
    if (!Number.isFinite(cv) || cv <= 0) {
      unitDpPa = 0;
      kRefSection = 0;
      velocityRefNote = 'Enter manufacturer submittal Cv (> 0)';
      warnings.push(
        fitting.needsSubmittalInput
          ? 'Manufacturer valve Cv submittal not yet entered (must be > 0).'
          : 'Valve Cv must be > 0 to compute pressure drop.',
      );
    } else {
      const qGpm = resolvedFlowM3s / M3S_PER_GPM;
      const dpPsi = fluid.specificGravity * Math.pow(qGpm / cv, 2);
      unitDpPa = dpPsi * PA_PER_PSI;
      effectiveCv = cv;
      effectiveKv = cv * KV_PER_CV;
      isAutoKv = false;
      kRefSection = sectionDim && sectionDim.idMm > 0 ? kvToKFactor(effectiveKv, sectionDim.idMm) : 0;
      velocityRefNote = `Cv = ${cv.toFixed(2)} (Eq. Kv = ${effectiveKv.toFixed(2)})`;
    }
  } else if (resolvedLossMode === 'DATASHEET_DP') {
    const rawDp = fitting.dpOverridePa ?? 0;
    unitDpPa = Number.isFinite(rawDp) && rawDp >= 0 ? rawDp : 0;
    kRefSection = qDyn > 0 ? unitDpPa / qDyn : 0;
    standardRefId =
      fitting.type === 'FLEX_CONNECTOR' ? 'ASHRAE-S44-PUMPS' : catalogEntry.standardRefId;
    velocityRefNote =
      unitDpPa > 0 ? 'Direct manufacturer submittal ΔP' : 'Submittal ΔP (enter value > 0)';
    if (fitting.needsSubmittalInput && unitDpPa === 0) {
      warnings.push(
        'Manufacturer submittal ΔP not yet entered (currently 0 Pa); enter datasheet pressure drop before final pump selection.',
      );
    }
  } else {
    // 'K' factor mode
    if (hasManualK) {
      kRefSection = fitting.kOverride as number;
      velocityRefNote = `Manual K override (${kRefSection.toFixed(4)}) ref: section velocity`;
    } else {
      const kRes = computeFittingKFactor(
        fitting,
        sectionNps,
        sectionMaterialId,
        dn,
        fT,
        resolvedConnection,
        sectionDim,
        warnings,
      );
      kRefSection = kRes.kRefSection;
      leOverD = kRes.leOverD;
      beta = kRes.beta;
      kRefSmall = kRes.kRefSmall;
      velocityRefNote = kRes.velocityRefNote;
    }
    unitDpPa = kRefSection * qDyn;
  }

  if (fitting.type === 'Y_STRAINER_K') {
    warnings.push(
      'Clean-screen Y-Strainer basis shown when using Kv/K; switch Method to ΔP to enter manufacturer fouled (50% clogged) submittal loss.',
    );
  }

  const totalK = qty * kRefSection;
  const totalDpPa = qty * unitDpPa;
  const totalHeadM = paToHeadM(totalDpPa, fluid.densityKgM3);

  return {
    itemId: fitting.id,
    resolvedConnection,
    resolvedLossMode,
    fT,
    ...(leOverD !== undefined ? { leOverD } : {}),
    ...(autoKv !== undefined ? { autoKv } : {}),
    ...(effectiveKv !== undefined ? { effectiveKv } : {}),
    ...(effectiveCv !== undefined ? { effectiveCv } : {}),
    ...(isAutoKv !== undefined ? { isAutoKv } : {}),
    ...(beta !== undefined ? { beta } : {}),
    ...(kRefSmall !== undefined ? { kRefSmall } : {}),
    kRefSection,
    velocityRefNote,
    totalK,
    unitDpPa,
    totalDpPa,
    totalHeadM,
    standardRefId,
    warnings,
  };
}
