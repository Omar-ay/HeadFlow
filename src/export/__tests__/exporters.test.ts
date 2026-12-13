import type { jsPDF as JsPdfType } from 'jspdf';
import { describe, expect, it } from 'vitest';
import { createDefaultProject, SAMPLE_PROJECTS } from '../../data';
import {
  calculateWorkspace,
  headToDisplay,
  PA_PER_BAR,
  PA_PER_KPA,
  PA_PER_PSI,
  powerToDisplay,
  pressureToDisplay,
  velocityToDisplay,
} from '../../engine';
import {
  DEFAULT_PDF_SCHEDULE_COLUMNS,
  type PdfScheduleColumns,
  type ProjectState,
  type WorkspaceItem,
} from '../../types';
import { buildExportFilename, sanitizeFilenamePart } from '../download';
import { buildExcelWorkbook } from '../excelExporter';
import {
  formatEquipmentInputValue,
  formatMaterialShort,
  getHeadPerPressureDisplayFactor,
} from '../formatters';
import { buildPdfDocument, mergeScheduleColumns } from '../pdfExporter';
import {
  fitDimensionsInBox,
  MAX_COMPANY_LOGO_DATA_URL_LENGTH,
  parseLogoDataUrl,
} from '../../lib/branding';

/**
 * Extracts all rendered text blocks from a jsPDF document output buffer,
 * joining multi-line wrapped cell text (`T* (...) Tj`) with spaces so both
 * positive and negative assertions catch single-line and wrapped phrases reliably.
 */
function extractPdfText(doc: JsPdfType): string {
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const raw = new TextDecoder('latin1').decode(bytes);
  const blocks: string[] = [];
  const btRegex = /^BT$([\s\S]*?)^ET$/gm;
  let btMatch: RegExpExecArray | null;
  while ((btMatch = btRegex.exec(raw)) !== null) {
    const block = btMatch[1];
    const parts: string[] = [];
    const tjRegex = /\(((?:\\.|[^\\)])*)\)\s*Tj/g;
    let tjMatch: RegExpExecArray | null;
    while ((tjMatch = tjRegex.exec(block)) !== null) {
      parts.push(
        tjMatch[1]
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .replace(/\\\\/g, '\\'),
      );
    }
    if (parts.length > 0) {
      blocks.push(parts.join(' '));
    }
  }
  return blocks.join('\n');
}

/**
 * Builds a V2 multi-division project combining:
 * - 3 Dividers (Ground Floor, Core Riser, Roof Floor)
 * - Pipes with Qty > 1 (e.g. Qty = 2) and manual Refs (GF-HDR, GF -> RF, RF-FAHU)
 * - Parent-linked Fittings & Equipment
 * - Independent Fitting & Independent Equipment (parentId = null, Qty > 1)
 */
function getV2MultiDivisionProject(unitSystem: 'SI' | 'US'): ProjectState {
  const sample = SAMPLE_PROJECTS.find((p) => p.id === 'sample-chw-multi-section-index-circuit');
  if (!sample) {
    throw new Error('Multi-division CHW sample project not found in SAMPLE_PROJECTS.');
  }

  const independentItems: WorkspaceItem[] = [
    {
      kind: 'FITTING',
      id: 'indep-fit-1',
      refName: '',
      name: 'Independent Header 45° Elbow',
      quantity: 3,
      parentId: null,
      flowM3s: 0.025,
      nps: '6"',
      materialId: 'CS_SEAMLESS_A106_SCH40',
      type: 'ELBOW_45',
      connectionMode: 'AUTO',
      geometry: {},
      kOverride: null,
    },
    {
      kind: 'EQUIPMENT',
      id: 'indep-eq-1',
      refName: '',
      name: 'Independent Pump Suction Diffuser',
      category: 'PUMP',
      quantity: 2,
      parentId: null,
      flowM3s: 0.055,
      nps: '8"',
      mode: 'DATASHEET_DP',
      datasheetDpPa: 12000,
      notes: 'Pump suction strainer/diffuser submittal',
    },
  ];

  return {
    ...sample.project,
    unitSystem,
    items: [...sample.project.items, ...independentItems],
  };
}

function readFormulaCell(cellValue: unknown): { formula: string; result: number } {
  if (
    cellValue &&
    typeof cellValue === 'object' &&
    'formula' in cellValue &&
    'result' in cellValue
  ) {
    const obj = cellValue as { formula: string; result: number };
    return { formula: obj.formula, result: Number(obj.result) };
  }
  throw new Error(`Expected Excel formula object, got: ${JSON.stringify(cellValue)}`);
}

describe('Export Filenames & Sanitizer', () => {
  it('sanitizes unsafe characters and formats canonical HeadFlow filenames', () => {
    const state = getV2MultiDivisionProject('SI');
    state.metadata = {
      ...state.metadata,
      systemTag: 'CHWP / 01: Primary*A',
      dateIso: '2026-06-15',
    };

    expect(sanitizeFilenamePart('CHWP / 01: Primary*A')).toBe('CHWP_01_PrimaryA');
    expect(buildExportFilename(state, 'xlsx')).toBe('HeadFlow_CHWP_01_PrimaryA_2026-06-15.xlsx');
    expect(buildExportFilename(state, 'pdf')).toBe('HeadFlow_CHWP_01_PrimaryA_2026-06-15.pdf');
  });
});

describe('Excel Exporter (.xlsx) - V2 Flat Workspace', () => {
  it.each(['SI', 'US'] as const)(
    'builds 4 styled sheets with live cross-sheet formulas reconciling Dividers, Qty > 1, linked & independent items in %s mode',
    async (unitSystem) => {
      const state = getV2MultiDivisionProject(unitSystem);
      const summary = calculateWorkspace(state);

      const pipes = state.items.filter((i) => i.kind === 'PIPE');
      const fittings = state.items.filter((i) => i.kind === 'FITTING');
      const equipment = state.items.filter((i) => i.kind === 'EQUIPMENT');

      expect(pipes.some((p) => p.quantity > 1)).toBe(true);
      expect(fittings.some((f) => !f.parentId)).toBe(true);
      expect(equipment.some((e) => !e.parentId)).toBe(true);
      expect(summary.totalPipeDpPa).toBeGreaterThan(0);
      expect(summary.totalFittingsDpPa).toBeGreaterThan(0);
      expect(summary.totalEquipmentDpPa).toBeGreaterThan(0);

      const wb = await buildExcelWorkbook(state, summary);

      // 1. All 4 sheets exist with exact V2 names
      expect(wb.worksheets.map((ws) => ws.name)).toEqual([
        'Summary & Pump Sizing',
        'Pipes Schedule',
        'Fittings & Equipment Details',
        'Standards & References',
      ]);

      const wsSummary = wb.getWorksheet('Summary & Pump Sizing')!;
      const wsPipes = wb.getWorksheet('Pipes Schedule')!;
      const wsDetails = wb.getWorksheet('Fittings & Equipment Details')!;
      const wsStandards = wb.getWorksheet('Standards & References')!;

      // Verify zero em dashes (\u2014) anywhere in any worksheet cell value
      for (const ws of wb.worksheets) {
        ws.eachRow((row) => {
          row.eachCell((cell) => {
            if (typeof cell.value === 'string') {
              expect(cell.value).not.toContain('\u2014');
            }
          });
        });
      }

      // 2. Verify Sheet 1 Block C cross-sheet formulas & reconciliation to netTdhPa (< 1e-6 Pa)
      const s1Pipe = readFormulaCell(wsSummary.getCell('C20').value);
      const s1Fit = readFormulaCell(wsSummary.getCell('C21').value);
      const s1Eq = readFormulaCell(wsSummary.getCell('C22').value);
      const s1Net = readFormulaCell(wsSummary.getCell('C23').value);
      const s1Design = readFormulaCell(wsSummary.getCell('C26').value);

      expect(s1Pipe.formula).toContain('SUMPRODUCT');
      expect(s1Pipe.formula).toContain("'Pipes Schedule'");
      expect(s1Fit.formula).toContain('SUM');
      expect(s1Fit.formula).toContain("'Fittings & Equipment Details'");
      expect(s1Eq.formula).toContain('SUM');
      expect(s1Eq.formula).toContain("'Fittings & Equipment Details'");
      expect(s1Net.formula).toBe('SUM(C20:C22)');

      const expectedNetDp = pressureToDisplay(summary.netTdhPa, unitSystem);
      const expectedDesignDp = pressureToDisplay(summary.designTdhPa, unitSystem);
      const paPerDisplayUnit = unitSystem === 'SI' ? 1000 : 6894.757293168;

      expect(Math.abs((s1Pipe.result + s1Fit.result + s1Eq.result - expectedNetDp) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs((s1Net.result - expectedNetDp) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs((s1Design.result - expectedDesignDp) * paPerDisplayUnit)).toBeLessThan(1e-6);

      // 3. Verify Sheet 2 (Pipes Schedule): 22 columns, Division, Ref, clean Pipe Size, Qty*Unit formula, Totals row
      expect(wsPipes.getRow(4).cellCount).toBe(22);
      expect(String(wsPipes.getCell('A5').value)).toBe('Ground Floor - Plant Room Header');
      expect(String(wsPipes.getCell('B5').value)).toBe('GF-HDR');

      const firstPipeSizeLabel = String(wsPipes.getCell('F5').value);
      if (unitSystem === 'SI') {
        expect(firstPipeSizeLabel).toBe('DN 200 (200 mm)');
      } else {
        expect(firstPipeSizeLabel).toBe('8"');
      }

      // Row 5 (first pipe, Qty = 2): Total Pipe dP = D5*T5
      const row5UnitDp = Number(wsPipes.getCell('T5').value);
      const row5TotalDp = readFormulaCell(wsPipes.getCell('U5').value);
      expect(row5TotalDp.formula).toBe('D5*T5');
      expect(Math.abs((row5TotalDp.result - 2 * row5UnitDp) * paPerDisplayUnit)).toBeLessThan(1e-6);

      const s2TotalRowIdx = 5 + pipes.length;
      const s2PipeTotal = readFormulaCell(wsPipes.getCell(`U${s2TotalRowIdx}`).value);
      const s2PipeHead = readFormulaCell(wsPipes.getCell(`V${s2TotalRowIdx}`).value);
      expect(s2PipeTotal.formula).toBe(`SUM(U5:U${s2TotalRowIdx - 1})`);
      expect(Math.abs((s2PipeTotal.result - s1Pipe.result) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs(s2PipeHead.result - headToDisplay(summary.totalPipeHeadM, unitSystem))).toBeLessThan(1e-6);

      // 4. Verify Sheet 3 Table 3A (Fittings) & Table 3B (Equipment): Linked Pipe + Independent + Grand Totals
      let foundFitTotal = false;
      let foundEqTotal = false;
      let foundLinkedFitting = false;
      let foundIndependentFitting = false;
      let foundLinkedEquip = false;
      let foundIndependentEquip = false;

      wsDetails.eachRow((row, rowNumber) => {
        const col1 = String(row.getCell(1).value ?? '');
        const col4 = String(row.getCell(4).value ?? '');

        if (rowNumber >= 5 && rowNumber < 5 + fittings.length) {
          if (col4 === 'GF-HDR') foundLinkedFitting = true;
          if (col4 === 'Independent') foundIndependentFitting = true;
          const rowTotal = readFormulaCell(row.getCell(17).value);
          expect(rowTotal.formula).toBe(`J${rowNumber}*P${rowNumber}`);
        }

        if (col1.startsWith('GRAND TOTAL - FITTINGS')) {
          const fitGrand = readFormulaCell(row.getCell(17).value);
          expect(fitGrand.formula).toMatch(/^SUM\(Q\d+:Q\d+\)$/);
          expect(Math.abs((fitGrand.result - s1Fit.result) * paPerDisplayUnit)).toBeLessThan(1e-6);
          foundFitTotal = true;
        }

        if (col1.startsWith('GRAND TOTAL - EQUIPMENT')) {
          const eqGrand = readFormulaCell(row.getCell(11).value);
          expect(eqGrand.formula).toMatch(/^SUM\(K\d+:K\d+\)$/);
          expect(Math.abs((eqGrand.result - s1Eq.result) * paPerDisplayUnit)).toBeLessThan(1e-6);
          foundEqTotal = true;
        }
      });

      // Check Table 3B rows for Linked Pipe and Independent equipment
      const t3bStart = 5 + fittings.length + 4;
      for (let r = t3bStart; r < t3bStart + equipment.length; r++) {
        const linked = String(wsDetails.getRow(r).getCell(4).value ?? '');
        if (linked === 'GF-HDR') foundLinkedEquip = true;
        if (linked === 'Independent') foundIndependentEquip = true;
        const eqRowTotal = readFormulaCell(wsDetails.getRow(r).getCell(11).value);
        expect(eqRowTotal.formula).toBe(`I${r}*J${r}`);
      }

      expect(foundFitTotal).toBe(true);
      expect(foundEqTotal).toBe(true);
      expect(foundLinkedFitting).toBe(true);
      expect(foundIndependentFitting).toBe(true);
      expect(foundLinkedEquip).toBe(true);
      expect(foundIndependentEquip).toBe(true);

      // 5. Verify Sheet 4 contains standards registry & traceability matrix
      expect(wsStandards.rowCount).toBeGreaterThan(20);

      // 6. Verify xlsx.writeBuffer() outputs a valid non-empty ZIP/XLSX binary buffer
      const buf = await wb.xlsx.writeBuffer();
      const bytes = new Uint8Array(buf as ArrayBuffer);
      expect(bytes.byteLength).toBeGreaterThan(5000);
      expect(bytes[0]).toBe(0x50); // 'P'
      expect(bytes[1]).toBe(0x4b); // 'K'
    },
    20_000,
  );

  it(
    'exports a clean 1-pipe default project with zero fittings/equipment/dividers without errors',
    async () => {
      const state = createDefaultProject();
      const summary = calculateWorkspace(state);
      const wb = await buildExcelWorkbook(state, summary);

      const wsSummary = wb.getWorksheet('Summary & Pump Sizing')!;
      const s1Net = readFormulaCell(wsSummary.getCell('C23').value);
      expect(Math.abs((s1Net.result - pressureToDisplay(summary.netTdhPa, 'SI')) * 1000)).toBeLessThan(1e-6);

      const buf = await wb.xlsx.writeBuffer();
      expect(new Uint8Array(buf as ArrayBuffer).byteLength).toBeGreaterThan(4000);
    },
    20_000,
  );
});

describe('PDF Exporter (.pdf) - V2 Flat Workspace', () => {
  it.each(['SI', 'US'] as const)(
    'generates a valid multi-division A4 Landscape PDF with non-empty bytes in %s mode',
    async (unitSystem) => {
      const state = getV2MultiDivisionProject(unitSystem);
      const summary = calculateWorkspace(state);

      const doc = await buildPdfDocument(state, summary);

      // Verify A4 Landscape geometry (297 x 210 mm)
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      expect(Math.round(pageWidth)).toBe(297);
      expect(Math.round(pageHeight)).toBe(210);
      expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);

      const arrBuf = doc.output('arraybuffer');
      const bytes = new Uint8Array(arrBuf);
      expect(bytes.byteLength).toBeGreaterThan(4000);

      // PDF header magic bytes "%PDF-"
      const magic = new TextDecoder('ascii').decode(bytes.slice(0, 5));
      expect(magic).toBe('%PDF-');
    },
    20_000,
  );
});

describe('V3 Exporters - Parent/Child Qty Linking & Frozen Items', () => {
  function getV3LinkedAndFrozenProject(unitSystem: 'SI' | 'US'): ProjectState {
    const base = createDefaultProject();
    const items: WorkspaceItem[] = [
      {
        kind: 'DIVIDER',
        id: 'v3-div-1',
        title: 'V3 Main Chilled Water Loop',
        color: 'sky',
      },
      {
        kind: 'PIPE',
        id: 'v3-pipe-active',
        refName: 'HDR-SR',
        name: 'Active S&R Header',
        quantity: 2,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '6"',
        flowM3s: 0.03,
        lengthM: 25,
        roughnessOverrideMm: null,
      },
      {
        kind: 'PIPE',
        id: 'v3-pipe-frozen',
        refName: 'ALT-BYP',
        name: 'Frozen High-Velocity Bypass',
        quantity: 2,
        materialId: 'CS_SEAMLESS_A106_SCH40',
        nps: '3"',
        flowM3s: 0.03,
        lengthM: 18,
        roughnessOverrideMm: null,
        frozen: true,
      },
      {
        kind: 'FITTING',
        id: 'v3-fit-active',
        refName: '',
        name: 'Linked 90° Long Radius Elbow',
        quantity: 2,
        parentId: 'v3-pipe-active',
        flowM3s: 0.03,
        nps: '6"',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        type: 'ELBOW_90_LR',
        connectionMode: 'AUTO',
        geometry: {},
        kOverride: null,
      },
      {
        kind: 'FITTING',
        id: 'v3-fit-frozen',
        refName: '',
        name: 'Frozen Linked Butterfly Valve',
        quantity: 3,
        parentId: 'v3-pipe-active',
        flowM3s: 0.03,
        nps: '6"',
        materialId: 'CS_SEAMLESS_A106_SCH40',
        type: 'VALVE_BUTTERFLY',
        connectionMode: 'AUTO',
        geometry: {},
        kOverride: null,
        frozen: true,
      },
      {
        kind: 'EQUIPMENT',
        id: 'v3-eq-active',
        refName: '',
        name: 'Linked AHU Cooling Coil',
        category: 'AHU',
        quantity: 1,
        parentId: 'v3-pipe-active',
        flowM3s: 0.03,
        nps: '6"',
        mode: 'DATASHEET_DP',
        datasheetDpPa: 22000,
        notes: 'Submittal coil loss',
      },
      {
        kind: 'EQUIPMENT',
        id: 'v3-eq-frozen',
        refName: '',
        name: 'Frozen Standby Plate HEX',
        category: 'HEX',
        quantity: 1,
        parentId: null,
        flowM3s: 0.03,
        nps: '6"',
        mode: 'DATASHEET_DP',
        datasheetDpPa: 15000,
        frozen: true,
      },
    ];

    return {
      ...base,
      unitSystem,
      linkParentChildQuantity: true,
      metadata: {
        ...base.metadata,
        projectName: 'V3 Linked & Frozen Verification',
        systemTag: 'CHWP-V3',
      },
      items,
    };
  }

  it.each(['SI', 'US'] as const)(
    'reconciles linked effectiveQuantity (2x2=4) and frozen item exclusions (< 1e-6 Pa) in Excel and generates valid PDF in %s mode',
    async (unitSystem) => {
      const state = getV3LinkedAndFrozenProject(unitSystem);
      const summary = calculateWorkspace(state);
      const paPerDisplayUnit = unitSystem === 'SI' ? 1000 : 6894.757293168;

      const activeFitRes = summary.items.find((i) => i.itemId === 'v3-fit-active');
      expect(activeFitRes?.kind).toBe('FITTING');
      if (activeFitRes?.kind === 'FITTING') {
        expect(activeFitRes.effectiveQuantity).toBe(4);
        expect(activeFitRes.parentQuantityMultiplier).toBe(2);
      }

      const wb = await buildExcelWorkbook(state, summary);
      const wsSummary = wb.getWorksheet('Summary & Pump Sizing')!;
      const wsPipes = wb.getWorksheet('Pipes Schedule')!;
      const wsDetails = wb.getWorksheet('Fittings & Equipment Details')!;

      // Verify zero em dashes (\u2014) anywhere in any worksheet cell value
      for (const ws of wb.worksheets) {
        ws.eachRow((row) => {
          row.eachCell((cell) => {
            if (typeof cell.value === 'string') {
              expect(cell.value).not.toContain('\u2014');
            }
          });
        });
      }

      // Sheet 1 Block B displays Parent/Child Qty Link: ON
      expect(String(wsSummary.getCell('B17').value)).toContain('Parent/Child Qty Link: ON');

      // Sheet 1 Block C formulas & exact reconciliation (< 1e-6 Pa)
      const s1Pipe = readFormulaCell(wsSummary.getCell('C20').value);
      const s1Fit = readFormulaCell(wsSummary.getCell('C21').value);
      const s1Eq = readFormulaCell(wsSummary.getCell('C22').value);
      const s1Net = readFormulaCell(wsSummary.getCell('C23').value);
      const s1Design = readFormulaCell(wsSummary.getCell('C26').value);

      expect(Math.abs((s1Pipe.result - pressureToDisplay(summary.totalPipeDpPa, unitSystem)) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs((s1Fit.result - pressureToDisplay(summary.totalFittingsDpPa, unitSystem)) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs((s1Eq.result - pressureToDisplay(summary.totalEquipmentDpPa, unitSystem)) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs((s1Net.result - pressureToDisplay(summary.netTdhPa, unitSystem)) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs((s1Design.result - pressureToDisplay(summary.designTdhPa, unitSystem)) * paPerDisplayUnit)).toBeLessThan(1e-6);

      // Sheet 2: row 5 active pipe, row 6 frozen pipe
      expect(String(wsPipes.getCell('C6').value)).toContain('[FROZEN]');
      expect(String(wsPipes.getCell('N6').value)).toBe('[FROZEN]');
      expect(wsPipes.getCell('C6').font?.italic).toBe(true);
      expect(wsPipes.getCell('U6').value).toBe(0);
      expect(wsPipes.getCell('V6').value).toBe(0);

      // Sheet 2 Total row (row 7) reconciles to active pipes only (excluding frozen high-velocity bypass)
      const s2TotalDp = readFormulaCell(wsPipes.getCell('U7').value);
      const s2PeakVel = readFormulaCell(wsPipes.getCell('M7').value);
      expect(Math.abs((s2TotalDp.result - s1Pipe.result) * paPerDisplayUnit)).toBeLessThan(1e-6);
      expect(Math.abs(s2PeakVel.result - velocityToDisplay(summary.maxVelocityMs, unitSystem))).toBeLessThan(1e-6);

      // Sheet 3 Table 3A: row 5 active linked fitting (2 x 2 = 4), row 6 frozen linked fitting
      expect(Number(wsDetails.getCell('J5').value)).toBe(4);
      expect(String(wsDetails.getCell('O5').value)).toContain('2 x 2');
      const activeFitUnitDp = Number(wsDetails.getCell('P5').value);
      const activeFitTotalDp = readFormulaCell(wsDetails.getCell('Q5').value);
      expect(activeFitTotalDp.formula).toBe('J5*P5');
      expect(Math.abs((activeFitTotalDp.result - 4 * activeFitUnitDp) * paPerDisplayUnit)).toBeLessThan(1e-6);

      expect(String(wsDetails.getCell('C6').value)).toContain('[FROZEN]');
      expect(wsDetails.getCell('C6').font?.italic).toBe(true);
      expect(wsDetails.getCell('N6').value).toBe(0);
      expect(wsDetails.getCell('Q6').value).toBe(0);
      expect(wsDetails.getCell('R6').value).toBe(0);

      // Table 3A Grand Total (row 7) reconciles with Sheet 1 C21
      const t3aGrand = readFormulaCell(wsDetails.getCell('Q7').value);
      expect(Math.abs((t3aGrand.result - s1Fit.result) * paPerDisplayUnit)).toBeLessThan(1e-6);

      // Sheet 3 Table 3B: row 11 active linked equipment (1 x 2 = 2), row 12 frozen equipment
      expect(Number(wsDetails.getCell('I11').value)).toBe(2);
      expect(String(wsDetails.getCell('M11').value)).toContain('1 x 2');
      const activeEqUnitDp = Number(wsDetails.getCell('J11').value);
      const activeEqTotalDp = readFormulaCell(wsDetails.getCell('K11').value);
      expect(activeEqTotalDp.formula).toBe('I11*J11');
      expect(Math.abs((activeEqTotalDp.result - 2 * activeEqUnitDp) * paPerDisplayUnit)).toBeLessThan(1e-6);

      expect(String(wsDetails.getCell('C12').value)).toContain('[FROZEN]');
      expect(wsDetails.getCell('C12').font?.italic).toBe(true);
      expect(wsDetails.getCell('K12').value).toBe(0);
      expect(wsDetails.getCell('L12').value).toBe(0);

      // Table 3B Grand Total (row 13) reconciles with Sheet 1 C22
      const t3bGrand = readFormulaCell(wsDetails.getCell('K13').value);
      expect(Math.abs((t3bGrand.result - s1Eq.result) * paPerDisplayUnit)).toBeLessThan(1e-6);

      // Valid XLSX binary output
      const xlsxBuf = await wb.xlsx.writeBuffer();
      const xlsxBytes = new Uint8Array(xlsxBuf as ArrayBuffer);
      expect(xlsxBytes.byteLength).toBeGreaterThan(5000);
      expect(xlsxBytes[0]).toBe(0x50);
      expect(xlsxBytes[1]).toBe(0x4b);

      // Valid A4 Landscape PDF output (with zero frozen/qty-link text)
      const doc = await buildPdfDocument(state, summary);
      expect(Math.round(doc.internal.pageSize.getWidth())).toBe(297);
      expect(Math.round(doc.internal.pageSize.getHeight())).toBe(210);
      const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
      expect(pdfBytes.byteLength).toBeGreaterThan(4000);
      expect(new TextDecoder('ascii').decode(pdfBytes.slice(0, 5))).toBe('%PDF-');

      const pdfText = extractPdfText(doc);
      expect(pdfText).not.toContain('Parent/Child Qty Link');
      expect(pdfText).not.toContain('Frozen Items');
      expect(pdfText).not.toContain('[FROZEN]');
      expect(pdfText).not.toContain('Frozen High-Velocity Bypass');
      expect(pdfText).not.toContain('Frozen Linked Butterfly Valve');
      expect(pdfText).not.toContain('Frozen Standby Strainer');
      expect(pdfText).not.toContain('\u2014');
    },
    20_000,
  );
});

describe('V4 Exporters - SI Pressure Unit (bar), Merged Material & Selective PDF Export', () => {
  it('formats merged Carbon Steel material, equipment pressure inputs, and head conversion factors accurately', () => {
    expect(formatMaterialShort('CS_SEAMLESS_A106_SCH40')).toBe('CS ERW/Smls Sch 40');
    expect(formatMaterialShort('CS_ERW_A53_SCH40')).toBe('CS ERW/Smls Sch 40');
    expect(formatMaterialShort('SS_304_316_SCH40S')).toBe('SS 304/316 Sch 40S');

    const eq = { mode: 'DATASHEET_DP' as const, datasheetDpPa: 25_000 };
    expect(formatEquipmentInputValue(eq, 'SI', 'kPa')).toBe('25.00 kPa');
    expect(formatEquipmentInputValue(eq, 'SI', 'bar')).toBe('0.250 bar');
    expect(formatEquipmentInputValue(eq, 'US', 'kPa')).toBe(
      `${(25_000 / PA_PER_PSI).toFixed(2)} psi`,
    );

    const rho = 999.9;
    const samplePa = 123_456;
    const expectedHeadM = samplePa / (rho * 9.80665);
    const expectedHeadFt = expectedHeadM / 0.3048;

    const kpaFactor = getHeadPerPressureDisplayFactor(rho, 'SI', 'kPa');
    const barFactor = getHeadPerPressureDisplayFactor(rho, 'SI', 'bar');
    const psiFactor = getHeadPerPressureDisplayFactor(rho, 'US', 'kPa');

    expect(Math.abs((samplePa / PA_PER_KPA) * kpaFactor - expectedHeadM)).toBeLessThan(1e-9);
    expect(Math.abs((samplePa / PA_PER_BAR) * barFactor - expectedHeadM)).toBeLessThan(1e-9);
    expect(Math.abs((samplePa / PA_PER_PSI) * psiFactor - expectedHeadFt)).toBeLessThan(1e-9);
  });

  it.each(['L/s', 'm3/h'] as const)(
    'exports Excel in SI bar mode (%s) with 0.000 formats, (bar) headers, exact head and hydraulic power reconciliation',
    async (siFlowUnit) => {
      const state: ProjectState = {
        ...getV2MultiDivisionProject('SI'),
        siFlowUnit,
        siPressureUnit: 'bar',
      };
      const summary = calculateWorkspace(state);
      const wb = await buildExcelWorkbook(state, summary);

      const wsSummary = wb.getWorksheet('Summary & Pump Sizing')!;
      const wsPipes = wb.getWorksheet('Pipes Schedule')!;
      const wsDetails = wb.getWorksheet('Fittings & Equipment Details')!;

      // Zero em dashes anywhere
      for (const ws of wb.worksheets) {
        ws.eachRow((row) => {
          row.eachCell((cell) => {
            if (typeof cell.value === 'string') {
              expect(cell.value).not.toContain('\u2014');
            }
          });
        });
      }

      // Headers and badges reflect bar
      expect(String(wsSummary.getCell('A2').value)).toContain(`SI (${siFlowUnit}, bar, m)`);
      expect(String(wsSummary.getCell('E7').value)).toContain(`SI (${siFlowUnit}, bar, m, mm)`);
      expect(String(wsSummary.getCell('C19').value)).toBe('Pressure Drop (bar)');
      expect(String(wsPipes.getCell('T4').value)).toBe('Unit Pipe ΔP (bar)');
      expect(String(wsPipes.getCell('U4').value)).toBe('Total Pipe ΔP (bar)');
      expect(String(wsPipes.getCell('E5').value)).toBe('CS ERW/Smls Sch 40');
      expect(String(wsDetails.getCell('P4').value)).toBe('Unit ΔP (bar)');
      expect(String(wsDetails.getCell('Q4').value)).toBe('Total ΔP (bar)');

      // Number format is 0.000 for all pressure cells in SI bar mode
      for (const addr of ['C20', 'C21', 'C22', 'C23', 'C25', 'C26']) {
        expect(wsSummary.getCell(addr).numFmt).toBe('0.000');
      }
      expect(wsPipes.getCell('T5').numFmt).toBe('0.000');
      expect(wsPipes.getCell('U5').numFmt).toBe('0.000');
      expect(wsDetails.getCell('P5').numFmt).toBe('0.000');
      expect(wsDetails.getCell('Q5').numFmt).toBe('0.000');

      const fittingsCount = state.items.filter((i) => i.kind === 'FITTING').length;
      const t3bHeaderRow = 5 + fittingsCount + 3;
      const t3bFirstRow = t3bHeaderRow + 1;
      expect(String(wsDetails.getCell(`J${t3bHeaderRow}`).value)).toBe('Unit ΔP (bar)');
      expect(String(wsDetails.getCell(`K${t3bHeaderRow}`).value)).toBe('Total ΔP (bar)');
      expect(wsDetails.getCell(`J${t3bFirstRow}`).numFmt).toBe('0.000');
      expect(wsDetails.getCell(`K${t3bFirstRow}`).numFmt).toBe('0.000');

      // Exact bar pressure & head conversion reconciliation (< 1e-6)
      const s1Pipe = readFormulaCell(wsSummary.getCell('C20').value);
      const s1Fit = readFormulaCell(wsSummary.getCell('C21').value);
      const s1Eq = readFormulaCell(wsSummary.getCell('C22').value);
      const s1Net = readFormulaCell(wsSummary.getCell('C23').value);
      const s1Design = readFormulaCell(wsSummary.getCell('C26').value);
      const s1PipeHead = readFormulaCell(wsSummary.getCell('D20').value);

      expect(Math.abs((s1Pipe.result - pressureToDisplay(summary.totalPipeDpPa, 'SI', 'bar')) * PA_PER_BAR)).toBeLessThan(1e-6);
      expect(Math.abs((s1Fit.result - pressureToDisplay(summary.totalFittingsDpPa, 'SI', 'bar')) * PA_PER_BAR)).toBeLessThan(1e-6);
      expect(Math.abs((s1Eq.result - pressureToDisplay(summary.totalEquipmentDpPa, 'SI', 'bar')) * PA_PER_BAR)).toBeLessThan(1e-6);
      expect(Math.abs((s1Net.result - pressureToDisplay(summary.netTdhPa, 'SI', 'bar')) * PA_PER_BAR)).toBeLessThan(1e-6);
      expect(Math.abs((s1Design.result - pressureToDisplay(summary.designTdhPa, 'SI', 'bar')) * PA_PER_BAR)).toBeLessThan(1e-6);

      // Verify Head = dP_bar * factor formula evaluates to exact head (< 1e-6 m)
      const factorMatch = s1PipeHead.formula.match(/^C20\*([0-9.eE+-]+)$/);
      expect(factorMatch).not.toBeNull();
      const formulaFactor = Number(factorMatch![1]);
      expect(Math.abs(s1Pipe.result * formulaFactor - headToDisplay(summary.totalPipeHeadM, 'SI'))).toBeLessThan(1e-6);

      // Verify Hydraulic Power live formula matches bar scaling: (Q_Ls * dP_bar)/10 or (Q_m3h * dP_bar)/36
      const s1HydPower = readFormulaCell(wsSummary.getCell('C34').value);
      const expectedFormula = siFlowUnit === 'L/s' ? '(C30*C26)/10' : '(C30*C26)/36';
      expect(s1HydPower.formula).toBe(expectedFormula);
      const qDisp = Number(wsSummary.getCell('C30').value);
      const divisor = siFlowUnit === 'L/s' ? 10 : 36;
      expect(Math.abs((qDisp * s1Design.result) / divisor - powerToDisplay(summary.hydraulicPowerW, 'SI'))).toBeLessThan(1e-6);
    },
    20_000,
  );

  it(
    'exports PDF in SI bar mode with 3-decimal bar values, bar labels, and unified Carbon Steel material',
    async () => {
      const state: ProjectState = {
        ...getV2MultiDivisionProject('SI'),
        siFlowUnit: 'L/s',
        siPressureUnit: 'bar',
      };
      const summary = calculateWorkspace(state);
      const doc = await buildPdfDocument(state, summary);
      const pdfText = extractPdfText(doc);

      const expectedNetBar = `${pressureToDisplay(summary.netTdhPa, 'SI', 'bar').toFixed(3)} bar`;
      const expectedDesignBar = `${pressureToDisplay(summary.designTdhPa, 'SI', 'bar').toFixed(3)} bar`;

      expect(pdfText).toContain('SI (L/s, bar, m)');
      expect(pdfText).toContain('(bar)');
      expect(pdfText).toContain(expectedNetBar);
      expect(pdfText).toContain(expectedDesignBar);
      expect(pdfText).toContain('0.120 bar'); // Independent Pump Suction Diffuser 12,000 Pa = 0.120 bar
      expect(pdfText).toContain('CS ERW/Smls Sch 40');
      expect(pdfText).not.toContain('(kPa)');
      expect(pdfText).not.toContain('SI (L/s, kPa, m)');
      expect(pdfText).not.toContain('\u2014');
    },
    20_000,
  );

  it(
    'honors selective PdfExportOptions by genuinely omitting unchecked sections, footer basis, and renumbering cleanly without gaps',
    async () => {
      const state = getV2MultiDivisionProject('SI');
      const summary = calculateWorkspace(state);

      // 1. Default full export includes all sections & standards footer
      const fullDoc = await buildPdfDocument(state, summary);
      const fullText = extractPdfText(fullDoc);
      expect(fullText).toContain('1. PROJECT BASIS & FLUID PROPERTIES');
      expect(fullText).toContain('2. WORKSPACE DIVISIONS SUBTOTALS');
      expect(fullText).toContain('3. PIPES HYDRAULIC SCHEDULE');
      expect(fullText).toContain('4. FITTINGS & MINOR LOSSES SCHEDULE');
      expect(fullText).toContain('5. EQUIPMENT & VALVES SCHEDULE');
      expect(fullText).toContain('6. DESIGN FLOW & ASHRAE CH. 22 LIMIT COMPLIANCE');
      expect(fullText).toContain('7. TOTAL DYNAMIC HEAD (TDH) & PUMP POWER SUMMARY');
      expect(fullText).toContain('8. AUTHORITATIVE STANDARDS, EQUATIONS & REFERENCE CITATIONS');
      expect(fullText).toContain('Basis: ASME B36.10M / B36.19M');
      expect(fullText).toContain('Page 1 of');

      // 2. Selective export omitting References, Power, and Design Flow & Limits
      const trimmedDoc = await buildPdfDocument(state, summary, {
        includeReferences: false,
        includePower: false,
        includeDesignFlowAndLimits: false,
      });
      const trimmedText = extractPdfText(trimmedDoc);

      // Omitted sections & footer basis are genuinely absent
      expect(trimmedText).not.toContain('AUTHORITATIVE STANDARDS');
      expect(trimmedText).not.toContain('Basis: ASME B36.10M');
      expect(trimmedText).not.toContain('PUMP POWER');
      expect(trimmedText).not.toContain('Hydraulic (Water) Power');
      expect(trimmedText).not.toContain('Pump Shaft / Brake Power');
      expect(trimmedText).not.toContain('Motor Electrical Input');
      expect(trimmedText).not.toContain('DESIGN FLOW & ASHRAE CH. 22');
      expect(trimmedText).not.toContain('Peak Circuit Velocity');
      expect(trimmedText).not.toContain('ASHRAE Profile');

      // Included sections are sequentially numbered 1..6 with zero gaps
      expect(trimmedText).toContain('1. PROJECT BASIS & FLUID PROPERTIES');
      expect(trimmedText).toContain('2. WORKSPACE DIVISIONS SUBTOTALS');
      expect(trimmedText).toContain('3. PIPES HYDRAULIC SCHEDULE');
      expect(trimmedText).toContain('4. FITTINGS & MINOR LOSSES SCHEDULE');
      expect(trimmedText).toContain('5. EQUIPMENT & VALVES SCHEDULE');
      expect(trimmedText).toContain('6. TOTAL DYNAMIC HEAD (TDH) & SAFETY FACTOR SUMMARY');
      expect(trimmedText).toContain('Page 1 of');
      expect(trimmedText).not.toContain('\u2014');

      // 3. Minimal power-only selective export (no KPIs, no schedules, no TDH, no refs)
      const powerOnlyDoc = await buildPdfDocument(state, summary, {
        includeExecutiveKpis: false,
        includeProjectBasis: false,
        includeDivisions: false,
        includePipes: false,
        includeFittings: false,
        includeEquipment: false,
        includeDesignFlowAndLimits: false,
        includePower: true,
        includeTdhSummary: false,
        includeReferences: false,
      });
      const powerOnlyText = extractPdfText(powerOnlyDoc);
      expect(powerOnlyText).toContain('1. PUMP POWER SIZING SUMMARY (ASHRAE CH. 44)');
      expect(powerOnlyText).not.toContain('NET TDH (INDEX CIRCUIT)');
      expect(powerOnlyText).not.toContain('PROJECT BASIS');
      expect(powerOnlyText).not.toContain('PIPES HYDRAULIC SCHEDULE');
      expect(powerOnlyText).not.toContain('Basis: ASME B36.10M');
      expect(powerOnlyText).toContain('Page 1 of 1');
    },
    20_000,
  );

  it(
    'strictly excludes Parent/Child Qty Link, Frozen Items, and [FROZEN] rows from PDF output',
    async () => {
      const base = createDefaultProject();
      const state: ProjectState = {
        ...base,
        unitSystem: 'SI',
        siPressureUnit: 'bar',
        linkParentChildQuantity: true,
        items: [
          {
            kind: 'DIVIDER',
            id: 'pdf-div-1',
            title: 'Chilled Water Plant Loop',
            color: 'sky',
          },
          {
            kind: 'PIPE',
            id: 'pdf-pipe-active',
            refName: 'P-MAIN',
            name: 'Active Primary Header',
            quantity: 2,
            materialId: 'CS_SEAMLESS_A106_SCH40',
            nps: '6"',
            flowM3s: 0.03,
            lengthM: 20,
            roughnessOverrideMm: null,
          },
          {
            kind: 'PIPE',
            id: 'pdf-pipe-frozen',
            refName: 'P-FRZ',
            name: 'Frozen Standby Loop',
            quantity: 1,
            materialId: 'CS_SEAMLESS_A106_SCH40',
            nps: '3"',
            flowM3s: 0.03,
            lengthM: 15,
            roughnessOverrideMm: null,
            frozen: true,
          },
          {
            kind: 'FITTING',
            id: 'pdf-fit-active',
            refName: 'F-ELB',
            name: 'Main Header 90 LR Elbow',
            quantity: 2,
            parentId: 'pdf-pipe-active',
            flowM3s: 0.03,
            nps: '6"',
            materialId: 'CS_SEAMLESS_A106_SCH40',
            type: 'ELBOW_90_LR',
            connectionMode: 'AUTO',
            geometry: {},
            kOverride: null,
          },
          {
            kind: 'FITTING',
            id: 'pdf-fit-frozen',
            refName: 'F-FRZ',
            name: 'Frozen Isolation Valve',
            quantity: 2,
            parentId: 'pdf-pipe-active',
            flowM3s: 0.03,
            nps: '6"',
            materialId: 'CS_SEAMLESS_A106_SCH40',
            type: 'VALVE_BUTTERFLY',
            connectionMode: 'AUTO',
            geometry: {},
            kOverride: null,
            frozen: true,
          },
          {
            kind: 'EQUIPMENT',
            id: 'pdf-eq-active',
            refName: 'E-AHU',
            name: 'Primary AHU Coil',
            category: 'AHU',
            quantity: 1,
            parentId: 'pdf-pipe-active',
            flowM3s: 0.03,
            nps: '6"',
            mode: 'DATASHEET_DP',
            datasheetDpPa: 30_000,
          },
          {
            kind: 'FITTING',
            id: 'pdf-eq-frozen',
            refName: 'E-FRZ',
            name: 'Frozen Backup Strainer',
            quantity: 1,
            parentId: null,
            flowM3s: 0.03,
            nps: '6"',
            materialId: 'CS_SEAMLESS_A106_SCH40',
            type: 'Y_STRAINER_K',
            connectionMode: 'AUTO',
            geometry: {},
            lossMode: 'DATASHEET_DP',
            dpOverridePa: 18_000,
            frozen: true,
          },
        ],
      };

      const summary = calculateWorkspace(state);
      const doc = await buildPdfDocument(state, summary);
      const pdfText = extractPdfText(doc);

      // Zero occurrences of Parent/Child Qty Link, Frozen Items, [FROZEN], or any frozen item
      expect(pdfText).not.toContain('Parent/Child Qty Link');
      expect(pdfText).not.toContain('Frozen Items');
      expect(pdfText).not.toContain('[FROZEN]');
      expect(pdfText).not.toContain('Frozen');
      expect(pdfText).not.toContain('P-FRZ');
      expect(pdfText).not.toContain('F-FRZ');
      expect(pdfText).not.toContain('E-FRZ');

      // Active items and bar values ARE present
      expect(pdfText).toContain('Active Primary Header');
      expect(pdfText).toContain('Main Header 90 LR Elbow');
      expect(pdfText).toContain('Primary AHU Coil');
      expect(pdfText).toContain('0.300 bar');
      expect(pdfText).toContain(`${pressureToDisplay(summary.netTdhPa, 'SI', 'bar').toFixed(3)} bar`);
    },
    20_000,
  );
});

const TEST_PNG_LOGO_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Company Branding (Name & Logo) in Excel and PDF Exports', () => {
  it('validates logo data URLs and preserves aspect ratio in bounding boxes', () => {
    const parsedPng = parseLogoDataUrl(TEST_PNG_LOGO_DATA_URL);
    expect(parsedPng).not.toBeNull();
    expect(parsedPng?.format).toBe('PNG');
    expect(parsedPng?.excelExt).toBe('png');

    const parsedJpg = parseLogoDataUrl('data:image/jpeg;base64,AAAA');
    expect(parsedJpg?.format).toBe('JPEG');
    expect(parsedJpg?.excelExt).toBe('jpeg');

    expect(parseLogoDataUrl('data:image/svg+xml;base64,AAAA')).toBeNull();
    expect(parseLogoDataUrl('not-a-data-url')).toBeNull();
    expect(
      parseLogoDataUrl(`data:image/png;base64,${'A'.repeat(MAX_COMPANY_LOGO_DATA_URL_LENGTH)}`),
    ).toBeNull();

    const wide = fitDimensionsInBox(400, 100, 200, 60);
    expect(wide.width).toBeCloseTo(200, 4);
    expect(wide.height).toBeCloseTo(50, 4);

    const tall = fitDimensionsInBox(100, 300, 200, 60);
    expect(tall.height).toBeCloseTo(60, 4);
    expect(tall.width).toBeCloseTo(20, 4);
  });

  it('embeds company name and logo cleanly across all 4 Excel sheets without breaking cross-sheet formulas', async () => {
    const state = getV2MultiDivisionProject('SI');
    state.metadata = {
      ...state.metadata,
      companyName: 'Apex MEP Engineering LLC',
      companyLogoDataUrl: TEST_PNG_LOGO_DATA_URL,
      companyLogoWidth: 300,
      companyLogoHeight: 100,
    };
    const summary = calculateWorkspace(state);
    const wb = await buildExcelWorkbook(state, summary);

    expect(wb.worksheets).toHaveLength(4);
    for (const ws of wb.worksheets) {
      expect(ws.getImages()).toHaveLength(1);
      expect(String(ws.getCell('A2').value)).toContain('Prepared by: Apex MEP Engineering LLC');
      ws.eachRow((row) => {
        row.eachCell((cell) => {
          if (typeof cell.value === 'string') {
            expect(cell.value).not.toContain('\u2014');
          }
        });
      });
    }

    const wsSummary = wb.getWorksheet('Summary & Pump Sizing')!;
    expect(String(wsSummary.getCell('A8').value)).toBe('Prepared By / Engineer');
    expect(String(wsSummary.getCell('B8').value)).toContain('Apex MEP Engineering LLC');

    // Cross-sheet formulas in C20:C26 remain anchored on exact rows
    const s1Net = readFormulaCell(wsSummary.getCell('C23').value);
    const s1Design = readFormulaCell(wsSummary.getCell('C26').value);
    expect(s1Net.formula).toBe('SUM(C20:C22)');
    expect(Math.abs(s1Design.result - pressureToDisplay(summary.designTdhPa, 'SI'))).toBeLessThan(
      1e-5,
    );

    const xlsxBuffer = await wb.xlsx.writeBuffer();
    expect(xlsxBuffer.byteLength).toBeGreaterThan(5000);
  }, 20_000);

  it('embeds company name and logo in PDF output and respects includeCompanyBranding toggle', async () => {
    const state = getV2MultiDivisionProject('SI');
    state.metadata = {
      ...state.metadata,
      companyName: 'Apex MEP Engineering LLC',
      companyLogoDataUrl: TEST_PNG_LOGO_DATA_URL,
      companyLogoWidth: 300,
      companyLogoHeight: 100,
    };
    const summary = calculateWorkspace(state);

    const brandedDoc = await buildPdfDocument(state, summary, { includeCompanyBranding: true });
    const brandedText = extractPdfText(brandedDoc);
    const brandedRaw = new TextDecoder('latin1').decode(
      new Uint8Array(brandedDoc.output('arraybuffer')),
    );

    expect(brandedText).toContain('Apex MEP Engineering LLC');
    expect(brandedText).toContain('Prepared By');
    expect(brandedRaw).toContain('/Subtype /Image');

    const unbrandedDoc = await buildPdfDocument(state, summary, { includeCompanyBranding: false });
    const unbrandedText = extractPdfText(unbrandedDoc);
    const unbrandedRaw = new TextDecoder('latin1').decode(
      new Uint8Array(unbrandedDoc.output('arraybuffer')),
    );

      expect(unbrandedText).not.toContain('Apex MEP Engineering LLC');
    expect(unbrandedText).not.toContain('Prepared By');
    expect(unbrandedRaw).not.toContain('/Subtype /Image');
  }, 20_000);

  it(
    'filters and rescales PDF schedule columns via PdfExportOptions.scheduleColumns across Divisions, Pipes, Fittings, and Equipment',
    async () => {
      const state = getV2MultiDivisionProject('SI');
      const summary = calculateWorkspace(state);

      // mergeScheduleColumns preserves unspecified defaults
      const merged = mergeScheduleColumns({
        pipes: { ...DEFAULT_PDF_SCHEDULE_COLUMNS.pipes, material: false, darcyF: false },
      });
      expect(merged.pipes.material).toBe(false);
      expect(merged.pipes.darcyF).toBe(false);
      expect(merged.pipes.name).toBe(true);
      expect(merged.divisions.division).toBe(true);

      const customColumns: PdfScheduleColumns = {
        divisions: {
          ...DEFAULT_PDF_SCHEDULE_COLUMNS.divisions,
          items: false,
          pipeDp: false,
          fittingsDp: false,
          equipmentDp: false,
          sharePct: false,
        },
        pipes: {
          ...DEFAULT_PDF_SCHEDULE_COLUMNS.pipes,
          division: false,
          ref: false,
          material: false,
          id: false,
          reRegime: false,
          darcyF: false,
          unitDp: false,
        },
        fittings: {
          ...DEFAULT_PDF_SCHEDULE_COLUMNS.fittings,
          division: false,
          linkedPipe: false,
          connection: false,
          geometry: false,
          unitK: false,
          totalK: false,
          stdRef: false,
        },
        equipment: {
          ...DEFAULT_PDF_SCHEDULE_COLUMNS.equipment,
          division: false,
          linkedPipe: false,
          category: false,
          modeInput: false,
          unitDp: false,
          notes: false,
        },
      };

      const filteredDoc = await buildPdfDocument(state, summary, {
        scheduleColumns: customColumns,
      });
      const filteredBytes = new Uint8Array(filteredDoc.output('arraybuffer'));
      expect(filteredBytes.byteLength).toBeGreaterThan(4000);
      expect(new TextDecoder('ascii').decode(filteredBytes.slice(0, 5))).toBe('%PDF-');

      const filteredText = extractPdfText(filteredDoc);
      // Kept headers remain present
      expect(filteredText).toContain('Workspace Division (Section Divider)');
      expect(filteredText).toContain('Pipe Name / Tag');
      expect(filteredText).toContain('Fitting Name / Tag');
      expect(filteredText).toContain('Equipment Name / Tag');
      expect(filteredText).toContain('Total dP\n(kPa)');
      // Disabled headers and column-only values are omitted from the tables
      expect(filteredText).not.toContain('% of Net TDH');
      expect(filteredText).not.toContain('Pipe dP (kPa)');
      expect(filteredText).not.toContain('Darcy\nf');
      expect(filteredText).not.toContain('Std Ref');
      expect(filteredText).not.toContain('Notes / Equivalent Cv-Kv');
      expect(filteredText).not.toContain('Mode & Input');
      expect(filteredText).not.toContain('\u2014');

      // Edge case: disabling every column in all 4 tables falls back cleanly to primary identifier column without throwing
      const allFalseColumns: PdfScheduleColumns = {
        divisions: Object.fromEntries(
          Object.keys(DEFAULT_PDF_SCHEDULE_COLUMNS.divisions).map((k) => [k, false]),
        ) as PdfScheduleColumns['divisions'],
        pipes: Object.fromEntries(
          Object.keys(DEFAULT_PDF_SCHEDULE_COLUMNS.pipes).map((k) => [k, false]),
        ) as PdfScheduleColumns['pipes'],
        fittings: Object.fromEntries(
          Object.keys(DEFAULT_PDF_SCHEDULE_COLUMNS.fittings).map((k) => [k, false]),
        ) as PdfScheduleColumns['fittings'],
        equipment: Object.fromEntries(
          Object.keys(DEFAULT_PDF_SCHEDULE_COLUMNS.equipment).map((k) => [k, false]),
        ) as PdfScheduleColumns['equipment'],
      };

      const fallbackDoc = await buildPdfDocument(state, summary, {
        scheduleColumns: allFalseColumns,
      });
      const fallbackBytes = new Uint8Array(fallbackDoc.output('arraybuffer'));
      expect(fallbackBytes.byteLength).toBeGreaterThan(3000);
      expect(new TextDecoder('ascii').decode(fallbackBytes.slice(0, 5))).toBe('%PDF-');
      const fallbackText = extractPdfText(fallbackDoc);
      expect(fallbackText).toContain('Workspace Division (Section Divider)');
      expect(fallbackText).toContain('Pipe Name / Tag');
      expect(fallbackText).toContain('Fitting Name / Tag');
      expect(fallbackText).toContain('Equipment Name / Tag');
    },
    20_000,
  );
});
