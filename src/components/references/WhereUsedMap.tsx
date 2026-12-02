import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Search } from 'lucide-react';
import type { StandardsDrawerTab } from '../../types';
import {
  STANDARDS_REFERENCES,
  STANDARD_REFERENCE_MAP,
  WHERE_USED_MATRIX,
} from '../../data';

export interface WhereUsedMapProps {
  activeReferenceIds?: string[];
  highlightRefId?: string;
  onNavigateTab: (tab: StandardsDrawerTab, refId: string) => void;
}

export const WhereUsedMap: React.FC<WhereUsedMapProps> = ({
  activeReferenceIds = [],
  highlightRefId,
  onNavigateTab,
}) => {
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);

  const activeSet = useMemo(() => new Set(activeReferenceIds), [activeReferenceIds]);

  const filteredMatrix = useMemo(() => {
    const q = search.trim().toLowerCase();
    return WHERE_USED_MATRIX.filter((row) => {
      if (onlyActive && !row.standardRefIds.some((id) => activeSet.has(id))) {
        return false;
      }
      if (!q) return true;
      return (
        row.uiArea.toLowerCase().includes(q) ||
        row.fieldOrColumn.toLowerCase().includes(q) ||
        row.notes.toLowerCase().includes(q) ||
        row.standardRefIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [search, onlyActive, activeSet]);

  const filteredRefs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STANDARDS_REFERENCES.filter((ref) => {
      if (onlyActive && !activeSet.has(ref.id)) return false;
      if (!q) return true;
      return (
        ref.id.toLowerCase().includes(q) ||
        ref.shortCode.toLowerCase().includes(q) ||
        ref.standardTitle.toLowerCase().includes(q) ||
        ref.summary.toLowerCase().includes(q)
      );
    });
  }, [search, onlyActive, activeSet]);

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search UI area, equation, or standard ID..."
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] py-1.5 pr-3 pl-8 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] transition focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
          />
        </div>
        {activeReferenceIds.length > 0 && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-foreground)] select-none">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(e) => setOnlyActive(e.target.checked)}
              className="rounded border-[var(--color-border)] accent-[var(--accent-primary)]"
            />
            <span>
              Show only active in current calc (
              <span className="eng-num">{activeReferenceIds.length}</span>)
            </span>
          </label>
        )}
      </div>

      {/* Traceability Matrix Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
        <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--color-foreground)]">
          UI &amp; Export Report Traceability Matrix
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]/60 text-[11px] text-[var(--color-muted)]">
                <th className="px-3 py-2 font-semibold">UI Area / Export</th>
                <th className="px-3 py-2 font-semibold">Field / Calculated Output</th>
                <th className="px-3 py-2 font-semibold">Authoritative Refs</th>
                <th className="px-3 py-2 font-semibold">Engineering Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {filteredMatrix.map((row, idx) => (
                <tr
                  key={idx}
                  className="align-top hover:bg-[var(--color-foreground)]/[0.03]"
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-[var(--color-foreground)]">
                    {row.uiArea}
                  </td>
                  <td className="px-3 py-2.5 text-[var(--color-muted)]">
                    {row.fieldOrColumn}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {row.standardRefIds.map((refId) => {
                        const ref = STANDARD_REFERENCE_MAP[refId];
                        if (!ref) return null;
                        const isActive = activeSet.has(refId);
                        return (
                          <button
                            key={refId}
                            type="button"
                            onClick={() => onNavigateTab(ref.drawerTab, ref.id)}
                            className={`eng-num inline-flex cursor-pointer items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                              isActive
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:brightness-95'
                            }`}
                          >
                            {refId}
                            <ArrowUpRight className="h-2.5 w-2.5" />
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
                    {row.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Complete Standards Registry Index */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-[var(--color-foreground)]">
          Complete Authoritative Standards Registry (
          <span className="eng-num">
            {filteredRefs.length} / {STANDARDS_REFERENCES.length}
          </span>
          )
        </h4>
        <div className="grid grid-cols-1 gap-2">
          {filteredRefs.map((ref) => {
            const isActive = activeSet.has(ref.id);
            const isHi = highlightRefId === ref.id;
            return (
              <div
                key={ref.id}
                id={`ref-${ref.id}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 transition-all ${
                  isHi
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--accent-border)]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="eng-num rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
                      {ref.id}
                    </span>
                    <span className="text-xs font-semibold text-[var(--color-foreground)]">
                      {ref.shortCode}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Active
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--color-foreground)]">
                    {ref.standardTitle}
                  </div>
                  <div className="text-[10px] text-[var(--color-muted)]">
                    {ref.edition} | {ref.sectionOrTable}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(ref.drawerTab, ref.id)}
                  className="theme-accent-pill inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition hover:brightness-95"
                >
                  Inspect
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
