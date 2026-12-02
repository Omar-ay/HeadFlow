import { useEffect } from 'react';
import { CheckSquare, FileText, Loader2, Sparkles, Square, X } from 'lucide-react';
import { DEFAULT_PDF_EXPORT_OPTIONS, type PdfExportOptions } from '../../types';
import { CompanyBrandingEditor } from './CompanyBrandingEditor';

export interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: PdfExportOptions;
  onChangeOptions: (next: PdfExportOptions) => void;
  onConfirmExport: (options: PdfExportOptions) => void;
  isExporting: boolean;
}

interface PdfOptionMeta {
  key: keyof PdfExportOptions;
  label: string;
  description: string;
}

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
  },
  {
    key: 'includePipes',
    label: 'Pipes Hydraulic Schedule',
    description: 'Straight pipe schedule with size, flow, velocity, friction rate, and head loss.',
  },
  {
    key: 'includeFittings',
    label: 'Fittings & Minor Losses Schedule',
    description: 'Fittings, connection types, K-factors, effective quantities, and losses.',
  },
  {
    key: 'includeEquipment',
    label: 'Equipment & Valves Schedule',
    description: 'Equipment datasheet pressure drops, Kv/Cv coefficients, and submittal notes.',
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

export function PdfExportModal({
  isOpen,
  onClose,
  options,
  onChangeOptions,
  onConfirmExport,
  isExporting,
}: PdfExportModalProps) {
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

  const selectedCount = PDF_OPTION_ITEMS.filter((item) => options[item.key]).length;
  const allSelected = selectedCount === PDF_OPTION_ITEMS.length;

  const toggleKey = (key: keyof PdfExportOptions) => {
    onChangeOptions({
      ...options,
      [key]: !options[key],
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isExporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-export-modal-title"
        className="apple-sheet animate-apple-sheet-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="pdf-export-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                Export PDF Report
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Choose which sections to include in the generated PDF report.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close PDF export options"
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2.5">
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
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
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
              return (
                <label
                  key={item.key}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 transition ${
                    checked
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[color-mix(in_srgb,var(--color-foreground)_18%,transparent)]'
                  }`}
                >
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
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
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
              onClick={() => onConfirmExport(options)}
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
