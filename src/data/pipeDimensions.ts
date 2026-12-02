import type {
  NominalPipeSize,
  PipeDimensionRow,
  PipeMaterialId,
  PipeMaterialSpec,
  PipeStandardSpec,
  UnitSystem,
} from '../types';

const MM_PER_INCH = 25.4;
const MM_PER_FOOT = 304.8;

/**
 * Exact 20 commercial ASME B36.10M Schedule 40 nominal pipe sizes (1/2" to 24", excl. 22").
 */
export const NPS_LIST: readonly NominalPipeSize[] = [
  '1/2"',
  '3/4"',
  '1"',
  '1-1/4"',
  '1-1/2"',
  '2"',
  '2-1/2"',
  '3"',
  '3-1/2"',
  '4"',
  '5"',
  '6"',
  '8"',
  '10"',
  '12"',
  '14"',
  '16"',
  '18"',
  '20"',
  '24"',
] as const;

/**
 * Clean SI nominal diameters (DN integers in mm) mapped 1-to-1 to ASME NPS.
 */
export const DN_BY_NPS: Record<NominalPipeSize, number> = {
  '1/2"': 15,
  '3/4"': 20,
  '1"': 25,
  '1-1/4"': 32,
  '1-1/2"': 40,
  '2"': 50,
  '2-1/2"': 65,
  '3"': 80,
  '3-1/2"': 90,
  '4"': 100,
  '5"': 125,
  '6"': 150,
  '8"': 200,
  '10"': 250,
  '12"': 300,
  '14"': 350,
  '16"': 400,
  '18"': 450,
  '20"': 500,
  '24"': 600,
};

export const NPS_BY_DN: Record<number, NominalPipeSize> = Object.fromEntries(
  (Object.entries(DN_BY_NPS) as [NominalPipeSize, number][]).map(([nps, dn]) => [dn, nps]),
);

function makeDimRow(
  standard: PipeStandardSpec,
  nps: NominalPipeSize,
  dn: number,
  odIn: number,
  odMmPub: number,
  wtIn: number,
  wtMmPub: number,
  strictSch40Note?: string,
): PipeDimensionRow {
  // Exact decimal subtraction to avoid IEEE-754 drift (e.g. 0.840 - 2*0.109 = 0.622)
  const idIn = Math.round((odIn - 2 * wtIn) * 1000) / 1000;
  return {
    standard,
    nps,
    dn,
    odIn,
    odMm: odIn * MM_PER_INCH,
    odMmPub,
    wtIn,
    wtMm: wtIn * MM_PER_INCH,
    wtMmPub,
    idIn,
    idMm: idIn * MM_PER_INCH,
    ...(strictSch40Note ? { strictSch40Note } : {}),
  };
}

/**
 * Verified ASME B36.10M-2018 / B36.10-2022 Table 2-1 Schedule 40 Carbon Steel
 * (Seamless ASTM A106 & ERW ASTM A53 share identical dimensions).
 * Strictly Schedule 40 at 12"-24" (NOT STD 0.375"). NPS 22" excluded (no Sch 40 in B36.10M).
 */
export const ASME_B36_10M_SCH40_TABLE: readonly PipeDimensionRow[] = [
  makeDimRow('ASME_B36_10M_SCH40', '1/2"', 15, 0.840, 21.3, 0.109, 2.77),
  makeDimRow('ASME_B36_10M_SCH40', '3/4"', 20, 1.050, 26.7, 0.113, 2.87),
  makeDimRow('ASME_B36_10M_SCH40', '1"', 25, 1.315, 33.4, 0.133, 3.38),
  makeDimRow('ASME_B36_10M_SCH40', '1-1/4"', 32, 1.660, 42.2, 0.140, 3.56),
  makeDimRow('ASME_B36_10M_SCH40', '1-1/2"', 40, 1.900, 48.3, 0.145, 3.68),
  makeDimRow('ASME_B36_10M_SCH40', '2"', 50, 2.375, 60.3, 0.154, 3.91),
  makeDimRow('ASME_B36_10M_SCH40', '2-1/2"', 65, 2.875, 73.0, 0.203, 5.16),
  makeDimRow('ASME_B36_10M_SCH40', '3"', 80, 3.500, 88.9, 0.216, 5.49),
  makeDimRow('ASME_B36_10M_SCH40', '3-1/2"', 90, 4.000, 101.6, 0.226, 5.74),
  makeDimRow('ASME_B36_10M_SCH40', '4"', 100, 4.500, 114.3, 0.237, 6.02),
  makeDimRow('ASME_B36_10M_SCH40', '5"', 125, 5.563, 141.3, 0.258, 6.55),
  makeDimRow('ASME_B36_10M_SCH40', '6"', 150, 6.625, 168.3, 0.280, 7.11),
  makeDimRow('ASME_B36_10M_SCH40', '8"', 200, 8.625, 219.1, 0.322, 8.18),
  makeDimRow('ASME_B36_10M_SCH40', '10"', 250, 10.750, 273.0, 0.365, 9.27),
  makeDimRow(
    'ASME_B36_10M_SCH40',
    '12"',
    300,
    12.750,
    323.8,
    0.406,
    10.31,
    'Strict Sch 40 (WT = 0.406" / 10.31 mm; heavier than STD 0.375")',
  ),
  makeDimRow(
    'ASME_B36_10M_SCH40',
    '14"',
    350,
    14.000,
    355.6,
    0.438,
    11.13,
    'Strict Sch 40 (WT = 0.438" / 11.13 mm; heavier than STD 0.375")',
  ),
  makeDimRow(
    'ASME_B36_10M_SCH40',
    '16"',
    400,
    16.000,
    406.4,
    0.500,
    12.70,
    'Strict Sch 40 (WT = 0.500" / 12.70 mm; heavier than STD 0.375")',
  ),
  makeDimRow(
    'ASME_B36_10M_SCH40',
    '18"',
    450,
    18.000,
    457.0,
    0.562,
    14.27,
    'Strict Sch 40 (WT = 0.562" / 14.27 mm; heavier than STD 0.375")',
  ),
  makeDimRow(
    'ASME_B36_10M_SCH40',
    '20"',
    500,
    20.000,
    508.0,
    0.594,
    15.09,
    'Strict Sch 40 (WT = 0.594" / 15.09 mm; heavier than STD 0.375")',
  ),
  makeDimRow(
    'ASME_B36_10M_SCH40',
    '24"',
    600,
    24.000,
    610.0,
    0.688,
    17.48,
    'Strict Sch 40 (WT = 0.688" / 17.48 mm; heavier than STD 0.375")',
  ),
];

/**
 * Verified ASME B36.19M-2018 / B36.19-2022 Table 1 / 2-1 Schedule 40S Stainless Steel (NPS 1/2" to 12").
 * Schedule 40S is NOT defined above NPS 12" (DN 300).
 * Note: At NPS 12", Sch 40S WT = 0.375" (ID = 12.000" / 304.800 mm), diverging from B36.10M Sch 40.
 */
export const ASME_B36_19M_SCH40S_TABLE: readonly PipeDimensionRow[] = [
  makeDimRow('ASME_B36_19M_SCH40S', '1/2"', 15, 0.840, 21.3, 0.109, 2.77),
  makeDimRow('ASME_B36_19M_SCH40S', '3/4"', 20, 1.050, 26.7, 0.113, 2.87),
  makeDimRow('ASME_B36_19M_SCH40S', '1"', 25, 1.315, 33.4, 0.133, 3.38),
  makeDimRow('ASME_B36_19M_SCH40S', '1-1/4"', 32, 1.660, 42.2, 0.140, 3.56),
  makeDimRow('ASME_B36_19M_SCH40S', '1-1/2"', 40, 1.900, 48.3, 0.145, 3.68),
  makeDimRow('ASME_B36_19M_SCH40S', '2"', 50, 2.375, 60.3, 0.154, 3.91),
  makeDimRow('ASME_B36_19M_SCH40S', '2-1/2"', 65, 2.875, 73.0, 0.203, 5.16),
  makeDimRow('ASME_B36_19M_SCH40S', '3"', 80, 3.500, 88.9, 0.216, 5.49),
  makeDimRow('ASME_B36_19M_SCH40S', '3-1/2"', 90, 4.000, 101.6, 0.226, 5.74),
  makeDimRow('ASME_B36_19M_SCH40S', '4"', 100, 4.500, 114.3, 0.237, 6.02),
  makeDimRow('ASME_B36_19M_SCH40S', '5"', 125, 5.563, 141.3, 0.258, 6.55),
  makeDimRow('ASME_B36_19M_SCH40S', '6"', 150, 6.625, 168.3, 0.280, 7.11),
  makeDimRow('ASME_B36_19M_SCH40S', '8"', 200, 8.625, 219.1, 0.322, 8.18),
  makeDimRow('ASME_B36_19M_SCH40S', '10"', 250, 10.750, 273.1, 0.365, 9.27),
  makeDimRow(
    'ASME_B36_19M_SCH40S',
    '12"',
    300,
    12.750,
    323.9,
    0.375,
    9.53,
    'ASME B36.19M Sch 40S WT = 0.375" (9.53 mm), ID = 12.000" (304.800 mm): diverges from B36.10M Sch 40 (WT = 0.406", ID = 11.938").',
  ),
];

export const CARBON_STEEL_ROUGHNESS_MM = 0.04572; // Exact 0.00015 ft (Crane TP-410 / Moody / ASHRAE IP)
export const CARBON_STEEL_ROUGHNESS_FT = 0.00015;
export const STAINLESS_STEEL_ROUGHNESS_MM = 0.015;
export const STAINLESS_STEEL_ROUGHNESS_FT = STAINLESS_STEEL_ROUGHNESS_MM / MM_PER_FOOT;

export const PIPE_MATERIALS: readonly PipeMaterialSpec[] = [
  {
    id: 'CS_SEAMLESS_A106_SCH40',
    name: 'Carbon Steel Sch 40 - ERW / Seamless (ASTM A53 / A106)',
    shortName: 'Carbon Steel (ERW/Seamless) Sch 40',
    shortLabel: 'Carbon Steel (ERW/Seamless)',
    standardSpec: 'ASME_B36_10M_SCH40',
    astmSpec: 'ASTM A53 / A106',
    asmeCitation: 'ASME B36.10M-2018 / B36.10-2022 Table 2-1',
    roughnessMm: CARBON_STEEL_ROUGHNESS_MM,
    roughnessFt: CARBON_STEEL_ROUGHNESS_FT,
    roughnessNote:
      '0.04572 mm (0.00015 ft exact per Crane TP-410 p. A-23 / Moody 1944 / ASHRAE Ch. 22 IP; ASHRAE SI prints rounded 0.045 mm; identical dimensions for ASTM A53 ERW & ASTM A106 Seamless).',
    minNps: '1/2"',
    maxNps: '24"',
    boundaryNote:
      'Strict Schedule 40 from NPS 1/2" to 24" (NPS 12"-24" heavier than STD 0.375"). NPS 22" has no B36.10M Sch 40 definition.',
  },
  {
    id: 'SS_304_316_SCH40S',
    name: 'Stainless Steel Sch 40S (ASTM A312 / ASME B36.19M)',
    shortName: 'SS 304/316 Sch 40S',
    shortLabel: 'Stainless Steel',
    standardSpec: 'ASME_B36_19M_SCH40S',
    astmSpec: 'ASTM A312/A312M',
    asmeCitation: 'ASME B36.19M-2018 / B36.19-2022 Table 1 / 2-1',
    roughnessMm: STAINLESS_STEEL_ROUGHNESS_MM,
    roughnessFt: STAINLESS_STEEL_ROUGHNESS_FT,
    roughnessNote:
      '0.015 mm (0.0000492 ft) clean commercial stainless steel (editable per section for welded mill finishes).',
    minNps: '1/2"',
    maxNps: '12"',
    boundaryNote:
      'ASME B36.19M defines Sch 40S strictly through NPS 12" (DN 300). At 12", 40S WT = 0.375" (9.53 mm) vs B36.10M Sch 40 0.406" (10.31 mm). Sizes > 12" require ASME B36.10M Sch 40.',
  },
];

export const PIPE_MATERIAL_MAP: Record<PipeMaterialId, PipeMaterialSpec> = {
  CS_SEAMLESS_A106_SCH40: PIPE_MATERIALS[0],
  CS_ERW_A53_SCH40: PIPE_MATERIALS[0],
  SS_304_316_SCH40S: PIPE_MATERIALS[1],
};

/**
 * Normalizes legacy Carbon Steel ERW IDs to the unified Carbon Steel (ERW/Seamless) ID.
 */
export function normalizePipeMaterialId(
  materialId: PipeMaterialId,
): 'CS_SEAMLESS_A106_SCH40' | 'SS_304_316_SCH40S' {
  return materialId === 'SS_304_316_SCH40S' ? 'SS_304_316_SCH40S' : 'CS_SEAMLESS_A106_SCH40';
}

const B36_10M_MAP = new Map<NominalPipeSize, PipeDimensionRow>(
  ASME_B36_10M_SCH40_TABLE.map((row) => [row.nps, row]),
);

const B36_19M_MAP = new Map<NominalPipeSize, PipeDimensionRow>(
  ASME_B36_19M_SCH40S_TABLE.map((row) => [row.nps, row]),
);

export function getPipeDimensionByStandard(
  standard: PipeStandardSpec,
  nps: NominalPipeSize,
): PipeDimensionRow | undefined {
  return standard === 'ASME_B36_19M_SCH40S' ? B36_19M_MAP.get(nps) : B36_10M_MAP.get(nps);
}

export function getPipeDimension(
  materialId: PipeMaterialId,
  nps: NominalPipeSize,
): PipeDimensionRow | undefined {
  const mat = PIPE_MATERIAL_MAP[materialId];
  return getPipeDimensionByStandard(mat.standardSpec, nps);
}

export function isSizeSupportedForMaterial(
  materialId: PipeMaterialId,
  nps: NominalPipeSize,
): boolean {
  return getPipeDimension(materialId, nps) !== undefined;
}

export function getAvailableSizesForMaterial(
  materialId: PipeMaterialId,
): readonly NominalPipeSize[] {
  const mat = PIPE_MATERIAL_MAP[materialId];
  const table =
    mat.standardSpec === 'ASME_B36_19M_SCH40S'
      ? ASME_B36_19M_SCH40S_TABLE
      : ASME_B36_10M_SCH40_TABLE;
  return table.map((row) => row.nps);
}

export function getDnForNps(nps: NominalPipeSize): number {
  return DN_BY_NPS[nps];
}

export type SiPipeLabelStyle = 'full' | 'dn' | 'mm';

/**
 * Formats a clean SI nominal pipe size label (NEVER decimal inner diameters).
 * - 'full': "150 mm (DN 150)"
 * - 'dn': "DN 150"
 * - 'mm': "150 mm"
 */
export function formatPipeSizeSi(
  npsOrDn: NominalPipeSize | number,
  style: SiPipeLabelStyle = 'full',
): string {
  const dn = typeof npsOrDn === 'number' ? npsOrDn : DN_BY_NPS[npsOrDn];
  if (style === 'dn') return `DN ${dn}`;
  if (style === 'mm') return `${dn} mm`;
  return `${dn} mm (DN ${dn})`;
}

/**
 * Formats a clean US Customary nominal pipe size label (e.g. `6"`).
 */
export function formatPipeSizeUs(nps: NominalPipeSize): string {
  return nps;
}

/**
 * Formats a clean pipe size selector label in the active unit system.
 */
export function formatPipeSizeLabel(
  nps: NominalPipeSize,
  unitSystem: UnitSystem,
  siStyle: SiPipeLabelStyle = 'full',
): string {
  return unitSystem === 'SI' ? formatPipeSizeSi(nps, siStyle) : formatPipeSizeUs(nps);
}

/**
 * Dual standard label for reports and engineering tables (e.g. `6" (DN 150)` or `DN 150 (6")`).
 */
export function formatPipeSizeDual(nps: NominalPipeSize, unitSystem: UnitSystem = 'SI'): string {
  const dn = DN_BY_NPS[nps];
  return unitSystem === 'SI' ? `DN ${dn} (${nps})` : `${nps} (DN ${dn})`;
}
