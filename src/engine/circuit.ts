import {
  getPipeDimension,
  getPipeDimensionByStandard,
} from '../data/pipeDimensions';
import { STANDARDS_REFERENCES } from '../data/standardsReferences';
import type {
  LimitStatus,
  NominalPipeSize,
  PipeMaterialId,
  ProjectState,
  WorkspaceDividerResult,
  WorkspaceEquipmentItem,
  WorkspaceEquipmentResult,
  WorkspaceFittingItem,
  WorkspaceFittingResult,
  WorkspaceItem,
  WorkspaceItemResult,
  WorkspacePipeItem,
  WorkspacePipeResult,
  WorkspaceSummaryResult,
} from '../types';
import { calculateEquipment } from './equipment';
import { calculateFitting } from './fittings';
import { resolveFluid } from './fluid';
import { getEffectiveRefMap } from './naming';
import { calculateSection } from './section';
import { paToHeadM } from './units';

function combineLimitStatus(a: LimitStatus, b: LimitStatus): LimitStatus {
  if (a === 'EXCEED' || b === 'EXCEED') return 'EXCEED';
  if (a === 'CAUTION' || b === 'CAUTION') return 'CAUTION';
  return 'PASS';
}

export interface ResolvedParentChain {
  immediateParent: WorkspacePipeItem | WorkspaceEquipmentItem | null;
  resolvedFlowM3s: number;
  resolvedNps: NominalPipeSize;
  resolvedMaterialId: PipeMaterialId;
  parentQuantityMultiplier: number;
}

/**
 * Resolves inherited flow, NPS, pipe material, and cumulative parent quantity multiplier
 * along a FITTING or EQUIPMENT item's parent chain (supports PIPE or EQUIPMENT parents,
 * with visited-set cycle protection).
 */
export function resolveParentChain(
  item: WorkspaceFittingItem | WorkspaceEquipmentItem,
  itemById: ReadonlyMap<string, WorkspaceItem>,
  defaultMaterialId: PipeMaterialId,
  linkParentChildQuantity: boolean,
): ResolvedParentChain {
  const ownFlow = Math.max(0, Number.isFinite(item.flowM3s) ? item.flowM3s : 0);
  const ownMat = item.kind === 'FITTING' ? item.materialId : defaultMaterialId;

  const visited = new Set<string>([item.id]);
  const ancestors: (WorkspacePipeItem | WorkspaceEquipmentItem)[] = [];

  let currentParentId = item.parentId ?? null;
  let cycleLoopedToSelf = false;

  while (currentParentId) {
    if (currentParentId === item.id) {
      cycleLoopedToSelf = true;
      break;
    }
    if (visited.has(currentParentId)) {
      break;
    }
    const candidate = itemById.get(currentParentId);
    if (!candidate || (candidate.kind !== 'PIPE' && candidate.kind !== 'EQUIPMENT')) {
      break;
    }
    visited.add(candidate.id);
    ancestors.push(candidate);
    if (candidate.kind === 'PIPE') {
      break;
    }
    currentParentId = candidate.parentId ?? null;
  }

  if (cycleLoopedToSelf || ancestors.length === 0) {
    return {
      immediateParent: null,
      resolvedFlowM3s: ownFlow,
      resolvedNps: item.nps,
      resolvedMaterialId: ownMat,
      parentQuantityMultiplier: 1,
    };
  }

  const immediateParent = ancestors[0];
  const rootAncestor = ancestors[ancestors.length - 1];
  const resolvedFlowM3s = Math.max(
    0,
    Number.isFinite(rootAncestor.flowM3s) ? rootAncestor.flowM3s : 0,
  );
  const resolvedNps = rootAncestor.nps;
  const resolvedMaterialId =
    rootAncestor.kind === 'PIPE' ? rootAncestor.materialId : defaultMaterialId;

  let parentQuantityMultiplier = 1;
  if (linkParentChildQuantity) {
    for (const anc of ancestors) {
      const ancQty = Math.max(1, Math.floor(Number.isFinite(anc.quantity) ? anc.quantity : 1));
      parentQuantityMultiplier *= ancQty;
    }
  }

  return {
    immediateParent,
    resolvedFlowM3s,
    resolvedNps,
    resolvedMaterialId,
    parentQuantityMultiplier,
  };
}

/**
 * Evaluates the complete V2 flat workspace CHWP index circuit:
 * - Resolves fluid properties (Pure Water or Custom Fluid)
 * - Resolves auto/manual ref labels (1P/2P, 1F/2F, 1X/2X)
 * - Resolves optional parent-child links (supports Pipe OR Equipment parents, with cycle protection)
 * - Evaluates every Pipe, Fitting, Equipment, and Divider item (with per-division subtotals)
 * - Aggregates qty-weighted totals so totalPipeDpPa + totalFittingsDpPa + totalEquipmentDpPa === netTdhPa
 * - Computes Design TDH with safety factor % and Hydraulic / Shaft / Motor power
 * - Computes peak velocity/friction rate, overall ASHRAE limit status, and activeReferenceIds
 */
export function calculateWorkspace(state: ProjectState): WorkspaceSummaryResult {
  const fluid = resolveFluid(state.fluid);
  const { pumpSettings, items } = state;

  const refMap = getEffectiveRefMap(items);
  const itemById = new Map<string, WorkspaceItem>();
  for (const item of items) {
    itemById.set(item.id, item);
  }

  let totalPipeDpPa = 0;
  let totalFittingsDpPa = 0;
  let totalEquipmentDpPa = 0;
  let maxFlowM3s = 0;
  let maxVelocityMs = 0;
  let maxFrictionRatePaPerM = 0;
  let overallLimitStatus: LimitStatus = 'PASS';

  const activeRefs = new Set<string>();
  activeRefs.add('ASHRAE-S44-PUMPS');

  if (fluid.mode === 'PURE_WATER') {
    activeRefs.add('IAPWS-95-NIST');
    activeRefs.add('IAPWS-2008');
  } else {
    activeRefs.add('ISA-IEC-CVKV');
  }

  const itemResults: WorkspaceItemResult[] = [];

  for (const item of items) {
    if (item.kind === 'DIVIDER') {
      const dividerRes: WorkspaceDividerResult = {
        kind: 'DIVIDER',
        itemId: item.id,
        title: item.title,
        color: item.color,
        subtotalDpPa: 0,
        subtotalHeadM: 0,
        itemCount: 0,
      };
      itemResults.push(dividerRes);
      continue;
    }

    if (item.kind === 'PIPE') {
      const secResult = calculateSection(
        {
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          materialId: item.materialId,
          nps: item.nps,
          flowM3s: item.flowM3s,
          lengthM: item.lengthM,
          roughnessOverrideMm: item.roughnessOverrideMm ?? null,
          fittings: [],
          equipment: [],
          notes: item.notes,
        },
        fluid,
        pumpSettings.ashraeVelocityProfile,
      );

      const qty = Math.max(
        0,
        Math.floor(Number.isFinite(item.quantity) ? item.quantity : 1),
      );
      const flowM3s = Math.max(0, Number.isFinite(item.flowM3s) ? item.flowM3s : 0);
      const isFrozen = Boolean(item.frozen);
      const rawTotalDpPa = qty * secResult.pipeDpPa;
      const totalDpPa = isFrozen ? 0 : rawTotalDpPa;
      const totalHeadM = isFrozen ? 0 : paToHeadM(rawTotalDpPa, fluid.densityKgM3);

      const pipeRes: WorkspacePipeResult = {
        kind: 'PIPE',
        itemId: item.id,
        effectiveRef: refMap.get(item.id) ?? '',
        quantity: qty,
        isFrozen,
        pipeDim: secResult.pipeDim,
        roughnessMm: secResult.roughnessMm,
        relativeRoughness: secResult.relativeRoughness,
        areaM2: secResult.areaM2,
        velocityMs: secResult.velocityMs,
        velocityHeadM: secResult.velocityHeadM,
        reynolds: secResult.reynolds,
        regime: secResult.regime,
        darcyF: secResult.darcyF,
        fT: secResult.fT,
        frictionRatePaPerM: secResult.frictionRatePaPerM,
        unitDpPa: secResult.pipeDpPa,
        unitHeadM: secResult.pipeHeadM,
        totalDpPa,
        totalHeadM,
        velocityCheck: secResult.velocityCheck,
        frictionRateCheck: secResult.frictionRateCheck,
        warnings: secResult.warnings,
      };

      itemResults.push(pipeRes);

      if (!isFrozen) {
        totalPipeDpPa += totalDpPa;
        if (flowM3s > maxFlowM3s) maxFlowM3s = flowM3s;
        if (secResult.velocityMs > maxVelocityMs) maxVelocityMs = secResult.velocityMs;
        if (secResult.frictionRatePaPerM > maxFrictionRatePaPerM) {
          maxFrictionRatePaPerM = secResult.frictionRatePaPerM;
        }
        overallLimitStatus = combineLimitStatus(
          overallLimitStatus,
          combineLimitStatus(secResult.velocityCheck.status, secResult.frictionRateCheck.status),
        );
      }

      if (secResult.pipeDim.standard === 'ASME_B36_19M_SCH40S') {
        activeRefs.add('ASME-B36-19M');
      } else {
        activeRefs.add('ASME-B36-10M');
      }
      activeRefs.add('ASHRAE-F3-DARCY');
      activeRefs.add('ASHRAE-F22-ROUGHNESS');
      activeRefs.add('ASHRAE-F22-LIMITS');
      continue;
    }

    if (item.kind === 'FITTING') {
      const chain = resolveParentChain(
        item,
        itemById,
        state.defaultMaterialId,
        state.linkParentChildQuantity,
      );
      const qty = Math.max(
        0,
        Math.floor(Number.isFinite(item.quantity) ? item.quantity : 1),
      );
      const effectiveQuantity = qty * chain.parentQuantityMultiplier;
      const isFrozen = Boolean(item.frozen);

      const pipeDim =
        getPipeDimension(chain.resolvedMaterialId, chain.resolvedNps) ??
        getPipeDimensionByStandard('ASME_B36_10M_SCH40', chain.resolvedNps)!;
      const idM = pipeDim.idMm / 1000;
      const areaM2 = (Math.PI * idM * idM) / 4;
      const velocityMs = chain.resolvedFlowM3s / areaM2;

      const fitRes = calculateFitting(
        {
          id: item.id,
          name: item.name,
          quantity: effectiveQuantity,
          type: item.type,
          connectionMode: item.connectionMode,
          geometry: item.geometry,
          lossMode: item.lossMode,
          kOverride: item.kOverride ?? null,
          kvOverride: item.kvOverride ?? null,
          cvOverride: item.cvOverride ?? null,
          dpOverridePa: item.dpOverridePa ?? null,
          needsSubmittalInput: item.needsSubmittalInput,
          notes: item.notes,
        },
        chain.resolvedNps,
        chain.resolvedMaterialId,
        velocityMs,
        fluid,
        chain.resolvedFlowM3s,
        state.kvCatalog,
      );

      const totalDpPa = isFrozen ? 0 : fitRes.totalDpPa;
      const totalHeadM = isFrozen ? 0 : fitRes.totalHeadM;

      const workspaceFitRes: WorkspaceFittingResult = {
        kind: 'FITTING',
        itemId: item.id,
        effectiveRef: refMap.get(item.id) ?? '',
        quantity: qty,
        effectiveQuantity,
        parentQuantityMultiplier: chain.parentQuantityMultiplier,
        isFrozen,
        parentId: chain.immediateParent ? chain.immediateParent.id : null,
        parentRef: chain.immediateParent ? refMap.get(chain.immediateParent.id) ?? null : null,
        parentKind: chain.immediateParent ? chain.immediateParent.kind : null,
        resolvedFlowM3s: chain.resolvedFlowM3s,
        resolvedNps: chain.resolvedNps,
        resolvedMaterialId: chain.resolvedMaterialId,
        pipeDim,
        velocityMs,
        resolvedConnection: fitRes.resolvedConnection,
        resolvedLossMode: fitRes.resolvedLossMode,
        fT: fitRes.fT,
        ...(fitRes.leOverD !== undefined ? { leOverD: fitRes.leOverD } : {}),
        ...(fitRes.autoKv !== undefined ? { autoKv: fitRes.autoKv } : {}),
        ...(fitRes.effectiveKv !== undefined ? { effectiveKv: fitRes.effectiveKv } : {}),
        ...(fitRes.effectiveCv !== undefined ? { effectiveCv: fitRes.effectiveCv } : {}),
        ...(fitRes.isAutoKv !== undefined ? { isAutoKv: fitRes.isAutoKv } : {}),
        ...(fitRes.beta !== undefined ? { beta: fitRes.beta } : {}),
        ...(fitRes.kRefSmall !== undefined ? { kRefSmall: fitRes.kRefSmall } : {}),
        kRefSection: fitRes.kRefSection,
        velocityRefNote: fitRes.velocityRefNote,
        totalK: fitRes.totalK,
        unitDpPa: fitRes.unitDpPa,
        totalDpPa,
        totalHeadM,
        standardRefId: fitRes.standardRefId,
        warnings: fitRes.warnings,
      };

      itemResults.push(workspaceFitRes);

      if (!isFrozen) {
        totalFittingsDpPa += totalDpPa;
        if (chain.resolvedFlowM3s > maxFlowM3s) maxFlowM3s = chain.resolvedFlowM3s;
      }

      if (pipeDim.standard === 'ASME_B36_19M_SCH40S') {
        activeRefs.add('ASME-B36-19M');
      } else {
        activeRefs.add('ASME-B36-10M');
      }
      activeRefs.add(fitRes.standardRefId);
      if (fitRes.leOverD !== undefined) {
        activeRefs.add('CRANE-TP410-FT');
      }
      continue;
    }

    if (item.kind === 'EQUIPMENT') {
      const chain = resolveParentChain(
        item,
        itemById,
        state.defaultMaterialId,
        state.linkParentChildQuantity,
      );
      const qty = Math.max(
        0,
        Math.floor(Number.isFinite(item.quantity) ? item.quantity : 1),
      );
      const effectiveQuantity = qty * chain.parentQuantityMultiplier;
      const isFrozen = Boolean(item.frozen);

      const eqRes = calculateEquipment(
        {
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: effectiveQuantity,
          mode: item.mode,
          datasheetDpPa: item.datasheetDpPa,
          cv: item.cv,
          kv: item.kv,
          needsSubmittalInput: item.needsSubmittalInput,
          notes: item.notes,
        },
        chain.resolvedFlowM3s,
        fluid,
      );

      const totalDpPa = isFrozen ? 0 : eqRes.totalDpPa;
      const totalHeadM = isFrozen ? 0 : eqRes.totalHeadM;

      const workspaceEqRes: WorkspaceEquipmentResult = {
        kind: 'EQUIPMENT',
        itemId: item.id,
        effectiveRef: refMap.get(item.id) ?? '',
        quantity: qty,
        effectiveQuantity,
        parentQuantityMultiplier: chain.parentQuantityMultiplier,
        isFrozen,
        parentId: chain.immediateParent ? chain.immediateParent.id : null,
        parentRef: chain.immediateParent ? refMap.get(chain.immediateParent.id) ?? null : null,
        parentKind: chain.immediateParent ? chain.immediateParent.kind : null,
        resolvedFlowM3s: chain.resolvedFlowM3s,
        resolvedNps: chain.resolvedNps,
        resolvedMaterialId: chain.resolvedMaterialId,
        unitDpPa: eqRes.unitDpPa,
        totalDpPa,
        totalHeadM,
        ...(eqRes.equivalentCv !== undefined ? { equivalentCv: eqRes.equivalentCv } : {}),
        ...(eqRes.equivalentKv !== undefined ? { equivalentKv: eqRes.equivalentKv } : {}),
        standardRefId: eqRes.standardRefId,
        warnings: eqRes.warnings,
      };

      itemResults.push(workspaceEqRes);

      if (!isFrozen) {
        totalEquipmentDpPa += totalDpPa;
        if (chain.resolvedFlowM3s > maxFlowM3s) maxFlowM3s = chain.resolvedFlowM3s;
      }
      activeRefs.add(eqRes.standardRefId);
    }
  }

  // Compute divider subtotals: sum of all non-frozen, non-divider items after each divider until the next divider
  let activeDivider: WorkspaceDividerResult | null = null;
  for (const res of itemResults) {
    if (res.kind === 'DIVIDER') {
      activeDivider = res;
      continue;
    }
    if (activeDivider && !res.isFrozen) {
      activeDivider.subtotalDpPa += res.totalDpPa;
      activeDivider.itemCount += 1;
    }
  }
  for (const res of itemResults) {
    if (res.kind === 'DIVIDER') {
      res.subtotalHeadM = paToHeadM(res.subtotalDpPa, fluid.densityKgM3);
    }
  }

  const totalPipeHeadM = paToHeadM(totalPipeDpPa, fluid.densityKgM3);
  const totalFittingsHeadM = paToHeadM(totalFittingsDpPa, fluid.densityKgM3);
  const totalEquipmentHeadM = paToHeadM(totalEquipmentDpPa, fluid.densityKgM3);

  const netTdhPa = totalPipeDpPa + totalFittingsDpPa + totalEquipmentDpPa;
  const netTdhM = paToHeadM(netTdhPa, fluid.densityKgM3);

  const safetyFactorPct = Math.max(
    0,
    Number.isFinite(pumpSettings.safetyFactorPct) ? pumpSettings.safetyFactorPct : 0,
  );
  const safetyMarginPa = netTdhPa * (safetyFactorPct / 100);
  const safetyMarginM = paToHeadM(safetyMarginPa, fluid.densityKgM3);

  const designTdhPa = netTdhPa + safetyMarginPa;
  const designTdhM = paToHeadM(designTdhPa, fluid.densityKgM3);

  const hasFlowOverride =
    pumpSettings.designFlowOverrideM3s !== null &&
    pumpSettings.designFlowOverrideM3s !== undefined &&
    Number.isFinite(pumpSettings.designFlowOverrideM3s) &&
    pumpSettings.designFlowOverrideM3s >= 0;
  const designFlowM3s = hasFlowOverride
    ? (pumpSettings.designFlowOverrideM3s as number)
    : maxFlowM3s;

  const hydraulicPowerW = designFlowM3s * designTdhPa;
  const pumpEff =
    Number.isFinite(pumpSettings.pumpEfficiencyPct) && pumpSettings.pumpEfficiencyPct > 0
      ? pumpSettings.pumpEfficiencyPct / 100
      : 0;
  const motorEff =
    Number.isFinite(pumpSettings.motorEfficiencyPct) && pumpSettings.motorEfficiencyPct > 0
      ? pumpSettings.motorEfficiencyPct / 100
      : 0;

  const shaftPowerW = pumpEff > 0 ? hydraulicPowerW / pumpEff : 0;
  const motorInputPowerW =
    pumpSettings.includeMotorPower && motorEff > 0 ? shaftPowerW / motorEff : 0;

  // Deterministic canonical order matching STANDARDS_REFERENCES
  const orderedRefIds = STANDARDS_REFERENCES.map((r) => r.id).filter((id) =>
    activeRefs.has(id),
  );
  for (const id of activeRefs) {
    if (!orderedRefIds.includes(id)) {
      orderedRefIds.push(id);
    }
  }

  return {
    fluid,
    items: itemResults,
    designFlowM3s,
    totalPipeDpPa,
    totalPipeHeadM,
    totalFittingsDpPa,
    totalFittingsHeadM,
    totalEquipmentDpPa,
    totalEquipmentHeadM,
    netTdhPa,
    netTdhM,
    safetyFactorPct,
    safetyMarginPa,
    safetyMarginM,
    designTdhPa,
    designTdhM,
    hydraulicPowerW,
    shaftPowerW,
    motorInputPowerW,
    maxVelocityMs,
    maxFrictionRatePaPerM,
    overallLimitStatus,
    activeReferenceIds: orderedRefIds,
  };
}
