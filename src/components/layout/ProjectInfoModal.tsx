import { useEffect } from 'react';
import { FileText, X } from 'lucide-react';
import { useProject } from '../../state';
import { CompanyBrandingEditor } from './CompanyBrandingEditor';

export interface ProjectInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ProjectInfoModal({ isOpen, onClose }: ProjectInfoModalProps) {
  const { state, dispatch } = useProject();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const inputClass =
    'apple-input w-full px-3 py-1.5 text-xs placeholder:text-[var(--color-muted)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-info-modal-title"
        className="apple-sheet animate-apple-sheet-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[24px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="project-info-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                Project Info
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Included on saved project files and Excel / PDF reports.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Project Info dialog"
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <CompanyBrandingEditor />

          <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Project Name
              </span>
              <input
                type="text"
                value={state.metadata.projectName}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { projectName: event.target.value } })
                }
                placeholder="e.g. Chilled Water Index Circuit"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Project No.
              </span>
              <input
                type="text"
                value={state.metadata.projectNumber}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { projectNumber: event.target.value } })
                }
                placeholder="e.g. CHW-001"
                className={`${inputClass} eng-num`}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                System Tag
              </span>
              <input
                type="text"
                value={state.metadata.systemTag}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { systemTag: event.target.value } })
                }
                placeholder="e.g. CHWP-01"
                className={`${inputClass} eng-num`}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Engineer
              </span>
              <input
                type="text"
                value={state.metadata.engineer}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { engineer: event.target.value } })
                }
                placeholder="Engineer name"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Client
              </span>
              <input
                type="text"
                value={state.metadata.client}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { client: event.target.value } })
                }
                placeholder="Client / Facility"
                className={inputClass}
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Date
              </span>
              <input
                type="date"
                value={state.metadata.dateIso}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { dateIso: event.target.value } })
                }
                className={`${inputClass} eng-num`}
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Notes
              </span>
              <textarea
                rows={3}
                value={state.metadata.notes}
                onChange={(event) =>
                  dispatch({ type: 'SET_METADATA', patch: { notes: event.target.value } })
                }
                placeholder="Basis of design notes..."
                className={inputClass}
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="theme-accent-btn cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
