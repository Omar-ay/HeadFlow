import type * as ExcelJS from 'exceljs';
import {
  ASHRAE_VELOCITY_PROFILE_MAP,
  PIPE_MATERIAL_MAP,
  STANDARDS_REFERENCES,
  WHERE_USED_MATRIX,
} from '../data';
import {
  densityToDisplay,
  diameterToDisplay,
  diameterUnitLabel,
  flowToDisplay,
  flowUnitLabel,
  frictionRateToDisplay,
  frictionRateUnitLabel,
  headToDisplay,
  headUnitLabel,
  lengthToDisplay,
  lengthUnitLabel,
  powerToDisplay,
  powerUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
  roughnessToDisplay,
  tempToDisplay,
  velocityToDisplay,
  velocityUnitLabel,
} from '../engine';
import type {
  LimitStatus,
  ProjectState,
  WorkspaceEquipmentItem,
  WorkspaceEquipmentResult,
  WorkspaceFittingItem,
  WorkspaceFittingResult,
  WorkspacePipeItem,
  WorkspacePipeResult,
  WorkspaceSummaryResult,
} from '../types';
import { fitDimensionsInBox, parseLogoDataUrl } from '../lib/branding';
import { saveBinaryFileWithPicker, type BinarySaveResult } from '../lib/fileSystem';
import { buildExportFilename } from './download';
import {
  buildItemDivisionMap,
  densityUnitLabel,
  formatConnectionLabel,
  formatEquipmentCategoryLabel,
  formatEquipmentInputValue,
  formatEquipmentModeLabel,
  formatFittingGeometry,
  formatFittingTypeLabel,
  formatFrozenItemName,
  formatLinkedPipeLabel,
  formatMaterialShort,
  formatParentChildLinkStatus,
  formatPipeSizeExport,
  formatQuantityLinkNote,
  formatRegimeLabel,
  getHeadPerPressureDisplayFactor,
  roughnessUnitLabel,
  tempUnitLabel,
} from './formatters';

const SHEET_SUMMARY = 'Summary & Pump Sizing';
const SHEET_PIPES = 'Pipes Schedule';
const SHEET_DETAILS = 'Fittings & Equipment Details';
const SHEET_STANDARDS = 'Standards & References';

const COLORS = {
  NAVY: 'FF0F172A',
  SLATE_DARK: 'FF1E293B',
  COBALT: 'FF1D4ED8',
  COBALT_SOFT: 'FFEFF6FF',
  COBALT_TINT: 'FFDBEAFE',
  ZEBRA: 'FFF8FAFC',
  SUBHEADER_BG: 'FFF1F5F9',
  TOTAL_BG: 'FFE2E8F0',
  WHITE: 'FFFFFFFF',
  BORDER: 'FFCBD5E1',
  BORDER_DARK: 'FF0F172A',
  TEXT: 'FF0F172A',
  TEXT_MUTED: 'FF475569',
  FROZEN_BG: 'FFF1F5F9',
  FROZEN_TEXT: 'FF64748B',
  PASS_BG: 'FFECFDF5',
  PASS_TEXT: 'FF065F46',
  CAUTION_BG: 'FFFFFBEB',
  CAUTION_TEXT: 'FF92400E',
  EXCEED_BG: 'FFFFF1F2',
  EXCEED_TEXT: 'FF9F1239',
} as const;

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLORS.BORDER } },
  left: { style: 'thin', color: { argb: COLORS.BORDER } },
  bottom: { style: 'thin', color: { argb: COLORS.BORDER } },
  right: { style: 'thin', color: { argb: COLORS.BORDER } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: COLORS.BORDER_DARK } },
  left: { style: 'thin', color: { argb: COLORS.BORDER } },
  bottom: { style: 'double', color: { argb: COLORS.BORDER_DARK } },
  right: { style: 'thin', color: { argb: COLORS.BORDER } },
};

async function loadExcelJS(): Promise<typeof ExcelJS> {
  const mod = (await import('exceljs')) as typeof ExcelJS & { default?: typeof ExcelJS };
  return mod.default ?? mod;
}

function applyStatusStyle(cell: ExcelJS.Cell, status: LimitStatus): void {
  const bg =
    status === 'EXCEED'
      ? COLORS.EXCEED_BG
      : status === 'CAUTION'
        ? COLORS.CAUTION_BG
        : COLORS.PASS_BG;
  const fg =
    status === 'EXCEED'
      ? COLORS.EXCEED_TEXT
      : status === 'CAUTION'
        ? COLORS.CAUTION_TEXT
        : COLORS.PASS_TEXT;

  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: fg } };
  cell.alignment = { horizontal: 'center', vertical: 'middle' };
}

function styleBannerRow(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  colCount: number,
  text: string,
  fontSize = 13,
): void {
  ws.mergeCells(rowIdx, 1, rowIdx, colCount);
  const row = ws.getRow(rowIdx);
  row.height = fontSize >= 13 ? 28 : 22;
  const cell = row.getCell(1);
  cell.value = text;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  cell.font = { name: 'Calibri', size: fontSize, bold: true, color: { argb: COLORS.WHITE } };
  cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
}

function styleSubtitleRow(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  colCount: number,
  text: string,
): void {
  ws.mergeCells(rowIdx, 1, rowIdx, colCount);
  const row = ws.getRow(rowIdx);
  row.height = 19;
  const cell = row.getCell(1);
  cell.value = text;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SUBHEADER_BG } };
  cell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.TEXT_MUTED } };
  cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
}

interface BrandedSheetHeaderOptions {
  logoImageId: number | null;
  logoW: number | null | undefined;
  logoH: number | null | undefined;
  logoColSpan: number;
  logoBoxWidthPx: number;
  companyName: string;
}

/**
 * Renders the 2-row sheet header banner and optional reserved white logo container
 * (rows 1..2 only) without shifting any downstream table or formula row coordinates.
 */
function styleBrandedSheetHeader(
  ws: ExcelJS.Worksheet,
  colCount: number,
  title: string,
  subtitle: string,
  options: BrandedSheetHeaderOptions,
): void {
  const cleanCompany = options.companyName.trim();
  const effectiveSubtitle = cleanCompany ? `Prepared by: ${cleanCompany} | ${subtitle}` : subtitle;

  if (options.logoImageId === null) {
    styleBannerRow(ws, 1, colCount, title, 13);
    styleSubtitleRow(ws, 2, colCount, effectiveSubtitle);
    return;
  }

  const textEndCol = Math.max(1, colCount - options.logoColSpan);
  const logoStartCol = textEndCol + 1;

  ws.mergeCells(1, 1, 1, textEndCol);
  const row1 = ws.getRow(1);
  row1.height = 34;
  const titleCell = row1.getCell(1);
  titleCell.value = title;
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: COLORS.WHITE } };
  titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  ws.mergeCells(2, 1, 2, textEndCol);
  const row2 = ws.getRow(2);
  row2.height = 22;
  const subCell = row2.getCell(1);
  subCell.value = effectiveSubtitle;
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SUBHEADER_BG } };
  subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.TEXT_MUTED } };
  subCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  if (logoStartCol <= colCount) {
    ws.mergeCells(1, logoStartCol, 2, colCount);
    for (let r = 1; r <= 2; r++) {
      for (let c = logoStartCol; c <= colCount; c++) {
        const boxCell = ws.getRow(r).getCell(c);
        boxCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };
        boxCell.border = {
          top: { style: 'thin', color: { argb: COLORS.NAVY } },
          left: { style: 'thin', color: { argb: COLORS.BORDER } },
          bottom: { style: 'thin', color: { argb: COLORS.BORDER } },
          right: { style: 'thin', color: { argb: COLORS.NAVY } },
        };
      }
    }

    const { width: drawW, height: drawH } = fitDimensionsInBox(
      options.logoW,
      options.logoH,
      Math.min(200, Math.max(80, options.logoBoxWidthPx - 20)),
      60,
    );
    const tlCol =
      logoStartCol -
      1 +
      Math.max(0.05, (options.logoBoxWidthPx - drawW) / 2 / options.logoBoxWidthPx) *
        options.logoColSpan;
    const tlRow = Math.max(0.06, (74 - drawH) / 2 / 45);

    ws.addImage(options.logoImageId, {
      tl: { col: tlCol, row: tlRow },
      ext: { width: Math.round(drawW), height: Math.round(drawH) },
      editAs: 'oneCell',
    });
  }
}

function styleSectionHeader(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  colCount: number,
  title: string,
): void {
  ws.mergeCells(rowIdx, 1, rowIdx, colCount);
  const row = ws.getRow(rowIdx);
  row.height = 22;
  const cell = row.getCell(1);
  cell.value = title;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
  cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.WHITE } };
  cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
}

function styleTableHeaderRow(ws: ExcelJS.Worksheet, rowIdx: number, headers: string[]): void {
  const row = ws.getRow(rowIdx);
  row.height = 30;
  headers.forEach((h, idx) => {
    const cell = row.getCell(idx + 1);
    cell.value = h;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.NAVY } },
      left: { style: 'thin', color: { argb: COLORS.SLATE_DARK } },
      bottom: { style: 'medium', color: { argb: COLORS.NAVY } },
      right: { style: 'thin', color: { argb: COLORS.SLATE_DARK } },
    };
  });
}

function configureLandscapePrint(ws: ExcelJS.Worksheet): void {
  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.4,
      right: 0.4,
      top: 0.5,
      bottom: 0.5,
      header: 0.25,
      footer: 0.25,
    },
  };
}

/**
 * Builds the complete 4-sheet styled V2 HVAC CHWP Head Calculation Excel workbook
 * with live cross-sheet SUM & SUMPRODUCT formulas and exact cached results.
 */
export async function buildExcelWorkbook(
  state: ProjectState,
  summary: WorkspaceSummaryResult,
): Promise<ExcelJS.Workbook> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  const companyName = (state.metadata.companyName ?? '').trim();
  const parsedLogo = parseLogoDataUrl(state.metadata.companyLogoDataUrl);

  wb.creator = state.metadata.engineer || companyName || 'HeadFlow';
  if (companyName) {
    (wb as ExcelJS.Workbook & { company?: string }).company = companyName;
  }
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const logoImageId = parsedLogo
    ? wb.addImage({ base64: parsedLogo.dataUrl, extension: parsedLogo.excelExt })
    : null;

  const { unitSystem, siFlowUnit, metadata, pumpSettings, items } = state;
  const siPressUnit = state.siPressureUnit ?? 'kPa';
  const dpUnit = pressureUnitLabel(unitSystem, siPressUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressUnit);
  const dpNumFmt = dpDecimals === 3 ? '0.000' : '0.00';
  const headUnit = headUnitLabel(unitSystem);
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const lenUnit = lengthUnitLabel(unitSystem);
  const diamUnit = diameterUnitLabel(unitSystem);
  const velUnit = velocityUnitLabel(unitSystem);
  const fricUnit = frictionRateUnitLabel(unitSystem);
  const roughUnit = roughnessUnitLabel(unitSystem);
  const headPerDpFactor = getHeadPerPressureDisplayFactor(
    summary.fluid.densityKgM3,
    unitSystem,
    siPressUnit,
  );
  const headPerDpExpr = headPerDpFactor.toPrecision(12);

  const divisionMap = buildItemDivisionMap(items);
  const resultMap = new Map(summary.items.map((res) => [res.itemId, res]));

  const pipeEntries: Array<{ item: WorkspacePipeItem; res: WorkspacePipeResult; division: string }> = [];
  const fittingEntries: Array<{ item: WorkspaceFittingItem; res: WorkspaceFittingResult; division: string }> = [];
  const equipmentEntries: Array<{ item: WorkspaceEquipmentItem; res: WorkspaceEquipmentResult; division: string }> = [];
  let dividerCount = 0;

  for (const item of items) {
    if (item.kind === 'DIVIDER') {
      dividerCount += 1;
      continue;
    }
    const res = resultMap.get(item.id);
    if (!res) continue;
    const division = divisionMap.get(item.id) ?? '-';

    if (item.kind === 'PIPE' && res.kind === 'PIPE') {
      pipeEntries.push({ item, res, division });
    } else if (item.kind === 'FITTING' && res.kind === 'FITTING') {
      fittingEntries.push({ item, res, division });
    } else if (item.kind === 'EQUIPMENT' && res.kind === 'EQUIPMENT') {
      equipmentEntries.push({ item, res, division });
    }
  }

  const pipeCount = pipeEntries.length;
  const fittingCount = fittingEntries.length;
  const equipmentCount = equipmentEntries.length;
  const frozenPipeCount = pipeEntries.filter((p) => p.res.isFrozen).length;
  const frozenFittingCount = fittingEntries.filter((f) => f.res.isFrozen).length;
  const frozenEquipmentCount = equipmentEntries.filter((e) => e.res.isFrozen).length;
  const frozenCount = frozenPipeCount + frozenFittingCount + frozenEquipmentCount;
  const hasFrozenPipe = frozenPipeCount > 0;

  // Deterministic row geometry for cross-sheet formula links
  const s2FirstRow = 5;
  const s2LastRow = s2FirstRow + Math.max(pipeCount, 1) - 1;
  const s2TotalRow = s2LastRow + 1;
  const activePipeRowNums = pipeEntries
    .map((entry, idx) => (!entry.res.isFrozen ? s2FirstRow + idx : null))
    .filter((rn): rn is number => rn !== null);

  const t3aFirstRow = 5;
  const t3aLastDataRow = t3aFirstRow + Math.max(fittingCount, 1) - 1;
  const t3aTotalRowIdx = t3aLastDataRow + 1;
  // +1 spacer row, +1 Table 3B section header, +1 Table 3B table header
  const t3bSecHeaderRow = t3aTotalRowIdx + 2;
  const t3bHeaderRow = t3bSecHeaderRow + 1;
  const t3bFirstRow = t3bHeaderRow + 1;
  const t3bLastDataRow = t3bFirstRow + Math.max(equipmentCount, 1) - 1;
  const t3bTotalRowIdx = t3bLastDataRow + 1;

  // Create sheets in canonical order 1 -> 4
  const wsSummary = wb.addWorksheet(SHEET_SUMMARY, { views: [{ showGridLines: true }] });
  const wsPipes = wb.addWorksheet(SHEET_PIPES, {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 3, showGridLines: true }],
  });
  const wsDetails = wb.addWorksheet(SHEET_DETAILS, {
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
  });
  const wsStandards = wb.addWorksheet(SHEET_STANDARDS, {
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
  });

  // =========================================================================
  // SHEET 1: Summary & Pump Sizing
  // =========================================================================
  wsSummary.columns = [
    { width: 28 },
    { width: 26 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
    { width: 44 },
  ];
  configureLandscapePrint(wsSummary);

  styleBrandedSheetHeader(
    wsSummary,
    6,
    `HVAC CHILLED WATER PUMP (CHWP) HEAD CALCULATION: ${metadata.projectName || 'Untitled Project'}`,
    `System Tag: ${metadata.systemTag || 'CHWP-01'} | Closed-Loop Index Circuit (Δz_net = 0) | Active Units: ${unitSystem === 'SI' ? `SI (${siFlowUnit}, ${dpUnit}, m)` : 'US Customary (GPM, psi, ft)'}`,
    {
      logoImageId,
      logoW: metadata.companyLogoWidth,
      logoH: metadata.companyLogoHeight,
      logoColSpan: 1,
      logoBoxWidthPx: 308,
      companyName,
    },
  );

  // Block A: Project & Calculation Header
  styleSectionHeader(wsSummary, 4, 6, 'A. PROJECT & CALCULATION HEADER');

  const engineerOrCompanyLabel = companyName ? 'Prepared By / Engineer' : 'Engineer';
  const engineerOrCompanyValue = companyName
    ? metadata.engineer
      ? `${companyName} (${metadata.engineer})`
      : companyName
    : metadata.engineer || '-';

  const blockARows: [string, string, string, string][] = [
    ['Project Name', metadata.projectName || '-', 'System / Pump Tag', metadata.systemTag || '-'],
    ['Project Number', metadata.projectNumber || '-', 'Calculation Date', metadata.dateIso || '-'],
    [
      'Client',
      metadata.client || '-',
      'Unit System',
      unitSystem === 'SI' ? `SI (${siFlowUnit}, ${dpUnit}, m, mm)` : 'US Customary (GPM, psi, ft, in)',
    ],
    [
      engineerOrCompanyLabel,
      engineerOrCompanyValue,
      'Workspace Scope',
      `${pipeCount} Pipe(s) | ${fittingCount} Fitting(s) | ${equipmentCount} Equip. | ${dividerCount} Division(s)${frozenCount > 0 ? ` | ${frozenCount} Frozen` : ''}`,
    ],
  ];

  blockARows.forEach((pair, idx) => {
    const r = 5 + idx;
    const row = wsSummary.getRow(r);
    row.height = 20;
    wsSummary.mergeCells(r, 2, r, 3);
    wsSummary.mergeCells(r, 5, r, 6);

    const lbl1 = row.getCell(1);
    lbl1.value = pair[0];
    lbl1.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT_MUTED } };
    lbl1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ZEBRA } };

    const val1 = row.getCell(2);
    val1.value = pair[1];
    val1.font = { name: 'Calibri', size: 10, bold: idx === 0, color: { argb: COLORS.TEXT } };

    const lbl2 = row.getCell(4);
    lbl2.value = pair[2];
    lbl2.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT_MUTED } };
    lbl2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ZEBRA } };

    const val2 = row.getCell(5);
    val2.value = pair[3];
    val2.font = { name: 'Calibri', size: 10, bold: idx === 0, color: { argb: COLORS.TEXT } };

    for (let c = 1; c <= 6; c++) {
      row.getCell(c).border = THIN_BORDER;
      row.getCell(c).alignment = { vertical: 'middle', horizontal: 'left' };
    }
  });

  // Row 9: Governing Standards
  wsSummary.mergeCells(9, 2, 9, 6);
  const stdRow = wsSummary.getRow(9);
  stdRow.height = 24;
  stdRow.getCell(1).value = 'Governing Standards';
  stdRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT_MUTED } };
  stdRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ZEBRA } };
  stdRow.getCell(2).value =
    'ASME B36.10M / B36.19M (ASTM A106/A53/A312), ASHRAE Fundamentals Ch. 1, 3 & 22, ASHRAE S&E Ch. 44, Crane TP-410, ANSI/ISA-75.01 / IEC 60534-2-1, NIST/IAPWS-95 & IAPWS-2008';
  stdRow.getCell(2).font = { name: 'Calibri', size: 9.5, color: { argb: COLORS.TEXT } };
  for (let c = 1; c <= 6; c++) {
    stdRow.getCell(c).border = THIN_BORDER;
    stdRow.getCell(c).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  }

  // Block B: Fluid & Pipe Basis
  styleSectionHeader(wsSummary, 11, 6, 'B. FLUID PROPERTIES & PIPE DESIGN BASIS');

  const defaultMat = PIPE_MATERIAL_MAP[state.defaultMaterialId];
  const ashraeProfile = ASHRAE_VELOCITY_PROFILE_MAP[pumpSettings.ashraeVelocityProfile];
  const tempDisplayStr =
    summary.fluid.mode === 'PURE_WATER' && summary.fluid.temperatureC !== undefined
      ? `${tempToDisplay(summary.fluid.temperatureC, unitSystem).toFixed(1)} ${tempUnitLabel(unitSystem)}`
      : 'Custom Fluid';
  const densityDisp = densityToDisplay(summary.fluid.densityKgM3, unitSystem);
  const muCp = summary.fluid.dynamicViscosityPaS * 1000;
  const defaultRoughDisp = roughnessToDisplay(defaultMat.roughnessMm, unitSystem);

  const blockBRows: [string, string, string, string][] = [
    ['Fluid Medium', summary.fluid.label, 'Operating Temperature', tempDisplayStr],
    [
      'Density (ρ)',
      `${densityDisp.toFixed(unitSystem === 'SI' ? 2 : 3)} ${densityUnitLabel(unitSystem)}`,
      'Specific Gravity (SG)',
      `${summary.fluid.specificGravity.toFixed(4)} (IEC ρ₀ = 1000 kg/m³)`,
    ],
    [
      'Dynamic Viscosity (μ)',
      `${muCp.toFixed(4)} cP (${summary.fluid.dynamicViscosityPaS.toExponential(4)} Pa·s)`,
      'Kinematic Viscosity (ν)',
      `${summary.fluid.kinematicViscosityM2S.toExponential(4)} m²/s`,
    ],
    [
      'Default Pipe Material',
      defaultMat.name,
      'Default Roughness (ε)',
      `${defaultRoughDisp.toFixed(unitSystem === 'SI' ? 5 : 6)} ${roughUnit}`,
    ],
    [
      'ASHRAE Velocity Profile',
      ashraeProfile.label,
      'Closed-Loop Elevation Δz',
      `0.00 ${headUnit} (Static Head Cancels)`,
    ],
    [
      'Quantity Linking',
      formatParentChildLinkStatus(state.linkParentChildQuantity),
      'Frozen Items Status',
      frozenCount > 0
        ? `${frozenCount} frozen item(s) excluded from TDH`
        : 'None (all workspace items active)',
    ],
  ];

  blockBRows.forEach((pair, idx) => {
    const r = 12 + idx;
    const row = wsSummary.getRow(r);
    row.height = 20;
    wsSummary.mergeCells(r, 2, r, 3);
    wsSummary.mergeCells(r, 5, r, 6);

    row.getCell(1).value = pair[0];
    row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT_MUTED } };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ZEBRA } };
    row.getCell(2).value = pair[1];
    row.getCell(2).font = { name: 'Calibri', size: 10, color: { argb: COLORS.TEXT } };

    row.getCell(4).value = pair[2];
    row.getCell(4).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT_MUTED } };
    row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ZEBRA } };
    row.getCell(5).value = pair[3];
    row.getCell(5).font = { name: 'Calibri', size: 10, color: { argb: COLORS.TEXT } };

    for (let c = 1; c <= 6; c++) {
      row.getCell(c).border = THIN_BORDER;
      row.getCell(c).alignment = { vertical: 'middle', horizontal: 'left' };
    }
  });

  // Block C: Head Loss & Total Dynamic Head (TDH) Summary (Live Cross-Sheet Links)
  styleSectionHeader(
    wsSummary,
    18,
    6,
    'C. HEAD LOSS & TOTAL DYNAMIC HEAD (TDH) SUMMARY - LIVE CROSS-SHEET FORMULAS',
  );

  wsSummary.mergeCells(19, 1, 19, 2);
  const cHeadRow = wsSummary.getRow(19);
  cHeadRow.height = 24;
  const cHeaders: [number, string][] = [
    [1, 'Head Loss Component'],
    [3, `Pressure Drop (${dpUnit})`],
    [4, `Fluid Head (${headUnit})`],
    [5, '% of Net TDH'],
    [6, 'Formula Link / Engineering Basis'],
  ];
  cHeaders.forEach(([col, text]) => {
    const cell = cHeadRow.getCell(col);
    cell.value = text;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.alignment = {
      horizontal: col === 1 || col === 6 ? 'left' : 'right',
      vertical: 'middle',
      indent: col === 1 || col === 6 ? 1 : 0,
    };
  });
  for (let c = 1; c <= 6; c++) cHeadRow.getCell(c).border = THIN_BORDER;

  const s2Ref = `'${SHEET_PIPES}'`;
  const s3Ref = `'${SHEET_DETAILS}'`;

  const pipeFormula =
    pipeCount > 0
      ? hasFrozenPipe
        ? `SUMPRODUCT(${s2Ref}!U${s2FirstRow}:U${s2LastRow})`
        : `SUMPRODUCT(${s2Ref}!$D$${s2FirstRow}:$D$${s2LastRow},${s2Ref}!T${s2FirstRow}:T${s2LastRow})`
      : '0';
  const fitFormula =
    fittingCount > 0 ? `SUM(${s3Ref}!Q${t3aFirstRow}:Q${t3aLastDataRow})` : '0';
  const eqFormula =
    equipmentCount > 0 ? `SUM(${s3Ref}!K${t3bFirstRow}:K${t3bLastDataRow})` : '0';

  const netDpDisp = pressureToDisplay(summary.netTdhPa, unitSystem, siPressUnit);
  const netHeadDisp = headToDisplay(summary.netTdhM, unitSystem);
  const sfFrac = pumpSettings.safetyFactorPct / 100;

  interface TdhRowSpec {
    rowIdx: number;
    label: string;
    dpValue: ExcelJS.CellValue;
    dpFmt: string;
    headValue: ExcelJS.CellValue;
    headFmt: string;
    pctValue: ExcelJS.CellValue;
    pctFmt: string;
    note: string;
    highlight?: 'net' | 'design' | 'input';
  }

  const tdhRows: TdhRowSpec[] = [
    {
      rowIdx: 20,
      label: 'Straight Pipe Friction Loss (Qty-Weighted)',
      dpValue: {
        formula: pipeFormula,
        result: pressureToDisplay(summary.totalPipeDpPa, unitSystem, siPressUnit),
      },
      dpFmt: dpNumFmt,
      headValue: { formula: `C20*${headPerDpExpr}`, result: headToDisplay(summary.totalPipeHeadM, unitSystem) },
      headFmt: '0.00',
      pctValue: {
        formula: 'IF(C23>0,C20/C23,0)',
        result: summary.netTdhPa > 0 ? summary.totalPipeDpPa / summary.netTdhPa : 0,
      },
      pctFmt: '0.0%',
      note: hasFrozenPipe
        ? 'Cross-sheet SUMPRODUCT(Active Total Pipe ΔP) -> Sheet 2 Col U (frozen excluded)'
        : 'Cross-sheet SUMPRODUCT(Qty, Unit Pipe ΔP) -> Sheet 2 (Pipes Schedule)',
    },
    {
      rowIdx: 21,
      label: 'Fittings & Minor Losses (Qty-Weighted)',
      dpValue: {
        formula: fitFormula,
        result: pressureToDisplay(summary.totalFittingsDpPa, unitSystem, siPressUnit),
      },
      dpFmt: dpNumFmt,
      headValue: { formula: `C21*${headPerDpExpr}`, result: headToDisplay(summary.totalFittingsHeadM, unitSystem) },
      headFmt: '0.00',
      pctValue: {
        formula: 'IF(C23>0,C21/C23,0)',
        result: summary.netTdhPa > 0 ? summary.totalFittingsDpPa / summary.netTdhPa : 0,
      },
      pctFmt: '0.0%',
      note: 'Cross-sheet SUM(Total Fitting ΔP) -> Sheet 3 Table 3A Col Q',
    },
    {
      rowIdx: 22,
      label: 'Equipment & Valves Losses (Qty-Weighted)',
      dpValue: {
        formula: eqFormula,
        result: pressureToDisplay(summary.totalEquipmentDpPa, unitSystem, siPressUnit),
      },
      dpFmt: dpNumFmt,
      headValue: { formula: `C22*${headPerDpExpr}`, result: headToDisplay(summary.totalEquipmentHeadM, unitSystem) },
      headFmt: '0.00',
      pctValue: {
        formula: 'IF(C23>0,C22/C23,0)',
        result: summary.netTdhPa > 0 ? summary.totalEquipmentDpPa / summary.netTdhPa : 0,
      },
      pctFmt: '0.0%',
      note: 'Cross-sheet SUM(Total Equipment ΔP) -> Sheet 3 Table 3B Col K',
    },
    {
      rowIdx: 23,
      label: 'NET TOTAL DYNAMIC HEAD (NET TDH)',
      dpValue: { formula: 'SUM(C20:C22)', result: netDpDisp },
      dpFmt: dpNumFmt,
      headValue: { formula: 'SUM(D20:D22)', result: netHeadDisp },
      headFmt: '0.00',
      pctValue: { formula: 'IF(C23>0,SUM(E20:E22),0)', result: summary.netTdhPa > 0 ? 1 : 0 },
      pctFmt: '0.0%',
      note: 'Reconciles 100% with Sheet 2 Pipes + Sheet 3 Fittings & Equipment',
      highlight: 'net',
    },
    {
      rowIdx: 24,
      label: 'Design Safety Factor (%)',
      dpValue: sfFrac,
      dpFmt: '0.0%',
      headValue: '-',
      headFmt: '@',
      pctValue: '-',
      pctFmt: '@',
      note: 'Editable design safety margin (default 10.0%; 0.0% permitted)',
      highlight: 'input',
    },
    {
      rowIdx: 25,
      label: 'Design Safety Margin',
      dpValue: {
        formula: 'C23*C24',
        result: pressureToDisplay(summary.safetyMarginPa, unitSystem, siPressUnit),
      },
      dpFmt: dpNumFmt,
      headValue: { formula: 'D23*C24', result: headToDisplay(summary.safetyMarginM, unitSystem) },
      headFmt: '0.00',
      pctValue: { formula: 'C24', result: sfFrac },
      pctFmt: '0.0%',
      note: '= Net TDH × Safety Factor %',
    },
    {
      rowIdx: 26,
      label: 'DESIGN TOTAL DYNAMIC HEAD (DESIGN TDH)',
      dpValue: {
        formula: 'C23+C25',
        result: pressureToDisplay(summary.designTdhPa, unitSystem, siPressUnit),
      },
      dpFmt: dpNumFmt,
      headValue: { formula: 'D23+D25', result: headToDisplay(summary.designTdhM, unitSystem) },
      headFmt: '0.00',
      pctValue: { formula: '1+C24', result: 1 + sfFrac },
      pctFmt: '0.0%',
      note: 'Pump Selection Duty Point (= Net TDH + Design Margin)',
      highlight: 'design',
    },
  ];

  tdhRows.forEach((spec) => {
    wsSummary.mergeCells(spec.rowIdx, 1, spec.rowIdx, 2);
    const row = wsSummary.getRow(spec.rowIdx);
    row.height = spec.highlight === 'design' ? 25 : 21;

    const isBold = spec.highlight === 'net' || spec.highlight === 'design';
    const bg =
      spec.highlight === 'design'
        ? COLORS.COBALT_TINT
        : spec.highlight === 'net'
          ? COLORS.COBALT_SOFT
          : spec.rowIdx % 2 === 1
            ? COLORS.ZEBRA
            : COLORS.WHITE;

    row.getCell(1).value = spec.label;
    row.getCell(3).value = spec.dpValue;
    row.getCell(3).numFmt = spec.dpFmt;
    row.getCell(4).value = spec.headValue;
    row.getCell(4).numFmt = spec.headFmt;
    row.getCell(5).value = spec.pctValue;
    row.getCell(5).numFmt = spec.pctFmt;
    row.getCell(6).value = spec.note;

    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = spec.highlight === 'design' ? TOTAL_BORDER : THIN_BORDER;
      cell.font = {
        name: 'Calibri',
        size: spec.highlight === 'design' ? 11 : 10,
        bold: isBold,
        color: {
          argb:
            spec.highlight === 'input' && c === 3
              ? COLORS.COBALT
              : c === 6
                ? COLORS.TEXT_MUTED
                : COLORS.TEXT,
        },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          c === 1 || c === 6
            ? 'left'
            : (c === 4 && spec.headValue === '-') || (c === 5 && spec.pctValue === '-')
              ? 'center'
              : 'right',
        indent: c === 1 || c === 6 ? 1 : 0,
      };
    }
  });

  // Block D: Pump Power Sizing
  styleSectionHeader(wsSummary, 28, 6, 'D. PUMP POWER SIZING (ASHRAE HVAC S&E CH. 44)');
  wsSummary.mergeCells(29, 1, 29, 2);
  wsSummary.mergeCells(29, 5, 29, 6);
  const dHeadRow = wsSummary.getRow(29);
  dHeadRow.height = 22;
  [
    [1, 'Sizing Parameter'],
    [3, 'Value'],
    [4, 'Unit'],
    [5, 'Secondary Reference / Equation'],
  ].forEach(([col, text]) => {
    const cell = dHeadRow.getCell(col as number);
    cell.value = text as string;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.alignment = {
      horizontal: col === 3 ? 'right' : 'left',
      vertical: 'middle',
      indent: col === 3 ? 0 : 1,
    };
  });
  for (let c = 1; c <= 6; c++) dHeadRow.getCell(c).border = THIN_BORDER;

  const designFlowDisp = flowToDisplay(summary.designFlowM3s, unitSystem, siFlowUnit);
  const secondaryFlowNote =
    unitSystem === 'SI'
      ? siFlowUnit === 'L/s'
        ? `= ${(summary.designFlowM3s * 3600).toFixed(2)} m³/h`
        : `= ${(summary.designFlowM3s * 1000).toFixed(2)} L/s`
      : `= ${(summary.designFlowM3s * 3600).toFixed(2)} m³/h (${(summary.designFlowM3s * 1000).toFixed(2)} L/s)`;

  const hydPowerFormula =
    unitSystem === 'SI'
      ? siPressUnit === 'bar'
        ? siFlowUnit === 'L/s'
          ? '(C30*C26)/10'
          : '(C30*C26)/36'
        : siFlowUnit === 'L/s'
          ? '(C30*C26)/1000'
          : '(C30*C26)/3600'
      : '(C30*C26)/(396000/231)';

  const hydPowerUnit = powerUnitLabel(unitSystem, 'HYDRAULIC');
  const shaftPowerUnit = powerUnitLabel(unitSystem, 'SHAFT');
  const motorPowerUnit = powerUnitLabel(unitSystem, 'MOTOR');

  const powerRows: Array<{
    rowIdx: number;
    label: string;
    val: ExcelJS.CellValue;
    fmt: string;
    unit: string;
    note: string;
    bold?: boolean;
    input?: boolean;
  }> = [
    {
      rowIdx: 30,
      label: 'Design Pump Flow (Q)',
      val: designFlowDisp,
      fmt: '0.00',
      unit: flowUnit,
      note: secondaryFlowNote,
      bold: true,
    },
    {
      rowIdx: 31,
      label: 'Design Total Dynamic Head (H_design)',
      val: { formula: 'D26', result: headToDisplay(summary.designTdhM, unitSystem) },
      fmt: '0.00',
      unit: headUnit,
      note: `Linked to Block C Design TDH (${pressureToDisplay(summary.designTdhPa, unitSystem, siPressUnit).toFixed(dpDecimals)} ${dpUnit})`,
    },
    {
      rowIdx: 32,
      label: 'Pump Hydraulic Efficiency (η_p)',
      val: pumpSettings.pumpEfficiencyPct / 100,
      fmt: '0.0%',
      unit: '%',
      note: 'User pump efficiency input (default 75.0%)',
      input: true,
    },
    {
      rowIdx: 33,
      label: 'Motor Electrical Efficiency (η_m)',
      val: pumpSettings.motorEfficiencyPct / 100,
      fmt: '0.0%',
      unit: '%',
      note: pumpSettings.includeMotorPower
        ? 'Included in motor electrical input sizing'
        : 'Excluded by user toggle (Motor Input = 0)',
      input: true,
    },
    {
      rowIdx: 34,
      label: 'Hydraulic (Water) Power (P_hyd)',
      val: { formula: hydPowerFormula, result: powerToDisplay(summary.hydraulicPowerW, unitSystem) },
      fmt: '0.000',
      unit: hydPowerUnit,
      note: 'P_hyd = Q × ΔP_design = ρ·g·Q·H_design',
    },
    {
      rowIdx: 35,
      label: 'Pump Shaft / Brake Power (P_shaft)',
      val: { formula: 'IF(C32>0,C34/C32,0)', result: powerToDisplay(summary.shaftPowerW, unitSystem) },
      fmt: '0.000',
      unit: shaftPowerUnit,
      note: '= P_hyd / η_p',
      bold: true,
    },
    {
      rowIdx: 36,
      label: 'Motor Electrical Input Power (P_elec)',
      val: pumpSettings.includeMotorPower
        ? { formula: 'IF(C33>0,C35/C33,0)', result: powerToDisplay(summary.motorInputPowerW, unitSystem) }
        : 0,
      fmt: '0.000',
      unit: motorPowerUnit,
      note: pumpSettings.includeMotorPower
        ? unitSystem === 'US'
          ? `= P_shaft / η_m (${(summary.motorInputPowerW / 1000).toFixed(3)} kW electrical)`
          : '= P_shaft / η_m'
        : 'Motor electrical power display disabled in Pump Settings',
      bold: true,
    },
  ];

  powerRows.forEach((p) => {
    wsSummary.mergeCells(p.rowIdx, 1, p.rowIdx, 2);
    wsSummary.mergeCells(p.rowIdx, 5, p.rowIdx, 6);
    const row = wsSummary.getRow(p.rowIdx);
    row.height = 20;
    const bg = p.bold ? COLORS.COBALT_SOFT : p.rowIdx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE;

    row.getCell(1).value = p.label;
    row.getCell(3).value = p.val;
    row.getCell(3).numFmt = p.fmt;
    row.getCell(4).value = p.unit;
    row.getCell(5).value = p.note;

    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = THIN_BORDER;
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: Boolean(p.bold),
        color: { argb: p.input && c === 3 ? COLORS.COBALT : c >= 5 ? COLORS.TEXT_MUTED : COLORS.TEXT },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 3 ? 'right' : c === 4 ? 'center' : 'left',
        indent: c === 1 || c === 5 ? 1 : 0,
      };
    }
  });

  // Block E: ASHRAE Ch. 22 Compliance Check
  styleSectionHeader(wsSummary, 38, 6, 'E. ASHRAE FUNDAMENTALS CH. 22 COMPLIANCE SUMMARY');

  const exceedPipes = pipeEntries
    .filter(
      (p) =>
        !p.res.isFrozen &&
        (p.res.velocityCheck.status === 'EXCEED' || p.res.frictionRateCheck.status === 'EXCEED'),
    )
    .map((p) => `${p.res.effectiveRef} (${p.item.name})`);
  const cautionPipes = pipeEntries
    .filter(
      (p) =>
        !p.res.isFrozen &&
        (p.res.velocityCheck.status === 'CAUTION' || p.res.frictionRateCheck.status === 'CAUTION'),
    )
    .map((p) => `${p.res.effectiveRef} (${p.item.name})`);

  const complianceNote =
    exceedPipes.length > 0
      ? `Exceeds limits in: ${exceedPipes.join(', ')}`
      : cautionPipes.length > 0
        ? `Advisory/Caution in: ${cautionPipes.join(', ')}`
        : 'All pipe items within ASHRAE Fundamentals Ch. 22 velocity and friction rate limits.';

  const complianceRows: Array<{
    rowIdx: number;
    label: string;
    val: ExcelJS.CellValue;
    fmt: string;
    unit: string;
    note: string;
    status?: LimitStatus;
  }> = [
    {
      rowIdx: 39,
      label: 'Peak Circuit Velocity',
      val:
        pipeCount > 0
          ? { formula: `${s2Ref}!M${s2TotalRow}`, result: velocityToDisplay(summary.maxVelocityMs, unitSystem) }
          : 0,
      fmt: '0.00',
      unit: velUnit,
      note: `Active Profile: ${ashraeProfile.label} (NPS ≤ 2" capped at 1.2 m/s / 4.0 ft/s)`,
    },
    {
      rowIdx: 40,
      label: 'Peak Friction Loss Rate',
      val:
        pipeCount > 0
          ? {
              formula: `${s2Ref}!R${s2TotalRow}`,
              result: frictionRateToDisplay(
                summary.maxFrictionRatePaPerM,
                summary.fluid.densityKgM3,
                unitSystem,
              ),
            }
          : 0,
      fmt: unitSystem === 'SI' ? '0.0' : '0.00',
      unit: fricUnit,
      note: 'ASHRAE Ch. 22 maximum: 400 Pa/m (4.00 ft/100 ft) for pipes > DN 50 (2")',
    },
    {
      rowIdx: 41,
      label: 'Overall ASHRAE Ch. 22 Status',
      val: summary.overallLimitStatus,
      fmt: '@',
      unit: '-',
      note: complianceNote,
      status: summary.overallLimitStatus,
    },
  ];

  complianceRows.forEach((cr) => {
    wsSummary.mergeCells(cr.rowIdx, 1, cr.rowIdx, 2);
    wsSummary.mergeCells(cr.rowIdx, 5, cr.rowIdx, 6);
    const row = wsSummary.getRow(cr.rowIdx);
    row.height = 21;

    row.getCell(1).value = cr.label;
    row.getCell(3).value = cr.val;
    row.getCell(3).numFmt = cr.fmt;
    row.getCell(4).value = cr.unit;
    row.getCell(5).value = cr.note;

    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: cr.rowIdx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE },
      };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: c === 1 || c === 3,
        color: { argb: c >= 5 ? COLORS.TEXT_MUTED : COLORS.TEXT },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 3 ? 'right' : c === 4 ? 'center' : 'left',
        indent: c === 1 || c === 5 ? 1 : 0,
        wrapText: c === 5,
      };
    }

    if (cr.status) {
      applyStatusStyle(row.getCell(3), cr.status);
    }
  });

  if (metadata.notes?.trim()) {
    wsSummary.mergeCells(43, 2, 43, 6);
    const nRow = wsSummary.getRow(43);
    nRow.height = 28;
    nRow.getCell(1).value = 'Project Notes';
    nRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT_MUTED } };
    nRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ZEBRA } };
    nRow.getCell(2).value = metadata.notes.trim();
    nRow.getCell(2).font = { name: 'Calibri', size: 9.5, color: { argb: COLORS.TEXT } };
    for (let c = 1; c <= 6; c++) {
      nRow.getCell(c).border = THIN_BORDER;
      nRow.getCell(c).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    }
  }

  // =========================================================================
  // SHEET 2: Pipes Schedule (22 Columns: A through V)
  // =========================================================================
  const s2ColWidths = [
    24, // A: Division
    12, // B: Ref
    28, // C: Name
    8,  // D: Qty
    22, // E: Material
    16, // F: Pipe Size
    10, // G: OD
    10, // H: WT
    10, // I: ID
    12, // J: Roughness
    12, // K: Flow
    11, // L: Length
    11, // M: Velocity
    11, // N: Vel. Check
    12, // O: Reynolds
    13, // P: Regime
    10, // Q: Darcy f
    14, // R: Friction Rate
    11, // S: Rate Check
    14, // T: Unit Pipe dP
    15, // U: Total Pipe dP
    15, // V: Total Pipe Head
  ];
  wsPipes.columns = s2ColWidths.map((width) => ({ width }));
  configureLandscapePrint(wsPipes);

  styleBrandedSheetHeader(
    wsPipes,
    22,
    `PIPES HYDRAULIC SCHEDULE: ${metadata.projectName || 'Untitled'} (${metadata.systemTag || 'CHWP-01'})`,
    `Fluid: ${summary.fluid.label} (ρ = ${densityDisp.toFixed(2)} ${densityUnitLabel(unitSystem)}, μ = ${muCp.toFixed(4)} cP) | Col U = Qty × Unit Pipe ΔP${hasFrozenPipe ? ' (0 for [FROZEN] rows)' : ''}; reconciles 100% with Sheet 1 C20.`,
    {
      logoImageId,
      logoW: metadata.companyLogoWidth,
      logoH: metadata.companyLogoHeight,
      logoColSpan: 3,
      logoBoxWidthPx: 308,
      companyName,
    },
  );

  const s2Headers = [
    'Division',
    'Ref',
    'Name',
    'Qty',
    'Material',
    'Pipe Size',
    `OD (${diamUnit})`,
    `WT (${diamUnit})`,
    `ID (${diamUnit})`,
    `Roughness ε (${roughUnit})`,
    `Flow (${flowUnit})`,
    `Length (${lenUnit})`,
    `Velocity (${velUnit})`,
    'Vel. Check',
    'Reynolds',
    'Regime',
    'Darcy f',
    `Friction Rate (${fricUnit})`,
    'Rate Check',
    `Unit Pipe ΔP (${dpUnit})`,
    `Total Pipe ΔP (${dpUnit})`,
    `Total Pipe Head (${headUnit})`,
  ];
  styleTableHeaderRow(wsPipes, 4, s2Headers);

  let totalPipeQty = 0;
  let totalWeightedLenDisp = 0;

  if (pipeCount === 0) {
    wsPipes.mergeCells(5, 1, 5, 22);
    const emptyRow = wsPipes.getRow(5);
    emptyRow.height = 20;
    emptyRow.getCell(1).value = 'No pipe items defined in this workspace.';
    emptyRow.getCell(1).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.TEXT_MUTED } };
    emptyRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  } else {
    pipeEntries.forEach(({ item: pipe, res, division }, idx) => {
      const r = s2FirstRow + idx;
      const row = wsPipes.getRow(r);
      row.height = 21;
      const isFrozen = res.isFrozen;
      const rowBg = isFrozen ? COLORS.FROZEN_BG : idx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE;

      const lenDisp = lengthToDisplay(pipe.lengthM, unitSystem);
      if (!isFrozen) {
        totalPipeQty += res.quantity;
        totalWeightedLenDisp += res.quantity * lenDisp;
      }

      const values: ExcelJS.CellValue[] = [
        division,
        res.effectiveRef,
        formatFrozenItemName(pipe.name, isFrozen),
        res.quantity,
        formatMaterialShort(pipe.materialId),
        formatPipeSizeExport(pipe.nps, unitSystem),
        diameterToDisplay(res.pipeDim.odMm, unitSystem),
        diameterToDisplay(res.pipeDim.wtMm, unitSystem),
        diameterToDisplay(res.pipeDim.idMm, unitSystem),
        roughnessToDisplay(res.roughnessMm, unitSystem),
        flowToDisplay(pipe.flowM3s, unitSystem, siFlowUnit),
        lenDisp,
        velocityToDisplay(res.velocityMs, unitSystem),
        isFrozen ? '[FROZEN]' : res.velocityCheck.status,
        res.reynolds,
        formatRegimeLabel(res.regime),
        res.darcyF,
        frictionRateToDisplay(res.frictionRatePaPerM, summary.fluid.densityKgM3, unitSystem),
        isFrozen ? '[FROZEN]' : res.frictionRateCheck.status,
        pressureToDisplay(res.unitDpPa, unitSystem, siPressUnit),
        isFrozen
          ? 0
          : {
              formula: `D${r}*T${r}`,
              result: pressureToDisplay(res.totalDpPa, unitSystem, siPressUnit),
            },
        isFrozen
          ? 0
          : {
              formula: `U${r}*${headPerDpExpr}`,
              result: headToDisplay(res.totalHeadM, unitSystem),
            },
      ];

      const numFmts: (string | undefined)[] = [
        undefined,
        undefined,
        undefined,
        '0',
        undefined,
        undefined,
        unitSystem === 'SI' ? '0.0' : '0.000',
        unitSystem === 'SI' ? '0.00' : '0.000',
        unitSystem === 'SI' ? '0.00' : '0.000',
        unitSystem === 'SI' ? '0.00000' : '0.000000',
        '0.00',
        '0.0',
        '0.00',
        undefined,
        '#,##0',
        undefined,
        '0.0000',
        unitSystem === 'SI' ? '0.0' : '0.00',
        undefined,
        dpNumFmt,
        dpNumFmt,
        '0.00',
      ];

      values.forEach((val, cIdx) => {
        const colNum = cIdx + 1;
        const cell = row.getCell(colNum);
        cell.value = val;
        if (numFmts[cIdx]) cell.numFmt = numFmts[cIdx]!;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.border = THIN_BORDER;
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: !isFrozen && (colNum === 2 || colNum === 21 || colNum === 22),
          italic: isFrozen,
          color: { argb: isFrozen ? COLORS.FROZEN_TEXT : COLORS.TEXT },
        };
        const isTextCol = colNum === 1 || colNum === 3 || colNum === 5 || colNum === 6 || colNum === 16;
        const isCenterCol = colNum === 2 || colNum === 4 || colNum === 14 || colNum === 19;
        cell.alignment = {
          vertical: 'middle',
          horizontal: isCenterCol ? 'center' : isTextCol ? 'left' : 'right',
        };
      });

      if (!isFrozen) {
        applyStatusStyle(row.getCell(14), res.velocityCheck.status);
        applyStatusStyle(row.getCell(19), res.frictionRateCheck.status);
      }
    });
  }

  // Sheet 2 TOTAL / PEAK Row
  const tRow = wsPipes.getRow(s2TotalRow);
  tRow.height = 24;

  tRow.getCell(3).value = hasFrozenPipe
    ? 'TOTAL / PEAK (Active Qty-Weighted Pipes)'
    : 'TOTAL / PEAK (Qty-Weighted Pipe Losses)';
  tRow.getCell(4).value =
    pipeCount > 0
      ? hasFrozenPipe
        ? {
            formula: `SUMIF(N${s2FirstRow}:N${s2LastRow},"<>[FROZEN]",D${s2FirstRow}:D${s2LastRow})`,
            result: totalPipeQty,
          }
        : { formula: `SUM(D${s2FirstRow}:D${s2LastRow})`, result: totalPipeQty }
      : 0;
  tRow.getCell(4).numFmt = '0';

  tRow.getCell(12).value =
    pipeCount > 0
      ? hasFrozenPipe
        ? {
            formula: `SUMPRODUCT((N${s2FirstRow}:N${s2LastRow}<>"[FROZEN]")*1,$D$${s2FirstRow}:$D$${s2LastRow},L${s2FirstRow}:L${s2LastRow})`,
            result: totalWeightedLenDisp,
          }
        : {
            formula: `SUMPRODUCT($D$${s2FirstRow}:$D$${s2LastRow},L${s2FirstRow}:L${s2LastRow})`,
            result: totalWeightedLenDisp,
          }
      : 0;
  tRow.getCell(12).numFmt = '0.0';

  tRow.getCell(13).value =
    pipeCount > 0
      ? !hasFrozenPipe
        ? {
            formula: `MAX(M${s2FirstRow}:M${s2LastRow})`,
            result: velocityToDisplay(summary.maxVelocityMs, unitSystem),
          }
        : activePipeRowNums.length > 0
          ? {
              formula: `MAX(${activePipeRowNums.map((rn) => `M${rn}`).join(',')})`,
              result: velocityToDisplay(summary.maxVelocityMs, unitSystem),
            }
          : 0
      : 0;
  tRow.getCell(13).numFmt = '0.00';

  tRow.getCell(14).value = summary.overallLimitStatus;

  tRow.getCell(18).value =
    pipeCount > 0
      ? !hasFrozenPipe
        ? {
            formula: `MAX(R${s2FirstRow}:R${s2LastRow})`,
            result: frictionRateToDisplay(
              summary.maxFrictionRatePaPerM,
              summary.fluid.densityKgM3,
              unitSystem,
            ),
          }
        : activePipeRowNums.length > 0
          ? {
              formula: `MAX(${activePipeRowNums.map((rn) => `R${rn}`).join(',')})`,
              result: frictionRateToDisplay(
                summary.maxFrictionRatePaPerM,
                summary.fluid.densityKgM3,
                unitSystem,
              ),
            }
          : 0
      : 0;
  tRow.getCell(18).numFmt = unitSystem === 'SI' ? '0.0' : '0.00';

  tRow.getCell(20).value = 'Pipe Total ->';

  tRow.getCell(21).value =
    pipeCount > 0
      ? {
          formula: `SUM(U${s2FirstRow}:U${s2LastRow})`,
          result: pressureToDisplay(summary.totalPipeDpPa, unitSystem, siPressUnit),
        }
      : 0;
  tRow.getCell(21).numFmt = dpNumFmt;

  tRow.getCell(22).value =
    pipeCount > 0
      ? {
          formula: `SUM(V${s2FirstRow}:V${s2LastRow})`,
          result: headToDisplay(summary.totalPipeHeadM, unitSystem),
        }
      : 0;
  tRow.getCell(22).numFmt = '0.00';

  for (let c = 1; c <= 22; c++) {
    const cell = tRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.TOTAL_BG } };
    cell.border = TOTAL_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 3 ? 'left' : c === 4 || c === 14 || c === 20 ? 'center' : 'right',
    };
  }
  applyStatusStyle(tRow.getCell(14), summary.overallLimitStatus);

  // =========================================================================
  // SHEET 3: Fittings & Equipment Details (Tables 3A & 3B)
  // =========================================================================
  wsDetails.columns = [
    { width: 24 }, // A: Division
    { width: 11 }, // B: Ref
    { width: 28 }, // C: Name
    { width: 15 }, // D: Linked Pipe
    { width: 18 }, // E: Type / Category
    { width: 15 }, // F: Connection / Mode
    { width: 26 }, // G: Geometry / Input Value
    { width: 15 }, // H: Pipe Size / Flow
    { width: 12 }, // I: Flow / Qty
    { width: 11 }, // J: Qty / Unit dP
    { width: 12 }, // K: f_T / Total dP
    { width: 12 }, // L: L_e/D / Total Head
    { width: 28 }, // M: Unit K (3A) / Notes (3B)
    { width: 12 }, // N: Total K (3A)
    { width: 30 }, // O: Velocity Ref Note (3A)
    { width: 13 }, // P: Unit dP (3A)
    { width: 14 }, // Q: Total dP (3A)
    { width: 14 }, // R: Total Head (3A)
    { width: 20 }, // S: Std Ref (3A)
  ];
  configureLandscapePrint(wsDetails);

  styleBrandedSheetHeader(
    wsDetails,
    19,
    `FITTINGS & EQUIPMENT HYDRAULIC DETAILS: ${metadata.projectName || 'Untitled'} (${metadata.systemTag || 'CHWP-01'})`,
    `Total ΔP = ${state.linkParentChildQuantity ? 'Eff. Qty' : 'Qty'} × Unit ΔP${frozenFittingCount + frozenEquipmentCount > 0 ? ' (0 for [FROZEN] rows)' : ''} | ${formatParentChildLinkStatus(state.linkParentChildQuantity)}; reconciles 100% with Sheet 1 Block C.`,
    {
      logoImageId,
      logoW: metadata.companyLogoWidth,
      logoH: metadata.companyLogoHeight,
      logoColSpan: 3,
      logoBoxWidthPx: 336,
      companyName,
    },
  );

  // Table 3A: Fittings Schedule (19 Columns: A through S)
  styleSectionHeader(wsDetails, 3, 19, 'TABLE 3A - FITTINGS & MINOR LOSSES SCHEDULE (CRANE TP-410)');
  const t3aHeaders = [
    'Division',
    'Ref',
    'Name',
    'Linked Pipe',
    'Type',
    'Connection',
    'Geometry',
    'Pipe Size',
    `Flow (${flowUnit})`,
    state.linkParentChildQuantity ? 'Eff. Qty' : 'Qty',
    'f_T',
    'L_e/D',
    'Unit K',
    'Total K (=J*M)',
    'Velocity Ref / Qty Note',
    `Unit ΔP (${dpUnit})`,
    `Total ΔP (${dpUnit})`,
    `Total Head (${headUnit})`,
    'Std Ref',
  ];
  styleTableHeaderRow(wsDetails, 4, t3aHeaders);

  let curRow = t3aFirstRow;

  if (fittingCount === 0) {
    wsDetails.mergeCells(curRow, 1, curRow, 19);
    const empty = wsDetails.getRow(curRow);
    empty.height = 20;
    empty.getCell(1).value = 'No fittings added to this workspace.';
    empty.getCell(1).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.TEXT_MUTED } };
    empty.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    curRow++;
  } else {
    fittingEntries.forEach(({ item: fit, res: fRes, division }, idx) => {
      const r = curRow++;
      const row = wsDetails.getRow(r);
      row.height = 20;
      const isFrozen = fRes.isFrozen;
      const bg = isFrozen ? COLORS.FROZEN_BG : idx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE;

      const unitDpDisp = pressureToDisplay(fRes.unitDpPa, unitSystem, siPressUnit);
      const totalDpDisp = isFrozen ? 0 : pressureToDisplay(fRes.totalDpPa, unitSystem, siPressUnit);
      const totalHeadDisp = isFrozen ? 0 : headToDisplay(fRes.totalHeadM, unitSystem);

      const refNoteParts: string[] = [fRes.velocityRefNote];
      const qtyLinkNote = formatQuantityLinkNote(
        fRes.quantity,
        fRes.effectiveQuantity,
        fRes.parentQuantityMultiplier,
        fRes.parentRef,
        state.linkParentChildQuantity,
      );
      if (qtyLinkNote) refNoteParts.push(qtyLinkNote);
      if (isFrozen) refNoteParts.push('[FROZEN - excluded from TDH]');

      const vals: ExcelJS.CellValue[] = [
        division,
        fRes.effectiveRef,
        formatFrozenItemName(fit.name, isFrozen),
        formatLinkedPipeLabel(fRes.parentRef),
        formatFittingTypeLabel(fit),
        formatConnectionLabel(fRes.resolvedConnection),
        formatFittingGeometry(fit, fRes, unitSystem),
        formatPipeSizeExport(fRes.resolvedNps, unitSystem),
        flowToDisplay(fRes.resolvedFlowM3s, unitSystem, siFlowUnit),
        fRes.effectiveQuantity,
        fRes.fT,
        fRes.leOverD ?? '-',
        fRes.kRefSection,
        isFrozen ? 0 : { formula: `J${r}*M${r}`, result: fRes.totalK },
        refNoteParts.join(' | '),
        unitDpDisp,
        isFrozen ? 0 : { formula: `J${r}*P${r}`, result: totalDpDisp },
        isFrozen ? 0 : { formula: `Q${r}*${headPerDpExpr}`, result: totalHeadDisp },
        fRes.standardRefId,
      ];

      const fmts: (string | undefined)[] = [
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        '0.00',
        '0',
        '0.000',
        fRes.leOverD !== undefined ? '0' : '@',
        '0.000',
        '0.000',
        undefined,
        dpNumFmt,
        dpNumFmt,
        '0.00',
        undefined,
      ];

      vals.forEach((v, cIdx) => {
        const col = cIdx + 1;
        const cell = row.getCell(col);
        cell.value = v;
        if (fmts[cIdx]) cell.numFmt = fmts[cIdx]!;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = THIN_BORDER;
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: !isFrozen && (col === 2 || col === 17 || col === 18),
          italic: isFrozen,
          color: { argb: isFrozen ? COLORS.FROZEN_TEXT : COLORS.TEXT },
        };
        const isCenter = col === 2 || col === 4 || col === 10 || col === 19 || (col === 12 && fRes.leOverD === undefined);
        const isNumeric = col === 9 || (col >= 11 && col <= 14 && !(col === 12 && fRes.leOverD === undefined)) || (col >= 16 && col <= 18);
        cell.alignment = {
          vertical: 'middle',
          horizontal: isCenter ? 'center' : isNumeric ? 'right' : 'left',
          wrapText: col === 7 || col === 15,
        };
      });
    });
  }

  // Table 3A Grand Total Row
  const t3aTotalRow = wsDetails.getRow(t3aTotalRowIdx);
  t3aTotalRow.height = 23;
  t3aTotalRow.getCell(1).value = 'GRAND TOTAL - FITTINGS & MINOR LOSSES';
  wsDetails.mergeCells(t3aTotalRowIdx, 1, t3aTotalRowIdx, 16);
  t3aTotalRow.getCell(17).value =
    fittingCount > 0
      ? {
          formula: `SUM(Q${t3aFirstRow}:Q${t3aLastDataRow})`,
          result: pressureToDisplay(summary.totalFittingsDpPa, unitSystem, siPressUnit),
        }
      : 0;
  t3aTotalRow.getCell(17).numFmt = dpNumFmt;
  t3aTotalRow.getCell(18).value =
    fittingCount > 0
      ? {
          formula: `SUM(R${t3aFirstRow}:R${t3aLastDataRow})`,
          result: headToDisplay(summary.totalFittingsHeadM, unitSystem),
        }
      : 0;
  t3aTotalRow.getCell(18).numFmt = '0.00';
  t3aTotalRow.getCell(19).value = 'Reconciles Sheet 1 C21';

  for (let c = 1; c <= 19; c++) {
    const cell = t3aTotalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.TOTAL_BG } };
    cell.border = TOTAL_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 1 ? 'left' : c === 19 ? 'center' : 'right',
    };
  }

  // Table 3B: Equipment & Valves Schedule (13 Columns: A through M)
  styleSectionHeader(
    wsDetails,
    t3bSecHeaderRow,
    13,
    'TABLE 3B - EQUIPMENT & VALVES SCHEDULE (DATASHEET ΔP / CV / KV)',
  );
  const t3bHeaders = [
    'Division',
    'Ref',
    'Name',
    'Linked Pipe',
    'Category',
    'Mode',
    'Input Value',
    `Flow (${flowUnit})`,
    state.linkParentChildQuantity ? 'Eff. Qty' : 'Qty',
    `Unit ΔP (${dpUnit})`,
    `Total ΔP (${dpUnit})`,
    `Total Head (${headUnit})`,
    'Notes',
  ];
  styleTableHeaderRow(wsDetails, t3bHeaderRow, t3bHeaders);

  curRow = t3bFirstRow;

  if (equipmentCount === 0) {
    wsDetails.mergeCells(curRow, 1, curRow, 13);
    const empty = wsDetails.getRow(curRow);
    empty.height = 20;
    empty.getCell(1).value = 'No equipment or control/balancing valves added to this workspace.';
    empty.getCell(1).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.TEXT_MUTED } };
    empty.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    curRow++;
  } else {
    equipmentEntries.forEach(({ item: eq, res: eRes, division }, idx) => {
      const r = curRow++;
      const row = wsDetails.getRow(r);
      row.height = 20;
      const isFrozen = eRes.isFrozen;
      const bg = isFrozen ? COLORS.FROZEN_BG : idx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE;

      const noteParts: string[] = [];
      if (isFrozen) {
        noteParts.push('[FROZEN - excluded from TDH]');
      }
      const qtyLinkNote = formatQuantityLinkNote(
        eRes.quantity,
        eRes.effectiveQuantity,
        eRes.parentQuantityMultiplier,
        eRes.parentRef,
        state.linkParentChildQuantity,
      );
      if (qtyLinkNote) {
        noteParts.push(qtyLinkNote);
      }
      if (eq.mode === 'CV' && eRes.equivalentKv !== undefined) {
        noteParts.push(`Eq. Kv=${eRes.equivalentKv.toFixed(2)}`);
      } else if (eq.mode === 'KV' && eRes.equivalentCv !== undefined) {
        noteParts.push(`Eq. Cv=${eRes.equivalentCv.toFixed(2)}`);
      }
      if (eq.notes?.trim()) noteParts.push(eq.notes.trim());
      noteParts.push(`[${eRes.standardRefId}]`);

      const unitDpDisp = pressureToDisplay(eRes.unitDpPa, unitSystem, siPressUnit);
      const totalDpDisp = isFrozen ? 0 : pressureToDisplay(eRes.totalDpPa, unitSystem, siPressUnit);
      const totalHeadDisp = isFrozen ? 0 : headToDisplay(eRes.totalHeadM, unitSystem);

      const vals: ExcelJS.CellValue[] = [
        division,
        eRes.effectiveRef,
        formatFrozenItemName(eq.name, isFrozen),
        formatLinkedPipeLabel(eRes.parentRef),
        formatEquipmentCategoryLabel(eq.category),
        formatEquipmentModeLabel(eq.mode),
        formatEquipmentInputValue(eq, unitSystem, siPressUnit),
        flowToDisplay(eRes.resolvedFlowM3s, unitSystem, siFlowUnit),
        eRes.effectiveQuantity,
        unitDpDisp,
        isFrozen ? 0 : { formula: `I${r}*J${r}`, result: totalDpDisp },
        isFrozen ? 0 : { formula: `K${r}*${headPerDpExpr}`, result: totalHeadDisp },
        noteParts.join(' | '),
      ];

      const fmts: (string | undefined)[] = [
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        '0.00',
        '0',
        dpNumFmt,
        dpNumFmt,
        '0.00',
        undefined,
      ];

      vals.forEach((v, cIdx) => {
        const col = cIdx + 1;
        const cell = row.getCell(col);
        cell.value = v;
        if (fmts[cIdx]) cell.numFmt = fmts[cIdx]!;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = THIN_BORDER;
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: !isFrozen && (col === 2 || col === 11 || col === 12),
          italic: isFrozen,
          color: { argb: isFrozen ? COLORS.FROZEN_TEXT : COLORS.TEXT },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            col === 2 || col === 4 || col === 9
              ? 'center'
              : col === 8 || (col >= 10 && col <= 12)
                ? 'right'
                : 'left',
          wrapText: col === 13,
        };
      });
    });
  }

  // Table 3B Grand Total Row
  const t3bTotalRow = wsDetails.getRow(t3bTotalRowIdx);
  t3bTotalRow.height = 23;
  t3bTotalRow.getCell(1).value = 'GRAND TOTAL - EQUIPMENT & VALVES LOSSES';
  wsDetails.mergeCells(t3bTotalRowIdx, 1, t3bTotalRowIdx, 10);
  t3bTotalRow.getCell(11).value =
    equipmentCount > 0
      ? {
          formula: `SUM(K${t3bFirstRow}:K${t3bLastDataRow})`,
          result: pressureToDisplay(summary.totalEquipmentDpPa, unitSystem, siPressUnit),
        }
      : 0;
  t3bTotalRow.getCell(11).numFmt = dpNumFmt;
  t3bTotalRow.getCell(12).value =
    equipmentCount > 0
      ? {
          formula: `SUM(L${t3bFirstRow}:L${t3bLastDataRow})`,
          result: headToDisplay(summary.totalEquipmentHeadM, unitSystem),
        }
      : 0;
  t3bTotalRow.getCell(12).numFmt = '0.00';
  t3bTotalRow.getCell(13).value = 'Reconciles Sheet 1 C22';

  for (let c = 1; c <= 13; c++) {
    const cell = t3bTotalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.TOTAL_BG } };
    cell.border = TOTAL_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.TEXT } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 1 ? 'left' : c === 13 ? 'center' : 'right',
    };
  }

  // =========================================================================
  // SHEET 4: Standards & References
  // =========================================================================
  wsStandards.columns = [
    { width: 22 },
    { width: 14 },
    { width: 38 },
    { width: 32 },
    { width: 46 },
    { width: 36 },
  ];
  configureLandscapePrint(wsStandards);

  styleBrandedSheetHeader(
    wsStandards,
    6,
    'ENGINEERING STANDARDS, EQUATIONS & TRACEABILITY MATRIX',
    'Authoritative engineering basis for pipe dimensions, water properties, Darcy-Weisbach friction, Crane TP-410 K-factors, Cv/Kv valve sizing, and pump sizing.',
    {
      logoImageId,
      logoW: metadata.companyLogoWidth,
      logoH: metadata.companyLogoHeight,
      logoColSpan: 1,
      logoBoxWidthPx: 252,
      companyName,
    },
  );

  styleSectionHeader(wsStandards, 3, 6, 'TABLE 4A - AUTHORITATIVE STANDARDS & EQUATIONS REGISTRY');
  styleTableHeaderRow(wsStandards, 4, [
    'Ref ID',
    'Status in Calc',
    'Authoritative Standard & Edition',
    'Chapter / Section / Table',
    'Constants & Equations Applied',
    'Where Used in Workbook',
  ]);

  const activeSet = new Set(summary.activeReferenceIds);
  let s4Row = 5;

  STANDARDS_REFERENCES.forEach((ref, idx) => {
    const r = s4Row++;
    const row = wsStandards.getRow(r);
    row.height = 48;
    const bg = idx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE;
    const isActive = activeSet.has(ref.id);

    const vals = [
      ref.id,
      isActive ? 'ACTIVE' : 'Reference',
      `${ref.standardTitle}\n(${ref.edition})`,
      ref.sectionOrTable,
      ref.equationsOrConstants.join('\n'),
      ref.whereUsed.join('\n'),
    ];

    vals.forEach((v, cIdx) => {
      const col = cIdx + 1;
      const cell = row.getCell(col);
      cell.value = v;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = THIN_BORDER;
      cell.font = {
        name: 'Calibri',
        size: 9,
        bold: col === 1 || (col === 2 && isActive),
        color: { argb: col === 2 && isActive ? COLORS.PASS_TEXT : COLORS.TEXT },
      };
      if (col === 2 && isActive) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.PASS_BG } };
      }
      cell.alignment = {
        vertical: 'top',
        horizontal: col === 2 ? 'center' : 'left',
        wrapText: true,
      };
    });
  });

  s4Row++;
  styleSectionHeader(wsStandards, s4Row++, 6, 'TABLE 4B - FIELD-TO-STANDARD TRACEABILITY MATRIX (WHERE USED)');
  const mHeadRow = s4Row++;
  wsStandards.mergeCells(mHeadRow, 5, mHeadRow, 6);
  const mHeaders: [number, string][] = [
    [1, 'Application Area'],
    [2, 'Standard Ref IDs'],
    [3, 'Field / Report Column'],
    [4, 'Basis Summary'],
    [5, 'Engineering Traceability Notes'],
  ];
  const mRowObj = wsStandards.getRow(mHeadRow);
  mRowObj.height = 24;
  mHeaders.forEach(([col, text]) => {
    const cell = mRowObj.getCell(col);
    cell.value = text;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.NAVY } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  });
  for (let c = 1; c <= 6; c++) mRowObj.getCell(c).border = THIN_BORDER;

  WHERE_USED_MATRIX.forEach((m, idx) => {
    const r = s4Row++;
    wsStandards.mergeCells(r, 5, r, 6);
    const row = wsStandards.getRow(r);
    row.height = 28;
    const bg = idx % 2 === 1 ? COLORS.ZEBRA : COLORS.WHITE;

    row.getCell(1).value = m.uiArea;
    row.getCell(2).value = m.standardRefIds.join(', ');
    row.getCell(3).value = m.fieldOrColumn;
    row.getCell(4).value = `${m.standardRefIds.length} standard(s) linked`;
    row.getCell(5).value = m.notes;

    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = THIN_BORDER;
      cell.font = {
        name: 'Calibri',
        size: 9,
        bold: c === 1 || c === 2,
        color: { argb: COLORS.TEXT },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    }
  });

  return wb;
}

/**
 * Generates the 4-sheet `.xlsx` workbook lazily after acquiring a save destination
 * via native Tauri save dialog, File System Access API, or browser download fallback.
 */
export async function exportProjectToExcel(
  state: ProjectState,
  summary: WorkspaceSummaryResult,
): Promise<BinarySaveResult> {
  return saveBinaryFileWithPicker(
    async () => {
      const wb = await buildExcelWorkbook(state, summary);
      const buffer = await wb.xlsx.writeBuffer();
      return new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    },
    buildExportFilename(state, 'xlsx'),
    'xlsx',
  );
}
