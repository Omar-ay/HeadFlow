import { getDnForNps, isSizeSupportedForMaterial } from '../data/pipeDimensions';
import type {
  AshraeVelocityProfile,
  DividerColorId,
  NominalPipeSize,
  ResolvedFluid,
  RiserConfig,
  WorkspaceDividerItem,
  WorkspaceFittingItem,
  WorkspaceItem,
  WorkspacePipeItem,
} from '../types';
import { autoSizePipeForFlow } from './autoSize';

const MIN_RISER_FLOW_M3S = 0.00001;

type FloorStyle = 'ORDINAL' | 'LEVEL_L' | 'FLOOR_F';

function formatOrdinal(n: number): string {
  const abs = Math.abs(n);
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = abs % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

/**
 * Removes English ordinal suffixes (st, nd, rd, th) from numeric floor labels:
 * - '1st' -> '1', '2nd' -> '2', '3rd' -> '3', '11th' -> '11'
 * - Non-ordinal labels ('GF', 'B1', 'L1', 'F2') are returned unchanged.
 */
export function stripFloorOrdinal(label: string): string {
  const trimmed = label.trim();
  const match = trimmed.match(/^(\d+)(?:st|nd|rd|th)$/i);
  return match ? match[1] : trimmed;
}

function parseStartFloor(raw: string): { index: number; style: FloorStyle } {
  const trimmed = raw.trim();
  if (!trimmed) return { index: 0, style: 'ORDINAL' };

  const basementMatch = trimmed.match(/^B(\d+)$/i);
  if (basementMatch) {
    const level = parseInt(basementMatch[1], 10);
    return { index: level > 0 ? -level : 0, style: 'ORDINAL' };
  }

  if (/^(GF|G|GROUND|0)$/i.test(trimmed)) {
    return { index: 0, style: 'ORDINAL' };
  }

  const levelMatch = trimmed.match(/^L(\d+)$/i);
  if (levelMatch) {
    return { index: parseInt(levelMatch[1], 10), style: 'LEVEL_L' };
  }

  const floorFMatch = trimmed.match(/^F(\d+)$/i);
  if (floorFMatch) {
    return { index: parseInt(floorFMatch[1], 10), style: 'FLOOR_F' };
  }

  const ordinalMatch = trimmed.match(/^(\d+)(?:st|nd|rd|th)?$/i);
  if (ordinalMatch) {
    return { index: parseInt(ordinalMatch[1], 10), style: 'ORDINAL' };
  }

  return { index: 0, style: 'ORDINAL' };
}

function formatFloorIndex(index: number, style: FloorStyle): string {
  if (index < 0) return `B${Math.abs(index)}`;
  if (index === 0) return style === 'LEVEL_L' ? 'L0' : style === 'FLOOR_F' ? 'F0' : 'GF';
  if (style === 'LEVEL_L') return `L${index}`;
  if (style === 'FLOOR_F') return `F${index}`;
  return formatOrdinal(index);
}

/**
 * Generates sequential floor labels starting from `startFloor` (length === `count`).
 * Handles basement -> ground -> ordinal transitions cleanly:
 * - ('B3', 6) -> ['B3', 'B2', 'B1', 'GF', '1st', '2nd']
 * - ('GF', 4) -> ['GF', '1st', '2nd', '3rd']
 * - ('1st', 4) -> ['1st', '2nd', '3rd', '4th']
 * - ('10', 4) -> ['10th', '11th', '12th', '13th']
 */
export function generateFloorLabels(startFloor: string, count: number): string[] {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (safeCount === 0) return [];
  const { index: startIdx, style } = parseStartFloor(startFloor);
  const labels: string[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    labels.push(formatFloorIndex(startIdx + i, style));
  }
  return labels;
}

/**
 * Generates flat workspace items for a vertical CHW riser:
 * - Pipe (`refName`: compact ordinal-stripped e.g. "GF->1", "1->2", "2->3")
 * - Parent-linked Tee-Line fitting at the starting floor (`refName`: e.g. "GF", "1st", "2nd"; `name`: "1st (T-Line)")
 * - When `autoSizePerFloor` is true and consecutive pipe segments change size, inserts a linked
 *   gradual Reducer (`1R`, `2R`, ...) or Enlarger (`1EN`, `2EN`, ...) immediately after that floor's T-Line.
 *
 * Supports:
 * - flowStepMode: 'REDUCE' or 'INCREASE' per floor (clamped to >= 0.00001 m3/s)
 * - autoSizePerFloor: auto-sizes each segment per ASHRAE Ch. 22 limits + inserts reducers/enlargers
 * - directionMode:
 *   - 'SINGLE': qty = 1
 *   - 'COMBINED_SR': qty = 2
 *   - 'SEPARATE_SR': Supply divider + Supply riser, then Return divider + Return riser in reverse floor order
 */
export function generateRiserItems(
  config: RiserConfig,
  fluid: ResolvedFluid,
  ashraeVelocityProfile: AshraeVelocityProfile,
  idFactory?: () => string,
  linkParentChildQuantity = false,
  maxFrictionRatePaPerM?: number | null,
): WorkspaceItem[] {
  const floorCount = Math.max(
    1,
    Math.min(200, Math.floor(Number.isFinite(config.floorCount) ? config.floorCount : 1)),
  );
  const floorHeightM = Math.max(
    0,
    Number.isFinite(config.floorHeightM) ? config.floorHeightM : 4.0,
  );
  const startFlowM3s = Math.max(
    MIN_RISER_FLOW_M3S,
    Number.isFinite(config.startFlowM3s) ? config.startFlowM3s : 0.01,
  );
  const flowStepM3s = Math.max(
    0,
    Number.isFinite(config.flowStepM3s) ? config.flowStepM3s : 0,
  );

  const fallbackNps: NominalPipeSize = isSizeSupportedForMaterial(config.materialId, config.nps)
    ? config.nps
    : config.materialId === 'SS_304_316_SCH40S'
      ? '12"'
      : '4"';

  const baseTitle = config.dividerTitle?.trim() || 'CHW Riser';
  const dividerColor: DividerColorId = config.dividerColor ?? 'sky';
  const returnDividerColor: DividerColorId =
    dividerColor === 'sky' ? 'violet' : dividerColor;

  let seq = 0;
  const nextId = (prefix: string) =>
    idFactory ? idFactory() : `riser-${prefix}-${Date.now()}-${++seq}`;

  let reducerCount = 0;
  let enlargerCount = 0;

  // floorCount segments require floorCount + 1 floor boundary labels
  const floorLabels = generateFloorLabels(config.startFloor, floorCount + 1);

  interface SegmentSpec {
    fromFloor: string;
    toFloor: string;
    flowM3s: number;
    nps: NominalPipeSize;
  }

  const segments: SegmentSpec[] = [];
  for (let i = 0; i < floorCount; i += 1) {
    const rawFlow =
      config.flowStepMode === 'INCREASE'
        ? startFlowM3s + i * flowStepM3s
        : startFlowM3s - i * flowStepM3s;
    const segFlow = Math.max(MIN_RISER_FLOW_M3S, rawFlow);
    const segNps = config.autoSizePerFloor
      ? autoSizePipeForFlow(segFlow, config.materialId, fluid, ashraeVelocityProfile, {
          maxFrictionRatePaPerM,
        })
      : fallbackNps;

    segments.push({
      fromFloor: floorLabels[i],
      toFloor: floorLabels[i + 1],
      flowM3s: segFlow,
      nps: segNps,
    });
  }

  const pushSegmentGroup = (
    target: WorkspaceItem[],
    fromLabel: string,
    toLabel: string,
    flowM3s: number,
    nps: NominalPipeSize,
    pipeQuantity: number,
    teeQuantity: number,
    runPrefix: string,
    nextSegNps: NominalPipeSize | null,
  ) => {
    const pipeId = nextId('pipe');
    const pipeRef = `${stripFloorOrdinal(fromLabel)}->${stripFloorOrdinal(toLabel)}`;
    const pipeItem: WorkspacePipeItem = {
      kind: 'PIPE',
      id: pipeId,
      refName: pipeRef,
      name: runPrefix ? `${runPrefix} Riser ${pipeRef}` : `Riser ${pipeRef}`,
      quantity: pipeQuantity,
      materialId: config.materialId,
      nps,
      flowM3s,
      lengthM: floorHeightM,
      roughnessOverrideMm: null,
      notes: '',
    };

    const teeItem: WorkspaceFittingItem = {
      kind: 'FITTING',
      id: nextId('fit'),
      refName: fromLabel,
      name: `${fromLabel} (T-Line)`,
      quantity: teeQuantity,
      parentId: pipeId,
      flowM3s,
      nps,
      materialId: config.materialId,
      type: 'TEE_LINE',
      connectionMode: 'AUTO',
      geometry: {},
      kOverride: null,
      notes: `Riser tee at ${fromLabel}`,
    };

    target.push(pipeItem, teeItem);

    if (config.autoSizePerFloor && nextSegNps && nextSegNps !== nps) {
      const prevDn = getDnForNps(nps);
      const nextDn = getDnForNps(nextSegNps);
      if (nextDn < prevDn) {
        reducerCount += 1;
        const reducerItem: WorkspaceFittingItem = {
          kind: 'FITTING',
          id: nextId('fit'),
          refName: `${reducerCount}R`,
          name: 'Reducer',
          quantity: teeQuantity,
          parentId: pipeId,
          flowM3s,
          nps,
          materialId: config.materialId,
          type: 'REDUCER_GRADUAL',
          connectionMode: 'AUTO',
          geometry: { otherNps: nextSegNps, thetaDeg: 30 },
          kOverride: null,
          notes: `Auto-sized reducer ${nps} to ${nextSegNps}`,
        };
        target.push(reducerItem);
      } else if (nextDn > prevDn) {
        enlargerCount += 1;
        const enlargerItem: WorkspaceFittingItem = {
          kind: 'FITTING',
          id: nextId('fit'),
          refName: `${enlargerCount}EN`,
          name: 'Enlarger',
          quantity: teeQuantity,
          parentId: pipeId,
          flowM3s,
          nps,
          materialId: config.materialId,
          type: 'ENLARGER_GRADUAL',
          connectionMode: 'AUTO',
          geometry: { otherNps: nextSegNps, thetaDeg: 30 },
          kOverride: null,
          notes: `Auto-sized enlarger ${nps} to ${nextSegNps}`,
        };
        target.push(enlargerItem);
      }
    }
  };

  const items: WorkspaceItem[] = [];

  if (config.directionMode === 'SEPARATE_SR') {
    const supplyDivider: WorkspaceDividerItem = {
      kind: 'DIVIDER',
      id: nextId('div'),
      title: `${baseTitle} - Supply`,
      color: dividerColor,
    };
    items.push(supplyDivider);

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const nextSeg = i < segments.length - 1 ? segments[i + 1] : null;
      pushSegmentGroup(
        items,
        seg.fromFloor,
        seg.toFloor,
        seg.flowM3s,
        seg.nps,
        1,
        1,
        'Supply',
        nextSeg ? nextSeg.nps : null,
      );
    }

    const returnDivider: WorkspaceDividerItem = {
      kind: 'DIVIDER',
      id: nextId('div'),
      title: `${baseTitle} - Return`,
      color: returnDividerColor,
    };
    items.push(returnDivider);

    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const seg = segments[i];
      const nextSeg = i > 0 ? segments[i - 1] : null;
      pushSegmentGroup(
        items,
        seg.toFloor,
        seg.fromFloor,
        seg.flowM3s,
        seg.nps,
        1,
        1,
        'Return',
        nextSeg ? nextSeg.nps : null,
      );
    }

    return items;
  }

  const pipeQuantity = config.directionMode === 'COMBINED_SR' ? 2 : 1;
  const teeQuantity =
    config.directionMode === 'COMBINED_SR' && linkParentChildQuantity ? 1 : pipeQuantity;
  if (config.includeDivider) {
    const topDivider: WorkspaceDividerItem = {
      kind: 'DIVIDER',
      id: nextId('div'),
      title:
        config.directionMode === 'COMBINED_SR'
          ? `${baseTitle} (Supply & Return)`
          : baseTitle,
      color: dividerColor,
    };
    items.push(topDivider);
  }

  const runPrefix = config.directionMode === 'COMBINED_SR' ? 'S&R' : '';
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const nextSeg = i < segments.length - 1 ? segments[i + 1] : null;
    pushSegmentGroup(
      items,
      seg.fromFloor,
      seg.toFloor,
      seg.flowM3s,
      seg.nps,
      pipeQuantity,
      teeQuantity,
      runPrefix,
      nextSeg ? nextSeg.nps : null,
    );
  }

  return items;
}
