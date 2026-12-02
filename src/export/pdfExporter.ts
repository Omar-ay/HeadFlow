import type { jsPDF as JsPdfType } from 'jspdf';
import {
  ASHRAE_VELOCITY_PROFILE_MAP,
  PIPE_MATERIAL_MAP,
  STANDARDS_REFERENCES,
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
import {
  DEFAULT_PDF_EXPORT_OPTIONS,
  type LimitStatus,
  type PdfExportOptions,
  type ProjectState,
  type WorkspaceDividerResult,
  type WorkspaceEquipmentItem,
  type WorkspaceEquipmentResult,
  type WorkspaceFittingItem,
  type WorkspaceFittingResult,
  type WorkspacePipeItem,
  type WorkspacePipeResult,
  type WorkspaceSummaryResult,
} from '../types';
import { fitDimensionsInBox, parseLogoDataUrl } from '../lib/branding';
import { buildExportFilename, triggerBlobDownload } from './download';
import {
  buildItemDivisionMap,
  densityUnitLabel,
  formatConnectionLabel,
  formatEquipmentCategoryLabel,
  formatEquipmentInputValue,
  formatEquipmentModeLabel,
  formatFittingGeometry,
  formatFittingTypeLabel,
  formatLinkedPipeLabel,
  formatMaterialShort,
  formatPipeSizeExport,
  formatRegimeLabel,
  pdfSafeText,
  roughnessUnitLabel,
  tempUnitLabel,
} from './formatters';

type RgbTuple = [number, number, number];

const NAVY: RgbTuple = [15, 23, 42];
const SLATE_DARK: RgbTuple = [30, 41, 59];
const SLATE_MUTED: RgbTuple = [71, 85, 105];
const BORDER_GRAY: RgbTuple = [203, 213, 225];
const ZEBRA_BG: RgbTuple = [248, 250, 252];
const COBALT: RgbTuple = [29, 78, 216];
const COBALT_SOFT: RgbTuple = [239, 246, 255];
const TOTAL_BG: RgbTuple = [226, 232, 240];
const PASS_BG: RgbTuple = [236, 253, 245];
const PASS_TEXT: RgbTuple = [6, 95, 70];
const CAUTION_BG: RgbTuple = [255, 251, 235];
const CAUTION_TEXT: RgbTuple = [146, 64, 14];
const EXCEED_BG: RgbTuple = [255, 241, 242];
const EXCEED_TEXT: RgbTuple = [159, 18, 57];

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN_X = 12;
const MARGIN_TOP = 22;
const MARGIN_BOTTOM = 16;
const CONTENT_W = PAGE_W - 2 * MARGIN_X; // 273 mm

function statusColors(status: LimitStatus): { bg: RgbTuple; fg: RgbTuple } {
  if (status === 'EXCEED') return { bg: EXCEED_BG, fg: EXCEED_TEXT };
  if (status === 'CAUTION') return { bg: CAUTION_BG, fg: CAUTION_TEXT };
  return { bg: PASS_BG, fg: PASS_TEXT };
}

function getLastAutoTableY(doc: JsPdfType, fallback: number): number {
  const maybe = doc as JsPdfType & { lastAutoTable?: { finalY?: number } };
  return maybe.lastAutoTable?.finalY ?? fallback;
}

function drawSectionHeading(doc: JsPdfType, y: number, title: string): number {
  let curY = y;
  if (curY > PAGE_H - MARGIN_BOTTOM - 22) {
    doc.addPage();
    curY = MARGIN_TOP;
  }
  doc.setFillColor(...NAVY);
  doc.rect(MARGIN_X, curY, CONTENT_W, 6.2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(pdfSafeText(title), MARGIN_X + 2.5, curY + 4.3);
  doc.setTextColor(...NAVY);
  return curY + 7.5;
}

/**
 * Builds the landscape A4 engineering calculation sheet PDF document
 * using lazy-loaded `jsPDF` + `jspdf-autotable` v5 functional API.
 *
 * Excludes frozen items completely so all schedules reconcile 100% with Net TDH,
 * and honors every selective section toggle in `PdfExportOptions`.
 */
export async function buildPdfDocument(
  state: ProjectState,
  summary: WorkspaceSummaryResult,
  options?: Partial<PdfExportOptions>,
): Promise<JsPdfType> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const opts: PdfExportOptions = {
    ...DEFAULT_PDF_EXPORT_OPTIONS,
    ...options,
  };

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const { unitSystem, siFlowUnit, metadata, pumpSettings, items } = state;
  const siPressUnit = state.siPressureUnit ?? 'kPa';
  const dpUnit = pressureUnitLabel(unitSystem, siPressUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressUnit);
  const fmtDp = (pa: number): string =>
    pressureToDisplay(pa, unitSystem, siPressUnit).toFixed(dpDecimals);
  const zeroDpStr = (0).toFixed(dpDecimals);

  const headUnit = headUnitLabel(unitSystem);
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const lenUnit = lengthUnitLabel(unitSystem);
  const diamUnit = diameterUnitLabel(unitSystem);
  const velUnit = velocityUnitLabel(unitSystem);
  const fricUnit = frictionRateUnitLabel(unitSystem);
  const roughUnit = roughnessUnitLabel(unitSystem);

  const divisionMap = buildItemDivisionMap(items);
  const resultMap = new Map(summary.items.map((res) => [res.itemId, res]));

  const pipeEntries: Array<{ item: WorkspacePipeItem; res: WorkspacePipeResult; division: string }> = [];
  const fittingEntries: Array<{ item: WorkspaceFittingItem; res: WorkspaceFittingResult; division: string }> = [];
  const equipmentEntries: Array<{ item: WorkspaceEquipmentItem; res: WorkspaceEquipmentResult; division: string }> = [];
  const dividerResults: WorkspaceDividerResult[] = [];

  for (const item of items) {
    const res = resultMap.get(item.id);
    if (!res) continue;
    if (res.kind === 'DIVIDER') {
      dividerResults.push(res);
      continue;
    }
    // Strictly exclude frozen items from PDF export
    if (res.isFrozen) {
      continue;
    }
    const division = divisionMap.get(item.id) ?? '-';
    if (item.kind === 'PIPE' && res.kind === 'PIPE') {
      pipeEntries.push({ item, res, division });
    } else if (item.kind === 'FITTING' && res.kind === 'FITTING') {
      fittingEntries.push({ item, res, division });
    } else if (item.kind === 'EQUIPMENT' && res.kind === 'EQUIPMENT') {
      equipmentEntries.push({ item, res, division });
    }
  }

  const defaultMat = PIPE_MATERIAL_MAP[state.defaultMaterialId];
  const ashraeProfile = ASHRAE_VELOCITY_PROFILE_MAP[pumpSettings.ashraeVelocityProfile];

  const headerProject = pdfSafeText(metadata.projectName || 'HVAC Chilled Water Pump Calculation');
  const headerTag = pdfSafeText(metadata.systemTag || 'CHWP-01');
  const headerDate = pdfSafeText(metadata.dateIso || new Date().toISOString().slice(0, 10));
  const unitBadge =
    unitSystem === 'SI' ? `SI (${siFlowUnit}, ${dpUnit}, m)` : 'US Customary (GPM, psi, ft)';
  const showBranding = opts.includeCompanyBranding !== false;
  const headerCompany = showBranding ? pdfSafeText((metadata.companyName ?? '').trim()) : '';
  const parsedLogo = showBranding ? parseLogoDataUrl(metadata.companyLogoDataUrl) : null;
  const bannerH = parsedLogo || headerCompany ? 16 : 14;

  const drawRunningChrome = (): void => {
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, PAGE_W, bannerH, 'F');

    let titleX = MARGIN_X;
    if (parsedLogo) {
      const { width: drawW, height: drawH } = fitDimensionsInBox(
        metadata.companyLogoWidth,
        metadata.companyLogoHeight,
        36,
        10.2,
      );
      const badgePadX = 1.6;
      const badgeW = drawW + badgePadX * 2;
      const badgeH = 12.0;
      const badgeY = (bannerH - badgeH) / 2;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(MARGIN_X, badgeY, badgeW, badgeH, 1.2, 1.2, 'F');
      doc.addImage(
        parsedLogo.dataUrl,
        parsedLogo.format,
        MARGIN_X + badgePadX,
        badgeY + (badgeH - drawH) / 2,
        drawW,
        drawH,
        'company-logo',
        'FAST',
      );
      titleX = MARGIN_X + badgeW + 3.5;
    }

    const topLineY = bannerH >= 16 ? 6.8 : 6.2;
    const subLineY = bannerH >= 16 ? 12.2 : 11.2;

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(parsedLogo ? 9.5 : 10);
    doc.text('HVAC CHWP HEAD CALCULATION REPORT', titleX, topLineY);

    doc.setTextColor(226, 232, 240);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`${headerProject}  |  Tag: ${headerTag}`, titleX, subLineY);

    if (headerCompany) {
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(headerCompany, PAGE_W - MARGIN_X, topLineY, { align: 'right' });

      doc.setTextColor(203, 213, 225);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(`Date: ${headerDate}  |  Units: ${pdfSafeText(unitBadge)}`, PAGE_W - MARGIN_X, subLineY, {
        align: 'right',
      });
    } else {
      doc.setTextColor(255, 255, 255);
      doc.text(`Date: ${headerDate}  |  Units: ${pdfSafeText(unitBadge)}`, PAGE_W - MARGIN_X, topLineY, {
        align: 'right',
      });
      doc.text('Closed-Loop Index Circuit (dz_net = 0)', PAGE_W - MARGIN_X, subLineY, {
        align: 'right',
      });
    }

    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, PAGE_H - 11.5, PAGE_W - MARGIN_X, PAGE_H - 11.5);
    if (opts.includeReferences) {
      doc.setTextColor(...SLATE_MUTED);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(
        'Basis: ASME B36.10M / B36.19M | ASHRAE Fundamentals Ch. 1, 3 & 22 | ASHRAE S&E Ch. 44 | Crane TP-410 | ANSI/ISA-75.01 / IEC 60534-2-1 | IAPWS-95/2008',
        MARGIN_X,
        PAGE_H - 7,
      );
    } else if (headerCompany) {
      doc.setTextColor(...SLATE_MUTED);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(`Prepared by: ${headerCompany}`, MARGIN_X, PAGE_H - 7);
    }
  };

  let sectionNum = 0;
  const nextSectionTitle = (label: string): string => {
    sectionNum += 1;
    return `${sectionNum}. ${label}`;
  };

  const netHeadStr = `${headToDisplay(summary.netTdhM, unitSystem).toFixed(2)} ${headUnit}`;
  const netDpStr = `${fmtDp(summary.netTdhPa)} ${dpUnit}`;
  const designHeadStr = `${headToDisplay(summary.designTdhM, unitSystem).toFixed(2)} ${headUnit}`;
  const designDpStr = `${fmtDp(summary.designTdhPa)} ${dpUnit}`;
  const designFlowStr = `${flowToDisplay(summary.designFlowM3s, unitSystem, siFlowUnit).toFixed(2)} ${flowUnit}`;
  const secondaryFlowText =
    unitSystem === 'SI'
      ? siFlowUnit === 'L/s'
        ? `= ${(summary.designFlowM3s * 3600).toFixed(2)} m^3/h`
        : `= ${(summary.designFlowM3s * 1000).toFixed(2)} L/s`
      : `= ${(summary.designFlowM3s * 3600).toFixed(2)} m^3/h (${(summary.designFlowM3s * 1000).toFixed(2)} L/s)`;
  const shaftPowerStr = `${powerToDisplay(summary.shaftPowerW, unitSystem).toFixed(2)} ${powerUnitLabel(unitSystem, 'SHAFT')}`;
  const hydPowerStr = `${powerToDisplay(summary.hydraulicPowerW, unitSystem).toFixed(2)} ${powerUnitLabel(unitSystem, 'HYDRAULIC')}`;
  const motorPowerStr = pumpSettings.includeMotorPower
    ? `${powerToDisplay(summary.motorInputPowerW, unitSystem).toFixed(2)} ${powerUnitLabel(unitSystem, 'MOTOR')}`
    : 'Excluded';

  let y = MARGIN_TOP;

  // =========================================================================
  // EXECUTIVE KPI STRIP
  // =========================================================================
  if (opts.includeExecutiveKpis) {
    interface KpiCardSpec {
      title: string;
      primary: string;
      secondary: string;
      accent: RgbTuple;
      fill: RgbTuple;
    }

    const kpiCards: KpiCardSpec[] = [
      {
        title: 'NET TDH (INDEX CIRCUIT)',
        primary: netHeadStr,
        secondary: `${netDpStr}  |  Pipe ${summary.netTdhPa > 0 ? ((summary.totalPipeDpPa / summary.netTdhPa) * 100).toFixed(0) : 0}% / Fit ${summary.netTdhPa > 0 ? ((summary.totalFittingsDpPa / summary.netTdhPa) * 100).toFixed(0) : 0}% / Eq ${summary.netTdhPa > 0 ? ((summary.totalEquipmentDpPa / summary.netTdhPa) * 100).toFixed(0) : 0}%`,
        accent: NAVY,
        fill: ZEBRA_BG,
      },
      {
        title: `DESIGN TDH (+${pumpSettings.safetyFactorPct.toFixed(1)}% SF)`,
        primary: designHeadStr,
        secondary: `${designDpStr}  |  Margin: +${headToDisplay(summary.safetyMarginM, unitSystem).toFixed(2)} ${headUnit}`,
        accent: COBALT,
        fill: COBALT_SOFT,
      },
    ];

    if (opts.includeDesignFlowAndLimits) {
      kpiCards.push({
        title: 'DESIGN FLOW & ASHRAE CH. 22',
        primary: designFlowStr,
        secondary: `Peak v: ${velocityToDisplay(summary.maxVelocityMs, unitSystem).toFixed(2)} ${velUnit}  |  Status: ${summary.overallLimitStatus}`,
        accent: statusColors(summary.overallLimitStatus).fg,
        fill: statusColors(summary.overallLimitStatus).bg,
      });
    }

    if (opts.includePower) {
      kpiCards.push({
        title: `PUMP POWER (eta_p=${pumpSettings.pumpEfficiencyPct}%, eta_m=${pumpSettings.motorEfficiencyPct}%)`,
        primary: `Shaft: ${shaftPowerStr}`,
        secondary: `Hyd: ${hydPowerStr}  |  Motor: ${motorPowerStr}`,
        accent: SLATE_DARK,
        fill: ZEBRA_BG,
      });
    }

    const cardGap = 3;
    const cardW = (CONTENT_W - (kpiCards.length - 1) * cardGap) / kpiCards.length;
    const cardH = 19;

    kpiCards.forEach((card, i) => {
      const x = MARGIN_X + i * (cardW + cardGap);
      doc.setFillColor(...card.fill);
      doc.setDrawColor(...BORDER_GRAY);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

      doc.setFillColor(...card.accent);
      doc.rect(x, y, 1.6, cardH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(pdfSafeText(card.title), x + 3.5, y + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...card.accent);
      doc.text(pdfSafeText(card.primary), x + 3.5, y + 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...SLATE_DARK);
      doc.text(pdfSafeText(card.secondary), x + 3.5, y + 16.5);
    });

    y += cardH + 4;
  }

  // =========================================================================
  // PROJECT BASIS & FLUID PROPERTIES
  // =========================================================================
  if (opts.includeProjectBasis) {
    y = drawSectionHeading(doc, y, nextSectionTitle('PROJECT BASIS & FLUID PROPERTIES'));

    const densityDisp = densityToDisplay(summary.fluid.densityKgM3, unitSystem);
    const muCp = summary.fluid.dynamicViscosityPaS * 1000;
    const tempDisplayStr =
      summary.fluid.mode === 'PURE_WATER' && summary.fluid.temperatureC !== undefined
        ? `${tempToDisplay(summary.fluid.temperatureC, unitSystem).toFixed(1)} ${tempUnitLabel(unitSystem)}`
        : 'Custom Fluid';

    const thirdRowRightLabel = opts.includeDesignFlowAndLimits
      ? 'ASHRAE Profile'
      : 'Circuit Scope';
    const thirdRowRightValue = opts.includeDesignFlowAndLimits
      ? pdfSafeText(ashraeProfile.shortLabel)
      : `${pipeEntries.length} Pipe(s) | ${fittingEntries.length} Fit. | ${equipmentEntries.length} Equip.`;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 1.8,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
      },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: ZEBRA_BG, cellWidth: 34, textColor: SLATE_MUTED },
        1: { cellWidth: 57 },
        2: { fontStyle: 'bold', fillColor: ZEBRA_BG, cellWidth: 36, textColor: SLATE_MUTED },
        3: { cellWidth: 55 },
        4: { fontStyle: 'bold', fillColor: ZEBRA_BG, cellWidth: 36, textColor: SLATE_MUTED },
        5: { cellWidth: 55 },
      },
      body: [
        [
          'Project Name',
          pdfSafeText(metadata.projectName || '-'),
          'Fluid Medium',
          pdfSafeText(summary.fluid.label),
          'Default Material',
          pdfSafeText(defaultMat.shortName),
        ],
        [
          'Project No. / Tag',
          pdfSafeText(`${metadata.projectNumber || '-'} / ${metadata.systemTag || '-'}`),
          'Temp / Density',
          pdfSafeText(
            `${tempDisplayStr} | ${densityDisp.toFixed(unitSystem === 'SI' ? 2 : 3)} ${densityUnitLabel(unitSystem)}`,
          ),
          'Default Roughness',
          pdfSafeText(
            `${roughnessToDisplay(defaultMat.roughnessMm, unitSystem).toFixed(unitSystem === 'SI' ? 5 : 6)} ${roughUnit}`,
          ),
        ],
        [
          'Client / Engineer',
          pdfSafeText(`${metadata.client || '-'} / ${metadata.engineer || '-'}`),
          'Viscosity / SG',
          pdfSafeText(
            `mu=${muCp.toFixed(4)} cP | nu=${summary.fluid.kinematicViscosityM2S.toExponential(3)} m^2/s | SG=${summary.fluid.specificGravity.toFixed(4)}`,
          ),
          thirdRowRightLabel,
          thirdRowRightValue,
        ],
        ...(headerCompany
          ? [
              [
                'Prepared By',
                headerCompany,
                'Calculation Date',
                headerDate,
                'Circuit Basis',
                'Closed-Loop (dz_net = 0)',
              ],
            ]
          : []),
      ],
    });

    y = getLastAutoTableY(doc, y + 20) + 4;
  }

  // =========================================================================
  // DIVISION SUBTOTALS (WHEN DIVIDERS EXIST)
  // =========================================================================
  if (opts.includeDivisions && dividerResults.length > 0) {
    y = drawSectionHeading(doc, y, nextSectionTitle('WORKSPACE DIVISIONS SUBTOTALS'));

    const divRows = dividerResults.map((div) => {
      const share =
        summary.netTdhPa > 0 ? `${((div.subtotalDpPa / summary.netTdhPa) * 100).toFixed(1)}%` : '0.0%';
      return [
        pdfSafeText(div.title || 'Division'),
        String(div.itemCount),
        fmtDp(div.subtotalDpPa),
        headToDisplay(div.subtotalHeadM, unitSystem).toFixed(2),
        share,
      ];
    });

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      head: [
        [
          'Workspace Division (Section Divider)',
          'Items',
          `Division dP (${dpUnit})`,
          `Division Head (${headUnit})`,
          '% of Net TDH',
        ],
      ],
      body: divRows,
      styles: {
        font: 'helvetica',
        fontSize: 7,
        cellPadding: 1.5,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: ZEBRA_BG },
      columnStyles: {
        0: { cellWidth: 145, fontStyle: 'bold' },
        1: { halign: 'center', cellWidth: 22 },
        2: { halign: 'right', cellWidth: 36, fontStyle: 'bold' },
        3: { halign: 'right', cellWidth: 36, fontStyle: 'bold' },
        4: { halign: 'right', cellWidth: 34 },
      },
    });

    y = getLastAutoTableY(doc, y + 16) + 4;
  }

  // =========================================================================
  // PIPES HYDRAULIC SCHEDULE
  // =========================================================================
  if (opts.includePipes) {
    y = drawSectionHeading(doc, y, nextSectionTitle('PIPES HYDRAULIC SCHEDULE (STRAIGHT PIPE FRICTION)'));

    const showLimitsCol = opts.includeDesignFlowAndLimits;

    const pipeBodyRows = pipeEntries.map(({ item: pipe, res, division }) => {
      const worstStatus: LimitStatus =
        res.velocityCheck.status === 'EXCEED' || res.frictionRateCheck.status === 'EXCEED'
          ? 'EXCEED'
          : res.velocityCheck.status === 'CAUTION' || res.frictionRateCheck.status === 'CAUTION'
            ? 'CAUTION'
            : 'PASS';

      const baseRow = [
        pdfSafeText(division),
        pdfSafeText(res.effectiveRef),
        pdfSafeText(pipe.name),
        String(res.quantity),
        pdfSafeText(formatMaterialShort(pipe.materialId)),
        pdfSafeText(formatPipeSizeExport(pipe.nps, unitSystem)),
        diameterToDisplay(res.pipeDim.idMm, unitSystem).toFixed(unitSystem === 'SI' ? 2 : 3),
        flowToDisplay(pipe.flowM3s, unitSystem, siFlowUnit).toFixed(2),
        lengthToDisplay(pipe.lengthM, unitSystem).toFixed(1),
        velocityToDisplay(res.velocityMs, unitSystem).toFixed(2),
        `${Math.round(res.reynolds).toLocaleString('en-US')}\n${formatRegimeLabel(res.regime)}`,
        res.darcyF.toFixed(4),
        frictionRateToDisplay(
          res.frictionRatePaPerM,
          summary.fluid.densityKgM3,
          unitSystem,
        ).toFixed(unitSystem === 'SI' ? 1 : 2),
        fmtDp(res.unitDpPa),
        fmtDp(res.totalDpPa),
        headToDisplay(res.totalHeadM, unitSystem).toFixed(2),
      ];

      if (showLimitsCol) {
        baseRow.push(worstStatus);
      }
      return baseRow;
    });

    const totalPipeQty = pipeEntries.reduce((acc, p) => acc + p.res.quantity, 0);
    const totalWeightedLen = pipeEntries.reduce(
      (acc, p) => acc + p.res.quantity * lengthToDisplay(p.item.lengthM, unitSystem),
      0,
    );

    const pipeHeaders = [
      'Division',
      'Ref',
      'Pipe Name / Tag',
      'Qty',
      'Material',
      'Pipe Size',
      `ID\n(${diamUnit})`,
      `Flow\n(${pdfSafeText(flowUnit)})`,
      `Len\n(${lenUnit})`,
      `Vel\n(${velUnit})`,
      'Re /\nRegime',
      'Darcy\nf',
      `Rate\n(${fricUnit})`,
      `Unit dP\n(${dpUnit})`,
      `Total dP\n(${dpUnit})`,
      `Total Hd\n(${headUnit})`,
    ];
    if (showLimitsCol) {
      pipeHeaders.push('ASHRAE');
    }

    const emptyPipeRow = [
      '-',
      '-',
      'No pipe items defined.',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      zeroDpStr,
      '0.00',
    ];
    if (showLimitsCol) {
      emptyPipeRow.push('-');
    }

    const pipeFootRow = [
      '',
      '',
      showLimitsCol ? 'TOTAL / PEAK (Qty-Weighted Pipes)' : 'TOTAL (Qty-Weighted Pipes)',
      String(totalPipeQty),
      '',
      '',
      '',
      '',
      totalWeightedLen.toFixed(1),
      showLimitsCol ? velocityToDisplay(summary.maxVelocityMs, unitSystem).toFixed(2) : '',
      '',
      '',
      showLimitsCol
        ? frictionRateToDisplay(
            summary.maxFrictionRatePaPerM,
            summary.fluid.densityKgM3,
            unitSystem,
          ).toFixed(unitSystem === 'SI' ? 1 : 2)
        : '',
      '',
      fmtDp(summary.totalPipeDpPa),
      headToDisplay(summary.totalPipeHeadM, unitSystem).toFixed(2),
    ];
    if (showLimitsCol) {
      pipeFootRow.push(summary.overallLimitStatus);
    }

    const pipeColumnStyles: Record<number, { halign?: 'left' | 'center' | 'right'; fontStyle?: 'bold' | 'normal'; cellWidth: number }> = showLimitsCol
      ? {
          0: { halign: 'left', cellWidth: 20 },
          1: { halign: 'center', fontStyle: 'bold', cellWidth: 13 },
          2: { halign: 'left', cellWidth: 32 },
          3: { halign: 'center', cellWidth: 8 },
          4: { halign: 'left', cellWidth: 27 },
          5: { halign: 'left', cellWidth: 22 },
          6: { halign: 'right', cellWidth: 12 },
          7: { halign: 'right', cellWidth: 13 },
          8: { halign: 'right', cellWidth: 12 },
          9: { halign: 'right', cellWidth: 12 },
          10: { halign: 'right', cellWidth: 18 },
          11: { halign: 'right', cellWidth: 11 },
          12: { halign: 'right', cellWidth: 14 },
          13: { halign: 'right', cellWidth: 14 },
          14: { halign: 'right', fontStyle: 'bold', cellWidth: 15 },
          15: { halign: 'right', fontStyle: 'bold', cellWidth: 14 },
          16: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
        }
      : {
          0: { halign: 'left', cellWidth: 26 },
          1: { halign: 'center', fontStyle: 'bold', cellWidth: 13 },
          2: { halign: 'left', cellWidth: 42 },
          3: { halign: 'center', cellWidth: 8 },
          4: { halign: 'left', cellWidth: 27 },
          5: { halign: 'left', cellWidth: 22 },
          6: { halign: 'right', cellWidth: 12 },
          7: { halign: 'right', cellWidth: 13 },
          8: { halign: 'right', cellWidth: 12 },
          9: { halign: 'right', cellWidth: 12 },
          10: { halign: 'right', cellWidth: 18 },
          11: { halign: 'right', cellWidth: 11 },
          12: { halign: 'right', cellWidth: 14 },
          13: { halign: 'right', cellWidth: 14 },
          14: { halign: 'right', fontStyle: 'bold', cellWidth: 15 },
          15: { halign: 'right', fontStyle: 'bold', cellWidth: 14 },
        };

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      head: [pipeHeaders],
      body: pipeBodyRows.length > 0 ? pipeBodyRows : [emptyPipeRow],
      foot: [pipeFootRow],
      styles: {
        font: 'helvetica',
        fontSize: 6.6,
        cellPadding: 1.3,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
        valign: 'middle',
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 6.4,
      },
      footStyles: {
        fillColor: TOTAL_BG,
        textColor: NAVY,
        fontStyle: 'bold',
        halign: 'right',
      },
      alternateRowStyles: {
        fillColor: ZEBRA_BG,
      },
      columnStyles: pipeColumnStyles,
      didParseCell: (data) => {
        if (data.section === 'foot' && data.column.index === 2) {
          data.cell.styles.halign = 'left';
        }
        if (data.section === 'foot' && data.column.index === 3) {
          data.cell.styles.halign = 'center';
        }
        if (
          showLimitsCol &&
          (data.section === 'body' || data.section === 'foot') &&
          data.column.index === 16
        ) {
          const val = String(data.cell.raw ?? '') as LimitStatus;
          if (val === 'PASS' || val === 'CAUTION' || val === 'EXCEED') {
            const c = statusColors(val);
            data.cell.styles.fillColor = c.bg;
            data.cell.styles.textColor = c.fg;
            data.cell.styles.halign = 'center';
          }
        }
      },
    });

    y = getLastAutoTableY(doc, y + 30) + 5;
  }

  // =========================================================================
  // FITTINGS & MINOR LOSSES SCHEDULE
  // =========================================================================
  if (opts.includeFittings) {
    y = drawSectionHeading(doc, y, nextSectionTitle('FITTINGS & MINOR LOSSES SCHEDULE (CRANE TP-410)'));

    const fitRows = fittingEntries.map(({ item: fit, res: fRes, division }) => [
      pdfSafeText(division),
      pdfSafeText(fRes.effectiveRef),
      pdfSafeText(fit.name),
      pdfSafeText(formatLinkedPipeLabel(fRes.parentRef)),
      pdfSafeText(formatFittingTypeLabel(fit)),
      pdfSafeText(formatConnectionLabel(fRes.resolvedConnection)),
      pdfSafeText(formatFittingGeometry(fit, fRes, unitSystem)),
      pdfSafeText(formatPipeSizeExport(fRes.resolvedNps, unitSystem)),
      String(fRes.effectiveQuantity),
      fRes.kRefSection.toFixed(3),
      fRes.totalK.toFixed(3),
      fmtDp(fRes.unitDpPa),
      fmtDp(fRes.totalDpPa),
      headToDisplay(fRes.totalHeadM, unitSystem).toFixed(2),
      pdfSafeText(fRes.standardRefId),
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      head: [
        [
          'Division',
          'Ref',
          'Fitting Name / Tag',
          'Linked Pipe',
          'Type',
          'Connection',
          'Geometry',
          'Pipe Size',
          'Qty',
          'Unit K',
          'Total K',
          `Unit dP\n(${dpUnit})`,
          `Total dP\n(${dpUnit})`,
          `Total Hd\n(${headUnit})`,
          'Std Ref',
        ],
      ],
      body:
        fitRows.length > 0
          ? fitRows
          : [['-', '-', 'No fittings defined in this workspace.', '-', '-', '-', '-', '-', '-', '-', '-', '-', zeroDpStr, '0.00', '-']],
      foot: [
        [
          'GRAND TOTAL - FITTINGS & MINOR LOSSES (Qty x Unit dP)',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          fmtDp(summary.totalFittingsDpPa),
          headToDisplay(summary.totalFittingsHeadM, unitSystem).toFixed(2),
          '',
        ],
      ],
      styles: {
        font: 'helvetica',
        fontSize: 6.5,
        cellPadding: 1.3,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
      },
      footStyles: {
        fillColor: TOTAL_BG,
        textColor: NAVY,
        fontStyle: 'bold',
        halign: 'right',
      },
      alternateRowStyles: { fillColor: ZEBRA_BG },
      columnStyles: {
        0: { cellWidth: 23 },
        1: { halign: 'center', fontStyle: 'bold', cellWidth: 12 },
        2: { cellWidth: 32 },
        3: { halign: 'center', cellWidth: 18 },
        4: { cellWidth: 22 },
        5: { cellWidth: 19 },
        6: { cellWidth: 28 },
        7: { cellWidth: 19 },
        8: { halign: 'center', cellWidth: 12 },
        9: { halign: 'right', cellWidth: 13 },
        10: { halign: 'right', cellWidth: 13 },
        11: { halign: 'right', cellWidth: 14 },
        12: { halign: 'right', fontStyle: 'bold', cellWidth: 15 },
        13: { halign: 'right', fontStyle: 'bold', cellWidth: 15 },
        14: { halign: 'center', cellWidth: 18 },
      },
      didParseCell: (data) => {
        if (data.section === 'foot' && data.column.index === 0) {
          data.cell.colSpan = 12;
          data.cell.styles.halign = 'left';
        }
      },
    });

    y = getLastAutoTableY(doc, y + 25) + 5;
  }

  // =========================================================================
  // EQUIPMENT & VALVES SCHEDULE
  // =========================================================================
  if (opts.includeEquipment) {
    y = drawSectionHeading(doc, y, nextSectionTitle('EQUIPMENT & VALVES SCHEDULE (DATASHEET dP / Cv / Kv)'));

    const eqRows = equipmentEntries.map(({ item: eq, res: eRes, division }) => {
      const modeAndInput = `${formatEquipmentModeLabel(eq.mode)}: ${formatEquipmentInputValue(eq, unitSystem, siPressUnit)}`;
      const notesBits: string[] = [];
      if (eq.mode === 'CV' && eRes.equivalentKv !== undefined) {
        notesBits.push(`Kv=${eRes.equivalentKv.toFixed(2)}`);
      } else if (eq.mode === 'KV' && eRes.equivalentCv !== undefined) {
        notesBits.push(`Cv=${eRes.equivalentCv.toFixed(2)}`);
      }
      if (eq.notes?.trim()) notesBits.push(eq.notes.trim());

      return [
        pdfSafeText(division),
        pdfSafeText(eRes.effectiveRef),
        pdfSafeText(eq.name),
        pdfSafeText(formatLinkedPipeLabel(eRes.parentRef)),
        pdfSafeText(formatEquipmentCategoryLabel(eq.category)),
        pdfSafeText(modeAndInput),
        flowToDisplay(eRes.resolvedFlowM3s, unitSystem, siFlowUnit).toFixed(2),
        String(eRes.effectiveQuantity),
        fmtDp(eRes.unitDpPa),
        fmtDp(eRes.totalDpPa),
        headToDisplay(eRes.totalHeadM, unitSystem).toFixed(2),
        pdfSafeText(notesBits.join(' | ') || '-'),
      ];
    });

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      head: [
        [
          'Division',
          'Ref',
          'Equipment Name / Tag',
          'Linked Pipe',
          'Category',
          'Mode & Input',
          `Flow\n(${pdfSafeText(flowUnit)})`,
          'Qty',
          `Unit dP\n(${dpUnit})`,
          `Total dP\n(${dpUnit})`,
          `Total Hd\n(${headUnit})`,
          'Notes / Equivalent Cv-Kv',
        ],
      ],
      body:
        eqRows.length > 0
          ? eqRows
          : [['-', '-', 'No equipment or control/balancing valves defined.', '-', '-', '-', '-', '-', '-', zeroDpStr, '0.00', '-']],
      foot: [
        [
          'GRAND TOTAL - EQUIPMENT & VALVES LOSSES (Qty x Unit dP)',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          fmtDp(summary.totalEquipmentDpPa),
          headToDisplay(summary.totalEquipmentHeadM, unitSystem).toFixed(2),
          '',
        ],
      ],
      styles: {
        font: 'helvetica',
        fontSize: 6.6,
        cellPadding: 1.3,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
      },
      footStyles: {
        fillColor: TOTAL_BG,
        textColor: NAVY,
        fontStyle: 'bold',
        halign: 'right',
      },
      alternateRowStyles: { fillColor: ZEBRA_BG },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { halign: 'center', fontStyle: 'bold', cellWidth: 12 },
        2: { cellWidth: 36 },
        3: { halign: 'center', cellWidth: 18 },
        4: { cellWidth: 22 },
        5: { cellWidth: 34 },
        6: { halign: 'right', cellWidth: 15 },
        7: { halign: 'center', cellWidth: 12 },
        8: { halign: 'right', cellWidth: 17 },
        9: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
        10: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
        11: { cellWidth: 46 },
      },
      didParseCell: (data) => {
        if (data.section === 'foot' && data.column.index === 0) {
          data.cell.colSpan = 9;
          data.cell.styles.halign = 'left';
        }
      },
    });

    y = getLastAutoTableY(doc, y + 25) + 5;
  }

  // =========================================================================
  // DESIGN FLOW & ASHRAE CH. 22 LIMIT COMPLIANCE
  // =========================================================================
  if (opts.includeDesignFlowAndLimits) {
    y = drawSectionHeading(doc, y, nextSectionTitle('DESIGN FLOW & ASHRAE CH. 22 LIMIT COMPLIANCE'));

    const exceedPipes = pipeEntries
      .filter(
        (p) =>
          p.res.velocityCheck.status === 'EXCEED' || p.res.frictionRateCheck.status === 'EXCEED',
      )
      .map((p) => `${p.res.effectiveRef} (${p.item.name})`);
    const cautionPipes = pipeEntries
      .filter(
        (p) =>
          p.res.velocityCheck.status === 'CAUTION' || p.res.frictionRateCheck.status === 'CAUTION',
      )
      .map((p) => `${p.res.effectiveRef} (${p.item.name})`);
    const complianceNote =
      exceedPipes.length > 0
        ? `Exceeds limits in: ${exceedPipes.join(', ')}`
        : cautionPipes.length > 0
          ? `Advisory/Caution in: ${cautionPipes.join(', ')}`
          : 'All pipes within ASHRAE Fundamentals Ch. 22 velocity and friction rate limits.';

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      head: [['Design Parameter', 'Calculated Value', 'Profile / Reference', 'Engineering Basis / Limit']],
      body: [
        [
          'Design Pump Flow (Q)',
          pdfSafeText(designFlowStr),
          'Index Circuit Flow',
          pdfSafeText(secondaryFlowText),
        ],
        [
          'Peak Circuit Velocity',
          `${velocityToDisplay(summary.maxVelocityMs, unitSystem).toFixed(2)} ${velUnit}`,
          pdfSafeText(ashraeProfile.shortLabel),
          'ASHRAE Ch. 22 (NPS <= 2" capped at 1.2 m/s / 4.0 ft/s)',
        ],
        [
          'Peak Friction Loss Rate',
          `${frictionRateToDisplay(summary.maxFrictionRatePaPerM, summary.fluid.densityKgM3, unitSystem).toFixed(unitSystem === 'SI' ? 1 : 2)} ${fricUnit}`,
          'Max Pipe Rate',
          'ASHRAE Ch. 22 max: 400 Pa/m (4.00 ft/100 ft) for pipes > DN 50 (2")',
        ],
        [
          'Overall ASHRAE Ch. 22 Status',
          summary.overallLimitStatus,
          pdfSafeText(ashraeProfile.shortLabel),
          pdfSafeText(complianceNote),
        ],
      ],
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: 1.7,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: ZEBRA_BG },
      columnStyles: {
        0: { cellWidth: 66, fontStyle: 'bold' },
        1: { halign: 'right', fontStyle: 'bold', cellWidth: 42 },
        2: { halign: 'center', cellWidth: 48 },
        3: { cellWidth: 117, textColor: SLATE_MUTED },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === 3 && data.column.index === 1) {
          const c = statusColors(summary.overallLimitStatus);
          data.cell.styles.fillColor = c.bg;
          data.cell.styles.textColor = c.fg;
          data.cell.styles.halign = 'center';
        }
      },
    });

    y = getLastAutoTableY(doc, y + 24) + 5;
  }

  // =========================================================================
  // TOTAL DYNAMIC HEAD (TDH) & PUMP POWER SUMMARY
  // =========================================================================
  if (opts.includeTdhSummary || opts.includePower) {
    const pipePct =
      summary.netTdhPa > 0 ? `${((summary.totalPipeDpPa / summary.netTdhPa) * 100).toFixed(1)}%` : '0.0%';
    const fitPct =
      summary.netTdhPa > 0 ? `${((summary.totalFittingsDpPa / summary.netTdhPa) * 100).toFixed(1)}%` : '0.0%';
    const eqPct =
      summary.netTdhPa > 0 ? `${((summary.totalEquipmentDpPa / summary.netTdhPa) * 100).toFixed(1)}%` : '0.0%';

    const powerFirstRow: [string, string, string] = opts.includeDesignFlowAndLimits
      ? ['Design Pump Flow (Q)', pdfSafeText(designFlowStr), pdfSafeText(secondaryFlowText)]
      : ['Design Total Dynamic Head (H_des)', pdfSafeText(designHeadStr), pdfSafeText(`Duty point (${designDpStr})`)];

    const powerRows: [string, string, string][] = [
      powerFirstRow,
      ['Pump Efficiency (eta_p)', `${pumpSettings.pumpEfficiencyPct.toFixed(1)} %`, 'ASHRAE S&E Ch. 44 centrifugal pump'],
      [
        'Motor Efficiency (eta_m)',
        `${pumpSettings.motorEfficiencyPct.toFixed(1)} %`,
        pumpSettings.includeMotorPower ? 'Included in electrical input' : 'Excluded by setting',
      ],
      ['Hydraulic (Water) Power (P_hyd)', pdfSafeText(hydPowerStr), 'P_hyd = Q * dP_design = rho * g * Q * H_des'],
      ['Pump Shaft / Brake Power (P_shaft)', pdfSafeText(shaftPowerStr), 'P_shaft = P_hyd / eta_p'],
      [
        'Motor Electrical Input (P_elec)',
        pdfSafeText(motorPowerStr),
        pumpSettings.includeMotorPower
          ? unitSystem === 'US'
            ? `P_elec = P_shaft / eta_m (${(summary.motorInputPowerW / 1000).toFixed(3)} kW)`
            : 'P_elec = P_shaft / eta_m'
          : 'Motor electrical power excluded',
      ],
    ];

    const tdhRows: [string, string, string, string, string][] = [
      [
        'Straight Pipe Friction (Qty-Weighted)',
        fmtDp(summary.totalPipeDpPa),
        headToDisplay(summary.totalPipeHeadM, unitSystem).toFixed(2),
        pipePct,
        'Darcy-Weisbach pipe losses across active sections',
      ],
      [
        'Fittings & Minor Losses (Qty-Weighted)',
        fmtDp(summary.totalFittingsDpPa),
        headToDisplay(summary.totalFittingsHeadM, unitSystem).toFixed(2),
        fitPct,
        'Crane TP-410 minor loss K-factors',
      ],
      [
        'Equipment & Valves (Qty-Weighted)',
        fmtDp(summary.totalEquipmentDpPa),
        headToDisplay(summary.totalEquipmentHeadM, unitSystem).toFixed(2),
        eqPct,
        'Datasheet dP and Cv/Kv valve losses',
      ],
      [
        'NET TOTAL DYNAMIC HEAD (NET TDH)',
        netDpStr,
        netHeadStr,
        '100.0%',
        'Closed-loop index circuit total (dz_net = 0)',
      ],
      [
        `Design Safety Margin (${pumpSettings.safetyFactorPct.toFixed(1)}%)`,
        fmtDp(summary.safetyMarginPa),
        headToDisplay(summary.safetyMarginM, unitSystem).toFixed(2),
        `+${pumpSettings.safetyFactorPct.toFixed(1)}%`,
        'Design margin = Net TDH * Safety Factor %',
      ],
      [
        'DESIGN TOTAL DYNAMIC HEAD (DUTY POINT)',
        designDpStr,
        designHeadStr,
        `${(100 + pumpSettings.safetyFactorPct).toFixed(1)}%`,
        'Pump selection duty point (= Net TDH + Margin)',
      ],
    ];

    if (opts.includeTdhSummary && opts.includePower) {
      y = drawSectionHeading(doc, y, nextSectionTitle('TOTAL DYNAMIC HEAD (TDH) & PUMP POWER SUMMARY'));

      const combinedBody = tdhRows.map((tRow, idx) => [
        tRow[0],
        tRow[1],
        tRow[2],
        tRow[3],
        powerRows[idx][0],
        powerRows[idx][1],
        powerRows[idx][2],
      ]);

      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
        theme: 'grid',
        head: [
          [
            'Head Loss Component',
            `dP (${dpUnit})`,
            `Head (${headUnit})`,
            '% Net',
            'Pump Power Sizing (ASHRAE Ch. 44)',
            'Result',
            'Equation / Notes',
          ],
        ],
        body: combinedBody,
        styles: {
          font: 'helvetica',
          fontSize: 7.2,
          cellPadding: 1.8,
          lineColor: BORDER_GRAY,
          lineWidth: 0.2,
          textColor: NAVY,
        },
        headStyles: {
          fillColor: SLATE_DARK,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 58 },
          1: { halign: 'right', cellWidth: 23 },
          2: { halign: 'right', cellWidth: 23 },
          3: { halign: 'right', cellWidth: 16 },
          4: { cellWidth: 55 },
          5: { halign: 'right', fontStyle: 'bold', cellWidth: 32 },
          6: { cellWidth: 66, textColor: SLATE_MUTED },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && (data.row.index === 3 || data.row.index === 5)) {
            data.cell.styles.fillColor = data.row.index === 5 ? COBALT_SOFT : TOTAL_BG;
            data.cell.styles.fontStyle = 'bold';
          }
        },
      });
    } else if (opts.includeTdhSummary) {
      y = drawSectionHeading(doc, y, nextSectionTitle('TOTAL DYNAMIC HEAD (TDH) & SAFETY FACTOR SUMMARY'));

      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
        theme: 'grid',
        head: [['Head Loss Component', `dP (${dpUnit})`, `Head (${headUnit})`, '% Net', 'Engineering Basis']],
        body: tdhRows,
        styles: {
          font: 'helvetica',
          fontSize: 7.4,
          cellPadding: 1.8,
          lineColor: BORDER_GRAY,
          lineWidth: 0.2,
          textColor: NAVY,
        },
        headStyles: {
          fillColor: SLATE_DARK,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 92 },
          1: { halign: 'right', cellWidth: 34 },
          2: { halign: 'right', cellWidth: 34 },
          3: { halign: 'right', cellWidth: 24 },
          4: { cellWidth: 89, textColor: SLATE_MUTED },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && (data.row.index === 3 || data.row.index === 5)) {
            data.cell.styles.fillColor = data.row.index === 5 ? COBALT_SOFT : TOTAL_BG;
            data.cell.styles.fontStyle = 'bold';
          }
        },
      });
    } else {
      y = drawSectionHeading(doc, y, nextSectionTitle('PUMP POWER SIZING SUMMARY (ASHRAE CH. 44)'));

      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
        theme: 'grid',
        head: [['Pump Power Sizing Parameter', 'Result', 'Equation / Notes']],
        body: powerRows,
        styles: {
          font: 'helvetica',
          fontSize: 7.4,
          cellPadding: 1.8,
          lineColor: BORDER_GRAY,
          lineWidth: 0.2,
          textColor: NAVY,
        },
        headStyles: {
          fillColor: SLATE_DARK,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 96 },
          1: { halign: 'right', fontStyle: 'bold', cellWidth: 52 },
          2: { cellWidth: 125, textColor: SLATE_MUTED },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && (data.row.index === 4 || data.row.index === 5)) {
            data.cell.styles.fillColor = data.row.index === 5 ? COBALT_SOFT : TOTAL_BG;
            data.cell.styles.fontStyle = 'bold';
          }
        },
      });
    }

    y = getLastAutoTableY(doc, y + 36) + 5;
  }

  // =========================================================================
  // STANDARDS, EQUATIONS & REFERENCE CITATIONS
  // =========================================================================
  if (opts.includeReferences) {
    y = drawSectionHeading(
      doc,
      y,
      nextSectionTitle('AUTHORITATIVE STANDARDS, EQUATIONS & REFERENCE CITATIONS'),
    );

    const activeSet = new Set(summary.activeReferenceIds);
    const stdRows = STANDARDS_REFERENCES.map((ref) => [
      pdfSafeText(ref.id),
      activeSet.has(ref.id) ? 'ACTIVE' : 'Ref.',
      pdfSafeText(`${ref.standardTitle} (${ref.edition})\n${ref.sectionOrTable}`),
      pdfSafeText(ref.equationsOrConstants.join(' ; ')),
      pdfSafeText(ref.whereUsed.join(' ; ')),
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: MARGIN_BOTTOM },
      theme: 'grid',
      head: [['Ref ID', 'Use', 'Authoritative Standard & Section', 'Equations & Constants Applied', 'Where Used']],
      body: stdRows,
      styles: {
        font: 'helvetica',
        fontSize: 6.4,
        cellPadding: 1.4,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: NAVY,
        valign: 'top',
      },
      headStyles: {
        fillColor: SLATE_DARK,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: ZEBRA_BG },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 32 },
        1: { halign: 'center', cellWidth: 14 },
        2: { cellWidth: 74 },
        3: { cellWidth: 95 },
        4: { cellWidth: 58 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1 && data.cell.raw === 'ACTIVE') {
          data.cell.styles.fillColor = PASS_BG;
          data.cell.styles.textColor = PASS_TEXT;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
  }

  // Fallback notice if user unchecked every single section
  if (!opts.includeExecutiveKpis && sectionNum === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_MUTED);
    doc.text('No report sections were selected for PDF export.', MARGIN_X, y + 6);
  }

  // Stamp running chrome and exact "Page X of Y" once per page after all autoTables have paginated
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawRunningChrome();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_DARK);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 7, { align: 'right' });
  }

  return doc;
}

/**
 * Generates the A4 landscape engineering calculation PDF and triggers a browser file download.
 */
export async function exportProjectToPdf(
  state: ProjectState,
  summary: WorkspaceSummaryResult,
  options?: Partial<PdfExportOptions>,
): Promise<void> {
  const doc = await buildPdfDocument(state, summary, options);
  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  triggerBlobDownload(blob, buildExportFilename(state, 'pdf'));
}
