import { DEFAULT_AUTOSAVE_PREFERENCES, type AutosavePreferences } from '../types';

export const AUTOSAVE_PREFS_STORAGE_KEY = 'headflow:autosave-prefs:v1';

export function normalizeAutosavePreferences(raw: unknown): AutosavePreferences {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_AUTOSAVE_PREFERENCES };
  }
  const rec = raw as Record<string, unknown>;
  const enabled =
    typeof rec.enabled === 'boolean' ? rec.enabled : DEFAULT_AUTOSAVE_PREFERENCES.enabled;
  const rawInterval = rec.intervalMinutes;
  const intervalMinutes =
    typeof rawInterval === 'number' && Number.isFinite(rawInterval)
      ? Math.min(60, Math.max(1, Math.round(rawInterval)))
      : DEFAULT_AUTOSAVE_PREFERENCES.intervalMinutes;

  return { enabled, intervalMinutes };
}

export function loadAutosavePreferences(): AutosavePreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_AUTOSAVE_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_PREFS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_AUTOSAVE_PREFERENCES };
    }
    return normalizeAutosavePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AUTOSAVE_PREFERENCES };
  }
}

export function saveAutosavePreferences(prefs: AutosavePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeAutosavePreferences(prefs);
    window.localStorage.setItem(AUTOSAVE_PREFS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota / private-mode errors gracefully
  }
}

export function scheduleIdleTask(fn: () => void, timeoutMs = 2000): () => void {
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => fn(), { timeout: timeoutMs });
    return () => {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(id);
      }
    };
  }

  const timerId = globalThis.setTimeout(fn, 0);
  return () => {
    globalThis.clearTimeout(timerId);
  };
}
