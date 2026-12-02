import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Search } from 'lucide-react';
import type { PipeDimensionRow, UnitSystem } from '../../types';
import {
  ASME_B36_10M_SCH40_TABLE,
  ASME_B36_19M_SCH40S_TABLE,
  PIPE_MATERIALS,
} from '../../data';
import { roughnessToDisplay } from '../../engine';
import { SegmentedControl } from '../ui';

export interface PipeTableViewerProps {
  unitSystem: UnitSystem;
  highlightRefId?: string;
  activeReferenceIds?: string[];
}

type TableViewMode = 'B36_10M' | 'B36_19M' | 'COMPARE';

export const PipeTableViewer: React.FC<PipeTableViewerProps> = ({
  unitSystem,
  highlightRefId,
  activeReferenceIds = [],
}) => {
  const [viewMode, setViewMode] = useState<TableViewMode>(
    highlightRefId === 'ASME-B36-19M' ? 'B36_19M' : 'B36_10M',
  );
  const [search, setSearch] = useState('');

  const b3619Map = useMemo(
    () => new Map(ASME_B36_19M_SCH40S_TABLE.map((row) => [row.nps, row])),
    [],
  );

  const filterRow = (row: PipeDimensionRow) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      row.nps.toLowerCase().includes(q) ||
      `dn ${row.dn}`.includes(q) ||
      String(row.dn).includes(q) ||
      row.idMm.toFixed(1).includes(q) ||
      (row.strictSch40Note?.toLowerCase().includes(q) ?? false)
    );
  };

  const activeRows = useMemo(() => {
    const src = viewMode === 'B36_19M' ? ASME_B36_19M_SCH40S_TABLE : ASME_B36_10M_SCH40_TABLE;
    return src.filter(filterRow);
  }, [viewMode, search]);

  const is10mHighlighted = highlightRefId === 'ASME-B36-10M';
  const is19mHighlighted = highlightRefId === 'ASME-B36-19M';

  return (
    <div className="space-y-4">
      {/* Standards Basis Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          id="ref-ASME-B36-10M"
          className={`rounded-2xl border p-3.5 transition-all ${
            is10mHighlighted
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--color-foreground)]">
              ASME B36.10M-2018 / B36.10-2022 (Sch 40)
            </h3>
            {activeReferenceIds.includes('ASME-B36-10M') && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            Seamless <strong className="text-[var(--color-foreground)]">ASTM A106</strong> &amp; ERW{' '}
            <strong className="text-[var(--color-foreground)]">ASTM A53</strong> Carbon Steel
            share identical Table 2-1 dimensions from{' '}
            <strong className="eng-num text-[var(--color-foreground)]">NPS 1/2&quot;-24&quot;</strong>. Sizes{' '}
            <strong className="eng-num text-[var(--color-foreground)]">12&quot;-24&quot;</strong> use{' '}
            <em>strict Schedule 40</em> walls (<span className="eng-num">0.406&quot;-0.688&quot;</span>), heavier than STD (<span className="eng-num">0.375&quot;</span>).{' '}
            <strong className="text-amber-700 dark:text-amber-300">NPS 22&quot; is omitted</strong>{' '}
            (no Sch 40 definition in ASME B36.10M).
          </p>
        </div>

        <div
          id="ref-ASME-B36-19M"
          className={`rounded-2xl border p-3.5 transition-all ${
            is19mHighlighted
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--color-foreground)]">
              ASME B36.19M-2018 / B36.19-2022 (Sch 40S)
            </h3>
            {activeReferenceIds.includes('ASME-B36-19M') && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            Stainless Steel <strong className="text-[var(--color-foreground)]">ASTM A312</strong> Sch 40S is strictly defined through{' '}
            <strong className="eng-num text-[var(--color-foreground)]">NPS 12&quot; (DN 300)</strong>. At{' '}
            <strong className="eng-num text-[var(--color-foreground)]">12&quot;</strong>, 40S WT is{' '}
            <span className="eng-num font-semibold text-[var(--color-foreground)]">0.375&quot; (9.53 mm)</span> (ID{' '}
            <span className="eng-num font-semibold text-[var(--color-foreground)]">12.000&quot; / 304.800 mm</span>) vs B36.10M Sch
            40 <span className="eng-num">0.406&quot; (10.31 mm)</span>. Not defined above <span className="eng-num">12&quot;</span>.
          </p>
        </div>
      </div>

      {/* Exact vs ASME Printed mm Explanation */}
      <div className="flex items-start gap-2 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--color-foreground)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
        <p className="leading-relaxed">
          <strong>Exact vs. ASME Printed Metric:</strong> Internal hydraulic calculations use exact{' '}
          <span className="eng-num">mm = in × 25.4</span> so SI ↔ US Customary toggling has zero
          numerical drift. ASME B36.10M / B36.19M printed rounded metric values (
          <span className="eng-num">OD pub</span>, <span className="eng-num">WT pub</span>) are shown
          alongside for specification cross-checking.
        </p>
      </div>

      {/* View Toggle & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          ariaLabel="Pipe Schedule Table View"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: 'B36_10M', label: 'ASME B36.10M Sch 40 (20)' },
            { value: 'B36_19M', label: 'ASME B36.19M Sch 40S (15)' },
            { value: 'COMPARE', label: 'Compare 40 vs 40S' },
          ]}
        />

        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter NPS or DN (e.g. 6, 150)..."
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] py-1.5 pr-3 pl-8 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] transition focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
          />
        </div>
      </div>

      {/* Dimensions Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
        <div className="overflow-x-auto">
          {viewMode !== 'COMPARE' ? (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] text-[var(--color-muted)]">
                  <th className="px-3 py-2.5 font-semibold">NPS</th>
                  <th className="px-2.5 py-2.5 font-semibold">DN</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">OD (in)</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">OD exact / pub (mm)</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">WT (in)</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">WT exact / pub (mm)</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">ID (in)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">ID exact (mm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {activeRows.map((row) => {
                  const isBoundary12 = row.nps === '12"';
                  const isStrict12Plus = row.dn >= 300;
                  return (
                    <tr
                      key={`${row.standard}-${row.nps}`}
                      className={`${
                        isBoundary12
                          ? 'bg-amber-500/[0.08] hover:bg-amber-500/[0.12] dark:bg-amber-500/[0.12] dark:hover:bg-amber-500/[0.18]'
                          : isStrict12Plus
                            ? 'bg-[var(--accent-soft)] hover:brightness-95'
                            : 'hover:bg-[var(--color-foreground)]/[0.03]'
                      }`}
                    >
                      <td className="eng-num whitespace-nowrap px-3 py-2 font-bold text-[var(--color-foreground)]">
                        {row.nps}
                        {isBoundary12 && (
                          <span className="ml-1.5 inline-block rounded-md border border-amber-500/25 bg-amber-500/15 px-1.5 py-0.5 font-sans text-[9px] font-semibold text-amber-800 dark:border-amber-400/30 dark:text-amber-200">
                            12&quot; Boundary
                          </span>
                        )}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-2 font-semibold text-[var(--accent-primary)]">
                        DN {row.dn}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right text-[var(--color-muted)]">
                        {row.odIn.toFixed(3)}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-2 text-right text-[var(--color-muted)]">
                        <span className="font-semibold text-[var(--color-foreground)]">
                          {row.odMm.toFixed(2)}
                        </span>
                        {row.odMmPub !== undefined && (
                          <span className="text-[var(--color-muted)]/80">
                            {' '}
                            / {row.odMmPub.toFixed(1)}
                          </span>
                        )}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right text-[var(--color-muted)]">
                        {row.wtIn.toFixed(3)}
                      </td>
                      <td className="eng-num whitespace-nowrap px-2.5 py-2 text-right text-[var(--color-muted)]">
                        <span className="font-semibold text-[var(--color-foreground)]">
                          {row.wtMm.toFixed(2)}
                        </span>
                        {row.wtMmPub !== undefined && (
                          <span className="text-[var(--color-muted)]/80">
                            {' '}
                            / {row.wtMmPub.toFixed(2)}
                          </span>
                        )}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right font-semibold text-[var(--color-foreground)]">
                        {row.idIn.toFixed(3)}
                      </td>
                      <td className="eng-num px-3 py-2 text-right font-bold text-[var(--accent-primary)]">
                        {row.idMm.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] text-[var(--color-muted)]">
                  <th className="px-3 py-2.5 font-semibold">NPS / DN</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">B36.10M Sch 40 WT</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">B36.10M Sch 40 ID</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">B36.19M Sch 40S WT</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">B36.19M Sch 40S ID</th>
                  <th className="px-3 py-2.5 font-semibold">Standard Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {ASME_B36_10M_SCH40_TABLE.filter(filterRow).map((row10) => {
                  const row19 = b3619Map.get(row10.nps);
                  const diverges = row19 && Math.abs(row10.wtIn - row19.wtIn) > 0.0001;
                  return (
                    <tr
                      key={row10.nps}
                      className={
                        diverges
                          ? 'bg-amber-500/[0.08] dark:bg-amber-500/[0.14]'
                          : !row19
                            ? 'bg-[var(--color-surface-elevated)]'
                            : 'hover:bg-[var(--color-foreground)]/[0.03]'
                      }
                    >
                      <td className="eng-num whitespace-nowrap px-3 py-2 font-bold text-[var(--color-foreground)]">
                        {row10.nps}{' '}
                        <span className="font-semibold text-[var(--accent-primary)]">
                          (DN {row10.dn})
                        </span>
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right text-[var(--color-muted)]">
                        {unitSystem === 'SI'
                          ? `${row10.wtMm.toFixed(2)} mm`
                          : `${row10.wtIn.toFixed(3)}"`}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right font-semibold text-[var(--color-foreground)]">
                        {unitSystem === 'SI'
                          ? `${row10.idMm.toFixed(2)} mm`
                          : `${row10.idIn.toFixed(3)}"`}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right text-[var(--color-muted)]">
                        {row19
                          ? unitSystem === 'SI'
                            ? `${row19.wtMm.toFixed(2)} mm`
                            : `${row19.wtIn.toFixed(3)}"`
                          : '-'}
                      </td>
                      <td className="eng-num px-2.5 py-2 text-right font-semibold text-[var(--accent-primary)]">
                        {row19
                          ? unitSystem === 'SI'
                            ? `${row19.idMm.toFixed(2)} mm`
                            : `${row19.idIn.toFixed(3)}"`
                          : '-'}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[var(--color-muted)]">
                        {diverges ? (
                          <span className="eng-num font-semibold text-amber-800 dark:text-amber-300">
                            12&quot; divergence: 40S WT=0.375&quot; vs Sch 40 WT=0.406&quot;
                          </span>
                        ) : !row19 ? (
                          <span>
                            40S not defined &gt; 12&quot;; strict B36.10M Sch 40 only
                          </span>
                        ) : (
                          <span className="text-[var(--color-muted)]/80">
                            Identical OD / WT / ID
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

      {/* NPS 22" Omission Banner */}
      <div className="flex items-start gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/[0.12] dark:text-amber-100">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="leading-relaxed">
          <strong>Why is NPS 22&quot; (DN 550) excluded?</strong> ASME B36.10M Table 2-1 defines
          STD (<span className="eng-num">0.375&quot;</span>), Sch 10/20/30, and Sch 60+ for NPS 22&quot;, but has{' '}
          <strong>no Schedule 40 definition</strong>. Strict Sch 40 jumps directly from 20&quot;
          (DN 500) to 24&quot; (DN 600).
        </p>
      </div>

      {/* Material Roughness Summary */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
        <h4 className="mb-2 text-xs font-semibold text-[var(--color-foreground)]">
          Supported Pipe Materials &amp; Default Absolute Roughness (ε)
        </h4>
        <div className="divide-y divide-[var(--color-border)]">
          {PIPE_MATERIALS.map((mat) => {
            const roughDisplay = roughnessToDisplay(mat.roughnessMm, unitSystem);
            return (
              <div
                key={mat.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
              >
                <div>
                  <div className="font-semibold text-[var(--color-foreground)]">{mat.name}</div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {mat.roughnessNote}
                  </div>
                </div>
                <span className="eng-num shrink-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-0.5 font-semibold text-[var(--accent-primary)]">
                  ε ={' '}
                  {unitSystem === 'SI'
                    ? `${roughDisplay.toFixed(5)} mm`
                    : `${roughDisplay.toFixed(6)} ft`}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
