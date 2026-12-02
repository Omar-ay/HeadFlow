import React, { useId, useMemo } from 'react';
import type {
  ConnectionType,
  FittingItem,
  FittingResult,
  NominalPipeSize,
  PipeDimensionRow,
  PipeMaterialId,
  ResolvedFluid,
  SiPressureUnit,
  UnitSystem,
  WorkspaceFittingItem,
  WorkspaceFittingResult,
} from '../../types';
import {
  BUTTERFLY_VALVE_SIZE_BANDS,
  FITTINGS_CATALOG_MAP,
  WAFER_TILTING_DISC_CHECK_SIZE_BANDS,
  formatPipeSizeLabel,
  getDnForNps,
  getPipeDimension,
} from '../../data';
import {
  calculateFitting,
  diameterToDisplay,
  diameterUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
  resolveConnectionType,
} from '../../engine';

export type SchematicFittingInput = Pick<
  FittingItem | WorkspaceFittingItem,
  | 'id'
  | 'name'
  | 'quantity'
  | 'type'
  | 'connectionMode'
  | 'geometry'
  | 'lossMode'
  | 'kOverride'
  | 'kvOverride'
  | 'cvOverride'
  | 'dpOverridePa'
  | 'needsSubmittalInput'
  | 'notes'
>;

export interface FittingSchematicSvgProps {
  fitting: SchematicFittingInput;
  sectionNps: NominalPipeSize;
  sectionMaterialId: PipeMaterialId;
  sectionVelocityMs: number;
  fluid: ResolvedFluid;
  unitSystem: UnitSystem;
  siPressureUnit?: SiPressureUnit;
  result?: FittingResult | WorkspaceFittingResult;
  compact?: boolean;
  className?: string;
}

const STEEL_STROKE = 'var(--svg-steel, #1e293b)';
const STEEL_MUTED = 'var(--svg-muted, #94a3b8)';
const WATER_FILL = 'var(--svg-water-fill, #e0f2fe)';
const WATER_STROKE = 'var(--svg-water-stroke, #0284c7)';
const WATER_ARROW = 'var(--svg-water-arrow, #0369a1)';
const CENTERLINE = 'var(--svg-centerline, #64748b)';
const DIM_COLOR = 'var(--svg-dim, #475569)';
const ACCENT_AMBER = 'var(--svg-amber, #d97706)';
const METAL_LIGHT = 'var(--svg-metal-light, #cbd5e1)';
const METAL_MID = 'var(--svg-metal-mid, #64748b)';
const METAL_BODY = 'var(--svg-metal-body, #e2e8f0)';
const BONNET_BG = 'var(--svg-bonnet-bg, #f8fafc)';
const INACTIVE_BG = 'var(--svg-inactive-bg, #f1f5f9)';
const BADGE_BG = 'var(--svg-badge-bg, #ffffff)';
const BADGE_BORDER = 'var(--svg-badge-border, #cbd5e1)';
const AMBER_BG = 'var(--svg-amber-bg, #fffbeb)';
const AMBER_BORDER = 'var(--svg-amber-border, #fde68a)';
const AMBER_TEXT = 'var(--svg-amber-text, #b45309)';
const SKY_BG = 'var(--svg-sky-bg, #f0f9ff)';
const SKY_BORDER = 'var(--svg-sky-border, #bae6fd)';
const GRID_STROKE = 'var(--svg-grid, #e2e8f0)';

const SVG_THEME_VARS_CLASS = [
  '[--svg-steel:#1e293b] dark:[--svg-steel:#94a3b8]',
  '[--svg-muted:#94a3b8] dark:[--svg-muted:#64748b]',
  '[--svg-water-fill:#e0f2fe] dark:[--svg-water-fill:#0c2d48]',
  '[--svg-water-stroke:#0284c7] dark:[--svg-water-stroke:#38bdf8]',
  '[--svg-water-arrow:#0369a1] dark:[--svg-water-arrow:#38bdf8]',
  '[--svg-centerline:#64748b] dark:[--svg-centerline:#64748b]',
  '[--svg-dim:#475569] dark:[--svg-dim:#94a3b8]',
  '[--svg-amber:#d97706] dark:[--svg-amber:#fbbf24]',
  '[--svg-metal-light:#cbd5e1] dark:[--svg-metal-light:#475569]',
  '[--svg-metal-mid:#64748b] dark:[--svg-metal-mid:#94a3b8]',
  '[--svg-metal-body:#e2e8f0] dark:[--svg-metal-body:#334155]',
  '[--svg-bonnet-bg:#f8fafc] dark:[--svg-bonnet-bg:#1e293b]',
  '[--svg-inactive-bg:#f1f5f9] dark:[--svg-inactive-bg:#1e293b]',
  '[--svg-badge-bg:#ffffff] dark:[--svg-badge-bg:#1C1C1E]',
  '[--svg-badge-border:#cbd5e1] dark:[--svg-badge-border:#3A3A3C]',
  '[--svg-amber-bg:#fffbeb] dark:[--svg-amber-bg:#2c1d07]',
  '[--svg-amber-border:#fde68a] dark:[--svg-amber-border:#92400e]',
  '[--svg-amber-text:#b45309] dark:[--svg-amber-text:#fbbf24]',
  '[--svg-sky-bg:#f0f9ff] dark:[--svg-sky-bg:#0c243c]',
  '[--svg-sky-border:#bae6fd] dark:[--svg-sky-border:#0369a1]',
  '[--svg-grid:#e2e8f0] dark:[--svg-grid:#2C2C2E]',
].join(' ');

interface EndMarkerProps {
  x: number;
  y: number;
  halfH: number;
  side: 'left' | 'right' | 'top' | 'bottom';
  conn: ConnectionType;
  compact?: boolean;
}

const PipeEndConnector: React.FC<EndMarkerProps> = ({
  x,
  y,
  halfH,
  side,
  conn,
  compact = false,
}) => {
  const isVertical = side === 'left' || side === 'right';
  const dir = side === 'left' || side === 'top' ? -1 : 1;

  if (conn === 'FLANGED_WELDED') {
    const flangeExt = compact ? 5 : 10;
    const flangeThick = compact ? 4 : 7;
    if (isVertical) {
      const fx = dir < 0 ? x - flangeThick : x;
      return (
        <g>
          <rect
            x={fx}
            y={y - halfH - flangeExt}
            width={flangeThick}
            height={(halfH + flangeExt) * 2}
            rx={1}
            fill={METAL_LIGHT}
            stroke={STEEL_STROKE}
            strokeWidth={compact ? 1.2 : 1.6}
          />
          {!compact && (
            <>
              <circle cx={fx + flangeThick / 2} cy={y - halfH - flangeExt / 2} r={1.8} fill={STEEL_STROKE} />
              <circle cx={fx + flangeThick / 2} cy={y + halfH + flangeExt / 2} r={1.8} fill={STEEL_STROKE} />
            </>
          )}
        </g>
      );
    }
    const fy = dir < 0 ? y - flangeThick : y;
    return (
      <g>
        <rect
          x={x - halfH - flangeExt}
          y={fy}
          width={(halfH + flangeExt) * 2}
          height={flangeThick}
          rx={1}
          fill={METAL_LIGHT}
          stroke={STEEL_STROKE}
          strokeWidth={compact ? 1.2 : 1.6}
        />
        {!compact && (
          <>
            <circle cx={x - halfH - flangeExt / 2} cy={fy + flangeThick / 2} r={1.8} fill={STEEL_STROKE} />
            <circle cx={x + halfH + flangeExt / 2} cy={fy + flangeThick / 2} r={1.8} fill={STEEL_STROKE} />
          </>
        )}
      </g>
    );
  }

  const count = compact ? 3 : 4;
  const step = compact ? 3.5 : 4.5;
  const tooth = compact ? 2.5 : 3.5;

  if (isVertical) {
    const startX = dir < 0 ? x + 2 : x - 2;
    const stepDir = dir < 0 ? 1 : -1;
    const marks: React.ReactNode[] = [];
    for (let i = 0; i < count; i++) {
      const tx = startX + stepDir * i * step;
      marks.push(
        <g key={i} stroke={STEEL_STROKE} strokeWidth={compact ? 1.1 : 1.35}>
          <line x1={tx} y1={y - halfH - tooth} x2={tx + stepDir * 2.2} y2={y - halfH} />
          <line x1={tx} y1={y + halfH + tooth} x2={tx + stepDir * 2.2} y2={y + halfH} />
        </g>,
      );
    }
    return <g>{marks}</g>;
  }

  const startY = dir < 0 ? y + 2 : y - 2;
  const stepDir = dir < 0 ? 1 : -1;
  const marks: React.ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    const ty = startY + stepDir * i * step;
    marks.push(
      <g key={i} stroke={STEEL_STROKE} strokeWidth={compact ? 1.1 : 1.35}>
        <line x1={x - halfH - tooth} y1={ty} x2={x - halfH} y2={ty + stepDir * 2.2} />
        <line x1={x + halfH + tooth} y1={ty} x2={x + halfH} y2={ty + stepDir * 2.2} />
      </g>,
    );
  }
  return <g>{marks}</g>;
};

function getSizeBandLabel(
  dn: number,
  bands: readonly { minDn: number; maxDn: number; npsRangeLabel: string; leOverD: number }[],
): string {
  const match = bands.find((b) => dn >= b.minDn && dn <= b.maxDn) ?? bands[0];
  return `${match.npsRangeLabel} (${match.leOverD}·f_T)`;
}

function getSafeDim(materialId: PipeMaterialId, nps: NominalPipeSize): PipeDimensionRow | undefined {
  return getPipeDimension(materialId, nps) ?? getPipeDimension('CS_SEAMLESS_A106_SCH40', nps);
}

function formatIdShort(idMm: number, unitSystem: UnitSystem): string {
  const val = diameterToDisplay(idMm, unitSystem);
  const unit = diameterUnitLabel(unitSystem);
  return unitSystem === 'SI' ? `${val.toFixed(1)} ${unit}` : `${val.toFixed(3)} ${unit}`;
}

export const FittingSchematicSvg: React.FC<FittingSchematicSvgProps> = ({
  fitting,
  sectionNps,
  sectionMaterialId,
  sectionVelocityMs,
  fluid,
  unitSystem,
  siPressureUnit = 'kPa',
  result: providedResult,
  compact = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const arrowId = `flow-arrow-${uid}`;
  const arrowMutedId = `flow-arrow-muted-${uid}`;
  const dimArrowId = `dim-arrow-${uid}`;
  const hatchWallId = `hatch-wall-${uid}`;
  const meshId = `strainer-mesh-${uid}`;
  const gridId = `blueprint-grid-${uid}`;

  const computedResult = useMemo(() => {
    if (providedResult) return providedResult;
    return calculateFitting(
      {
        id: fitting.id,
        name: fitting.name,
        quantity: fitting.quantity,
        type: fitting.type,
        connectionMode: fitting.connectionMode,
        geometry: fitting.geometry,
        lossMode: fitting.lossMode,
        kOverride: fitting.kOverride ?? null,
        kvOverride: fitting.kvOverride ?? null,
        cvOverride: fitting.cvOverride ?? null,
        dpOverridePa: fitting.dpOverridePa ?? null,
        needsSubmittalInput: fitting.needsSubmittalInput,
        notes: fitting.notes,
      },
      sectionNps,
      sectionMaterialId,
      sectionVelocityMs,
      fluid,
    );
  }, [providedResult, fitting, sectionNps, sectionMaterialId, sectionVelocityMs, fluid]);

  const resolvedConn: ConnectionType = useMemo(
    () =>
      computedResult.resolvedConnection ?? resolveConnectionType(fitting.connectionMode, sectionNps),
    [computedResult.resolvedConnection, fitting.connectionMode, sectionNps],
  );

  const catalogEntry = FITTINGS_CATALOG_MAP[fitting.type];
  const sectionDim = useMemo(
    () => getSafeDim(sectionMaterialId, sectionNps),
    [sectionMaterialId, sectionNps],
  );
  const otherNps = fitting.geometry.otherNps;
  const otherDim = useMemo(
    () => (otherNps ? getSafeDim(sectionMaterialId, otherNps) : undefined),
    [sectionMaterialId, otherNps],
  );

  const sectionDn = getDnForNps(sectionNps);
  const sectionNominalLabel = formatPipeSizeLabel(sectionNps, unitSystem, 'mm');
  const otherNominalLabel = otherNps ? formatPipeSizeLabel(otherNps, unitSystem, 'mm') : undefined;

  const isReducerOrEnlarger =
    fitting.type === 'REDUCER_SUDDEN' ||
    fitting.type === 'REDUCER_GRADUAL' ||
    fitting.type === 'ENLARGER_SUDDEN' ||
    fitting.type === 'ENLARGER_GRADUAL';

  const isReducer = fitting.type === 'REDUCER_SUDDEN' || fitting.type === 'REDUCER_GRADUAL';
  const isGradual = fitting.type === 'REDUCER_GRADUAL' || fitting.type === 'ENLARGER_GRADUAL';
  const thetaDeg = isGradual ? Math.max(5, Math.min(180, fitting.geometry.thetaDeg ?? 30)) : 180;

  const { beta, largeNps, smallNps, largeDim, smallDim, sectionIsSmall } = useMemo(() => {
    const sId = sectionDim?.idMm ?? 100;
    const oId = otherDim?.idMm ?? sId * 0.72;
    if (sId <= oId) {
      return {
        beta: computedResult.beta ?? Math.min(0.99, sId / Math.max(oId, 1e-6)),
        largeNps: otherNps ?? sectionNps,
        smallNps: sectionNps,
        largeDim: otherDim ?? sectionDim,
        smallDim: sectionDim,
        sectionIsSmall: true,
      };
    }
    return {
      beta: computedResult.beta ?? Math.min(0.99, oId / Math.max(sId, 1e-6)),
      largeNps: sectionNps,
      smallNps: otherNps ?? sectionNps,
      largeDim: sectionDim,
      smallDim: otherDim ?? sectionDim,
      sectionIsSmall: false,
    };
  }, [sectionDim, otherDim, computedResult.beta, otherNps, sectionNps]);

  const entranceProfile = fitting.geometry.entranceProfile ?? 'SHARP';
  const entranceROverD = fitting.geometry.entranceROverD ?? 0.06;
  const swingCheckStyle = fitting.geometry.swingCheckStyle ?? 'STANDARD';
  const liftCheckStyle = fitting.geometry.liftCheckStyle ?? 'WAFER_TILTING_DISC';

  const renderSchematicBody = () => {
    switch (fitting.type) {
      case 'ELBOW_90_STD':
      case 'ELBOW_90_LR': {
        const isLR = fitting.type === 'ELBOW_90_LR';
        const rCenter = isLR ? 98 : 66;
        const halfW = 28;
        const rInner = rCenter - halfW;
        const rOuter = rCenter + halfW;
        const cx = 148;
        const cy = 198;
        const inletStartX = 66;
        const outletEndY = 222;
        const bendTopY = cy - rCenter;
        const bendRightX = cx + rCenter;

        const pipePath = [
          `M ${inletStartX} ${bendTopY - halfW}`,
          `L ${cx} ${bendTopY - halfW}`,
          `A ${rOuter} ${rOuter} 0 0 1 ${cx + rOuter} ${cy}`,
          `L ${cx + rOuter} ${outletEndY}`,
          `L ${cx + rInner} ${outletEndY}`,
          `L ${cx + rInner} ${cy}`,
          `A ${rInner} ${rInner} 0 0 0 ${cx} ${bendTopY + halfW}`,
          `L ${inletStartX} ${bendTopY + halfW}`,
          'Z',
        ].join(' ');

        const centerPath = `M ${inletStartX - 10} ${bendTopY} L ${cx} ${bendTopY} A ${rCenter} ${rCenter} 0 0 1 ${bendRightX} ${cy} L ${bendRightX} ${outletEndY + 8}`;
        const flowArcStartAngle = -Math.PI / 2 + 0.15;
        const flowArcEndAngle = -0.18;
        const fx1 = cx + rCenter * Math.cos(flowArcStartAngle);
        const fy1 = cy + rCenter * Math.sin(flowArcStartAngle);
        const fx2 = cx + rCenter * Math.cos(flowArcEndAngle);
        const fy2 = cy + rCenter * Math.sin(flowArcEndAngle);

        const rx = cx + rCenter * Math.cos(-Math.PI / 4);
        const ry = cy + rCenter * Math.sin(-Math.PI / 4);

        return (
          <g>
            <path d={pipePath} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} strokeLinejoin="round" />
            <path d={centerPath} fill="none" stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={inletStartX} y={bendTopY} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={bendRightX} y={outletEndY} halfH={halfW} side="bottom" conn={resolvedConn} compact={compact} />
            <line x1={inletStartX + 12} y1={bendTopY} x2={cx - 10} y2={bendTopY} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <path d={`M ${fx1} ${fy1} A ${rCenter} ${rCenter} 0 0 1 ${fx2} ${fy2}`} fill="none" stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            {!compact && (
              <>
                <circle cx={cx} cy={cy} r={2.5} fill={DIM_COLOR} />
                <line x1={cx} y1={cy} x2={rx} y2={ry} stroke={DIM_COLOR} strokeWidth={1.1} strokeDasharray="3 3" markerEnd={`url(#${dimArrowId})`} />
                <rect x={cx + 8} y={cy - 34} width={66} height={20} rx={4} fill={BADGE_BG} fillOpacity={0.94} stroke={BADGE_BORDER} />
                <text x={cx + 41} y={cy - 20} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  {isLR ? 'r/D = 1.5' : 'r/D = 1.0'}
                </text>
                <text x={350} y={76} fontSize={11} fontWeight={600} fill={DIM_COLOR} fontFamily="var(--font-mono)">
                  θ = 90°
                </text>
                <text x={350} y={93} fontSize={10.5} fill={STEEL_MUTED}>
                  {isLR ? 'Long Radius' : 'Short / Std Radius'}
                </text>
                <line x1={48} y1={bendTopY - halfW} x2={48} y2={bendTopY + halfW} stroke={DIM_COLOR} strokeWidth={1.1} />
                <line x1={43} y1={bendTopY - halfW} x2={53} y2={bendTopY - halfW} stroke={DIM_COLOR} strokeWidth={1.1} />
                <line x1={43} y1={bendTopY + halfW} x2={53} y2={bendTopY + halfW} stroke={DIM_COLOR} strokeWidth={1.1} />
                <text x={44} y={bendTopY + 4} textAnchor="end" fontSize={10.5} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  D
                </text>
              </>
            )}
          </g>
        );
      }

      case 'ELBOW_45': {
        const halfW = 28;
        const rCenter = 86;
        const cx = 186;
        const cy = 204;
        const ang = Math.PI / 4;
        const bendY = cy - rCenter;
        const endCenterX = cx + rCenter * Math.sin(ang);
        const endCenterY = cy - rCenter * Math.cos(ang);
        const tailLen = 68;
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);

        const outEndX = endCenterX + tailLen * ux;
        const outEndY = endCenterY + tailLen * uy;

        const rOuter = rCenter + halfW;
        const rInner = rCenter - halfW;
        const outerArcX = cx + rOuter * Math.sin(ang);
        const outerArcY = cy - rOuter * Math.cos(ang);
        const innerArcX = cx + rInner * Math.sin(ang);
        const innerArcY = cy - rInner * Math.cos(ang);

        const pipePath = [
          `M 78 ${bendY - halfW}`,
          `L ${cx} ${bendY - halfW}`,
          `A ${rOuter} ${rOuter} 0 0 1 ${outerArcX} ${outerArcY}`,
          `L ${outEndX - nx * halfW} ${outEndY - ny * halfW}`,
          `L ${outEndX + nx * halfW} ${outEndY + ny * halfW}`,
          `L ${innerArcX} ${innerArcY}`,
          `A ${rInner} ${rInner} 0 0 0 ${cx} ${bendY + halfW}`,
          `L 78 ${bendY + halfW}`,
          'Z',
        ].join(' ');

        return (
          <g>
            <path d={pipePath} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} strokeLinejoin="round" />
            <path
              d={`M 68 ${bendY} L ${cx} ${bendY} A ${rCenter} ${rCenter} 0 0 1 ${endCenterX} ${endCenterY} L ${outEndX + 10 * ux} ${outEndY + 10 * uy}`}
              fill="none"
              stroke={CENTERLINE}
              strokeWidth={1.1}
              strokeDasharray="9 4 2 4"
            />
            <PipeEndConnector x={78} y={bendY} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <g transform={`translate(${outEndX}, ${outEndY}) rotate(45)`}>
              <PipeEndConnector x={0} y={0} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />
            </g>
            <line x1={96} y1={bendY} x2={166} y2={bendY} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line
              x1={endCenterX + 8 * ux}
              y1={endCenterY + 8 * uy}
              x2={outEndX - 18 * ux}
              y2={outEndY - 18 * uy}
              stroke={WATER_ARROW}
              strokeWidth={compact ? 4 : 3}
              markerEnd={`url(#${arrowId})`}
            />
            {!compact && (
              <>
                <line x1={cx} y1={bendY} x2={342} y2={bendY} stroke={STEEL_MUTED} strokeWidth={1} strokeDasharray="4 4" />
                <path
                  d={`M ${cx + 96} ${bendY} A 96 96 0 0 1 ${cx + 96 * Math.cos(ang)} ${bendY + 96 * Math.sin(ang)}`}
                  fill="none"
                  stroke={DIM_COLOR}
                  strokeWidth={1.2}
                />
                <rect x={294} y={136} width={54} height={20} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={321} y={150} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  θ = 45°
                </text>
              </>
            )}
          </g>
        );
      }

      case 'RETURN_BEND_180': {
        const halfW = 22;
        const isTight = resolvedConn === 'THREADED';
        const rCenter = isTight ? 42 : 54;
        const rOuter = rCenter + halfW;
        const rInner = rCenter - halfW;
        const cx = 248;
        const cy = 122;
        const leftX = 96;

        const pipePath = [
          `M ${leftX} ${cy - rCenter - halfW}`,
          `L ${cx} ${cy - rCenter - halfW}`,
          `A ${rOuter} ${rOuter} 0 0 1 ${cx} ${cy + rCenter + halfW}`,
          `L ${leftX} ${cy + rCenter + halfW}`,
          `L ${leftX} ${cy + rCenter - halfW}`,
          `L ${cx} ${cy + rCenter - halfW}`,
          `A ${rInner} ${rInner} 0 0 0 ${cx} ${cy - rCenter + halfW}`,
          `L ${leftX} ${cy - rCenter + halfW}`,
          'Z',
        ].join(' ');

        return (
          <g>
            <path d={pipePath} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} strokeLinejoin="round" />
            <path
              d={`M ${leftX - 8} ${cy - rCenter} L ${cx} ${cy - rCenter} A ${rCenter} ${rCenter} 0 0 1 ${cx} ${cy + rCenter} L ${leftX - 8} ${cy + rCenter}`}
              fill="none"
              stroke={CENTERLINE}
              strokeWidth={1.1}
              strokeDasharray="9 4 2 4"
            />
            <PipeEndConnector x={leftX} y={cy - rCenter} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={leftX} y={cy + rCenter} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <line x1={leftX + 18} y1={cy - rCenter} x2={cx - 16} y2={cy - rCenter} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <path
              d={`M ${cx + 4} ${cy - rCenter} A ${rCenter} ${rCenter} 0 0 1 ${cx + 4} ${cy + rCenter}`}
              fill="none"
              stroke={WATER_ARROW}
              strokeWidth={compact ? 4 : 3}
              markerEnd={`url(#${arrowId})`}
            />
            <line x1={cx - 12} y1={cy + rCenter} x2={leftX + 26} y2={cy + rCenter} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            {!compact && (
              <>
                <rect x={338} y={108} width={78} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={377} y={124} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  180° {isTight ? 'Close' : 'LR'}
                </text>
              </>
            )}
          </g>
        );
      }

      case 'TEE_LINE':
      case 'TEE_BRANCH': {
        const isBranch = fitting.type === 'TEE_BRANCH';
        const halfW = 26;
        const cx = 220;
        const cy = 96;
        const leftX = 76;
        const rightX = 364;
        const bottomY = 204;

        return (
          <g>
            {isBranch ? (
              <rect
                x={cx + halfW}
                y={cy - halfW}
                width={rightX - (cx + halfW)}
                height={halfW * 2}
                fill={INACTIVE_BG}
                stroke={STEEL_MUTED}
                strokeWidth={1.6}
                strokeDasharray="6 4"
              />
            ) : (
              <rect
                x={cx - halfW}
                y={cy + halfW}
                width={halfW * 2}
                height={bottomY - (cy + halfW)}
                fill={INACTIVE_BG}
                stroke={STEEL_MUTED}
                strokeWidth={1.6}
                strokeDasharray="6 4"
              />
            )}

            {isBranch ? (
              <path
                d={`M ${leftX} ${cy - halfW} L ${cx + halfW} ${cy - halfW} L ${cx + halfW} ${bottomY} L ${cx - halfW} ${bottomY} L ${cx - halfW} ${cy + halfW} L ${leftX} ${cy + halfW} Z`}
                fill={WATER_FILL}
                stroke={STEEL_STROKE}
                strokeWidth={compact ? 3 : 2.2}
                strokeLinejoin="round"
              />
            ) : (
              <rect
                x={leftX}
                y={cy - halfW}
                width={rightX - leftX}
                height={halfW * 2}
                fill={WATER_FILL}
                stroke={STEEL_STROKE}
                strokeWidth={compact ? 3 : 2.2}
              />
            )}

            <line x1={leftX - 8} y1={cy} x2={rightX + 8} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <line x1={cx} y1={cy} x2={cx} y2={bottomY + 8} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />

            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={cx} y={bottomY} halfH={halfW} side="bottom" conn={resolvedConn} compact={compact} />

            {isBranch ? (
              <>
                <line x1={leftX + 18} y1={cy} x2={cx - 24} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
                <path
                  d={`M ${cx - 12} ${cy} Q ${cx} ${cy} ${cx} ${cy + 20} L ${cx} ${bottomY - 18}`}
                  fill="none"
                  stroke={WATER_ARROW}
                  strokeWidth={compact ? 4 : 3}
                  markerEnd={`url(#${arrowId})`}
                />
                {!compact && (
                  <>
                    <line x1={cx + 36} y1={cy} x2={rightX - 24} y2={cy} stroke={STEEL_MUTED} strokeWidth={1.6} strokeDasharray="4 3" markerEnd={`url(#${arrowMutedId})`} />
                    <text x={306} y={cy - 34} textAnchor="middle" fontSize={10} fill={STEEL_MUTED}>
                      Non-turning run
                    </text>
                    <rect x={cx + 36} y={154} width={118} height={22} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                    <text x={cx + 95} y={169} textAnchor="middle" fontSize={11} fontWeight={600} fill={WATER_ARROW}>
                      90° Branch Turn
                    </text>
                  </>
                )}
              </>
            ) : (
              <>
                <line x1={leftX + 18} y1={cy} x2={cx - 16} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
                <line x1={cx + 16} y1={cy} x2={rightX - 22} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
                {!compact && (
                  <>
                    <text x={cx} y={48} textAnchor="middle" fontSize={11} fontWeight={600} fill={WATER_ARROW}>
                      Straight-Through Run Flow (Q)
                    </text>
                    <text x={cx + 38} y={170} fontSize={10} fill={STEEL_MUTED}>
                      Branch stub (muted)
                    </text>
                  </>
                )}
              </>
            )}
          </g>
        );
      }

      case 'REDUCER_SUDDEN':
      case 'REDUCER_GRADUAL':
      case 'ENLARGER_SUDDEN':
      case 'ENLARGER_GRADUAL': {
        const cy = 122;
        const hLarge = 58;
        const clampedBeta = Math.max(0.32, Math.min(0.86, beta));
        const hSmall = Math.round(hLarge * clampedBeta);

        const hLeft = isReducer ? hLarge : hSmall;
        const hRight = isReducer ? hSmall : hLarge;

        const halfRad = (Math.max(8, Math.min(176, thetaDeg)) * Math.PI) / 360;
        const rawConeLen = isGradual ? (hLarge - hSmall) / Math.tan(halfRad) : 0;
        const coneLen = isGradual ? Math.max(16, Math.min(136, rawConeLen)) : 0;

        const leftX = 64;
        const rightX = 376;
        const midX = 220;
        const x1 = Math.round(midX - coneLen / 2);
        const x2 = Math.round(midX + coneLen / 2);

        const leftIsSection = isReducer ? !sectionIsSmall : sectionIsSmall;
        const rightIsSection = !leftIsSection;

        const d1Label = isReducer
          ? formatPipeSizeLabel(largeNps, unitSystem, 'mm')
          : formatPipeSizeLabel(smallNps, unitSystem, 'mm');
        const d2Label = isReducer
          ? formatPipeSizeLabel(smallNps, unitSystem, 'mm')
          : formatPipeSizeLabel(largeNps, unitSystem, 'mm');
        const d1IdStr = isReducer
          ? largeDim
            ? formatIdShort(largeDim.idMm, unitSystem)
            : ''
          : smallDim
            ? formatIdShort(smallDim.idMm, unitSystem)
            : '';
        const d2IdStr = isReducer
          ? smallDim
            ? formatIdShort(smallDim.idMm, unitSystem)
            : ''
          : largeDim
            ? formatIdShort(largeDim.idMm, unitSystem)
            : '';

        const polyPoints = [
          `${leftX},${cy - hLeft}`,
          `${x1},${cy - hLeft}`,
          `${x2},${cy - hRight}`,
          `${rightX},${cy - hRight}`,
          `${rightX},${cy + hRight}`,
          `${x2},${cy + hRight}`,
          `${x1},${cy + hLeft}`,
          `${leftX},${cy + hLeft}`,
        ].join(' ');

        const slopeDx = x2 - x1;
        const slopeDy = hRight - hLeft;
        const slopeAngle = Math.atan2(Math.abs(slopeDy), Math.max(1, slopeDx));
        const arcR = 46;
        const apexX = isReducer
          ? x2 + (hRight * slopeDx) / Math.max(1, hLarge - hSmall)
          : x1 - (hLeft * slopeDx) / Math.max(1, hLarge - hSmall);
        const showApexArc = isGradual && Math.abs(apexX - midX) < 260;

        return (
          <g>
            {!compact && (
              <rect
                x={leftIsSection ? leftX : x2}
                y={cy - (leftIsSection ? hLeft : hRight) - 4}
                width={leftIsSection ? x1 - leftX : rightX - x2}
                height={(leftIsSection ? hLeft : hRight) * 2 + 8}
                fill={WATER_STROKE}
                fillOpacity={0.12}
                rx={3}
              />
            )}

            <polygon points={polyPoints} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} strokeLinejoin="round" />

            {fitting.type === 'ENLARGER_SUDDEN' && !compact && (
              <g fill="none" stroke={WATER_STROKE} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.75}>
                <path d={`M ${x1 + 6} ${cy - hLeft - 4} C ${x1 + 26} ${cy - hLeft - 2}, ${x1 + 30} ${cy - hRight + 8}, ${x1 + 10} ${cy - hRight + 10}`} />
                <path d={`M ${x1 + 6} ${cy + hLeft + 4} C ${x1 + 26} ${cy + hLeft + 2}, ${x1 + 30} ${cy + hRight - 8}, ${x1 + 10} ${cy + hRight - 10}`} />
              </g>
            )}

            <line x1={leftX - 10} y1={cy} x2={rightX + 10} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />

            <PipeEndConnector x={leftX} y={cy} halfH={hLeft} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={hRight} side="right" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 18} y1={cy} x2={Math.max(leftX + 54, x1 - 14)} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={Math.min(rightX - 54, x2 + 14)} y1={cy} x2={rightX - 20} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && isGradual && (
              <g>
                {showApexArc ? (
                  <>
                    <line
                      x1={isReducer ? x1 : x2}
                      y1={isReducer ? cy - hLeft : cy - hRight}
                      x2={apexX}
                      y2={cy}
                      stroke={ACCENT_AMBER}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      opacity={0.75}
                    />
                    <line
                      x1={isReducer ? x1 : x2}
                      y1={isReducer ? cy + hLeft : cy + hRight}
                      x2={apexX}
                      y2={cy}
                      stroke={ACCENT_AMBER}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      opacity={0.75}
                    />
                    <path
                      d={
                        isReducer
                          ? `M ${apexX - arcR * Math.cos(slopeAngle)} ${cy - arcR * Math.sin(slopeAngle)} A ${arcR} ${arcR} 0 0 0 ${apexX - arcR * Math.cos(slopeAngle)} ${cy + arcR * Math.sin(slopeAngle)}`
                          : `M ${apexX + arcR * Math.cos(slopeAngle)} ${cy - arcR * Math.sin(slopeAngle)} A ${arcR} ${arcR} 0 0 1 ${apexX + arcR * Math.cos(slopeAngle)} ${cy + arcR * Math.sin(slopeAngle)}`
                      }
                      fill="none"
                      stroke={ACCENT_AMBER}
                      strokeWidth={1.6}
                    />
                  </>
                ) : null}
                <rect x={midX - 36} y={24} width={72} height={22} rx={4} fill={AMBER_BG} stroke={AMBER_BORDER} />
                <text x={midX} y={39} textAnchor="middle" fontSize={11} fontWeight={700} fill={AMBER_TEXT} fontFamily="var(--font-mono)">
                  θ = {thetaDeg.toFixed(0)}°
                </text>
              </g>
            )}

            {!compact && !isGradual && (
              <g>
                <rect x={midX - 38} y={24} width={76} height={22} rx={4} fill={AMBER_BG} stroke={AMBER_BORDER} />
                <text x={midX} y={39} textAnchor="middle" fontSize={11} fontWeight={700} fill={AMBER_TEXT} fontFamily="var(--font-mono)">
                  θ = 180°
                </text>
              </g>
            )}

            {!compact && (
              <>
                <text x={leftX + 34} y={cy - hLeft - 14} textAnchor="middle" fontSize={11} fontWeight={700} fill={leftIsSection ? WATER_ARROW : STEEL_STROKE} fontFamily="var(--font-mono)">
                  D₁: {d1Label}
                </text>
                <text x={leftX + 34} y={cy + hLeft + 18} textAnchor="middle" fontSize={9.5} fill={DIM_COLOR} fontFamily="var(--font-mono)">
                  {d1IdStr} {leftIsSection ? '(Active)' : '(Conn.)'}
                </text>

                <text x={rightX - 34} y={cy - hRight - 14} textAnchor="middle" fontSize={11} fontWeight={700} fill={rightIsSection ? WATER_ARROW : STEEL_STROKE} fontFamily="var(--font-mono)">
                  D₂: {d2Label}
                </text>
                <text x={rightX - 34} y={cy + hRight + 18} textAnchor="middle" fontSize={9.5} fill={DIM_COLOR} fontFamily="var(--font-mono)">
                  {d2IdStr} {rightIsSection ? '(Active)' : '(Conn.)'}
                </text>

                <rect x={midX - 52} y={206} width={104} height={20} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={midX} y={220} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  β = d/D = {beta.toFixed(3)}
                </text>
              </>
            )}
          </g>
        );
      }

      case 'ENTRANCE': {
        const cy = 122;
        const halfW = 34;
        const wallX = 166;
        const rightX = 368;
        const projectLen = 46;
        const filletR =
          entranceProfile === 'ROUNDED'
            ? Math.max(8, Math.min(28, Math.round(entranceROverD * 180)))
            : 0;

        return (
          <g>
            <rect x={44} y={32} width={wallX - 44} height={180} fill={WATER_FILL} fillOpacity={0.55} />
            <rect x={wallX - 16} y={32} width={16} height={cy - halfW - 32 - filletR} fill={`url(#${hatchWallId})`} stroke={STEEL_STROKE} strokeWidth={1.8} />
            <rect x={wallX - 16} y={cy + halfW + filletR} width={16} height={212 - (cy + halfW + filletR)} fill={`url(#${hatchWallId})`} stroke={STEEL_STROKE} strokeWidth={1.8} />

            {entranceProfile === 'PROJECTING' ? (
              <>
                <rect x={wallX - projectLen} y={cy - halfW} width={rightX - (wallX - projectLen)} height={halfW * 2} fill={WATER_FILL} stroke="none" />
                <path
                  d={`M ${rightX} ${cy - halfW} L ${wallX - projectLen} ${cy - halfW} M ${rightX} ${cy + halfW} L ${wallX - projectLen} ${cy + halfW}`}
                  fill="none"
                  stroke={STEEL_STROKE}
                  strokeWidth={compact ? 3.2 : 2.5}
                />
                <path d={`M 96 64 Q 108 110 ${wallX - projectLen + 14} ${cy - 12}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.4} strokeDasharray="4 3" />
                <path d={`M 96 180 Q 108 134 ${wallX - projectLen + 14} ${cy + 12}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.4} strokeDasharray="4 3" />
              </>
            ) : entranceProfile === 'ROUNDED' ? (
              <>
                <path
                  d={`M ${wallX - 16} ${cy - halfW - filletR} L ${wallX - filletR} ${cy - halfW - filletR} A ${filletR} ${filletR} 0 0 1 ${wallX} ${cy - halfW} L ${rightX} ${cy - halfW} L ${rightX} ${cy + halfW} L ${wallX} ${cy + halfW} A ${filletR} ${filletR} 0 0 1 ${wallX - filletR} ${cy + halfW + filletR} L ${wallX - 16} ${cy + halfW + filletR} Z`}
                  fill={WATER_FILL}
                  stroke="none"
                />
                <path
                  d={`M ${wallX - 16} ${cy - halfW - filletR} Q ${wallX} ${cy - halfW - filletR} ${wallX} ${cy - halfW} L ${rightX} ${cy - halfW}`}
                  fill="none"
                  stroke={STEEL_STROKE}
                  strokeWidth={compact ? 3.2 : 2.5}
                />
                <path
                  d={`M ${wallX - 16} ${cy + halfW + filletR} Q ${wallX} ${cy + halfW + filletR} ${wallX} ${cy + halfW} L ${rightX} ${cy + halfW}`}
                  fill="none"
                  stroke={STEEL_STROKE}
                  strokeWidth={compact ? 3.2 : 2.5}
                />
                <path d={`M 88 74 Q 134 96 ${wallX + 18} ${cy - 14}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.4} />
                <path d={`M 88 170 Q 134 148 ${wallX + 18} ${cy + 14}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.4} />
              </>
            ) : (
              <>
                <rect x={wallX - 16} y={cy - halfW} width={rightX - (wallX - 16)} height={halfW * 2} fill={WATER_FILL} stroke="none" />
                <path
                  d={`M ${wallX} ${cy - halfW} L ${rightX} ${cy - halfW} M ${wallX} ${cy + halfW} L ${rightX} ${cy + halfW}`}
                  fill="none"
                  stroke={STEEL_STROKE}
                  strokeWidth={compact ? 3.2 : 2.5}
                />
                <path d={`M 90 72 Q 136 96 ${wallX + 16} ${cy - 14}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.3} strokeDasharray="4 3" />
                <path d={`M 90 172 Q 136 148 ${wallX + 16} ${cy + 14}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.3} strokeDasharray="4 3" />
              </>
            )}

            <line x1={68} y1={cy} x2={rightX + 10} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <line x1={92} y1={cy} x2={220} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={244} y1={cy} x2={342} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <text x={96} y={50} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW}>
                  Vessel / Header
                </text>
                <rect x={212} y={40} width={156} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={290} y={56} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  {entranceProfile === 'PROJECTING'
                    ? 'Projecting (K = 1.00)'
                    : entranceProfile === 'ROUNDED'
                      ? `Rounded (r/d = ${entranceROverD.toFixed(2)})`
                      : 'Sharp Flush (K = 0.50)'}
                </text>
              </>
            )}
          </g>
        );
      }

      case 'EXIT': {
        const cy = 122;
        const halfW = 34;
        const leftX = 72;
        const wallX = 274;

        return (
          <g>
            <rect x={wallX} y={32} width={124} height={180} fill={WATER_FILL} fillOpacity={0.55} />
            <rect x={wallX} y={32} width={16} height={cy - halfW - 32} fill={`url(#${hatchWallId})`} stroke={STEEL_STROKE} strokeWidth={1.8} />
            <rect x={wallX} y={cy + halfW} width={16} height={212 - (cy + halfW)} fill={`url(#${hatchWallId})`} stroke={STEEL_STROKE} strokeWidth={1.8} />

            <rect x={leftX} y={cy - halfW} width={wallX - leftX + 2} height={halfW * 2} fill={WATER_FILL} stroke="none" />
            <line x1={leftX} y1={cy - halfW} x2={wallX} y2={cy - halfW} stroke={STEEL_STROKE} strokeWidth={compact ? 3.2 : 2.5} />
            <line x1={leftX} y1={cy + halfW} x2={wallX} y2={cy + halfW} stroke={STEEL_STROKE} strokeWidth={compact ? 3.2 : 2.5} />

            <line x1={leftX - 10} y1={cy} x2={382} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 22} y1={cy} x2={wallX - 18} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={wallX + 12} y1={cy} x2={358} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 3.5 : 2.6} markerEnd={`url(#${arrowId})`} />
            <path d={`M ${wallX + 8} ${cy - 18} Q 324 ${cy - 26} 364 ${cy - 54}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.5} strokeDasharray="4 3" />
            <path d={`M ${wallX + 8} ${cy + 18} Q 324 ${cy + 26} 364 ${cy + 54}`} fill="none" stroke={WATER_STROKE} strokeWidth={1.5} strokeDasharray="4 3" />

            {!compact && (
              <>
                <text x={344} y={50} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW}>
                  Vessel / Header
                </text>
                <rect x={82} y={40} width={156} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={160} y={56} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  Pipe Exit (K = 1.00)
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_GATE': {
        const cy = 148;
        const halfW = 28;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={rightX - leftX} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <path
              d={`M ${cx - 46} ${cy - halfW} L ${cx - 34} ${cy - halfW - 38} L ${cx + 34} ${cy - halfW - 38} L ${cx + 46} ${cy - halfW}`}
              fill={BONNET_BG}
              stroke={STEEL_STROKE}
              strokeWidth={compact ? 2.8 : 2.2}
            />
            <polygon
              points={`${cx - 12},${cy - halfW - 32} ${cx + 12},${cy - halfW - 32} ${cx + 8},${cy - halfW - 2} ${cx - 8},${cy - halfW - 2}`}
              fill={METAL_MID}
              stroke={STEEL_STROKE}
              strokeWidth={1.6}
            />
            <rect x={cx - 4} y={42} width={8} height={cy - halfW - 72} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.5} />
            <rect x={cx - 44} y={34} width={88} height={9} rx={4} fill={STEEL_STROKE} />

            <line x1={leftX - 8} y1={cy} x2={rightX + 8} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 20} y1={cy} x2={cx - 16} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 16} y1={cy} x2={rightX - 22} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={294} y={44} width={118} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={353} y={60} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  {`Full Open (K=${computedResult.kRefSection.toFixed(2)})`}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  Wedge Gate Raised Clear of Bore (β = 1.0)
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_GLOBE': {
        const cy = 148;
        const halfW = 24;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={cx - leftX - 48} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={cx + 48} y={cy - halfW} width={rightX - (cx + 48)} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <ellipse cx={cx} cy={cy} rx={58} ry={46} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.3} />
            <path
              d={`M ${cx - 52} ${cy - 18} L ${cx - 18} ${cy - 18} L ${cx - 18} ${cy + 4} L ${cx - 12} ${cy + 4}`}
              fill="none"
              stroke={STEEL_STROKE}
              strokeWidth={compact ? 3.5 : 3}
            />
            <path
              d={`M ${cx + 52} ${cy + 18} L ${cx + 18} ${cy + 18} L ${cx + 18} ${cy + 4} L ${cx + 12} ${cy + 4}`}
              fill="none"
              stroke={STEEL_STROKE}
              strokeWidth={compact ? 3.5 : 3}
            />
            <rect x={cx - 20} y={cy - 68} width={40} height={24} fill={BONNET_BG} stroke={STEEL_STROKE} strokeWidth={1.8} />
            <rect x={cx - 15} y={cy - 16} width={30} height={9} rx={2} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.6} />
            <rect x={cx - 3.5} y={40} width={7} height={cy - 56} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.4} />
            <rect x={cx - 42} y={32} width={84} height={9} rx={4} fill={STEEL_STROKE} />

            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <path
              d={`M ${leftX + 18} ${cy} L ${cx - 34} ${cy} Q ${cx - 22} ${cy + 26} ${cx} ${cy + 22} L ${cx} ${cy - 2} Q ${cx} ${cy - 28} ${cx + 34} ${cy} L ${rightX - 20} ${cy}`}
              fill="none"
              stroke={WATER_ARROW}
              strokeWidth={compact ? 3.5 : 2.8}
              markerEnd={`url(#${arrowId})`}
            />

            {!compact && (
              <>
                <rect x={286} y={44} width={126} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={349} y={60} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  {`Globe (K=${computedResult.kRefSection.toFixed(1)})`}
                </text>
                <text x={cx} y={214} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  S-Path Z-Baffle Seat (High Minor Loss)
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_BUTTERFLY': {
        const cy = 142;
        const halfW = 30;
        const leftX = 82;
        const rightX = 358;
        const cx = 220;
        const waferHalfW = 14;
        const angleDeg = fitting.geometry.butterflyAngleDeg ?? 90;
        const discVisualTilt = 90 - angleDeg;
        const bandText = getSizeBandLabel(sectionDn, BUTTERFLY_VALVE_SIZE_BANDS);

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={cx - waferHalfW - leftX} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={cx + waferHalfW} y={cy - halfW} width={rightX - (cx + waferHalfW)} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />

            <rect x={cx - waferHalfW} y={cy - halfW - 10} width={waferHalfW * 2} height={(halfW + 10) * 2} rx={2} fill={METAL_BODY} stroke={STEEL_STROKE} strokeWidth={2.2} />
            <rect x={cx - waferHalfW + 3} y={cy - halfW} width={waferHalfW * 2 - 6} height={halfW * 2} fill={WATER_FILL} />

            <PipeEndConnector x={cx - waferHalfW} y={cy} halfH={halfW} side="left" conn="FLANGED_WELDED" compact={compact} />
            <PipeEndConnector x={cx + waferHalfW} y={cy} halfH={halfW} side="right" conn="FLANGED_WELDED" compact={compact} />

            <g transform={`rotate(${discVisualTilt} ${cx} ${cy})`}>
              <rect x={cx - 22} y={cy - 4} width={44} height={8} rx={3} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.6} />
            </g>
            <circle cx={cx} cy={cy} r={5} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.5} />

            <rect x={cx - 4} y={54} width={8} height={cy - halfW - 64} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.5} />
            <rect x={cx - 12} y={42} width={54} height={11} rx={4} fill={STEEL_STROKE} />

            <line x1={leftX - 8} y1={cy} x2={rightX + 8} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <line x1={leftX + 18} y1={cy} x2={cx - 34} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 34} y1={cy} x2={rightX - 20} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={256} y={40} width={162} height={24} rx={4} fill={SKY_BG} stroke={SKY_BORDER} />
                <text x={337} y={56} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW} fontFamily="var(--font-mono)">
                  {computedResult.resolvedLossMode === 'KV' && computedResult.effectiveKv !== undefined
                    ? `${angleDeg}° Open (Kv=${computedResult.effectiveKv})`
                    : computedResult.resolvedLossMode === 'CV' && computedResult.effectiveCv !== undefined
                      ? `${angleDeg}° (Cv=${computedResult.effectiveCv.toFixed(1)})`
                      : bandText}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  {angleDeg === 90
                    ? 'Wafer / Lug Concentric Disc - 90° Full Open'
                    : `Wafer / Lug Concentric Disc - Throttled at ${angleDeg}°`}
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_BALL': {
        const cy = 144;
        const halfW = 26;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={rightX - leftX} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <circle cx={cx} cy={cy} r={42} fill={METAL_BODY} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <circle cx={cx} cy={cy} r={34} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.6} />
            <rect x={cx - 36} y={cy - halfW + 2} width={72} height={(halfW - 2) * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={1.5} />
            <line x1={cx - 35} y1={cy - halfW} x2={cx - 35} y2={cy + halfW} stroke={STEEL_STROKE} strokeWidth={2.5} />
            <line x1={cx + 35} y1={cy - halfW} x2={cx + 35} y2={cy + halfW} stroke={STEEL_STROKE} strokeWidth={2.5} />
            <rect x={cx - 4} y={58} width={8} height={46} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.5} />
            <rect x={cx - 10} y={48} width={66} height={11} rx={5} fill={WATER_STROKE} stroke={STEEL_STROKE} strokeWidth={1.5} />

            <line x1={leftX - 8} y1={cy} x2={rightX + 8} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 20} y1={cy} x2={cx - 14} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 14} y1={cy} x2={rightX - 20} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={286} y={42} width={126} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={349} y={58} textAnchor="middle" fontSize={11} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  {computedResult.autoKv !== undefined
                    ? `Full Port (Kv=${computedResult.autoKv})`
                    : 'Full Port (3·f_T)'}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  Full-Bore Ball Passage (Handle Parallel = Open)
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_SWING_CHECK': {
        const isClearway = swingCheckStyle === 'CLEARWAY';
        const cy = 142;
        const halfW = 26;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={rightX - leftX} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <path
              d={
                isClearway
                  ? `M ${cx - 48} ${cy - halfW} L ${cx - 38} ${cy - halfW - 44} L ${cx + 42} ${cy - halfW - 44} L ${cx + 52} ${cy - halfW} L ${cx + 52} ${cy + halfW} L ${cx - 48} ${cy + halfW} Z`
                  : `M ${cx - 48} ${cy - halfW} L ${cx - 34} ${cy - halfW - 26} L ${cx + 38} ${cy - halfW - 26} L ${cx + 50} ${cy - halfW} L ${cx + 50} ${cy + halfW + 10} L ${cx - 48} ${cy + halfW + 10} Z`
              }
              fill={WATER_FILL}
              stroke={STEEL_STROKE}
              strokeWidth={compact ? 2.8 : 2.2}
            />
            <rect
              x={cx - 42}
              y={isClearway ? cy - halfW - 52 : cy - halfW - 34}
              width={86}
              height={8}
              rx={2}
              fill={METAL_LIGHT}
              stroke={STEEL_STROKE}
              strokeWidth={1.6}
            />

            <line x1={cx - 26} y1={cy - halfW} x2={cx - 34} y2={cy + halfW} stroke={STEEL_STROKE} strokeWidth={3} strokeDasharray="3 2" />

            {isClearway ? (
              <>
                <circle cx={cx - 22} cy={cy - halfW - 14} r={4.5} fill={STEEL_STROKE} />
                <line x1={cx - 22} y1={cy - halfW - 14} x2={cx + 28} y2={cy - halfW - 20} stroke={STEEL_STROKE} strokeWidth={3.5} strokeLinecap="round" />
                <rect x={cx - 2} y={cy - halfW - 28} width={30} height={8} rx={2} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.4} transform={`rotate(-10 ${cx + 12} ${cy - halfW - 24})`} />
              </>
            ) : (
              <>
                <circle cx={cx - 22} cy={cy - halfW - 6} r={4.5} fill={STEEL_STROKE} />
                <line x1={cx - 22} y1={cy - halfW - 6} x2={cx + 24} y2={cy - 10} stroke={STEEL_STROKE} strokeWidth={3.5} strokeLinecap="round" />
                <rect x={cx - 4} y={cy - 20} width={28} height={8} rx={2} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.4} transform={`rotate(24 ${cx + 10} ${cy - 16})`} />
              </>
            )}

            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            {isClearway ? (
              <line x1={leftX + 20} y1={cy} x2={rightX - 24} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            ) : (
              <path
                d={`M ${leftX + 20} ${cy} L ${cx - 24} ${cy} Q ${cx} ${cy + 14} ${cx + 34} ${cy} L ${rightX - 24} ${cy}`}
                fill="none"
                stroke={WATER_ARROW}
                strokeWidth={compact ? 4 : 3}
                markerEnd={`url(#${arrowId})`}
              />
            )}

            {!compact && (
              <>
                <rect x={268} y={36} width={148} height={24} rx={4} fill={SKY_BG} stroke={SKY_BORDER} />
                <text x={342} y={52} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW} fontFamily="var(--font-mono)">
                  {isClearway
                    ? 'Clearway (50·f_T)'
                    : `Standard (K=${computedResult.kRefSection.toFixed(2)})`}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  {isClearway
                    ? 'Full-Port Clearway Flapper Swings Out of Bore'
                    : 'Conventional Hinged Swing Disc Check'}
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_LIFT_CHECK': {
        const isGlobeLift = liftCheckStyle === 'LIFT_GLOBE';
        const cy = 144;
        const halfW = 26;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        if (isGlobeLift) {
          return (
            <g>
              <rect x={leftX} y={cy - halfW} width={cx - leftX - 48} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
              <rect x={cx + 48} y={cy - halfW} width={rightX - (cx + 48)} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
              <ellipse cx={cx} cy={cy} rx={58} ry={44} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
              <rect x={cx - 26} y={cy - 54} width={52} height={14} rx={2} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.8} />
              <path d={`M ${cx - 52} ${cy - 16} L ${cx - 18} ${cy - 16} L ${cx - 18} ${cy + 6} L ${cx - 12} ${cy + 6}`} fill="none" stroke={STEEL_STROKE} strokeWidth={3} />
              <path d={`M ${cx + 52} ${cy + 16} L ${cx + 18} ${cy + 16} L ${cx + 18} ${cy + 6} L ${cx + 12} ${cy + 6}`} fill="none" stroke={STEEL_STROKE} strokeWidth={3} />
              <rect x={cx - 14} y={cy - 16} width={28} height={10} rx={2} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.6} />
              <path
                d={`M ${cx} ${cy - 40} L ${cx - 6} ${cy - 34} L ${cx + 6} ${cy - 28} L ${cx - 6} ${cy - 22} L ${cx} ${cy - 16}`}
                fill="none"
                stroke={STEEL_STROKE}
                strokeWidth={1.6}
              />
              <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
              <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />
              <path
                d={`M ${leftX + 18} ${cy} L ${cx - 34} ${cy} Q ${cx - 20} ${cy + 24} ${cx} ${cy + 20} L ${cx} ${cy - 2} Q ${cx} ${cy - 26} ${cx + 34} ${cy} L ${rightX - 20} ${cy}`}
                fill="none"
                stroke={WATER_ARROW}
                strokeWidth={compact ? 3.5 : 2.8}
                markerEnd={`url(#${arrowId})`}
              />
              {!compact && (
                <>
                  <rect x={264} y={38} width={152} height={24} rx={4} fill={AMBER_BG} stroke={AMBER_BORDER} />
                  <text x={340} y={54} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={AMBER_TEXT} fontFamily="var(--font-mono)">
                    Lift Globe (600·f_T)
                  </text>
                  <text x={cx} y={210} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                    Globe-Body Spring Lift Check (High Loss)
                  </text>
                </>
              )}
            </g>
          );
        }

        const waferHalfW = 16;
        const bandText = getSizeBandLabel(sectionDn, WAFER_TILTING_DISC_CHECK_SIZE_BANDS);

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={cx - waferHalfW - leftX} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={cx + waferHalfW} y={cy - halfW} width={rightX - (cx + waferHalfW)} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={cx - waferHalfW} y={cy - halfW - 10} width={waferHalfW * 2} height={(halfW + 10) * 2} rx={2} fill={METAL_BODY} stroke={STEEL_STROKE} strokeWidth={2.2} />
            <rect x={cx - waferHalfW + 3} y={cy - halfW} width={waferHalfW * 2 - 6} height={halfW * 2} fill={WATER_FILL} />

            <PipeEndConnector x={cx - waferHalfW} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={cx + waferHalfW} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <circle cx={cx} cy={cy - 6} r={3.8} fill={STEEL_STROKE} />
            <line x1={cx - 18} y1={cy - 10} x2={cx + 22} y2={cy - 2} stroke={METAL_MID} strokeWidth={5} strokeLinecap="round" />
            <line x1={leftX + 18} y1={cy + 6} x2={cx - 26} y2={cy + 6} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 24} y1={cy + 6} x2={rightX - 20} y2={cy + 6} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={246} y={38} width={172} height={24} rx={4} fill={SKY_BG} stroke={SKY_BORDER} />
                <text x={332} y={54} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW} fontFamily="var(--font-mono)">
                  {computedResult.autoKv !== undefined
                    ? `Double-Door (Kv=${computedResult.autoKv})`
                    : `Wafer 5°: ${bandText}`}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  Compact Double-Door / Wafer Check Valve
                </text>
              </>
            )}
          </g>
        );
      }

      case 'Y_STRAINER_K': {
        const cy = 96;
        const halfW = 24;
        const leftX = 76;
        const rightX = 364;
        const cx = 200;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={rightX - leftX} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <g transform={`translate(${cx}, ${cy + 8}) rotate(45)`}>
              <rect x={-16} y={0} width={32} height={88} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 2.8 : 2.2} />
              <rect x={-11} y={-24} width={22} height={102} rx={2} fill={`url(#${meshId})`} stroke={ACCENT_AMBER} strokeWidth={1.6} />
              <rect x={-20} y={86} width={40} height={10} rx={2} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.6} />
              <rect x={-7} y={96} width={14} height={9} rx={1} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.4} />
            </g>

            <line x1={leftX - 8} y1={cy} x2={rightX + 8} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 18} y1={cy} x2={cx - 18} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 28} y1={cy} x2={rightX - 22} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={256} y={32} width={160} height={24} rx={4} fill={AMBER_BG} stroke={AMBER_BORDER} />
                <text x={336} y={48} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={AMBER_TEXT} fontFamily="var(--font-mono)">
                  {computedResult.resolvedLossMode === 'KV' && computedResult.effectiveKv !== undefined
                    ? `Clean Screen (Kv=${computedResult.effectiveKv})`
                    : computedResult.resolvedLossMode === 'DATASHEET_DP'
                      ? 'Datasheet dP (Fouled)'
                      : 'Clean Screen (250·f_T)'}
                </text>
                <text x={286} y={178} fontSize={10} fill={DIM_COLOR}>
                  45° Mesh Basket
                </text>
                <text x={286} y={192} fontSize={9.5} fill={AMBER_TEXT}>
                  + Blowdown Plug
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_BALANCING_DRV': {
        const cy = 148;
        const halfW = 24;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={cx - leftX - 42} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={cx + 42} y={cy - halfW} width={rightX - (cx + 42)} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <path
              d={`M ${cx - 46} ${cy - halfW} L ${cx - 10} ${cy - 44} L ${cx + 22} ${cy - 44} L ${cx + 46} ${cy - halfW} L ${cx + 46} ${cy + halfW} L ${cx - 46} ${cy + halfW} Z`}
              fill={WATER_FILL}
              stroke={STEEL_STROKE}
              strokeWidth={compact ? 2.8 : 2.2}
            />
            <g transform={`translate(${cx + 12}, ${cy - 22}) rotate(35)`}>
              <rect x={-10} y={-48} width={20} height={46} rx={2} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.6} />
              <rect x={-22} y={-62} width={44} height={14} rx={5} fill={WATER_STROKE} stroke={STEEL_STROKE} strokeWidth={1.5} />
              <line x1={-6} y1={0} x2={-6} y2={24} stroke={STEEL_STROKE} strokeWidth={2.8} />
              <rect x={-14} y={22} width={28} height={8} rx={2} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.4} />
            </g>
            {/* Differential pressure test ports */}
            <circle cx={cx - 32} cy={cy - halfW - 6} r={4} fill={ACCENT_AMBER} stroke={STEEL_STROKE} strokeWidth={1.2} />
            <circle cx={cx + 32} cy={cy - halfW - 6} r={4} fill={ACCENT_AMBER} stroke={STEEL_STROKE} strokeWidth={1.2} />

            <line x1={leftX - 8} y1={cy} x2={rightX + 8} y2={cy} stroke={CENTERLINE} strokeWidth={1.1} strokeDasharray="9 4 2 4" />
            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 18} y1={cy} x2={cx - 18} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 18} y1={cy} x2={rightX - 20} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={264} y={34} width={154} height={24} rx={4} fill={SKY_BG} stroke={SKY_BORDER} />
                <text x={341} y={50} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW} fontFamily="var(--font-mono)">
                  {computedResult.effectiveKv !== undefined
                    ? `DRV (Kv=${computedResult.effectiveKv.toFixed(1)})`
                    : 'DRV Balancing'}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  Oblique Y-Pattern Double Regulating Valve + P/T Ports
                </text>
              </>
            )}
          </g>
        );
      }

      case 'VALVE_CONTROL': {
        const cy = 152;
        const halfW = 24;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={cx - leftX - 44} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={cx + 44} y={cy - halfW} width={rightX - (cx + 44)} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <ellipse cx={cx} cy={cy} rx={52} ry={38} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            {/* Valve stem & motorized actuator head */}
            <rect x={cx - 14} y={cy - 48} width={28} height={14} rx={2} fill={METAL_LIGHT} stroke={STEEL_STROKE} strokeWidth={1.6} />
            <rect x={cx - 4} y={cy - 76} width={8} height={28} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.4} />
            <rect x={cx - 28} y={36} width={56} height={42} rx={6} fill={METAL_BODY} stroke={STEEL_STROKE} strokeWidth={2} />
            <rect x={cx - 16} y={46} width={32} height={12} rx={2} fill={WATER_STROKE} />
            <circle cx={cx} cy={cy - 4} r={10} fill={METAL_MID} stroke={STEEL_STROKE} strokeWidth={1.6} />

            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />

            <line x1={leftX + 18} y1={cy} x2={cx - 24} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />
            <line x1={cx + 24} y1={cy} x2={rightX - 20} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={282} y={38} width={136} height={24} rx={4} fill={SKY_BG} stroke={SKY_BORDER} />
                <text x={350} y={54} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={WATER_ARROW} fontFamily="var(--font-mono)">
                  {computedResult.effectiveKv !== undefined
                    ? `Ctrl (Kv=${computedResult.effectiveKv.toFixed(1)})`
                    : computedResult.effectiveCv !== undefined
                      ? `Ctrl (Cv=${computedResult.effectiveCv.toFixed(1)})`
                      : 'Control Valve'}
                </text>
                <text x={cx} y={210} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  Motorized Control Valve / PICV (Submittal Kv / Cv / ΔP)
                </text>
              </>
            )}
          </g>
        );
      }

      case 'FLEX_CONNECTOR': {
        const cy = 140;
        const halfW = 24;
        const leftX = 76;
        const rightX = 364;
        const cx = 220;

        return (
          <g>
            <rect x={leftX} y={cy - halfW} width={72} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            <rect x={rightX - 72} y={cy - halfW} width={72} height={halfW * 2} fill={WATER_FILL} stroke={STEEL_STROKE} strokeWidth={compact ? 3 : 2.2} />
            {/* Twin bellows / braided flex section */}
            <path
              d={`M ${cx - 72} ${cy - halfW} Q ${cx - 46} ${cy - halfW - 14} ${cx - 24} ${cy - halfW + 4} Q ${cx} ${cy - halfW - 14} ${cx + 24} ${cy - halfW + 4} Q ${cx + 46} ${cy - halfW - 14} ${cx + 72} ${cy - halfW} L ${cx + 72} ${cy + halfW} Q ${cx + 46} ${cy + halfW + 14} ${cx + 24} ${cy + halfW - 4} Q ${cx} ${cy + halfW + 14} ${cx - 24} ${cy + halfW - 4} Q ${cx - 46} ${cy + halfW + 14} ${cx - 72} ${cy + halfW} Z`}
              fill={METAL_BODY}
              stroke={STEEL_STROKE}
              strokeWidth={compact ? 2.6 : 2}
            />
            <line x1={cx - 48} y1={cy - halfW + 2} x2={cx - 48} y2={cy + halfW - 2} stroke={STEEL_MUTED} strokeWidth={1.6} />
            <line x1={cx} y1={cy - halfW + 2} x2={cx} y2={cy + halfW - 2} stroke={STEEL_MUTED} strokeWidth={1.6} />
            <line x1={cx + 48} y1={cy - halfW + 2} x2={cx + 48} y2={cy + halfW - 2} stroke={STEEL_MUTED} strokeWidth={1.6} />

            <PipeEndConnector x={leftX} y={cy} halfH={halfW} side="left" conn={resolvedConn} compact={compact} />
            <PipeEndConnector x={rightX} y={cy} halfH={halfW} side="right" conn={resolvedConn} compact={compact} />
            <line x1={leftX + 18} y1={cy} x2={rightX - 20} y2={cy} stroke={WATER_ARROW} strokeWidth={compact ? 4 : 3} markerEnd={`url(#${arrowId})`} />

            {!compact && (
              <>
                <rect x={268} y={38} width={148} height={24} rx={4} fill={BADGE_BG} stroke={BADGE_BORDER} />
                <text x={342} y={54} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={STEEL_STROKE} fontFamily="var(--font-mono)">
                  {computedResult.unitDpPa > 0 ? 'Submittal dP Active' : 'Submittal dP / K'}
                </text>
                <text x={cx} y={208} textAnchor="middle" fontSize={10} fill={DIM_COLOR}>
                  Braided / Twin-Sphere Flexible Vibration Connector
                </text>
              </>
            )}
          </g>
        );
      }
    }
  };

  if (compact) {
    return (
      <svg
        viewBox="36 22 368 206"
        className={`block select-none ${SVG_THEME_VARS_CLASS} ${className}`}
        aria-label={catalogEntry.shortLabel}
        role="img"
      >
        <defs>
          <marker id={arrowId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={WATER_ARROW} />
          </marker>
          <marker id={arrowMutedId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={STEEL_MUTED} />
          </marker>
          <marker id={dimArrowId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={DIM_COLOR} />
          </marker>
          <pattern id={hatchWallId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke={CENTERLINE} strokeWidth="2" />
          </pattern>
          <pattern id={meshId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M 0 0 L 6 0 M 0 0 L 0 6" stroke={ACCENT_AMBER} strokeWidth="1.2" fill="none" />
          </pattern>
        </defs>
        {renderSchematicBody()}
      </svg>
    );
  }

  const dpDisplay = pressureToDisplay(computedResult.totalDpPa, unitSystem, siPressureUnit);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-xs dark:border-white/[0.10] dark:bg-[#1C1C1E] ${SVG_THEME_VARS_CLASS} ${className}`}
    >
      {/* Blueprint Header Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] bg-[#F5F5F7]/85 px-3.5 py-2 dark:border-white/[0.08] dark:bg-[#2C2C2E]/65">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center rounded-md border border-amber-500/25 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
            {catalogEntry.shortLabel}
          </span>
          <span className="truncate text-xs font-medium text-[#424245] dark:text-[#AEAEB2]">
            {isReducerOrEnlarger && otherNominalLabel
              ? `${sectionNominalLabel} <-> ${otherNominalLabel}`
              : `${sectionNominalLabel}${sectionDim ? ` (ID ${formatIdShort(sectionDim.idMm, unitSystem)})` : ''}`}
          </span>
        </div>
        <span
          className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
            resolvedConn === 'THREADED'
              ? 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300'
              : 'border-black/[0.08] bg-white text-[#424245] dark:border-white/[0.10] dark:bg-[#1C1C1E] dark:text-[#AEAEB2]'
          }`}
        >
          {resolvedConn === 'THREADED' ? 'Threaded' : 'Flanged / Welded'}
        </span>
      </div>

      {/* Interactive Parametric SVG Blueprint Canvas */}
      <div className="relative bg-[#F5F5F7]/50 px-2 pt-2 pb-1 dark:bg-[#161618]">
        <svg
          viewBox="0 0 440 236"
          className="block h-auto max-h-[250px] w-full select-none"
          aria-label={`Schematic for ${catalogEntry.label}`}
          role="img"
        >
          <defs>
            <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke={GRID_STROKE} strokeWidth="0.7" />
            </pattern>
            <marker id={arrowId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={WATER_ARROW} />
            </marker>
            <marker id={arrowMutedId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={STEEL_MUTED} />
            </marker>
            <marker id={dimArrowId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={DIM_COLOR} />
            </marker>
            <pattern id={hatchWallId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke={CENTERLINE} strokeWidth="2" />
            </pattern>
            <pattern id={meshId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <path d="M 0 0 L 6 0 M 0 0 L 0 6" stroke={ACCENT_AMBER} strokeWidth="1.2" fill="none" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="440" height="236" fill={`url(#${gridId})`} />
          {renderSchematicBody()}
        </svg>
      </div>

      {/* Live Parameter Callout Pills */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] bg-white px-3 py-2 text-[11px] dark:border-white/[0.08] dark:bg-[#1C1C1E]">
        <span className="eng-num inline-flex items-center gap-1 rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[#1D1D1F] dark:bg-[#2C2C2E] dark:text-[#F5F5F7]">
          <span className="font-sans text-[#6E6E73] dark:text-[#98989D]">Size</span>
          <strong>{sectionNominalLabel}</strong>
        </span>
        {sectionDim && (
          <span className="eng-num inline-flex items-center gap-1 rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[#1D1D1F] dark:bg-[#2C2C2E] dark:text-[#F5F5F7]">
            <span className="font-sans text-[#6E6E73] dark:text-[#98989D]">ID</span>
            <strong>{formatIdShort(sectionDim.idMm, unitSystem)}</strong>
          </span>
        )}
        {computedResult.beta !== undefined && (
          <span className="eng-num inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
            <span>β</span>
            <strong>{computedResult.beta.toFixed(3)}</strong>
          </span>
        )}
        {isGradual && (
          <span className="eng-num inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
            <span>θ</span>
            <strong>{thetaDeg.toFixed(0)}°</strong>
          </span>
        )}
        <span className="eng-num inline-flex items-center gap-1 rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[#1D1D1F] dark:bg-[#2C2C2E] dark:text-[#F5F5F7]">
          <span className="text-[#6E6E73] dark:text-[#98989D]">f_T</span>
          <strong>{computedResult.fT.toFixed(3)}</strong>
        </span>
        {computedResult.leOverD !== undefined && (
          <span className="eng-num inline-flex items-center gap-1 rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[#1D1D1F] dark:bg-[#2C2C2E] dark:text-[#F5F5F7]">
            <span className="text-[#6E6E73] dark:text-[#98989D]">L_e/D</span>
            <strong>{computedResult.leOverD}</strong>
          </span>
        )}
        {fitting.type === 'VALVE_BUTTERFLY' && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-300 border border-sky-200 dark:border-sky-800/50 eng-num">
            <span className="text-sky-700 dark:text-sky-400 font-sans">Open</span>
            <strong>{fitting.geometry.butterflyAngleDeg ?? 90}°</strong>
          </span>
        )}
        {computedResult.effectiveKv !== undefined && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border eng-num ${
              computedResult.isAutoKv
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
            }`}
          >
            <span>{computedResult.isAutoKv ? 'Auto Kv' : 'Kv'}</span>
            <strong>{Number(computedResult.effectiveKv.toFixed(2))}</strong>
          </span>
        )}
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-300 border border-sky-200 dark:border-sky-800/50 eng-num">
          <span className="text-sky-700 dark:text-sky-400">K</span>
          <strong>{computedResult.kRefSection.toFixed(3)}</strong>
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950 eng-num ml-auto font-semibold">
          <span className="opacity-85">ΔP</span>
          <strong>
            {dpDisplay.toFixed(dpDecimals)} {dpUnit}
          </strong>
        </span>
      </div>
    </div>
  );
};
