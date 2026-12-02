import React from 'react';
import { CheckCircle2, Droplets, Info } from 'lucide-react';
import type { UnitSystem } from '../../types';
import {
  DEFAULT_CHW_TEMP_C,
  IEC_WATER_REF_DENSITY_KG_M3,
  STANDARD_GRAVITY_MS2,
  WATER_PROPERTIES_TABLE,
} from '../../data';
import { densityToDisplay, tempToDisplay } from '../../engine';

export interface WaterTableViewerProps {
  unitSystem: UnitSystem;
  highlightRefId?: string;
  activeReferenceIds?: string[];
}

export const WaterTableViewer: React.FC<WaterTableViewerProps> = ({
  unitSystem,
  highlightRefId,
  activeReferenceIds = [],
}) => {
  const isDensityHi = highlightRefId === 'IAPWS-95-NIST';
  const isViscHi = highlightRefId === 'IAPWS-2008';

  return (
    <div className="space-y-4">
      {/* Standards Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          id="ref-IAPWS-95-NIST"
          className={`rounded-2xl border p-3.5 transition-all ${
            isDensityHi
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--color-foreground)]">
              IAPWS-95 / NIST / ASHRAE Ch. 1: Density ρ(T)
            </h3>
            {activeReferenceIds.includes('IAPWS-95-NIST') && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            Pure liquid water at <span className="eng-num">101.325 kPa</span> (saturated at{' '}
            <span className="eng-num">100 °C</span>). Intermediate temperatures (
            <span className="eng-num">4-100 °C</span>) use{' '}
            <strong className="text-[var(--color-foreground)]">linear interpolation</strong> on ρ(T). Default CHW point:{' '}
            <strong className="eng-num text-[var(--accent-primary)]">
              {tempToDisplay(DEFAULT_CHW_TEMP_C, unitSystem).toFixed(1)}{' '}
              {unitSystem === 'SI' ? '°C' : '°F'}
            </strong>{' '}
            (ρ ={' '}
            <span className="eng-num font-semibold text-[var(--color-foreground)]">
              {densityToDisplay(999.9, unitSystem).toFixed(2)}{' '}
              {unitSystem === 'SI' ? 'kg/m³' : 'lb/ft³'}
            </span>
            ).
          </p>
        </div>

        <div
          id="ref-IAPWS-2008"
          className={`rounded-2xl border p-3.5 transition-all ${
            isViscHi
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--color-foreground)]">
              IAPWS-2008 / NIST / ASHRAE Ch. 1: Viscosity μ(T)
            </h3>
            {activeReferenceIds.includes('IAPWS-2008') && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            Intermediate temperatures use{' '}
            <strong className="text-[var(--color-foreground)]">Arrhenius log-linear interpolation</strong> on{' '}
            <span className="eng-num text-[var(--color-foreground)]">ln(μ)</span> between bracketing table points for high accuracy
            over steep viscosity gradients. Kinematic viscosity{' '}
            <span className="eng-num text-[var(--color-foreground)]">ν = μ / ρ</span>.
          </p>
        </div>
      </div>

      {/* Physical Constants Banner */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--color-foreground)]">
        <Info className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <strong>Standard Gravity:</strong>{' '}
            <span className="eng-num">g = {STANDARD_GRAVITY_MS2} m/s²</span> (<span className="eng-num">32.17405 ft/s²</span>)
          </span>
          <span>
            <strong>Specific Gravity (IEC 60534-2-1):</strong>{' '}
            <span className="eng-num">SG = ρ / {IEC_WATER_REF_DENSITY_KG_M3.toFixed(1)}</span>{' '}
            <span className="eng-num text-[var(--accent-primary)]">
              (&lt;0.1% vs ANSI/ISA-75.01 60 °F ρ₀ = 999.016 kg/m³)
            </span>
          </span>
        </div>
      </div>

      {/* Water Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] text-[var(--color-muted)]">
                <th className="px-3 py-2.5 font-semibold">Temp (°C)</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">Temp (°F)</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">ρ (kg/m³)</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">ρ (lb/ft³)</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">μ (Pa·s)</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">μ (cP)</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">ν (×10⁻⁶ m²/s)</th>
                <th className="px-3 py-2.5 text-right font-semibold">SG</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {WATER_PROPERTIES_TABLE.map((row) => {
                const isChwDefault = row.tempC === DEFAULT_CHW_TEMP_C;
                return (
                  <tr
                    key={row.tempC}
                    className={
                      isChwDefault
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--color-foreground)]'
                        : 'text-[var(--color-muted)] hover:bg-[var(--color-foreground)]/[0.03]'
                    }
                  >
                    <td className="eng-num whitespace-nowrap px-3 py-2">
                      <span
                        className={
                          isChwDefault
                            ? 'font-bold text-[var(--accent-primary)]'
                            : 'font-semibold text-[var(--color-foreground)]'
                        }
                      >
                        {row.tempC.toFixed(1)} °C
                      </span>
                      {isChwDefault && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[var(--accent-on-primary)]">
                          <Droplets className="h-2.5 w-2.5" /> CHW Default
                        </span>
                      )}
                    </td>
                    <td className="eng-num px-2.5 py-2 text-right">{row.tempF.toFixed(1)} °F</td>
                    <td className="eng-num px-2.5 py-2 text-right">{row.densityKgM3.toFixed(2)}</td>
                    <td className="eng-num px-2.5 py-2 text-right">{row.densityLbFt3.toFixed(3)}</td>
                    <td className="eng-num px-2.5 py-2 text-right">
                      {row.dynamicViscosityPaS.toFixed(7)}
                    </td>
                    <td className="eng-num px-2.5 py-2 text-right">
                      {row.dynamicViscosityCp.toFixed(4)}
                    </td>
                    <td className="eng-num px-2.5 py-2 text-right">
                      {(row.kinematicViscosityM2S * 1e6).toFixed(4)}
                    </td>
                    <td className="eng-num px-3 py-2 text-right">
                      {row.specificGravity.toFixed(5)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Custom Fluid Note */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-muted)]">
        <strong className="text-[var(--color-foreground)]">
          Custom Fluids (e.g. Ethylene / Propylene Glycol Solutions):
        </strong>{' '}
        Switch the System &amp; Fluid Bar to <em>Custom Fluid</em> to enter density ρ (kg/m³ or lb/ft³) and
        dynamic viscosity μ in ergonomic <strong className="text-[var(--color-foreground)]">cP</strong> (<span className="eng-num">1 cP = 0.001 Pa·s</span>) or{' '}
        <strong className="text-[var(--color-foreground)]">Pa·s</strong>. All Reynolds, friction, fitting, and Cv/Kv Specific Gravity
        calculations update automatically.
      </div>
    </div>
  );
};
