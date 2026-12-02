import {
  DN_BY_NPS,
  FITTINGS_CATALOG_MAP,
  PIPE_MATERIAL_MAP,
  STANDARD_GRAVITY_MS2,
} from '../data';
import {
  M_PER_FT,
  PA_PER_BAR,
  PA_PER_KPA,
  PA_PER_PSI,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
} from '../engine';
import type {
  ConnectionType,
  EquipmentCategory,
  EquipmentLossMode,
  FlowRegime,
  NominalPipeSize,
  PipeMaterialId,
  SiPressureUnit,
  UnitSystem,
  WorkspaceEquipmentItem,
  WorkspaceFittingItem,
  WorkspaceFittingResult,
  WorkspaceItem,
} from '../types';

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  PUMP: 'Pump',
  HEX: 'Heat Exchanger',
  FAHU: 'FAHU Coil',
  AHU: 'AHU Coil',
  CHILLER_EVAP: 'Chiller Evap.',
  FCU: 'FCU Coil',
  CUSTOM: 'Custom Equip.',
};

export const FLOW_REGIME_LABELS: Record<FlowRegime, string> = {
  ZERO_FLOW: 'Zero Flow',
  LAMINAR: 'Laminar',
  TRANSITIONAL: 'Transitional',
  TURBULENT: 'Turbulent',
};

/**
 * Maps every non-divider item ID to its preceding Divider title (or '-' if no divider precedes it).
 */
export function buildItemDivisionMap(items: readonly WorkspaceItem[]): Map<string, string> {
  const map = new Map<string, string>();
  let currentDivision = '-';
  for (const item of items) {
    if (item.kind === 'DIVIDER') {
      currentDivision = item.title.trim() || 'Division';
      continue;
    }
    map.set(item.id, currentDivision);
  }
  return map;
}

/**
 * Formats linked pipe reference label for Fitting / Equipment rows.
 */
export function formatLinkedPipeLabel(parentRef: string | null): string {
  return parentRef && parentRef.trim().length > 0 ? parentRef : 'Independent';
}

/**
 * Formats an item name with a clear [FROZEN] marker when excluded from TDH.
 */
export function formatFrozenItemName(name: string, isFrozen: boolean): string {
  return isFrozen ? `${name} [FROZEN]` : name;
}

/**
 * Formats a concise Parent/Child quantity multiplication note when linking scales a child item.
 */
export function formatQuantityLinkNote(
  itemQty: number,
  effectiveQty: number,
  parentMultiplier: number,
  parentRef: string | null,
  linkEnabled: boolean,
): string | null {
  if (!linkEnabled || parentMultiplier <= 1) return null;
  const refLabel = parentRef && parentRef.trim().length > 0 ? parentRef : 'parent pipe';
  return `Qty: ${itemQty} x ${parentMultiplier} (parent ${refLabel}) = ${effectiveQty}`;
}

/**
 * Formats the compact PDF Qty cell showing effective quantity and multiplier breakdown when linked.
 */
export function formatPdfEffectiveQty(
  itemQty: number,
  effectiveQty: number,
  parentMultiplier: number,
  linkEnabled: boolean,
): string {
  if (linkEnabled && parentMultiplier > 1) {
    return `${effectiveQty}\n(${itemQty}x${parentMultiplier})`;
  }
  return String(effectiveQty);
}

/**
 * Formats the Project-level Parent/Child Qty Link status banner text.
 */
export function formatParentChildLinkStatus(linkEnabled: boolean): string {
  return linkEnabled
    ? 'Parent/Child Qty Link: ON (Linked children scale with parent Pipe Qty)'
    : 'Parent/Child Qty Link: OFF (Child Qty independent of parent Pipe)';
}

/**
 * Clean pipe size display for reports & schedules:
 * - SI: `DN 150 (150 mm)` (NEVER decimal IDs)
 * - US: `6"`
 */
export function formatPipeSizeExport(nps: NominalPipeSize, unitSystem: UnitSystem): string {
  if (unitSystem === 'SI') {
    const dn = DN_BY_NPS[nps];
    return `DN ${dn} (${dn} mm)`;
  }
  return nps;
}

export function formatMaterialShort(materialId: PipeMaterialId): string {
  if (materialId === 'CS_SEAMLESS_A106_SCH40' || materialId === 'CS_ERW_A53_SCH40') {
    return 'CS ERW/Smls Sch 40';
  }
  return PIPE_MATERIAL_MAP[materialId]?.shortName ?? materialId;
}

export function formatMaterialFull(materialId: PipeMaterialId): string {
  return PIPE_MATERIAL_MAP[materialId]?.name ?? materialId;
}

export function formatConnectionLabel(conn: ConnectionType): string {
  return conn === 'THREADED' ? 'Threaded' : 'Flanged/Welded';
}

export function formatRegimeLabel(regime: FlowRegime): string {
  return FLOW_REGIME_LABELS[regime] ?? regime;
}

export function formatEquipmentCategoryLabel(category: EquipmentCategory): string {
  return EQUIPMENT_CATEGORY_LABELS[category] ?? category;
}

export function formatEquipmentModeLabel(mode: EquipmentLossMode): string {
  if (mode === 'DATASHEET_DP') return 'Datasheet ΔP';
  if (mode === 'CV') return 'Valve Cv';
  return 'Valve Kv';
}

export function formatEquipmentInputValue(
  item: Pick<WorkspaceEquipmentItem, 'mode' | 'datasheetDpPa' | 'cv' | 'kv'>,
  unitSystem: UnitSystem,
  siPressureUnit: SiPressureUnit = 'kPa',
): string {
  if (item.mode === 'DATASHEET_DP') {
    const dpDisp = pressureToDisplay(item.datasheetDpPa ?? 0, unitSystem, siPressureUnit);
    const decimals = pressureDecimals(unitSystem, siPressureUnit);
    return `${dpDisp.toFixed(decimals)} ${pressureUnitLabel(unitSystem, siPressureUnit)}`;
  }
  if (item.mode === 'CV') {
    return `Cv = ${(item.cv ?? 0).toFixed(2)}`;
  }
  return `Kv = ${(item.kv ?? 0).toFixed(2)}`;
}

export function formatFittingTypeLabel(fitting: Pick<WorkspaceFittingItem, 'type'>): string {
  return FITTINGS_CATALOG_MAP[fitting.type]?.shortLabel ?? fitting.type;
}

export function formatFittingGeometry(
  fitting: Pick<WorkspaceFittingItem, 'type' | 'geometry' | 'lossMode' | 'kOverride' | 'kvOverride' | 'cvOverride' | 'dpOverridePa'>,
  result: Pick<WorkspaceFittingResult, 'beta' | 'resolvedLossMode' | 'effectiveKv' | 'effectiveCv' | 'unitDpPa'>,
  unitSystem: UnitSystem,
): string {
  const parts: string[] = [];

  switch (fitting.type) {
    case 'ELBOW_90_STD':
      parts.push('r/D = 1.0');
      break;
    case 'ELBOW_90_LR':
      parts.push('r/D = 1.5');
      break;
    case 'REDUCER_SUDDEN':
    case 'ENLARGER_SUDDEN': {
      if (fitting.geometry.otherNps) {
        parts.push(`Conn: ${formatPipeSizeExport(fitting.geometry.otherNps, unitSystem)}`);
      }
      if (result.beta !== undefined) {
        parts.push(`β = ${result.beta.toFixed(3)}`);
      }
      parts.push('θ = 180°');
      break;
    }
    case 'REDUCER_GRADUAL':
    case 'ENLARGER_GRADUAL': {
      if (fitting.geometry.otherNps) {
        parts.push(`Conn: ${formatPipeSizeExport(fitting.geometry.otherNps, unitSystem)}`);
      }
      if (result.beta !== undefined) {
        parts.push(`β = ${result.beta.toFixed(3)}`);
      }
      const theta = fitting.geometry.thetaDeg ?? 30;
      parts.push(`θ = ${theta}°`);
      break;
    }
    case 'ENTRANCE': {
      const profile = fitting.geometry.entranceProfile ?? 'SHARP';
      if (profile === 'ROUNDED') {
        const rod = fitting.geometry.entranceROverD ?? 0.1;
        parts.push(`Rounded (r/d = ${rod.toFixed(2)})`);
      } else if (profile === 'PROJECTING') {
        parts.push('Inward Projecting');
      } else {
        parts.push('Sharp / Flush');
      }
      break;
    }
    case 'EXIT':
      parts.push('Submerged Exit (K = 1.0)');
      break;
    case 'VALVE_BUTTERFLY':
      parts.push(`${fitting.geometry.butterflyAngleDeg ?? 90}° Open`);
      break;
    case 'VALVE_SWING_CHECK': {
      const style = fitting.geometry.swingCheckStyle ?? 'STANDARD';
      parts.push(style === 'CLEARWAY' ? 'Clearway (50 f_T)' : 'Standard (100 f_T)');
      break;
    }
    case 'VALVE_LIFT_CHECK': {
      const style = fitting.geometry.liftCheckStyle ?? 'WAFER_TILTING_DISC';
      parts.push(style === 'LIFT_GLOBE' ? 'Globe Lift (600 f_T)' : 'Wafer Tilting-Disc');
      break;
    }
    default:
      break;
  }

  if (result.resolvedLossMode === 'KV' && result.effectiveKv !== undefined) {
    parts.push(`Kv = ${result.effectiveKv.toFixed(2)}`);
  } else if (result.resolvedLossMode === 'CV' && result.effectiveCv !== undefined) {
    parts.push(`Cv = ${result.effectiveCv.toFixed(2)}`);
  } else if (result.resolvedLossMode === 'DATASHEET_DP') {
    parts.push('Datasheet ΔP');
  } else if (fitting.kOverride !== null && fitting.kOverride !== undefined) {
    parts.push(`Manual K = ${fitting.kOverride.toFixed(3)}`);
  }

  return parts.length > 0 ? parts.join(' | ') : '-';
}

/**
 * Exact multiplier converting display pressure drop (`kPa` or `bar` in SI, `psi` in US)
 * to display fluid head (`m` in SI, `ft` in US) for live Excel formulas.
 */
export function getHeadPerPressureDisplayFactor(
  densityKgM3: number,
  unitSystem: UnitSystem,
  siPressureUnit: SiPressureUnit = 'kPa',
): number {
  const rhoG = densityKgM3 * STANDARD_GRAVITY_MS2;
  if (rhoG <= 0) return 0;
  if (unitSystem === 'SI') {
    return (siPressureUnit === 'bar' ? PA_PER_BAR : PA_PER_KPA) / rhoG;
  }
  return PA_PER_PSI / (rhoG * M_PER_FT);
}

export function roughnessUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'SI' ? 'mm' : 'ft';
}

export function tempUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'SI' ? '°C' : '°F';
}

export function densityUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'SI' ? 'kg/m³' : 'lb/ft³';
}

/**
 * Transliterates Unicode math/Greek characters unsupported by jsPDF's built-in
 * WinAnsi Helvetica font into crisp ASCII/Latin-1 engineering text.
 */
export function pdfSafeText(input: string): string {
  return input
    .replace(/ΔP/g, 'dP')
    .replace(/Δz/g, 'dz')
    .replace(/Δ/g, 'd')
    .replace(/Σ/g, 'Sum ')
    .replace(/ρ₀/g, 'rho0')
    .replace(/ρ/g, 'rho')
    .replace(/μ/g, 'mu')
    .replace(/ν/g, 'nu')
    .replace(/ε/g, 'e')
    .replace(/β/g, 'beta')
    .replace(/θ/g, 'theta')
    .replace(/η_p/g, 'eta_p')
    .replace(/η_m/g, 'eta_m')
    .replace(/η/g, 'eta')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/\u2212/g, '-')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/√/g, 'sqrt')
    .replace(/⁴/g, '^4')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₀/g, '0')
    .replace(/⁻¹²/g, '^-12')
    .replace(/⁻⁶/g, '^-6')
    .replace(/⁻¹/g, '^-1')
    .replace(/·/g, '*')
    .replace(/×/g, 'x')
    .replace(/≈/g, '~=')
    .replace(/°/g, ' deg')
    .replace(/³/g, '^3')
    .replace(/²/g, '^2')
    .replace(/µ/g, 'u')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}
