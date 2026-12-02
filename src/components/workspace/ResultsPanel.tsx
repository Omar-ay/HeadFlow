import { Activity, Gauge, ShieldCheck, Zap } from 'lucide-react';
import { DEFAULT_ITEM_COLORS, type LimitStatus } from '../../types';
import { getItemColorTokens } from '../../data';
import {
  flowToDisplay,
  flowUnitLabel,
  frictionRateToDisplay,
  frictionRateUnitLabel,
  headToDisplay,
  headUnitLabel,
  powerToDisplay,
  powerUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
  velocityToDisplay,
  velocityUnitLabel,
} from '../../engine';
import { useProject } from '../../state';
import { NumericInput, StatusTick } from '../common';
import { BlurFade, BorderBeam, MagicCard } from '../magicui';

function combineStatus(a: LimitStatus, b: LimitStatus): LimitStatus {
  if (a === 'EXCEED' || b === 'EXCEED') return 'EXCEED';
  if (a === 'CAUTION' || b === 'CAUTION') return 'CAUTION';
  return 'PASS';
}

const BENTO_CARD_CLASS =
  'h-full flex flex-col overflow-hidden shadow-[0_3px_12px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_6px_20px_-4px_rgba(0,0,0,0.5)] [&>div:last-child]:relative [&>div:last-child]:flex [&>div:last-child]:flex-1 [&>div:last-child]:flex-col [&>div:last-child]:rounded-[inherit]';

export function ResultsPanel() {
  const { state, summary, dispatch } = useProject();
  const { unitSystem, siFlowUnit, siPressureUnit, pumpSettings } = state;

  const itemColors = state.itemColors ?? DEFAULT_ITEM_COLORS;
  const pipeTokens = getItemColorTokens(itemColors.pipe);
  const fitTokens = getItemColorTokens(itemColors.fitting);
  const eqTokens = getItemColorTokens(itemColors.equipment);

  const headUnit = headUnitLabel(unitSystem);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const breakdownDecimals = unitSystem === 'SI' && siPressureUnit === 'bar' ? 3 : 1;
  const flowUnit = flowUnitLabel(unitSystem, siFlowUnit);
  const velUnit = velocityUnitLabel(unitSystem);
  const rateUnit = frictionRateUnitLabel(unitSystem);

  const netHeadDisp = headToDisplay(summary.netTdhM, unitSystem);
  const netDpDisp = pressureToDisplay(summary.netTdhPa, unitSystem, siPressureUnit);

  const designHeadDisp = headToDisplay(summary.designTdhM, unitSystem);
  const designDpDisp = pressureToDisplay(summary.designTdhPa, unitSystem, siPressureUnit);
  const safetyHeadDisp = headToDisplay(summary.safetyMarginM, unitSystem);

  const pipePct = summary.netTdhPa > 0 ? (summary.totalPipeDpPa / summary.netTdhPa) * 100 : 0;
  const fitPct = summary.netTdhPa > 0 ? (summary.totalFittingsDpPa / summary.netTdhPa) * 100 : 0;
  const eqPct = summary.netTdhPa > 0 ? (summary.totalEquipmentDpPa / summary.netTdhPa) * 100 : 0;

  // Compute worst velocity and friction rate statuses across all active (non-frozen) pipe items
  let peakVelStatus: LimitStatus = 'PASS';
  let peakRateStatus: LimitStatus = 'PASS';
  for (const r of summary.items) {
    if (r.kind === 'PIPE' && !r.isFrozen) {
      peakVelStatus = combineStatus(peakVelStatus, r.velocityCheck.status);
      peakRateStatus = combineStatus(peakRateStatus, r.frictionRateCheck.status);
    }
  }

  const designFlowDisp = flowToDisplay(summary.designFlowM3s, unitSystem, siFlowUnit);
  const maxVelDisp = velocityToDisplay(summary.maxVelocityMs, unitSystem);
  const maxRateDisp = frictionRateToDisplay(
    summary.maxFrictionRatePaPerM,
    summary.fluid.densityKgM3,
    unitSystem,
  );

  const hydPowerDisp = powerToDisplay(summary.hydraulicPowerW, unitSystem);
  const shaftPowerDisp = powerToDisplay(summary.shaftPowerW, unitSystem);
  const motorPowerDisp = powerToDisplay(summary.motorInputPowerW, unitSystem);

  return (
    <section
      aria-label="Calculation Results"
      className="relative z-10 mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* Card 1: Net Total Head */}
      <BlurFade delay={0} className="h-full">
        <MagicCard
          gradientColor="var(--accent-soft)"
          gradientFrom="var(--accent-primary)"
          gradientTo="var(--accent-secondary)"
          className={`${BENTO_CARD_CLASS} border-black/[0.12] dark:border-white/[0.14] bg-[var(--color-surface)] text-[var(--color-foreground)]`}
        >
          <div className="flex flex-1 flex-col justify-between rounded-[inherit] bg-[var(--color-surface)]/96 p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
                  Net Total Head
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)]">
                  <Gauge className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
                <div className="eng-num text-[28px] leading-none font-bold tracking-[-0.03em] text-[var(--color-foreground)]">
                  {netHeadDisp.toFixed(2)}
                  <span className="ml-1 text-[13px] font-semibold tracking-normal text-[var(--color-muted)]">
                    {headUnit}
                  </span>
                </div>
                <span className="eng-num inline-flex items-center rounded-full border border-black/[0.12] dark:border-white/[0.14] bg-[var(--color-surface-elevated)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-foreground)]">
                  {netDpDisp.toFixed(dpDecimals)} {dpUnit}
                </span>
              </div>
            </div>

            {/* Color-coded proportion bar synchronized with user itemColors */}
            <div className="mt-4 space-y-2">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-foreground)]/[0.07] shadow-[0_0_12px_var(--accent-soft)]">
                <div
                  className={`relative h-full transition-all duration-300 after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/30 after:to-transparent ${pipeTokens.barFill}`}
                  style={{ width: `${pipePct}%` }}
                  title={`Pipes: ${pipePct.toFixed(1)}%`}
                />
                <div
                  className={`relative h-full transition-all duration-300 after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/30 after:to-transparent ${fitTokens.barFill}`}
                  style={{ width: `${fitPct}%` }}
                  title={`Fittings: ${fitPct.toFixed(1)}%`}
                />
                <div
                  className={`relative h-full transition-all duration-300 after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/30 after:to-transparent ${eqTokens.barFill}`}
                  style={{ width: `${eqPct}%` }}
                  title={`Equipment: ${eqPct.toFixed(1)}%`}
                />
              </div>
              <div className="eng-num flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] font-medium text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ring-1 ring-black/10 dark:ring-white/15 ${pipeTokens.swatchBg}`}
                  />
                  Pipe{' '}
                  {pressureToDisplay(summary.totalPipeDpPa, unitSystem, siPressureUnit).toFixed(
                    breakdownDecimals,
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ring-1 ring-black/10 dark:ring-white/15 ${fitTokens.swatchBg}`}
                  />
                  Fit{' '}
                  {pressureToDisplay(summary.totalFittingsDpPa, unitSystem, siPressureUnit).toFixed(
                    breakdownDecimals,
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ring-1 ring-black/10 dark:ring-white/15 ${eqTokens.swatchBg}`}
                  />
                  Equip{' '}
                  {pressureToDisplay(summary.totalEquipmentDpPa, unitSystem, siPressureUnit).toFixed(
                    breakdownDecimals,
                  )}
                </span>
              </div>
            </div>
          </div>
        </MagicCard>
      </BlurFade>

      {/* Card 2: Design Head - Hero Bento Card */}
      <BlurFade delay={0.05} className="h-full">
        <MagicCard
          gradientColor="var(--accent-soft)"
          gradientFrom="var(--accent-primary)"
          gradientTo="var(--accent-secondary)"
          className={`${BENTO_CARD_CLASS} border-[var(--accent-border)] bg-[var(--color-surface)] text-[var(--color-foreground)]`}
        >
          <div className="flex flex-1 flex-col justify-between rounded-[inherit] bg-[var(--color-surface)]/92 bg-gradient-to-br from-[var(--accent-soft)] via-transparent to-[var(--accent-secondary)]/[0.12] p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-primary)]">
                  Design Head
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
                <div className="eng-num text-[28px] leading-none font-bold tracking-[-0.03em] text-[var(--color-foreground)]">
                  {designHeadDisp.toFixed(2)}
                  <span className="ml-1 text-[13px] font-semibold tracking-normal text-[var(--accent-primary)] opacity-85">
                    {headUnit}
                  </span>
                </div>
                <span className="eng-num inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                  {designDpDisp.toFixed(dpDecimals)} {dpUnit}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-muted)]">
                <span>Safety Factor</span>
                <NumericInput
                  value={pumpSettings.safetyFactorPct}
                  onChange={(v) =>
                    dispatch({
                      type: 'UPDATE_PUMP_SETTINGS',
                      patch: { safetyFactorPct: Math.max(0, Math.min(100, v)) },
                    })
                  }
                  min={0}
                  max={100}
                  decimals={1}
                  ariaLabel="Safety Factor Percent"
                  className="apple-input w-13 rounded-full px-2 py-0.5 text-right text-[11px] font-semibold text-[var(--color-foreground)]"
                />
                <span>%</span>
              </label>
              <span className="eng-num text-[11px] font-semibold text-[var(--accent-primary)]">
                +{safetyHeadDisp.toFixed(2)} {headUnit}
              </span>
            </div>
          </div>

          <BorderBeam
            size={90}
            duration={8}
            borderWidth={1.5}
            colorFrom="var(--accent-primary)"
            colorTo="var(--accent-secondary)"
          />
        </MagicCard>
      </BlurFade>

      {/* Card 3: Peak Checks */}
      <BlurFade delay={0.1} className="h-full">
        <MagicCard
          gradientColor="var(--accent-soft)"
          gradientFrom="var(--accent-primary)"
          gradientTo="var(--accent-secondary)"
          className={`${BENTO_CARD_CLASS} border-black/[0.12] dark:border-white/[0.14] bg-[var(--color-surface)] text-[var(--color-foreground)]`}
        >
          <div className="flex flex-1 flex-col justify-between rounded-[inherit] bg-[var(--color-surface)]/96 p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
                Peak Checks
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/12 dark:bg-emerald-400/15">
                <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              </span>
            </div>

            <div className="mt-3 divide-y divide-[var(--color-border)] text-xs">
              <div className="flex items-center justify-between pb-2">
                <span className="text-[12px] text-[var(--color-muted)]">Design Flow</span>
                <span className="eng-num text-[12.5px] font-semibold text-[var(--color-foreground)]">
                  {designFlowDisp.toFixed(2)} {flowUnit}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-[12px] text-[var(--color-muted)]">Peak Velocity</span>
                <span className="eng-num inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-foreground)]">
                  {maxVelDisp.toFixed(2)} {velUnit}
                  <StatusTick
                    status={peakVelStatus}
                    tooltip={`Peak velocity check: ${peakVelStatus.toLowerCase()}`}
                  />
                </span>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-[12px] text-[var(--color-muted)]">
                  Peak Friction Rate
                </span>
                <span className="eng-num inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-foreground)]">
                  {unitSystem === 'SI' ? maxRateDisp.toFixed(1) : maxRateDisp.toFixed(2)} {rateUnit}
                  <StatusTick
                    status={peakRateStatus}
                    tooltip={`Peak friction rate check: ${peakRateStatus.toLowerCase()}`}
                  />
                </span>
              </div>
            </div>
          </div>
        </MagicCard>
      </BlurFade>

      {/* Card 4: Pump Power */}
      <BlurFade delay={0.15} className="h-full">
        <MagicCard
          gradientColor="var(--accent-soft)"
          gradientFrom="var(--accent-primary)"
          gradientTo="var(--accent-secondary)"
          className={`${BENTO_CARD_CLASS} border-black/[0.12] dark:border-white/[0.14] bg-[var(--color-surface)] text-[var(--color-foreground)]`}
        >
          <div className="flex flex-1 flex-col justify-between rounded-[inherit] bg-[var(--color-surface)]/96 p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
                  Pump Power
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/12 dark:bg-amber-400/15">
                  <Zap className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                </span>
              </div>

              <div className="mt-3 divide-y divide-[var(--color-border)] text-xs">
                <div className="flex items-center justify-between pb-1.5">
                  <span className="text-[12px] text-[var(--color-muted)]">Hydraulic</span>
                  <span className="eng-num text-[12.5px] font-semibold text-[var(--color-foreground)]">
                    {hydPowerDisp.toFixed(2)} {powerUnitLabel(unitSystem, 'HYDRAULIC')}
                  </span>
                </div>
                <div
                  className={`flex items-center justify-between ${
                    pumpSettings.includeMotorPower ? 'py-1.5' : 'pt-1.5'
                  }`}
                >
                  <span className="text-[12px] text-[var(--color-muted)]">Shaft</span>
                  <span className="eng-num text-[12.5px] font-bold text-[var(--color-foreground)]">
                    {shaftPowerDisp.toFixed(2)} {powerUnitLabel(unitSystem, 'SHAFT')}
                  </span>
                </div>
                {pumpSettings.includeMotorPower && (
                  <div className="flex items-center justify-between pt-1.5">
                    <span className="text-[12px] text-[var(--color-muted)]">Motor</span>
                    <span className="eng-num text-[12.5px] font-bold text-emerald-600 dark:text-emerald-400">
                      {motorPowerDisp.toFixed(2)} {powerUnitLabel(unitSystem, 'MOTOR')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-[11px]">
              <label className="inline-flex items-center gap-1.5 text-[var(--color-muted)]">
                <span className="font-semibold">ηp</span>
                <NumericInput
                  value={pumpSettings.pumpEfficiencyPct}
                  onChange={(v) =>
                    dispatch({
                      type: 'UPDATE_PUMP_SETTINGS',
                      patch: { pumpEfficiencyPct: Math.max(1, Math.min(100, v)) },
                    })
                  }
                  min={1}
                  max={100}
                  decimals={1}
                  ariaLabel="Pump Efficiency Percent"
                  className="apple-input w-12 rounded-full px-2 py-0.5 text-right text-[11px] font-semibold text-[var(--color-foreground)]"
                />
                <span>%</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[var(--color-muted)]">
                <span className="font-semibold">ηm</span>
                <NumericInput
                  value={pumpSettings.motorEfficiencyPct}
                  onChange={(v) =>
                    dispatch({
                      type: 'UPDATE_PUMP_SETTINGS',
                      patch: { motorEfficiencyPct: Math.max(1, Math.min(100, v)) },
                    })
                  }
                  min={1}
                  max={100}
                  decimals={1}
                  ariaLabel="Motor Efficiency Percent"
                  className="apple-input w-12 rounded-full px-2 py-0.5 text-right text-[11px] font-semibold text-[var(--color-foreground)]"
                />
                <span>%</span>
              </label>
            </div>
          </div>
        </MagicCard>
      </BlurFade>
    </section>
  );
}
