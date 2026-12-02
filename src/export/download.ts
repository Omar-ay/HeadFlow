import type { ProjectState } from '../types';

/**
 * Sanitizes a free-text tag/name segment into a filesystem-safe token.
 */
export function sanitizeFilenamePart(raw: string | undefined, fallback = 'HeadFlow'): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 48);

  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Formats an ISO date (YYYY-MM-DD) for filenames, falling back to today's UTC date.
 */
export function resolveFilenameDate(dateIso: string | undefined): string {
  const trimmed = (dateIso ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Builds canonical export filename:
 * `HeadFlow_<SystemTag>_<YYYY-MM-DD>.<xlsx|pdf>`
 */
export function buildExportFilename(state: ProjectState, extension: 'xlsx' | 'pdf'): string {
  const rawTag = state.metadata.systemTag?.trim() || state.metadata.projectName?.trim() || 'HeadFlow';
  const tag = sanitizeFilenamePart(rawTag, 'HeadFlow');
  const datePart = resolveFilenameDate(state.metadata.dateIso);
  return `HeadFlow_${tag}_${datePart}.${extension}`;
}

/**
 * Safe browser-side Blob download helper using URL.createObjectURL + programmatic `<a download>`
 * + URL.revokeObjectURL cleanup.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('triggerBlobDownload can only run in a browser environment.');
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}
