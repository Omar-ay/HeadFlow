import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  CornerDownRight,
  Filter,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { getItemColorTokens } from '../../data';
import {
  headToDisplay,
  headUnitLabel,
  pressureDecimals,
  pressureToDisplay,
  pressureUnitLabel,
} from '../../engine';
import {
  DEFAULT_WORKSPACE_FILTER,
  WORKSPACE_STATUS_LABELS,
  extractFilterFacetOptions,
  hasWorkspaceFilterCriteria,
  isWorkspaceFilterActive,
  type FilterFacetOption,
  type WorkspaceFilterResult,
  type WorkspaceFilterState,
  type WorkspaceSortBy,
  type WorkspaceStatusFilter,
} from '../../engine/workspaceFilter';
import type {
  NominalPipeSize,
  SiPressureUnit,
  UnitSystem,
  WorkspaceItem,
  WorkspaceItemKind,
  WorkspaceSummaryResult,
} from '../../types';

export interface WorkspaceFilterBarProps {
  items: readonly WorkspaceItem[];
  summary: WorkspaceSummaryResult;
  filter: WorkspaceFilterState;
  filterResult: WorkspaceFilterResult;
  unitSystem: UnitSystem;
  siPressureUnit?: SiPressureUnit;
  onChange: (next: WorkspaceFilterState) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

type FacetPopoverKey = 'type' | 'division' | 'size' | 'status' | null;

const SORT_OPTIONS: readonly { value: WorkspaceSortBy; label: string }[] = [
  { value: 'ORDER', label: 'Workspace Order' },
  { value: 'HEAD_DESC', label: 'Head Loss (High - Low)' },
  { value: 'HEAD_ASC', label: 'Head Loss (Low - High)' },
  { value: 'FLOW_DESC', label: 'Flow Rate (High - Low)' },
  { value: 'VELOCITY_DESC', label: 'Velocity (High - Low)' },
  { value: 'NAME_ASC', label: 'Name (A - Z)' },
];

const SORT_LABELS: Record<WorkspaceSortBy, string> = Object.fromEntries(
  SORT_OPTIONS.map((opt) => [opt.value, opt.label]),
) as Record<WorkspaceSortBy, string>;

const STATUS_DOT_CLASS: Record<WorkspaceStatusFilter, string> = {
  PASS: 'bg-emerald-500 dark:bg-emerald-400',
  CAUTION: 'bg-amber-500 dark:bg-amber-400',
  EXCEED: 'bg-rose-500 dark:bg-rose-400',
  ACTIVE: 'bg-sky-500 dark:bg-sky-400',
  FROZEN: 'bg-cyan-500 dark:bg-cyan-400',
  NEEDS_SUBMITTAL: 'bg-orange-500 dark:bg-orange-400',
};

interface FilterFacetDropdownProps<T extends string> {
  label: string;
  options: readonly FilterFacetOption<T>[];
  selected: readonly T[];
  isOpen: boolean;
  searchable?: boolean;
  showStatusDots?: boolean;
  onToggleOpen: () => void;
  onChangeSelected: (next: T[]) => void;
}

function FilterFacetDropdown<T extends string>({
  label,
  options,
  selected,
  isOpen,
  searchable = false,
  showStatusDots = false,
  onToggleOpen,
  onChangeSelected,
}: FilterFacetDropdownProps<T>) {
  const [localSearch, setLocalSearch] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setLocalSearch('');
    }
  }, [isOpen]);

  const selectedSet = useMemo(() => new Set<T>(selected), [selected]);
  const showSearchBox = searchable || options.length >= 6;

  const filteredOptions = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.secondaryLabel ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, localSearch]);

  const toggleValue = (val: T) => {
    if (selectedSet.has(val)) {
      onChangeSelected(selected.filter((v) => v !== val));
    } else {
      onChangeSelected([...selected, val]);
    }
  };

  const handleSelectAll = () => {
    const targetValues = filteredOptions
      .filter((opt) => opt.count > 0 || opt.totalCount > 0)
      .map((opt) => opt.value);
    const merged = new Set<T>([...selected, ...targetValues]);
    onChangeSelected(Array.from(merged));
  };

  const handleClear = () => {
    onChangeSelected([]);
  };

  const activeCount = selected.length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
          activeCount > 0
            ? 'theme-accent-pill font-semibold'
            : isOpen
              ? 'border-[var(--accent-primary)] bg-[var(--color-surface)] text-[var(--color-foreground)] ring-2 ring-[var(--accent-ring)]'
              : 'border-black/[0.12] dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 hover:border-[var(--accent-border)] hover:bg-[var(--color-surface)]'
        }`}
      >
        <span>{label}</span>
        {activeCount > 0 && (
          <span className="eng-num inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[10px] font-bold text-[var(--accent-on-primary)]">
            {activeCount}
          </span>
        )}
        <ChevronDown
          className={`h-3 w-3 opacity-70 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={`Filter by ${label}`}
          className="apple-sheet animate-apple-sheet-in absolute left-0 top-full z-50 mt-1.5 w-64 rounded-2xl p-2.5 shadow-2xl"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              {label}
            </span>
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[var(--accent-primary)] hover:opacity-80 cursor-pointer"
              >
                Select All
              </button>
              <span className="text-[var(--color-border)]">|</span>
              <button
                type="button"
                onClick={handleClear}
                disabled={activeCount === 0}
                className="text-[var(--color-muted)] hover:text-[var(--color-foreground)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Clear
              </button>
            </div>
          </div>

          {showSearchBox && (
            <div className="relative mb-1.5">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder={`Search ${label.toLowerCase()}...`}
                aria-label={`Search ${label} options`}
                className="apple-input w-full rounded-lg py-1 pl-6 pr-6 text-xs placeholder:text-[var(--color-muted)]"
              />
              {localSearch.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLocalSearch('')}
                  aria-label="Clear option search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--color-muted)] hover:text-[var(--color-foreground)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
            {filteredOptions.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-[var(--color-muted)]">
                No matching options
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                const emptyCount = opt.count === 0 && !checked;
                const swatch = opt.color ? getItemColorTokens(opt.color).swatchBg : null;
                const statusDot = showStatusDots
                  ? STATUS_DOT_CLASS[opt.value as WorkspaceStatusFilter]
                  : null;

                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleValue(opt.value)}
                    className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition cursor-pointer ${
                      checked
                        ? 'bg-[var(--accent-soft)] text-[var(--color-foreground)]'
                        : emptyCount
                          ? 'text-[var(--color-muted)] opacity-70 hover:bg-[var(--color-foreground)]/[0.04]'
                          : 'text-[var(--color-foreground)]/90 hover:bg-[var(--color-foreground)]/[0.05]'
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-md border transition ${
                        checked
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                          : 'border-[var(--color-border)] bg-[var(--color-input-bg)]'
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </span>

                    {swatch && <span className={`h-2 w-2 shrink-0 rounded-full ${swatch}`} />}
                    {statusDot && (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot}`} />
                    )}

                    <span className="min-w-0 flex-1 truncate font-medium">
                      {opt.label}
                      {opt.secondaryLabel && (
                        <span className="ml-1 eng-num text-[11px] font-normal text-[var(--color-muted)]">
                          ({opt.secondaryLabel})
                        </span>
                      )}
                    </span>

                    <span
                      className={`eng-num shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        checked
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'bg-[var(--color-foreground)]/[0.06] text-[var(--color-muted)]'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function WorkspaceFilterBar({
  items,
  summary,
  filter,
  filterResult,
  unitSystem,
  siPressureUnit = 'kPa',
  onChange,
  searchInputRef,
}: WorkspaceFilterBarProps) {
  const [openPopover, setOpenPopover] = useState<FacetPopoverKey>(null);
  const popoverContainerRef = useRef<HTMLDivElement | null>(null);

  const facets = useMemo(
    () => extractFilterFacetOptions(items, summary, filter, unitSystem),
    [items, summary, filter, unitSystem],
  );

  useEffect(() => {
    if (!openPopover) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (
        popoverContainerRef.current &&
        !popoverContainerRef.current.contains(event.target as Node)
      ) {
        setOpenPopover(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpenPopover(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [openPopover]);

  const filterActive = isWorkspaceFilterActive(filter);
  const criteriaActive = hasWorkspaceFilterCriteria(filter);

  const dpDecimals = pressureDecimals(unitSystem, siPressureUnit);
  const dpDisplay = pressureToDisplay(filterResult.filteredDpPa, unitSystem, siPressureUnit);
  const dpUnit = pressureUnitLabel(unitSystem, siPressureUnit);
  const headDisplay = headToDisplay(filterResult.filteredHeadM, unitSystem);
  const headUnit = headUnitLabel(unitSystem);

  const divisionLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of facets.divisions) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, [facets.divisions]);

  const sizeLabelMap = useMemo(() => {
    const map = new Map<NominalPipeSize, string>();
    for (const opt of facets.sizes) {
      map.set(
        opt.value,
        opt.secondaryLabel ? `${opt.label} (${opt.secondaryLabel})` : opt.label,
      );
    }
    return map;
  }, [facets.sizes]);

  const kindLabelMap = useMemo(() => {
    const map = new Map<WorkspaceItemKind, string>();
    for (const opt of facets.types) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, [facets.types]);

  const handleClearAll = () => {
    setOpenPopover(null);
    onChange({ ...DEFAULT_WORKSPACE_FILTER });
  };

  return (
    <section
      aria-label="Workspace Filter Bar"
      className="relative z-30 mb-2.5 rounded-2xl border border-black/[0.12] dark:border-white/[0.14] bg-[var(--color-surface)]/96 px-3 py-2.5 backdrop-blur-xl shadow-[0_2px_10px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.4)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Search + Facet Dropdowns + Context & Sort */}
        <div
          ref={popoverContainerRef}
          className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[260px]"
        >
          {/* Apple Spotlight-style Search Input */}
          <div className="relative flex items-center flex-1 min-w-[210px] max-w-[340px]">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--color-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={filter.query}
              onChange={(e) => onChange({ ...filter, query: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && filter.query.length > 0) {
                  e.stopPropagation();
                  onChange({ ...filter, query: '' });
                }
              }}
              placeholder="Filter ref, name, DN/NPS, notes..."
              aria-label="Filter workspace items"
              className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] py-1.5 pl-8 pr-8 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted)] transition focus:border-[var(--accent-primary)] focus:bg-[var(--color-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
            {filter.query.length > 0 ? (
              <button
                type="button"
                onClick={() => onChange({ ...filter, query: '' })}
                aria-label="Clear filter search"
                title="Clear search"
                className="absolute right-2 rounded-md p-0.5 text-[var(--color-muted)] transition hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                title="Press / to focus filter search"
                className="pointer-events-none absolute right-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-muted)]"
              >
                /
              </kbd>
            )}
          </div>

          <div className="hidden h-5 w-px bg-[var(--color-border)] sm:block" />

          {/* AutoFilter Facets */}
          <FilterFacetDropdown
            label="Type"
            options={facets.types}
            selected={filter.kinds}
            isOpen={openPopover === 'type'}
            onToggleOpen={() =>
              setOpenPopover((prev) => (prev === 'type' ? null : 'type'))
            }
            onChangeSelected={(kinds) => onChange({ ...filter, kinds })}
          />

          <FilterFacetDropdown
            label="Division"
            options={facets.divisions}
            selected={filter.divisionIds}
            isOpen={openPopover === 'division'}
            searchable
            onToggleOpen={() =>
              setOpenPopover((prev) => (prev === 'division' ? null : 'division'))
            }
            onChangeSelected={(divisionIds) => onChange({ ...filter, divisionIds })}
          />

          <FilterFacetDropdown
            label="Pipe Size"
            options={facets.sizes}
            selected={filter.sizes}
            isOpen={openPopover === 'size'}
            searchable
            onToggleOpen={() =>
              setOpenPopover((prev) => (prev === 'size' ? null : 'size'))
            }
            onChangeSelected={(sizes) => onChange({ ...filter, sizes })}
          />

          <FilterFacetDropdown
            label="Status"
            options={facets.statuses}
            selected={filter.statuses}
            isOpen={openPopover === 'status'}
            showStatusDots
            onToggleOpen={() =>
              setOpenPopover((prev) => (prev === 'status' ? null : 'status'))
            }
            onChangeSelected={(statuses) => onChange({ ...filter, statuses })}
          />

          {/* Keep Parent Context Toggle */}
          <button
            type="button"
            onClick={() =>
              onChange({ ...filter, keepParentContext: !filter.keepParentContext })
            }
            disabled={filter.sortBy !== 'ORDER'}
            aria-pressed={filter.keepParentContext}
            title="Keep parent pipes and division headers visible for matching child items"
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
              filter.keepParentContext && filter.sortBy === 'ORDER'
                ? 'theme-accent-pill font-semibold'
                : 'border-black/[0.12] dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] text-[var(--color-foreground)]/90 hover:bg-[var(--color-surface)]'
            }`}
          >
            <CornerDownRight className="h-3 w-3" />
            <span className="hidden md:inline">Keep parents</span>
          </button>

          {/* Sort Selector */}
          <label className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-3 py-1 text-xs">
            <ArrowUpDown className="h-3 w-3 shrink-0 text-[var(--color-muted)]" />
            <select
              aria-label="Sort workspace items"
              value={filter.sortBy}
              onChange={(e) =>
                onChange({ ...filter, sortBy: e.target.value as WorkspaceSortBy })
              }
              className="bg-transparent py-0.5 text-xs font-medium text-[var(--color-foreground)] focus:outline-none cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-[var(--color-surface)] text-[var(--color-foreground)]"
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Right: Live Summary Pill + Clear All */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            aria-live="polite"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${
              criteriaActive
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-black/[0.12] dark:border-white/[0.14] bg-[var(--color-surface-elevated)] text-[var(--color-foreground)]/95'
            }`}
          >
            <Filter className="h-3 w-3 text-[var(--accent-primary)]" />
            <span className="eng-num">
              Showing {filterResult.matchedCount} of {filterResult.totalCount}
            </span>
            <span className="text-[var(--color-border)]">|</span>
            <span className="eng-num font-bold text-[var(--color-foreground)]">
              {headDisplay.toFixed(2)} {headUnit}
            </span>
            <span className="hidden sm:inline eng-num text-[var(--color-muted)]">
              ({dpDisplay.toFixed(dpDecimals)} {dpUnit})
            </span>
          </div>

          {filterActive && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] dark:border-white/[0.14] bg-white/95 dark:bg-[var(--color-input-bg)] px-3 py-1 text-xs font-semibold text-[var(--color-foreground)]/90 transition hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-700 dark:hover:border-rose-400/50 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Clear all</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Filter Pill Chips */}
      {filterActive && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-2">
          {filter.query.trim().length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)]">
              <span>Search: &quot;{filter.query.trim()}&quot;</span>
              <button
                type="button"
                onClick={() => onChange({ ...filter, query: '' })}
                aria-label="Remove search filter"
                className="rounded-full p-0.5 hover:bg-[var(--accent-primary)]/20 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {filter.kinds.map((kind) => (
            <span
              key={`kind-${kind}`}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-foreground)]"
            >
              <span>Type: {kindLabelMap.get(kind) ?? kind}</span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...filter,
                    kinds: filter.kinds.filter((k) => k !== kind),
                  })
                }
                aria-label={`Remove type ${kind}`}
                className="rounded-full p-0.5 hover:bg-[var(--color-foreground)]/[0.08] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filter.divisionIds.map((divId) => (
            <span
              key={`div-${divId}`}
              className="inline-flex items-center gap-1 rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
            >
              <span>Division: {divisionLabelMap.get(divId) ?? divId}</span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...filter,
                    divisionIds: filter.divisionIds.filter((d) => d !== divId),
                  })
                }
                aria-label={`Remove division ${divisionLabelMap.get(divId) ?? divId}`}
                className="rounded-full p-0.5 hover:bg-teal-500/20 dark:hover:bg-teal-400/30 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filter.sizes.map((nps) => (
            <span
              key={`size-${nps}`}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-400/40 dark:bg-indigo-400/15 dark:text-indigo-200"
            >
              <span className="eng-num">Size: {sizeLabelMap.get(nps) ?? nps}</span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...filter,
                    sizes: filter.sizes.filter((s) => s !== nps),
                  })
                }
                aria-label={`Remove pipe size ${nps}`}
                className="rounded-full p-0.5 hover:bg-indigo-500/20 dark:hover:bg-indigo-400/30 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filter.statuses.map((status) => (
            <span
              key={`status-${status}`}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200"
            >
              <span>Status: {WORKSPACE_STATUS_LABELS[status]}</span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...filter,
                    statuses: filter.statuses.filter((s) => s !== status),
                  })
                }
                aria-label={`Remove status ${WORKSPACE_STATUS_LABELS[status]}`}
                className="rounded-full p-0.5 hover:bg-amber-500/20 dark:hover:bg-amber-400/30 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filter.sortBy !== 'ORDER' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-800 dark:border-violet-400/40 dark:bg-violet-400/15 dark:text-violet-200">
              <span>Sort: {SORT_LABELS[filter.sortBy]}</span>
              <button
                type="button"
                onClick={() => onChange({ ...filter, sortBy: 'ORDER' })}
                aria-label="Reset sort order"
                className="rounded-full p-0.5 hover:bg-violet-500/20 dark:hover:bg-violet-400/30 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </section>
  );
}
