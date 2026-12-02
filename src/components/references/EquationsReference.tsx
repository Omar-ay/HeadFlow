import React from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { StandardReferenceEntry, StandardsDrawerTab, UnitSystem } from '../../types';
import {
  ASHRAE_EROSION_HOURS_TABLE,
  ASHRAE_MAX_FRICTION_RATE_FT_PER_100FT,
  ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
  ASHRAE_MIN_VELOCITY_ADVISORY_FTS,
  ASHRAE_MIN_VELOCITY_ADVISORY_MS,
  ASHRAE_SMALL_PIPE_MAX_VELOCITY_FTS,
  ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS,
  ASHRAE_VELOCITY_PROFILES,
  BALL_VALVE_KV_TABLE,
  BUTTERFLY_VALVE_KV_TABLE,
  BUTTERFLY_VALVE_SIZE_BANDS,
  CRANE_FT_TABLE,
  DOUBLE_DOOR_CHECK_KV_TABLE,
  DRV_BALANCING_KV_TABLE,
  FITTINGS_CATALOG,
  NPS_LIST,
  ROUNDED_ENTRANCE_K_TABLE,
  STANDARDS_REFERENCES,
  WAFER_TILTING_DISC_CHECK_SIZE_BANDS,
  Y_STRAINER_KV_TABLE,
  getDnForNps,
} from '../../data';
import { velocityToDisplay, velocityUnitLabel } from '../../engine';

export interface EquationsReferenceProps {
  tab: Extract<StandardsDrawerTab, 'FRICTION_LIMITS' | 'FITTINGS_K' | 'EQUIPMENT_PUMP'>;
  unitSystem: UnitSystem;
  highlightRefId?: string;
  activeReferenceIds?: string[];
}

const ReferenceCard: React.FC<{
  entry: StandardReferenceEntry;
  highlighted: boolean;
  isActive: boolean;
}> = ({ entry, highlighted, isActive }) => (
  <div
    id={`ref-${entry.id}`}
    className={`rounded-2xl border p-4 transition-all ${
      highlighted
        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
        : 'border-[var(--color-border)] bg-[var(--color-surface)]'
    }`}
  >
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <div className="flex items-center gap-2">
          <span className="eng-num rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
            {entry.id}
          </span>
          <span className="text-xs font-semibold text-[var(--color-foreground)]">
            {entry.shortCode}
          </span>
        </div>
        <h3 className="mt-1 text-xs font-semibold text-[var(--color-foreground)]">
          {entry.standardTitle}
        </h3>
        <div className="text-[11px] text-[var(--color-muted)]">
          {entry.edition} | {entry.sectionOrTable}
        </div>
      </div>
      {isActive && (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" /> Active in Calc
        </span>
      )}
    </div>

    <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
      {entry.summary}
    </p>

    {entry.equationsOrConstants.length > 0 && (
      <div className="mt-2.5 space-y-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-[var(--accent-primary)]">
        {entry.equationsOrConstants.map((eq, i) => (
          <div key={i} className="eng-num text-[11px] leading-relaxed font-medium">
            {eq}
          </div>
        ))}
      </div>
    )}
  </div>
);

export const EquationsReference: React.FC<EquationsReferenceProps> = ({
  tab,
  unitSystem,
  highlightRefId,
  activeReferenceIds = [],
}) => {
  const tabRefs = STANDARDS_REFERENCES.filter((ref) => ref.drawerTab === tab);

  return (
    <div className="space-y-4">
      {/* Authoritative Standard Cards for this Tab */}
      <div className="space-y-3">
        {tabRefs.map((entry) => (
          <ReferenceCard
            key={entry.id}
            entry={entry}
            highlighted={highlightRefId === entry.id}
            isActive={activeReferenceIds.includes(entry.id)}
          />
        ))}
      </div>

      {/* Tab-Specific Engineering Tables */}
      {tab === 'FRICTION_LIMITS' && (
        <>
          {/* Darcy vs Fanning Guardrail */}
          <div className="flex items-start gap-2 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--color-foreground)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <div>
              <strong>Darcy Friction Factor Convention:</strong> This calculator strictly computes{' '}
              <strong>Darcy-Weisbach friction factor f</strong> (
              <span className="eng-num">f_Darcy = 4 × f_Fanning</span>), with laminar{' '}
              <span className="eng-num">f = 64 / Re</span> and turbulent Colebrook-White solved via
              Newton-Raphson (Haaland seed) to residual <span className="eng-num">&lt; 10⁻¹²</span>.
            </div>
          </div>

          {/* ASHRAE Ch. 22 Hard Limits Summary */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
              <div className="text-[11px] font-semibold text-[var(--color-muted)]">
                Small-Pipe Noise Cap (≤ 2&quot; / DN 50)
              </div>
              <div className="eng-num mt-1 text-sm font-bold text-[var(--color-foreground)]">
                ≤ {ASHRAE_SMALL_PIPE_MAX_VELOCITY_MS.toFixed(1)} m/s (
                {ASHRAE_SMALL_PIPE_MAX_VELOCITY_FTS.toFixed(1)} ft/s)
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                Always overrides higher service profiles.
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
              <div className="text-[11px] font-semibold text-[var(--color-muted)]">
                Max Friction Rate (&gt; 2&quot; / DN 50)
              </div>
              <div className="eng-num mt-1 text-sm font-bold text-[var(--color-foreground)]">
                ≤ {ASHRAE_MAX_FRICTION_RATE_PA_PER_M} Pa/m (
                {ASHRAE_MAX_FRICTION_RATE_FT_PER_100FT.toFixed(1)} ft/100ft)
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                Typical CHW design band: <span className="eng-num">100-400 Pa/m</span>.
              </div>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] p-3 dark:border-amber-500/30 dark:bg-amber-500/[0.12]">
              <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Low-Velocity Advisory (Q &gt; 0)
              </div>
              <div className="eng-num mt-1 text-sm font-bold text-amber-950 dark:text-amber-100">
                &lt; {ASHRAE_MIN_VELOCITY_ADVISORY_MS.toFixed(1)} m/s (
                {ASHRAE_MIN_VELOCITY_ADVISORY_FTS.toFixed(1)} ft/s)
              </div>
              <div className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                CAUTION for air entrainment &amp; sediment settling.
              </div>
            </div>
          </div>

          {/* 7 ASHRAE Velocity Profiles Table */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--color-foreground)]">
              ASHRAE Fundamentals Ch. 22: Active Velocity-Limit Profiles (7 Profiles)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]/60 text-[11px] text-[var(--color-muted)]">
                    <th className="px-3 py-2 font-semibold">Profile</th>
                    <th className="px-2.5 py-2 text-right font-semibold">
                      Max ({velocityUnitLabel(unitSystem)})
                    </th>
                    <th className="px-2.5 py-2 text-right font-semibold">SI / US Limit</th>
                    <th className="px-3 py-2 font-semibold">Application Guidance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {ASHRAE_VELOCITY_PROFILES.map((p) => (
                    <tr
                      key={p.profile}
                      className="hover:bg-[var(--color-foreground)]/[0.03]"
                    >
                      <td className="whitespace-nowrap px-3 py-2 font-semibold text-[var(--color-foreground)]">
                        {p.shortLabel}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right font-bold text-[var(--accent-primary)]">
                        {velocityToDisplay(p.maxVelocityMs, unitSystem).toFixed(1)}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-2 text-right text-[var(--color-muted)]">
                        {p.maxVelocityMs.toFixed(1)} m/s | {p.maxVelocityFts.toFixed(1)} ft/s
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[var(--color-muted)]">
                        {p.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Erosion Hours Table */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--color-foreground)]">
              ASHRAE Ch. 22: Erosion Velocity vs. Annual Operating Hours
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]/60 text-[11px] text-[var(--color-muted)]">
                    <th className="px-3 py-2 font-semibold">Annual Hours</th>
                    <th className="px-3 py-2 text-right font-semibold">Max Velocity (m/s)</th>
                    <th className="px-3 py-2 text-right font-semibold">Max Velocity (ft/s)</th>
                    <th className="px-3 py-2 text-right font-semibold">Conservative (m/s | ft/s)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {ASHRAE_EROSION_HOURS_TABLE.map((row) => (
                    <tr
                      key={row.annualHours}
                      className="hover:bg-[var(--color-foreground)]/[0.03]"
                    >
                      <td className="eng-num px-3 py-1.5 font-semibold text-[var(--color-foreground)]">
                        {row.annualHours.toLocaleString()} h/yr
                      </td>
                      <td className="eng-num px-3 py-1.5 text-right font-semibold text-[var(--accent-primary)]">
                        {row.maxVelocityMs.toFixed(1)}
                      </td>
                      <td className="eng-num px-3 py-1.5 text-right text-[var(--color-muted)]">
                        {row.maxVelocityFts.toFixed(1)}
                      </td>
                      <td className="eng-num px-3 py-1.5 text-right text-[var(--color-muted)]">
                        {row.conservativeMs.toFixed(1)} m/s | {row.conservativeFts.toFixed(1)} ft/s
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'FITTINGS_K' && (
        <>
          {/* Crane TP-410 f_T 20-size Lookup Grid */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2">
              <span className="text-xs font-semibold text-[var(--color-foreground)]">
                Crane TP-410 p. A-26: Fully Turbulent Clean Steel f_T (All 20 Sizes)
              </span>
              <span className="text-[11px] text-[var(--color-muted)]">
                Used for ALL pipe materials
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-3 sm:grid-cols-5">
              {NPS_LIST.map((nps) => (
                <div
                  key={nps}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-1.5 text-center"
                >
                  <div className="eng-num text-[10px] text-[var(--color-muted)]">
                    {nps} / DN {getDnForNps(nps)}
                  </div>
                  <div className="eng-num text-xs font-bold text-[var(--accent-primary)]">
                    {CRANE_FT_TABLE[nps].toFixed(3)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Complete 19-Fitting Catalog Reference */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--color-foreground)]">
              Complete 19-Fitting Catalog &amp; K-Factor Basis
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]/60 text-[11px] text-[var(--color-muted)]">
                    <th className="px-3 py-2 font-semibold">Fitting / Valve</th>
                    <th className="px-3 py-2 font-semibold">Crane TP-410 Formula / L_e/D</th>
                    <th className="px-3 py-2 font-semibold">Citation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {FITTINGS_CATALOG.map((item) => (
                    <tr
                      key={item.type}
                      className="hover:bg-[var(--color-foreground)]/[0.03]"
                    >
                      <td className="whitespace-nowrap px-3 py-2 font-semibold text-[var(--color-foreground)]">
                        {item.shortLabel}
                      </td>
                      <td className="eng-num px-3 py-2 text-[11px] text-[var(--accent-primary)]">
                        {item.formulaSummary}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[var(--color-muted)]">
                        {item.citation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Rounded Entrance + Size-Banded Valves */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
              <h4 className="mb-2 text-xs font-semibold text-[var(--color-foreground)]">
                Rounded Entrance K vs r/d (Crane p. A-29)
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {ROUNDED_ENTRANCE_K_TABLE.map((pt) => (
                  <div
                    key={pt.rOverD}
                    className="eng-num rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 py-1 text-xs text-[var(--color-muted)]"
                  >
                    r/d={pt.rOverD === 0.15 ? '≥0.15' : pt.rOverD.toFixed(2)} →{' '}
                    <strong className="text-[var(--accent-primary)]">K={pt.k.toFixed(2)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
              <h4 className="text-xs font-semibold text-[var(--color-foreground)]">
                Auto-Selected Valve Kv &amp; Crane Fallback Bands
              </h4>
              <div className="space-y-1 text-[11px] text-[var(--color-muted)]">
                <div>
                  <strong className="text-[var(--color-foreground)]">Ball (DN 15-50):</strong>{' '}
                  <span className="eng-num">
                    Kv = {BALL_VALVE_KV_TABLE['1/2"']}..{BALL_VALVE_KV_TABLE['2"']}
                  </span>{' '}
                  |{' '}
                  <strong className="text-[var(--color-foreground)]">DRV (DN 15-300):</strong>{' '}
                  <span className="eng-num">
                    Kvs = {DRV_BALANCING_KV_TABLE['1/2"']}..{DRV_BALANCING_KV_TABLE['12"']}
                  </span>
                </div>
                <div>
                  <strong className="text-[var(--color-foreground)]">Butterfly (DN 50-600):</strong>{' '}
                  <span className="eng-num">
                    Kv = {BUTTERFLY_VALVE_KV_TABLE['2"']}..{BUTTERFLY_VALVE_KV_TABLE['24"']}
                  </span>{' '}
                  (fallback:{' '}
                  <span className="eng-num">
                    {BUTTERFLY_VALVE_SIZE_BANDS.map(
                      (b) => `${b.npsRangeLabel} = ${b.leOverD}·f_T`,
                    ).join(', ')}
                  </span>
                  )
                </div>
                <div>
                  <strong className="text-[var(--color-foreground)]">
                    Double-Door Wafer Check (DN 50-600):
                  </strong>{' '}
                  <span className="eng-num">
                    Kv = {DOUBLE_DOOR_CHECK_KV_TABLE['2"']}..{DOUBLE_DOOR_CHECK_KV_TABLE['24"']}
                  </span>{' '}
                  (fallback:{' '}
                  <span className="eng-num">
                    {WAFER_TILTING_DISC_CHECK_SIZE_BANDS.map(
                      (b) => `${b.npsRangeLabel} = ${b.leOverD}·f_T`,
                    ).join(', ')}
                  </span>
                  )
                </div>
                <div>
                  <strong className="text-[var(--color-foreground)]">Y-Strainer (DN 50-350):</strong>{' '}
                  <span className="eng-num">
                    Kv = {Y_STRAINER_KV_TABLE['2"']}..{Y_STRAINER_KV_TABLE['14"']}
                  </span>{' '}
                  (fallback: <span className="eng-num">250·f_T</span>)
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'EQUIPMENT_PUMP' && (
        <div className="space-y-3">
          <div className="space-y-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-xs">
            <h4 className="font-semibold text-[var(--color-foreground)]">
              Equipment &amp; Valve Loss Modes (Zero Fabricated Assumptions)
            </h4>
            <ul className="list-disc space-y-1.5 pl-4 leading-relaxed text-[var(--color-muted)]">
              <li>
                <strong className="text-[var(--color-foreground)]">Datasheet ΔP Mode:</strong>{' '}
                Enter manufacturer submittal ΔP directly in{' '}
                <span className="eng-num text-[var(--color-foreground)]">kPa</span> (SI) or{' '}
                <span className="eng-num text-[var(--color-foreground)]">psi</span> (US).
                Recommended for plate HEX, chiller evaporators, FAHU/AHU/FCU coils, and 50% fouled
                Y-strainers.
              </li>
              <li>
                <strong className="text-[var(--color-foreground)]">
                  Control / Balancing Valve Cv Mode (ANSI/ISA-75.01):
                </strong>{' '}
                <span className="eng-num text-[var(--color-foreground)]">
                  ΔP_psi = SG × (Q_GPM / Cv)²
                </span>
                .
              </li>
              <li>
                <strong className="text-[var(--color-foreground)]">
                  Control / Balancing Valve Kv Mode (IEC 60534-2-1):
                </strong>{' '}
                <span className="eng-num text-[var(--color-foreground)]">
                  ΔP_bar = SG × (Q_m³/h / Kv)²
                </span>
                , converted via{' '}
                <span className="eng-num text-[var(--color-foreground)]">
                  1 bar = 100,000 Pa
                </span>
                .
              </li>
              <li>
                <strong className="text-[var(--color-foreground)]">
                  Exact Reciprocal Conversion:
                </strong>{' '}
                <span className="eng-num font-semibold text-[var(--accent-primary)]">
                  Cv = 1.15609923 × Kv &nbsp;|&nbsp; Kv = 0.86497766 × Cv
                </span>
                .
              </li>
            </ul>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/[0.12] dark:text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <strong>Closed-Loop Hydronic Principle (ASHRAE S&amp;E Ch. 44):</strong> In a
              pressurized, air-free closed chilled water loop, static elevation head on supply and
              return risers cancels identically (<span className="eng-num">Δz_net = 0</span>). Pump
              Net TDH equals the index circuit friction + fittings + equipment loss only.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
