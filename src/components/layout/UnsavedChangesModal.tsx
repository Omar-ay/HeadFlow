import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface UnsavedChangesModalProps {
  isOpen: boolean;
  projectName?: string;
  actionDescription?: string;
  saveLabel?: string;
  isBusy?: boolean;
  onSaveAndContinue: () => void;
  onDontSave: () => void;
  onCancel: () => void;
}

export function UnsavedChangesModal({
  isOpen,
  projectName,
  actionDescription = 'continuing',
  saveLabel = 'Save & Continue',
  isBusy = false,
  onSaveAndContinue,
  onDontSave,
  onCancel,
}: UnsavedChangesModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onCancel]);

  if (!isOpen) return null;

  const trimmedProjectName = projectName?.trim() || 'Untitled Project';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-modal-title"
        aria-describedby="unsaved-changes-modal-desc"
        className="apple-sheet animate-apple-sheet-in flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[24px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-amber-500/25 bg-amber-500/12 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="unsaved-changes-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                Unsaved Changes
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Save project changes before {actionDescription}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Cancel and keep editing"
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div id="unsaved-changes-modal-desc" className="space-y-2 p-5">
          <p className="text-sm font-medium text-[var(--color-foreground)]">
            You have unsaved changes that you might lose.
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-muted)]">
            Save changes to{' '}
            <span className="font-semibold text-[var(--color-foreground)]">
              {trimmedProjectName}
            </span>{' '}
            before {actionDescription}?
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-transparent px-3.5 py-1.5 text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onDontSave}
            disabled={isBusy}
            className="cursor-pointer rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/15 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Don&apos;t Save
          </button>
          <button
            type="button"
            onClick={onSaveAndContinue}
            disabled={isBusy}
            className="theme-accent-btn cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBusy ? 'Saving...' : saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
