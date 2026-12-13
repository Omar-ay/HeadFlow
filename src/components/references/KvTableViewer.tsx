import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Info } from 'lucide-react';
import {
  DEFAULT_KV_CATALOG_CONFIG,
  type ButterflyOpeningAngle,
  type KvCatalogConfig,
  type KvManufacturerId,
  type KvValveCategory,
  type NominalPipeSize,
} from '../../types';
import {
  KV_CATALOG_DISCLAIMER,
  KV_MANUFACTURER_MAP,
  KV_MANUFACTURERS,
  KV_VALVE_CATEGORIES,
  NPS_LIST,
  getAvailableButterflyAngles,
  getDnForNps,
  lookupExactButterflyAngleKv,
  resolveCategoryValveKv,
} from '../../data';
import { CV_PER_KV } from '../../engine';

export interface KvTableViewerProps {
  kvCatalog?: KvCatalogConfig;
}

function formatKvValue(val: number): string {
  if (val < 1) return val.toFixed(2);
  if (val < 10) return Number.isInteger(val) ? val.toFixed(1) : val.toFixed(2).replace(/0$/, '');
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

const BALL_NPS_SET = new Set<NominalPipeSize>(['1/2"', '3/4"', '1"', '1-1/4"', '1-1/2"', '2"']);

export const KvTableViewer: React.FC<KvTableViewerProps> = ({
  kvCatalog = DEFAULT_KV_CATALOG_CONFIG,
}) => {
  const activePreset = kvCatalog?.preset ?? 'CRANE';
  const [selectedManufacturer, setSelectedManufacturer] =
    useState<KvManufacturerId>(activePreset);
  const [selectedCategory, setSelectedCategory] =
    useState<KvValveCategory>('VALVE_BALANCING_DRV');

  const mfrMeta = KV_MANUFACTURER_MAP[selectedManufacturer];
  const activeForCategory: KvManufacturerId =
    kvCatalog?.overrides?.[selectedCategory] ?? activePreset;

  const syntheticConfig = useMemo<KvCatalogConfig>(
    () => ({ preset: selectedManufacturer, overrides: {} }),
    [selectedManufacturer],
  );

  const hasDirectCategoryTable = Boolean(mfrMeta.seriesByCategory[selectedCategory]);
  const craneHasCategoryTable = Boolean(
    KV_MANUFACTURER_MAP.CRANE.seriesByCategory[selectedCategory],
  );

  const visibleSizes = useMemo(() => {
    return NPS_LIST.filter((nps) => {
      if (selectedCategory === 'VALVE_BALL') {
        return BALL_NPS_SET.has(nps);
      }
      const res = resolveCategoryValveKv(selectedCategory, nps, syntheticConfig, 90);
      if (res.kv !== undefined) return true;
      // Keep butterfly / wafer check sizes >= 2" visible if Crane covers them or common range
      return false;
    });
  }, [selectedCategory, syntheticConfig]);

  const anyRowUsesCraneFallback = useMemo(() => {
    return visibleSizes.some(
      (nps) => resolveCategoryValveKv(selectedCategory, nps, syntheticConfig, 90).usedCraneFallback,
    );
  }, [visibleSizes, selectedCategory, syntheticConfig]);

  const visibleButterflyAngles = useMemo(
    () => getAvailableButterflyAngles(syntheticConfig),
    [syntheticConfig],
  );
  const hasMultipleButterflyAngles = visibleButterflyAngles.length > 1;

  const getButterflyAngleKv = (
    nps: NominalPipeSize,
    angle: ButterflyOpeningAngle,
  ): { kv?: number; usedCraneFallback: boolean } => {
    const direct = lookupExactButterflyAngleKv(selectedManufacturer, nps, angle);
    if (direct !== undefined) {
      return { kv: direct, usedCraneFallback: false };
    }
    const hasAnyRowForNps =
      lookupExactButterflyAngleKv(selectedManufacturer, nps, 90) !== undefined;
    if (!hasAnyRowForNps && selectedManufacturer !== 'CRANE') {
      const craneVal = lookupExactButterflyAngleKv('CRANE', nps, angle);
      if (craneVal !== undefined) {
        return { kv: craneVal, usedCraneFallback: true };
      }
    }
    return { kv: undefined, usedCraneFallback: false };
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[var(--color-foreground)]">
            Manufacturer Valve &amp; Strainer Kv Catalog (m3/h at 1 bar)
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
            Project active preset:{' '}
            <strong className="text-[var(--color-foreground)]">
              {KV_MANUFACTURER_MAP[activePreset].name}
            </strong>
            {activeForCategory !== activePreset && (
              <span>
                {' '}
                (Override for this category:{' '}
                <strong className="text-[var(--accent-primary)]">
                  {KV_MANUFACTURER_MAP[activeForCategory].name}
                </strong>
                )
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Plain-Text Manufacturer Selector (No Logos) */}
      <div>
        <div className="mb-1.5 text-[11px] font-semibold text-[var(--color-muted)]">
          Manufacturer (Plain-Text Reference)
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kv Manufacturer Selector">
          {KV_MANUFACTURERS.map((mfr) => {
            const isSelected = selectedManufacturer === mfr.id;
            const isProjectActive = activeForCategory === mfr.id;
            return (
              <button
                key={mfr.id}
                type="button"
                onClick={() => setSelectedManufacturer(mfr.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                    : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[var(--color-foreground)]/[0.04]'
                }`}
              >
                <span>{mfr.name}</span>
                <span className="text-[10px] text-[var(--color-muted)]">{mfr.region}</span>
                {isProjectActive && (
                  <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Valve Category Selector */}
      <div>
        <div className="mb-1.5 text-[11px] font-semibold text-[var(--color-muted)]">
          Valve / Strainer Category
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Valve Category Selector">
          {KV_VALVE_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const hasDirect = Boolean(mfrMeta.seriesByCategory[cat.id]);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                    : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                }`}
              >
                <span>{cat.shortLabel}</span>
                {!hasDirect && (
                  <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-800 dark:text-amber-300">
                    Crane Fallback
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Manufacturer / Category Context */}
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-[var(--color-foreground)]">{mfrMeta.name}</span>
            <span className="text-[var(--color-muted)]"> | {mfrMeta.region}</span>
            {mfrMeta.seriesByCategory[selectedCategory] && (
              <span className="ml-2 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                {mfrMeta.seriesByCategory[selectedCategory]}
              </span>
            )}
          </div>
          {!hasDirectCategoryTable && craneHasCategoryTable && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
              <ArrowRightLeft className="h-3 w-3" />
              Falls back to Crane Fluid Systems
            </span>
          )}
          {hasDirectCategoryTable && anyRowUsesCraneFallback && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
              <ArrowRightLeft className="h-3 w-3" />
              Unlisted sizes fall back to Crane
            </span>
          )}
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-muted)]">{mfrMeta.notes}</p>
      </div>

      {/* Responsive Kv Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]">
        <div className="overflow-x-auto">
          {selectedCategory === 'VALVE_BUTTERFLY' ? (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] text-[var(--color-muted)]">
                  <th className="px-3 py-2 font-semibold">NPS</th>
                  <th className="px-2.5 py-2 font-semibold">DN</th>
                  <th className="px-2.5 py-2 font-semibold">Source</th>
                  {visibleButterflyAngles.map((angle) => (
                    <th key={angle} className="eng-num px-2 py-2 text-right font-semibold">
                      {hasMultipleButterflyAngles ? `${angle} deg` : `${angle} deg (Full Open)`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleSizes.map((nps) => {
                  const dn = getDnForNps(nps);
                  const res90 = resolveCategoryValveKv('VALVE_BUTTERFLY', nps, syntheticConfig, 90);
                  return (
                    <tr key={nps} className="hover:bg-[var(--color-foreground)]/[0.03]">
                      <td className="eng-num whitespace-nowrap px-3 py-1.5 font-bold text-[var(--color-foreground)]">
                        {nps}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-1.5 font-semibold text-[var(--accent-primary)]">
                        DN {dn}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-1.5 text-[11px]">
                        {res90.usedCraneFallback ? (
                          <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                            Crane Fallback
                          </span>
                        ) : (
                          <span className="text-[var(--color-muted)]">
                            {res90.seriesLabel ?? KV_MANUFACTURER_MAP[res90.resolvedManufacturer].name}
                          </span>
                        )}
                      </td>
                      {visibleButterflyAngles.map((angle) => {
                        const cell = getButterflyAngleKv(nps, angle);
                        return (
                          <td
                            key={angle}
                            className={`eng-num whitespace-nowrap px-2 py-1.5 text-right ${
                              angle === 90
                                ? 'font-bold text-[var(--color-foreground)]'
                                : 'text-[var(--color-muted)]'
                            }`}
                          >
                            {cell.kv !== undefined ? formatKvValue(cell.kv) : '-'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] text-[var(--color-muted)]">
                  <th className="px-3 py-2 font-semibold">NPS</th>
                  <th className="px-2.5 py-2 font-semibold">DN</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Kv (m3/h at 1 bar)</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Eq. Cv (GPM at 1 psi)</th>
                  <th className="px-3 py-2 font-semibold">Source / Series</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleSizes.map((nps) => {
                  const dn = getDnForNps(nps);
                  const res = resolveCategoryValveKv(selectedCategory, nps, syntheticConfig, 90);
                  const eqCv = res.kv !== undefined ? res.kv * CV_PER_KV : undefined;
                  return (
                    <tr key={nps} className="hover:bg-[var(--color-foreground)]/[0.03]">
                      <td className="eng-num whitespace-nowrap px-3 py-1.5 font-bold text-[var(--color-foreground)]">
                        {nps}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-1.5 font-semibold text-[var(--accent-primary)]">
                        DN {dn}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-1.5 text-right font-bold text-[var(--color-foreground)]">
                        {res.kv !== undefined ? formatKvValue(res.kv) : 'Crane TP-410 K'}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-1.5 text-right text-[var(--color-muted)]">
                        {eqCv !== undefined ? formatKvValue(eqCv) : 'K = 3 * f_T'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-[11px]">
                        {res.kv === undefined ? (
                          <span className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-muted)]">
                            Crane TP-410 K = 3 * f_T (No published Kv)
                          </span>
                        ) : res.usedCraneFallback ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                            <ArrowRightLeft className="h-2.5 w-2.5" />
                            Crane Fallback ({res.seriesLabel ?? 'Crane Fluid Systems'})
                          </span>
                        ) : (
                          <span className="text-[var(--color-muted)]">
                            {res.seriesLabel ?? KV_MANUFACTURER_MAP[res.resolvedManufacturer].name}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Non-affiliation Disclaimer */}
      <div className="flex items-start gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] leading-relaxed text-[var(--color-foreground)]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
        <p>{KV_CATALOG_DISCLAIMER}</p>
      </div>
    </div>
  );
};
