import { useRef, useState } from 'react';
import { Building2, ImagePlus, Trash2, Upload } from 'lucide-react';
import { normalizeLogoFile, saveCompanyBranding } from '../../lib/branding';
import { useProject } from '../../state';

export interface CompanyBrandingEditorProps {
  compact?: boolean;
  includeToggle?: {
    checked: boolean;
    onChange: (checked: boolean) => void;
  };
}

/**
 * Reusable editor for Company Name and Company Logo (saved in project metadata
 * and persisted across projects for Excel & PDF export headers).
 */
export function CompanyBrandingEditor({
  compact = false,
  includeToggle,
}: CompanyBrandingEditorProps) {
  const { state, dispatch } = useProject();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const companyName = state.metadata.companyName ?? '';
  const logoDataUrl = state.metadata.companyLogoDataUrl ?? null;
  const logoWidth = state.metadata.companyLogoWidth ?? null;
  const logoHeight = state.metadata.companyLogoHeight ?? null;
  const isDisabled = Boolean(includeToggle && !includeToggle.checked);

  const handleCompanyNameChange = (nextName: string) => {
    dispatch({ type: 'SET_METADATA', patch: { companyName: nextName } });
    saveCompanyBranding({
      companyName: nextName,
      companyLogoDataUrl: logoDataUrl,
      companyLogoWidth: logoWidth,
      companyLogoHeight: logoHeight,
    });
  };

  const handleLogoFileSelected = async (file: File) => {
    setLogoError(null);
    setIsProcessing(true);
    try {
      const normalized = await normalizeLogoFile(file);
      dispatch({
        type: 'SET_METADATA',
        patch: {
          companyLogoDataUrl: normalized.dataUrl,
          companyLogoWidth: normalized.width,
          companyLogoHeight: normalized.height,
        },
      });
      saveCompanyBranding({
        companyName,
        companyLogoDataUrl: normalized.dataUrl,
        companyLogoWidth: normalized.width,
        companyLogoHeight: normalized.height,
      });
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to load logo image.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemoveLogo = () => {
    setLogoError(null);
    dispatch({
      type: 'SET_METADATA',
      patch: {
        companyLogoDataUrl: null,
        companyLogoWidth: null,
        companyLogoHeight: null,
      },
    });
    saveCompanyBranding({
      companyName,
      companyLogoDataUrl: null,
      companyLogoWidth: null,
      companyLogoHeight: null,
    });
  };

  return (
    <div
      className={`rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
          <span className="text-xs font-semibold text-[var(--color-foreground)]">
            Prepared By / Company Branding
          </span>
        </div>

        {includeToggle && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--color-foreground)]">
            <input
              type="checkbox"
              checked={includeToggle.checked}
              onChange={(event) => includeToggle.onChange(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-[var(--color-border)] accent-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
            />
            <span>Include in PDF</span>
          </label>
        )}
      </div>

      <div className={`mt-2.5 grid grid-cols-1 gap-3 ${compact ? 'sm:grid-cols-2' : ''} ${isDisabled ? 'opacity-55' : ''}`}>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]">
            Company Name
          </span>
          <input
            type="text"
            disabled={isDisabled}
            value={companyName}
            onChange={(event) => handleCompanyNameChange(event.target.value)}
            placeholder="e.g. Apex MEP Consultants"
            aria-label="Company Name"
            className="apple-input w-full px-3 py-1.5 text-xs placeholder:text-[var(--color-muted)] disabled:cursor-not-allowed"
          />
        </label>

        <div>
          <span className="mb-1 block text-[11px] font-semibold text-[var(--color-foreground)]">
            Company Logo
          </span>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void handleLogoFileSelected(file);
              }
              event.target.value = '';
            }}
          />

          {logoDataUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 max-w-[140px] shrink-0 items-center justify-center rounded-lg border border-black/10 bg-white px-2 py-1">
                  <img
                    src={logoDataUrl}
                    alt="Company logo preview"
                    className="max-h-8 max-w-[124px] object-contain"
                  />
                </div>
                {logoWidth && logoHeight && (
                  <span className="eng-num truncate text-[10.5px] font-medium text-[var(--color-muted)]">
                    {logoWidth} x {logoHeight} px
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isDisabled || isProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Upload className="h-3 w-3" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  disabled={isDisabled || isProcessing}
                  onClick={handleRemoveLogo}
                  aria-label="Remove company logo"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-500/15 dark:text-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/75 px-3 py-2">
              <span className="text-[11px] text-[var(--color-muted)]">
                PNG, JPG, WebP, or SVG - shown on Excel &amp; PDF exports
              </span>
              <button
                type="button"
                disabled={isDisabled || isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{isProcessing ? 'Loading...' : 'Upload Logo'}</span>
              </button>
            </div>
          )}

          {logoError && (
            <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {logoError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
