import { useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  DEFAULT_PDF_EXPORT_OPTIONS,
  DEFAULT_PDF_SCHEDULE_COLUMNS,
  type PdfDivisionColumnKey,
  type PdfEquipmentColumnKey,
  type PdfExportOptions,
  type PdfFittingColumnKey,
  type PdfPipeColumnKey,
  type PdfScheduleColumns,
} from '../../types';
import { CompanyBrandingEditor } from './CompanyBrandingEditor';

export interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: PdfExportOptions;
  onChangeOptions: (next: PdfExportOptions) => void;
  onConfirmExport: (options: PdfExportOptions) => void;
  isExporting: boolean;
}

type PdfBooleanOptionKey = Exclude<keyof PdfExportOptions, 'scheduleColumns'>;
type ScheduleTableKey = keyof PdfScheduleColumns;

interface PdfOptionMeta {
  key: PdfBooleanOptionKey;
  label: string;
  description: string;
  scheduleTable?: ScheduleTableKey;
}

interface ColumnMeta<K extends string> {
  key: K;
  label: string;
  compact: boolean;
}

const DIVISION_COLUMNS_META: readonly ColumnMeta<PdfDivisionColumnKey>[] = [
  { key: 'division', label: 'Division', compact: true },
  { key: 'items', label: 'Items', compact: true },
  { key: 'pipeDp', label: 'Pipe dP', compact: false },
  { key: 'fittingsDp', label: 'Fittings dP', compact: false },
  { key: 'equipmentDp', label: 'Equip. dP', compact: false },
  { key: 'subtotalDp', label: 'Division dP', compact: true },
  { key: 'subtotalHead', label: 'Division Head', compact: true },
  { key: 'sharePct', label: '% Net TDH', compact: true },
];

const PIPE_COLUMNS_META: readonly ColumnMeta<PdfPipeColumnKey>[] = [
  { key: 'division', label: 'Division', compact: true },
  { key: 'ref', label: 'Ref', compact: true },
  { key: 'name', label: 'Pipe Name', compact: true },
  { key: 'qty', label: 'Qty', compact: true },
  { key: 'material', label: 'Material', compact: false },
  { key: 'pipeSize', label: 'Pipe Size', compact: true },
  { key: 'id', label: 'ID', compact: false },
  { key: 'flow', label: 'Flow', compact: true },
  { key: 'length', label: 'Length', compact: true },
  { key: 'velocity', label: 'Velocity', compact: true },
  { key: 'reRegime', label: 'Re / Regime', compact: false },
  { key: 'darcyF', label: 'Darcy f', compact: false },
  { key: 'frictionRate', label: 'Friction Rate', compact: false },
  { key: 'unitDp', label: 'Unit dP', compact: false },
  { key: 'totalDp', label: 'Total dP', compact: true },
  { key: 'totalHead', label: 'Total Head', compact: true },
  { key: 'ashrae', label: 'ASHRAE', compact: true },
];

const FITTING_COLUMNS_META: readonly ColumnMeta<PdfFittingColumnKey>[] = [
  { key: 'division', label: 'Division', compact: true },
  { key: 'ref', label: 'Ref', compact: true },
  { key: 'name', label: 'Fitting Name', compact: true },
  { key: 'linkedPipe', label: 'Linked Pipe', compact: true },
  { key: 'type', label: 'Type', compact: true },
  { key: 'connection', label: 'Connection', compact: false },
  { key: 'geometry', label: 'Geometry', compact: false },
  { key: 'pipeSize', label: 'Pipe Size', compact: true },
  { key: 'qty', label: 'Qty', compact: true },
  { key: 'unitK', label: 'Unit K', compact: true },
  { key: 'totalK', label: 'Total K', compact: false },
  { key: 'unitDp', label: 'Unit dP', compact: false },
  { key: 'totalDp', label: 'Total dP', compact: true },
  { key: 'totalHead', label: 'Total Head', compact: true },
  { key: 'stdRef', label: 'Std Ref', compact: false },
];

const EQUIPMENT_COLUMNS_META: readonly ColumnMeta<PdfEquipmentColumnKey>[] = [
  { key: 'division', label: 'Division', compact: true },
  { key: 'ref', label: 'Ref', compact: true },
  { key: 'name', label: 'Equipment Name', compact: true },
  { key: 'linkedPipe', label: 'Linked Pipe', compact: true },
  { key: 'category', label: 'Category', compact: false },
  { key: 'modeInput', label: 'Mode & Input', compact: true },
  { key: 'flow', label: 'Flow', compact: true },
  { key: 'qty', label: 'Qty', compact: true },
  { key: 'unitDp', label: 'Unit dP', compact: false },
  { key: 'totalDp', label: 'Total dP', compact: true },
  { key: 'totalHead', label: 'Total Head', compact: true },
  { key: 'notes', label: 'Notes / Cv-Kv', compact: false },
];

const SCHEDULE_COLUMNS_META: {
  [K in ScheduleTableKey]: readonly ColumnMeta<keyof PdfScheduleColumns[K] & string>[];
} = {
  divisions: DIVISION_COLUMNS_META,
  pipes: PIPE_COLUMNS_META,
  fittings: FITTING_COLUMNS_META,
  equipment: EQUIPMENT_COLUMNS_META,
};

const PDF_OPTION_ITEMS: readonly PdfOptionMeta[] = [
  {
    key: 'includeExecutiveKpis',
    label: 'Executive KPI Summary Cards',
    description: 'Top summary strip with Net TDH, Design TDH, Design Flow, and compliance.',
  },
  {
    key: 'includeProjectBasis',
    label: 'Project Info & Fluid Basis',
    description: 'Project metadata, fluid temperature or custom properties, and design basis.',
  },
  {
    key: 'includeDivisions',
    label: 'Division Subtotals Table',
    description: 'Grouped pressure drop and head subtotals across workspace section dividers.',
    scheduleTable: 'divisions',
  },
  {
    key: 'includePipes',
    label: 'Pipes Hydraulic Schedule',
    description: 'Straight pipe schedule with size, flow, velocity, friction rate, and head loss.',
    scheduleTable: 'pipes',
  },
  {
    key: 'includeFittings',
    label: 'Fittings & Minor Losses Schedule',
    description: 'Fittings, connection types, K-factors, effective quantities, and losses.',
    scheduleTable: 'fittings',
  },
  {
    key: 'includeEquipment',
    label: 'Equipment & Valves Schedule',
    description: 'Equipment datasheet pressure drops, Kv/Cv coefficients, and submittal notes.',
    scheduleTable: 'equipment',
  },
  {
    key: 'includeDesignFlowAndLimits',
    label: 'Design Flow & Limit Compliance',
    description: 'Peak velocity and friction rate compliance checks across active pipe runs.',
  },
  {
    key: 'includePower',
    label: 'Pump Power Sizing (Hydraulic / Shaft / Motor)',
    description: 'Hydraulic, shaft/brake, and electrical motor input power breakdown.',
  },
  {
    key: 'includeTdhSummary',
    label: 'Total Dynamic Head & Safety Factor Summary',
    description: 'Component head breakdown, safety margin percentage, and final design head.',
  },
  {
    key: 'includeReferences',
    label: 'Standards & Reference Citations',
    description: 'Engineering standards and calculation methodology reference appendix.',
  },
];

const MINIMAL_PDF_OPTIONS: PdfExportOptions = {
  includeCompanyBranding: true,
  includeExecutiveKpis: false,
  includeProjectBasis: false,
  includeDivisions: false,
  includePipes: true,
  includeFittings: true,
  includeEquipment: true,
  includeDesignFlowAndLimits: false,
  includePower: false,
  includeTdhSummary: true,
  includeReferences: false,
};

const EMPTY_PDF_OPTIONS: PdfExportOptions = {
  includeCompanyBranding: false,
  includeExecutiveKpis: false,
  includeProjectBasis: false,
  includeDivisions: false,
  includePipes: false,
  includeFittings: false,
  includeEquipment: false,
  includeDesignFlowAndLimits: false,
  includePower: false,
  includeTdhSummary: false,
  includeReferences: false,
};

function resolveScheduleColumns(cols?: PdfScheduleColumns): PdfScheduleColumns {
  return {
    divisions: { ...DEFAULT_PDF_SCHEDULE_COLUMNS.divisions, ...cols?.divisions },
    pipes: { ...DEFAULT_PDF_SCHEDULE_COLUMNS.pipes, ...cols?.pipes },
    fittings: { ...DEFAULT_PDF_SCHEDULE_COLUMNS.fittings, ...cols?.fittings },
    equipment: { ...DEFAULT_PDF_SCHEDULE_COLUMNS.equipment, ...cols?.equipment },
  };
}

export function PdfExportModal({
  isOpen,
  onClose,
  options,
  onChangeOptions,
  onConfirmExport,
  isExporting,
}: PdfExportModalProps) {
  const [expandedSchedules, setExpandedSchedules] = useState<Partial<Record<ScheduleTableKey, boolean>>>(
    {},
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  if (!isOpen) return null;

  const scheduleColumns = resolveScheduleColumns(options.scheduleColumns);
  const selectedCount = PDF_OPTION_ITEMS.filter((item) => options[item.key]).length;
  const allSelected = selectedCount === PDF_OPTION_ITEMS.length;

  const toggleKey = (key: PdfBooleanOptionKey) => {
    onChangeOptions({
      ...options,
      [key]: !options[key],
    });
  };

  const toggleExpandSchedule = (table: ScheduleTableKey) => {
    setExpandedSchedules((prev) => ({
      ...prev,
      [table]: !prev[table],
    }));
  };

  const toggleScheduleColumn = <T extends ScheduleTableKey>(
    table: T,
    colKey: keyof PdfScheduleColumns[T] & string,
  ) => {
    const tableCols = scheduleColumns[table];
    onChangeOptions({
      ...options,
      scheduleColumns: {
        ...scheduleColumns,
        [table]: {
          ...tableCols,
          [colKey]: !tableCols[colKey],
        },
      },
    });
  };

  const applyScheduleColumnPreset = <T extends ScheduleTableKey>(
    table: T,
    preset: 'all' | 'compact',
  ) => {
    const metas = SCHEDULE_COLUMNS_META[table];
    const nextTableCols = { ...scheduleColumns[table] };
    for (const meta of metas) {
      (nextTableCols as Record<string, boolean>)[meta.key] =
        preset === 'all' ? true : meta.compact;
    }
    onChangeOptions({
      ...options,
      scheduleColumns: {
        ...scheduleColumns,
        [table]: nextTableCols,
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-2 backdrop-blur-md sm:p-4 dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isExporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-export-modal-title"
        className="apple-sheet animate-apple-sheet-in flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-[20px] sm:max-h-[90vh] sm:rounded-[24px]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="pdf-export-modal-title"
                className="truncate text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                Export PDF Report
              </h2>
              <p className="truncate text-[11px] text-[var(--color-muted)]">
                Choose sections and schedule columns to include in the PDF report.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close PDF export options"
            className="shrink-0 cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 sm:px-5 sm:py-2.5">
          <span className="eng-num text-xs font-semibold text-[var(--color-muted)]">
            {selectedCount} of {PDF_OPTION_ITEMS.length} sections selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeOptions({
                  ...DEFAULT_PDF_EXPORT_OPTIONS,
                  includeCompanyBranding: options.includeCompanyBranding,
                  scheduleColumns,
                })
              }
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                allSelected
                  ? 'theme-accent-pill'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-elevated)]'
              }`}
            >
              <CheckSquare className="h-3 w-3" />
              Select All
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeOptions({
                  ...MINIMAL_PDF_OPTIONS,
                  includeCompanyBranding: options.includeCompanyBranding,
                  scheduleColumns,
                })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-foreground)] transition hover:bg-[var(--color-surface-elevated)]"
            >
              <Sparkles className="theme-accent-text h-3 w-3" />
              Minimal (Tables + TDH)
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeOptions({
                  ...EMPTY_PDF_OPTIONS,
                  includeCompanyBranding: options.includeCompanyBranding,
                  scheduleColumns,
                })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-muted)] transition hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-foreground)]"
            >
              <Square className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>

        {/* Checklist Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          <CompanyBrandingEditor
            compact
            includeToggle={{
              checked: options.includeCompanyBranding,
              onChange: (checked) =>
                onChangeOptions({
                  ...options,
                  includeCompanyBranding: checked,
                }),
            }}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PDF_OPTION_ITEMS.map((item) => {
              const checked = options[item.key];
              const scheduleTable = item.scheduleTable;
              const isExpanded = Boolean(scheduleTable && checked && expandedSchedules[scheduleTable]);
              const colMetas = scheduleTable ? SCHEDULE_COLUMNS_META[scheduleTable] : null;
              const tableCols = scheduleTable
                ? (scheduleColumns[scheduleTable] as Record<string, boolean>)
                : null;
              const enabledColCount =
                colMetas && tableCols
                  ? colMetas.filter((col) => tableCols[col.key] !== false).length
                  : 0;
              const totalColCount = colMetas ? colMetas.length : 0;

              return (
                <div
                  key={item.key}
                  className={`rounded-2xl border p-3 transition ${
                    isExpanded ? 'sm:col-span-2' : ''
                  } ${
                    checked
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[color-mix(in_srgb,var(--color-foreground)_18%,transparent)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleKey(item.key)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-border)] accent-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--color-foreground)]">
                          {item.label}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted)]">
                          {item.description}
                        </p>
                      </div>
                    </label>

                    {scheduleTable && (
                      <button
                        type="button"
                        disabled={!checked}
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpandSchedule(scheduleTable)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-foreground)] transition hover:bg-[var(--color-surface-elevated)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <span className="eng-num">
                          Columns ({enabledColCount}/{totalColCount})
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>

                  {scheduleTable && checked && isExpanded && colMetas && tableCols && (
                    <div className="mt-2.5 border-t border-[color-mix(in_srgb,var(--accent-border)_60%,transparent)] pt-2.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                          {enabledColCount === 0
                            ? '0 columns selected (keeps primary column)'
                            : `Visible columns (${enabledColCount}/${totalColCount})`}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => applyScheduleColumnPreset(scheduleTable, 'all')}
                            className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                              enabledColCount === totalColCount
                                ? 'theme-accent-pill'
                                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-elevated)]'
                            }`}
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => applyScheduleColumnPreset(scheduleTable, 'compact')}
                            className="cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-foreground)] transition hover:bg-[var(--color-surface-elevated)]"
                          >
                            Compact
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {colMetas.map((col) => {
                          const isColOn = tableCols[col.key] !== false;
                          return (
                            <button
                              key={col.key}
                              type="button"
                              aria-pressed={isColOn}
                              onClick={() =>
                                toggleScheduleColumn(
                                  scheduleTable,
                                  col.key as keyof PdfScheduleColumns[typeof scheduleTable] & string,
                                )
                              }
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                                isColOn
                                  ? 'border-[var(--accent-border)] bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs'
                                  : 'border-[var(--color-border)] bg-transparent text-[var(--color-muted)] opacity-65 hover:opacity-100'
                              }`}
                            >
                              <span
                                className={`flex h-3 w-3 items-center justify-center rounded-[4px] border ${
                                  isColOn
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                                    : 'border-[var(--color-border)] bg-transparent'
                                }`}
                              >
                                {isColOn && <Check className="h-2.5 w-2.5" />}
                              </span>
                              <span>{col.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-2.5 sm:px-5 sm:py-3">
          <span className="text-[11px] text-[var(--color-muted)]">
            {selectedCount === 0
              ? 'Select at least one section to export.'
              : 'Uses current display units and active workspace items.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isExporting || selectedCount === 0}
              onClick={() =>
                onConfirmExport({
                  ...options,
                  scheduleColumns,
                })
              }
              className="theme-accent-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <span>{isExporting ? 'Exporting...' : 'Export PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
