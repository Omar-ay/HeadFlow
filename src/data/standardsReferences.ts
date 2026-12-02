import type { StandardReferenceEntry, WhereUsedMapping } from '../types';

/**
 * Authoritative Engineering Standards & Reference Registry.
 * Used by the built-in Standards & References Drawer, Excel Sheet 4, and PDF Section 6.
 */
export const STANDARDS_REFERENCES: readonly StandardReferenceEntry[] = [
  {
    id: 'ASME-B36-10M',
    shortCode: 'ASME B36.10M / ASTM A106 & A53',
    standardTitle: 'ASME B36.10M-2018 / B36.10-2022 - Welded and Seamless Wrought Steel Pipe',
    edition: '2018 / 2022 (ASTM A106/A106M & ASTM A53/A53M)',
    sectionOrTable: 'Table 2-1 (Strict Schedule 40, NPS 1/2" to 24", excl. 22")',
    summary:
      'Defines exact outside diameter (OD) and strict Schedule 40 wall thickness (WT) for Seamless ASTM A106 and ERW ASTM A53 carbon steel pipe (identical dimensions). For NPS 12"–24", strict Sch 40 walls (0.406"–0.688") are heavier than STD (0.375"). NPS 22" has no Sch 40 definition in ASME B36.10M and is excluded. Internal SI calculations use exact ID = (OD_in − 2·WT_in) × 25.4 mm for zero SI↔US drift.',
    equationsOrConstants: [
      'ID (in) = OD (in) − 2 × WT (in)',
      'ID (mm, exact) = ID (in) × 25.4 (ASME printed rounded mm displayed alongside)',
      'NPS 12"–24": Strict Sch 40 WT = 0.406", 0.438", 0.500", 0.562", 0.594", 0.688"',
    ],
    whereUsed: [
      'Pipe Section Size & Material selector (CS Seamless A106 / CS ERW A53)',
      'Section Hydraulic Telemetry (OD, WT, ID, Area)',
      'Excel Sheet 2 (Pipe Sections Schedule) & PDF Section 2',
    ],
    drawerTab: 'PIPE_DIMENSIONS',
  },
  {
    id: 'ASME-B36-19M',
    shortCode: 'ASME B36.19M / ASTM A312',
    standardTitle: 'ASME B36.19M-2018 / B36.19-2022 - Stainless Steel Pipe',
    edition: '2018 / 2022 (ASTM A312/A312M)',
    sectionOrTable: 'Table 1 / Table 2-1 (Schedule 40S, NPS 1/2" to 12")',
    summary:
      'Defines Schedule 40S stainless steel pipe dimensions strictly through NPS 12" (DN 300). NPS 1/2"–10" match B36.10M Sch 40; at NPS 12", Sch 40S WT = 0.375" (9.525 mm exact, 9.53 mm pub, ID = 12.000" / 304.800 mm), diverging from B36.10M Sch 40 (WT = 0.406", ID = 11.938"). Above NPS 12", Sch 40S is NOT defined in ASME B36.19M.',
    equationsOrConstants: [
      'Valid Sch 40S scope: NPS 1/2" through 12" (DN 15 to DN 300)',
      'NPS 12" Sch 40S: OD = 12.750", WT = 0.375", ID = 12.000" (304.800 mm)',
      'NPS 14"–24": Sch 40S omitted by standard; use ASME B36.10M Sch 40 if required',
    ],
    whereUsed: [
      'Pipe Section Material selector (SS 304/316 Sch 40S)',
      'Automatic NPS > 12" boundary guard & tooltip',
      'Standards Drawer Pipe Table Viewer, Excel Sheet 2 & PDF Section 2',
    ],
    drawerTab: 'PIPE_DIMENSIONS',
  },
  {
    id: 'IAPWS-95-NIST',
    shortCode: 'NIST / IAPWS-95 & ASHRAE Ch. 1',
    standardTitle: 'IAPWS-95 / CIPM (Tanaka et al. 2001) / NIST Chemistry WebBook - Water Density',
    edition: 'Wagner & Pruß (2002); ASHRAE Handbook - Fundamentals Ch. 1 Table 3 (2017/2021)',
    sectionOrTable: 'Thermodynamic Properties of Pure Liquid Water (4–100 °C at 101.325 kPa)',
    summary:
      'Authoritative density ρ(T) of pure liquid water from 4 °C to 100 °C (default CHW operating point 7.0 °C / 44.6 °F: ρ = 999.90 kg/m³ = 62.4217 lb/ft³). Intermediate temperatures use linear interpolation on ρ(T).',
    equationsOrConstants: [
      '7.0 °C (44.6 °F) CHW Default: ρ = 999.90 kg/m³ (62.4217 lb/ft³)',
      'SG = ρ / 1000.0 (IEC 60534-2-1 exact ρ₀ = 1000.0 kg/m³)',
      'g = 9.80665 m/s² (32.17405 ft/s², ISO 80000-3 / NIST exact)',
    ],
    whereUsed: [
      'System & Fluid Bar (Pure Water temperature lookup & interpolation)',
      'Dynamic pressure (½ρv²), head conversion (ΔP/ρg), and Specific Gravity SG',
      'Excel Sheet 1 Block B & PDF Section 1',
    ],
    drawerTab: 'FLUID_PROPERTIES',
  },
  {
    id: 'IAPWS-2008',
    shortCode: 'IAPWS-2008 & ASHRAE Ch. 1',
    standardTitle: 'IAPWS Formulation 2008 - Viscosity of Ordinary Water Substance',
    edition: 'Huber et al. (2009); ASHRAE Handbook - Fundamentals Ch. 1 Table 6 (2017/2021)',
    sectionOrTable: 'Transport Properties of Pure Liquid Water (4–100 °C at 101.325 kPa)',
    summary:
      'Authoritative dynamic viscosity μ(T) of pure liquid water (at 7.0 °C: μ = 0.0014271 Pa·s = 1.4271 cP; ν = μ/ρ = 1.42724×10⁻⁶ m²/s). Intermediate temperatures use Arrhenius log-linear interpolation on ln(μ).',
    equationsOrConstants: [
      '7.0 °C (44.6 °F) CHW Default: μ = 0.0014271 Pa·s (1.4271 cP)',
      'Kinematic viscosity ν = μ / ρ (m²/s)',
      'Intermediate T: ln(μ(T)) linearly interpolated between bracketing table points',
    ],
    whereUsed: [
      'Reynolds number Re = ρvD/μ = vD/ν',
      'Custom Fluid dynamic viscosity conversion (1 cP = 0.001 Pa·s)',
      'Standards Drawer Water Properties Table',
    ],
    drawerTab: 'FLUID_PROPERTIES',
  },
  {
    id: 'ASHRAE-F3-DARCY',
    shortCode: 'ASHRAE Ch. 3 / Colebrook-White',
    standardTitle: 'ASHRAE Handbook - Fundamentals Ch. 3 (Fluid Flow) & Crane TP-410 Ch. 1',
    edition: 'ASHRAE 2017/2021; Colebrook (1939); Haaland (1983); Swamee & Jain (1976)',
    sectionOrTable: 'Darcy-Weisbach Friction Loss & Colebrook-White Friction Factor',
    summary:
      'Uses Darcy friction factor f (explicitly Darcy f = 4 × Fanning f_F). Laminar (0 < Re < 2300): exact Hagen-Poiseuille f = 64/Re. Turbulent (Re > 4000): implicit Colebrook-White solved via Newton-Raphson seeded by Haaland (1983) to residual < 10⁻¹². Transitional (2300 ≤ Re ≤ 4000): deterministic C⁰ linear interpolation between f_lam(2300) and f_CW(4000) with mandatory instability warning.',
    equationsOrConstants: [
      'ΔP_pipe = f · (L/D) · (ρv²/2)  |  h_f = f · (L/D) · (v²/2g)',
      'Re = (ρ · v · D) / μ',
      'Laminar (Re < 2300): f = 64 / Re (Darcy f - NEVER Fanning 16/Re)',
      'Turbulent (Re > 4000): 1/√f = −2·log₁₀((ε/D)/3.7 + 2.51/(Re·√f))',
      'Haaland seed: 1/√f₀ = −1.8·log₁₀(((ε/D)/3.7)^1.11 + 6.9/Re)',
    ],
    whereUsed: [
      'Pipe Section friction factor f, Reynolds number, flow regime, friction rate & pipe ΔP',
      'Excel Sheet 2 (Cols 14–19) & PDF Section 2',
    ],
    drawerTab: 'FRICTION_LIMITS',
  },
  {
    id: 'ASHRAE-F22-ROUGHNESS',
    shortCode: 'ASHRAE Ch. 22 / Moody / Crane',
    standardTitle: 'ASHRAE Handbook - Fundamentals Ch. 22 (Pipe Design) & Crane TP-410 p. A-23',
    edition: 'ASHRAE 2017/2021; Moody (1944); Crane TP-410 (2009/2018)',
    sectionOrTable: 'Table 1 / Pipe Friction Absolute Surface Roughness (ε)',
    summary:
      'Clean commercial carbon steel (ASTM A106 Seamless & ASTM A53 ERW) locked at ε = 0.04572 mm (0.00015 ft exact per Crane TP-410 / Moody / ASHRAE IP; ASHRAE SI prints rounded 0.045 mm, <0.3% impact on f). Clean commercial stainless steel (ASME B36.19M Sch 40S) locked at ε = 0.015 mm (0.0000492 ft), with optional per-section override.',
    equationsOrConstants: [
      'Clean Carbon Steel (A106 / A53): ε = 0.04572 mm = 0.00015 ft (ASHRAE SI note: 0.045 mm)',
      'Clean Stainless Steel (Sch 40S): ε = 0.015 mm = 0.00004921 ft',
      'Relative roughness = ε / D',
    ],
    whereUsed: [
      'Default material roughness & per-section roughness override',
      'Colebrook-White relative roughness ε/D calculation',
      'Excel Sheet 1 Block B & Sheet 2 Col 9',
    ],
    drawerTab: 'FRICTION_LIMITS',
  },
  {
    id: 'ASHRAE-F22-LIMITS',
    shortCode: 'ASHRAE Ch. 22 Sizing Limits',
    standardTitle: 'ASHRAE Handbook - Fundamentals Ch. 22 (Pipe Design - Water Piping)',
    edition: '2017 / 2021 (Carrier 1960 Erosion Velocity Basis)',
    sectionOrTable: 'Water Piping Sizing, Friction Rate & Erosion Velocity Limits',
    summary:
      'Checks velocity and friction loss rate per section: pipes ≤ DN 50 (≤ 2") enforce max velocity 1.2 m/s (4.0 ft/s) for noise control (overriding higher profile limits); pipes > DN 50 (> 2") check friction rate ≤ 400 Pa/m (4.0 ft/100 ft, typical 100–400 Pa/m) and active service/operating-hour erosion velocity limit (2,000h: 4.3 m/s; 4,000h: 3.7 m/s; 8,000h: 2.4 m/s; Pump Discharge: 3.7 m/s; Pump Suction: 2.1 m/s; Headers/Risers & General Service: 3.1 m/s). Velocities < 0.6 m/s (2.0 ft/s) at Q > 0 emit a low-velocity CAUTION for air-entrainment / sedimentation.',
    equationsOrConstants: [
      'NPS ≤ 2" (DN ≤ 50): Max Velocity ≤ 1.2 m/s (4.0 ft/s)',
      'NPS > 2" (DN > 50): Max Friction Rate ≤ 400 Pa/m (4.0 ft/100 ft)',
      'Low Velocity Advisory (Q > 0): < 0.6 m/s (2.0 ft/s) -> CAUTION',
      'Profiles: 2000h=4.3 | 4000h=3.7 | 8000h=2.4 | Disch=3.7 | Suct=2.1 | Hdr/Gen=3.1 m/s',
    ],
    whereUsed: [
      'Section Velocity & Friction Rate PASS/CAUTION/EXCEED badges',
      'Sticky KPI Banner ASHRAE compliance card',
      'Excel Sheet 1 Block E, Sheet 2 Cols 13 & 18, PDF Section 2',
    ],
    drawerTab: 'FRICTION_LIMITS',
  },
  {
    id: 'CRANE-TP410-FT',
    shortCode: 'Crane TP-410 p. A-26 (f_T)',
    standardTitle: 'Crane Technical Paper No. 410 - Flow of Fluids Through Valves, Fittings, and Pipe',
    edition: '2009 / 2018 Edition',
    sectionOrTable: 'Appendix A, p. A-26 - Friction Factors for Clean Commercial Steel in Complete Turbulence (f_T)',
    summary:
      'Provides the locked 20-size tabulated fully turbulent friction factor f_T (0.027 at 1/2" down to 0.012 at 24") for K = (L_e/D)·f_T. Per Crane TP-410 Ch. 2 p. 2-10, clean commercial steel f_T is ALWAYS used in K = (L_e/D)·f_T regardless of pipe material (including stainless steel 40S).',
    equationsOrConstants: [
      'K = (L_e / D) × f_T  (f_T strictly clean commercial steel per NPS)',
      '1/2"=0.027 | 1"=0.023 | 2"=0.019 | 4"=0.017 | 6"=0.015 | 8"=0.014 | 12"-16"=0.013 | 18"-24"=0.012',
    ],
    whereUsed: [
      'All L_e/D-based fittings and valves K-factor calculations',
      'Section Hydraulic Telemetry (f_T readout) & Excel Sheet 3 Table 3A',
    ],
    drawerTab: 'FITTINGS_K',
  },
  {
    id: 'CRANE-TP410-FITTINGS',
    shortCode: 'ASHRAE Ch. 22 Tables 1 & 2 / Crane TP-410',
    standardTitle: 'ASHRAE Handbook - Fundamentals Ch. 22 Tables 1 & 2 & Crane TP-410 p. A-29',
    edition: 'ASHRAE 2009 / 2017 / 2021; Crane TP-410 (2009/2018)',
    sectionOrTable: 'Ch. 22 Tables 1 & 2 (p. 22.2) - Screwed & Flanged/Welded Pipe Fitting K Factors',
    summary:
      'Elbows (90° Regular, 90° Long Radius, 45°), 180° Return Bends, Tees (Line & Branch), and Pipe Entrances (Square/Sharp 0.50, Projected 1.0, Bell Mouth / Rounded r/d 0.02..>=0.15 -> 0.28..0.05) match ASHRAE Ch. 22 Tables 1 & 2 by nominal DN and connection type; Pipe Exits use K = 1.0. Auto connection selects Threaded for NPS <= 2" and Flanged/Welded for NPS >= 2-1/2".',
    equationsOrConstants: [
      'ΔP_fit = (Qty · K_sec) · (ρv² / 2)  |  h_fit = (Qty · K_sec) · (v² / 2g)',
      'Auto Connection: NPS <= 2" (DN 50) -> Threaded | NPS >= 2-1/2" (DN 65) -> Flanged/Welded',
      'Exit K = 1.0 | Entrance Sharp = 0.50, Projecting = 1.00, Bell Mouth (r/d >= 0.15) = 0.05',
    ],
    whereUsed: [
      'Visual Fitting Picker & Parametric SVG Modal',
      'Fittings Schedule in UI, Excel Sheet 3 Table 3A, and PDF Section 3',
    ],
    drawerTab: 'FITTINGS_K',
  },
  {
    id: 'CRANE-TP410-RED-ENL',
    shortCode: 'Crane TP-410 p. A-26 (Red/Enl)',
    standardTitle: 'Crane Technical Paper No. 410 - Sudden & Gradual Contractions and Enlargements',
    edition: '2009 / 2018 Edition',
    sectionOrTable: 'Appendix A, p. A-26 - Formulas 1, 2, 3, and 4',
    summary:
      'Exact β = d_small / d_large and included cone angle θ equations for concentric reducers and enlargers. K₁ is ALWAYS referenced to smaller-pipe velocity v_small; when attached to the larger-pipe section, K₂ = K₁ / β⁴ is referenced to v_large so physical ΔP is identically invariant regardless of attachment side.',
    equationsOrConstants: [
      'β = d_small / d_large (0 < β < 1); θ = total included cone angle (1°–180°)',
      'Reducer θ ≤ 45° (F1): K₁ = 0.8·sin(θ/2)·(1 − β²)',
      'Reducer 45° < θ ≤ 180° (F2): K₁ = 0.5·(1 − β²)·√sin(θ/2)  [Sudden θ=180°: 0.5(1−β²)]',
      'Enlarger θ ≤ 45° (F3): K₁ = 2.6·sin(θ/2)·(1 − β²)²',
      'Enlarger 45° < θ ≤ 180° (F4): K₁ = (1 − β²)²  [Borda-Carnot]',
      'Velocity ref conversion: K_large = K₁ / β⁴  =>  ΔP = K₁·½ρv_small² = K_large·½ρv_large²',
    ],
    whereUsed: [
      'Sudden & Gradual Reducer / Enlarger calculations and interactive SVG cone geometry',
      'Excel Sheet 3 Table 3A (Velocity Ref Note column) & PDF Section 3',
    ],
    drawerTab: 'FITTINGS_K',
  },
  {
    id: 'CRANE-TP410-VALVES',
    shortCode: 'ASHRAE Ch. 22 & Tabulated Kv / Crane',
    standardTitle: 'ASHRAE Ch. 22 Tables 1 & 2, Tabulated Full-Open Valve Kv & Crane TP-410',
    edition: 'ASHRAE 2009/2021; IEC 60534-2-1; Crane TP-410 (2009/2018)',
    sectionOrTable: 'Ch. 22 Tables 1 & 2 & Full-Open Valve Flow Coefficients (Kv)',
    summary:
      'Gate (Threaded 0.33..0.12; Flanged 0.34..0.05), Globe (Threaded 14..5.7; Flanged 13..5.7), and Standard Swing Check (Threaded 5.5..2.0; Flanged 2.0) match ASHRAE Ch. 22 Tables 1 & 2. Full-Port Ball (DN 15-50), Concentric Butterfly (DN 50-600), and Double-Door Wafer Check (DN 50-600) auto-select tabulated full-open Kv converted to K via IEC 60534-2-1 (with Crane f_T fallback outside range). Clearway Swing Check uses 50 f_T and Globe Lift Check uses 600 f_T.',
    equationsOrConstants: [
      'Kv -> K conversion (rho0 = 1000 kg/m3): K = 1.59888e-3 * D_mm^4 / Kv^2',
      'Ball (DN 15-50): Kv = 31..420 | Butterfly (DN 50-600): Kv = 98..36851',
      'Double-Door Wafer Check (DN 50-600): Kv = 63..17573 | Clearway Swing = 50·f_T | Lift Globe = 600·f_T',
      'Gate & Globe & Standard Swing Check: ASHRAE Ch. 22 Table 1 (Screwed) / Table 2 (Flanged)',
    ],
    whereUsed: [
      'Valve fittings in Visual Fitting Picker & One-Click Equipment Hookup Kits',
      'Excel Sheet 3 Table 3A & PDF Section 3',
    ],
    drawerTab: 'FITTINGS_K',
  },
  {
    id: 'CRANE-TP410-STRAINER',
    shortCode: 'Clean Strainer Kv Basis',
    standardTitle: 'Y-Strainer Clean Screen Kv & Fouled Datasheet Basis',
    edition: 'Tabulated Clean Screen Flow Coefficient & HVAC Piping Practice',
    sectionOrTable: 'Clean Screen Kv (DN 50-350) / 250·f_T Screening Fallback',
    summary:
      'Y-Strainer fittings auto-select tabulated clean-screen Kv (68 at DN 50 to 2700 at DN 350, converted to K via pipe ID), falling back to K = 250·f_T outside DN 50-350. For final CHWP head design, engineers should verify manufacturer fouled (50% clogged) ΔP from submittal curves and enter it under Equipment (Datasheet ΔP).',
    equationsOrConstants: [
      'Clean Y-Strainer (DN 50-350): Kv = 68..2700 -> K | Fallback: K = 250 · f_T',
      'Advisory: Replace with manufacturer fouled (50% clogged) datasheet ΔP for final pump selection',
    ],
    whereUsed: [
      'Y-Strainer (K-Factor Mode) fitting & Equipment Hookup Kits',
      'Fittings advisory banner & Excel Sheet 3 / PDF Section 3',
    ],
    drawerTab: 'FITTINGS_K',
  },
  {
    id: 'ISA-IEC-CVKV',
    shortCode: 'ANSI/ISA-75.01 & IEC 60534-2-1',
    standardTitle: 'ANSI/ISA-75.01.01 & IEC 60534-2-1 - Control & Balancing Valve Sizing (Cv / Kv)',
    edition: 'IEC 60534-2-1:2011 / ANSI/ISA-75.01.01-2012',
    sectionOrTable: 'Incompressible Non-Choked Liquid Flow Coefficient Equations',
    summary:
      'Computes valve pressure drop from flow rate, Specific Gravity (SG = ρ / 1000.0 kg/m³ per IEC 60534-2-1), and user-editable Cv or Kv, with exact reciprocal Cv <-> Kv conversion. DRV Balancing Valves (DN 15-300) auto-populate editable full-open Kvs (2.2..1743) by pipe size.',
    equationsOrConstants: [
      'US Cv: ΔP_psi = SG · (Q_GPM / Cv)²  |  ΔP_Pa = ΔP_psi × 6894.757293',
      'SI Kv: ΔP_bar = SG · (Q_m3h / Kv)²  |  ΔP_Pa = ΔP_bar × 100,000',
      'Exact conversion: Cv / Kv = 1.15609923 (~1.156) | Kv / Cv = 0.86497766 (~0.865)',
      'Auto DRV Kvs (DN 15-300): 2.2..1743 (editable; verify against approved submittal)',
    ],
    whereUsed: [
      'Equipment & Valves Cv / Kv pressure drop modes (Control & Balancing Valves)',
      'Excel Sheet 3 Table 3B & PDF Section 4',
    ],
    drawerTab: 'EQUIPMENT_PUMP',
  },
  {
    id: 'ASHRAE-S44-PUMPS',
    shortCode: 'ASHRAE HVAC S&E Ch. 44 / 90.1',
    standardTitle: 'ASHRAE Handbook - HVAC Systems & Equipment Ch. 44 (Centrifugal Pumps) & Ch. 13',
    edition: '2020 / 2024 (with ASHRAE Standard 90.1 hydronic control requirements)',
    sectionOrTable: 'Closed-Loop Hydronic TDH, Pump Power & Equipment Hookup Practice',
    summary:
      'In a closed, pressurized, air-free chilled water circuit, static elevation head cancels completely (Δz_net = 0); pump Net TDH equals the index circuit sum of straight pipe, fittings, and equipment losses. Optional Design Safety Factor % applies to Net TDH to determine Design TDH and Hydraulic, Shaft (Brake), and Motor Electrical Power.',
    equationsOrConstants: [
      'ΔP_net = Σ [ SecQty_i × (ΔP_pipe,i + ΔP_fit,i + ΔP_eq,i) ]',
      'TDH_net (m) = ΔP_net / (ρ · g)  |  TDH_design = TDH_net × (1 + SF%/100)',
      'P_hyd (W) = Q (m³/s) × ΔP_design (Pa) = ρ · g · Q · TDH_design',
      'P_shaft = P_hyd / η_p  |  P_elec = P_shaft / η_m',
      'US Power: 1 HP = 745.69987158 W exact (WHP = P_hyd / 745.69987158; classical Q·H·SG/3960 within 0.15%)',
    ],
    whereUsed: [
      'Sticky KPI Summary Banner (Net TDH, Design Head, Pump Power)',
      'One-Click Equipment Hookup Kits (FAHU/AHU/HEX/Chiller)',
      'Excel Sheet 1 Blocks C–D & PDF Sections 1 & 5',
    ],
    drawerTab: 'EQUIPMENT_PUMP',
  },
];

export const STANDARD_REFERENCE_MAP: Record<string, StandardReferenceEntry> =
  Object.fromEntries(STANDARDS_REFERENCES.map((ref) => [ref.id, ref]));

/**
 * Traceability matrix for Standards Drawer Tab 6 ("Where Used Map").
 */
export const WHERE_USED_MATRIX: readonly WhereUsedMapping[] = [
  {
    uiArea: 'System & Fluid Bar',
    fieldOrColumn: 'Pure Water ρ, μ, ν, SG (4–100 °C, default 7 °C)',
    standardRefIds: ['IAPWS-95-NIST', 'IAPWS-2008'],
    notes: 'Linear ρ interpolation; Arrhenius log-linear ln(μ) interpolation; SG = ρ/1000.',
  },
  {
    uiArea: 'Pipe Section Card',
    fieldOrColumn: 'Pipe Size (DN / NPS) & OD / WT / ID',
    standardRefIds: ['ASME-B36-10M', 'ASME-B36-19M'],
    notes: 'SI selector shows clean nominal DN; telemetry displays exact ASME ID = (OD−2WT)×25.4.',
  },
  {
    uiArea: 'Pipe Section Card',
    fieldOrColumn: 'Roughness ε, Re, Regime, Darcy f, Friction Rate & Pipe ΔP',
    standardRefIds: ['ASHRAE-F3-DARCY', 'ASHRAE-F22-ROUGHNESS'],
    notes: 'Darcy f (64/Re laminar; Colebrook-White turbulent; linear transition warning).',
  },
  {
    uiArea: 'Pipe Section Card & KPI Banner',
    fieldOrColumn: 'Velocity & Friction Rate Compliance Badges',
    standardRefIds: ['ASHRAE-F22-LIMITS'],
    notes: '≤1.2 m/s override for ≤2"; ≤400 Pa/m for >2"; <0.6 m/s low-velocity caution.',
  },
  {
    uiArea: 'Fittings Schedule & SVG Modal',
    fieldOrColumn: 'f_T, L_e/D, Reducer/Enlarger β & θ, Entrance/Exit & Valve K',
    standardRefIds: [
      'CRANE-TP410-FT',
      'CRANE-TP410-FITTINGS',
      'CRANE-TP410-RED-ENL',
      'CRANE-TP410-VALVES',
      'CRANE-TP410-STRAINER',
    ],
    notes: 'Clean steel f_T used for all materials; K_large = K_small/β⁴ keeps reducer/enlarger ΔP invariant.',
  },
  {
    uiArea: 'Equipment & Valves Schedule',
    fieldOrColumn: 'Datasheet ΔP, Control/Balancing Valve Cv & Kv, Hookup Kits',
    standardRefIds: ['ISA-IEC-CVKV', 'ASHRAE-S44-PUMPS'],
    notes: 'DRV Balancing Valves auto-populate editable Kvs (DN 15-300); Flex Connectors & Control Valves start at 0 ΔP for submittal input.',
  },
  {
    uiArea: 'Sticky KPI Banner & Exports',
    fieldOrColumn: 'Net TDH, Safety Factor %, Design TDH, Hydraulic/Shaft/Motor Power',
    standardRefIds: ['ASHRAE-S44-PUMPS'],
    notes: 'Closed-loop Δz_net = 0; Qty-weighted totals reconcile identically across UI, Excel, and PDF.',
  },
];
