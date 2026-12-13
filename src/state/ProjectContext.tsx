import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';
import type {
  AutosavePreferences,
  DividerColorId,
  ProjectState,
  WorkspaceSummaryResult,
} from '../types';
import { createDefaultProject } from '../data';
import { calculateWorkspace } from '../engine';
import {
  loadAutosavePreferences,
  normalizeAutosavePreferences,
  saveAutosavePreferences,
  scheduleIdleTask,
} from '../lib/autosave';
import { loadSavedCompanyBranding } from '../lib/branding';
import {
  openProjectFileWithPicker,
  saveProjectFileAs,
  saveProjectTextToTarget,
  type SavedFileTarget,
} from '../lib/fileSystem';
import {
  createInitialHistoryState,
  createNewDividerItem,
  createNewPipeItem,
  createUniqueId,
  projectHistoryReducer,
  type HistoryEntryMeta,
  type ProjectAction,
  type ProjectHistoryState,
} from './projectReducer';
import {
  applyThemeToDocument,
  buildProjectFilename,
  loadDirtyStateFromStorage,
  loadProjectFromStorage,
  parseProjectJson,
  saveDirtyStateToStorage,
  saveProjectToStorage,
} from './storage';

export interface ProjectFileSaveResult {
  saved: boolean;
  cancelled?: boolean;
  error?: string;
  filename?: string;
}

export interface ProjectFileOpenResult {
  status: 'opened' | 'cancelled' | 'fallback' | 'error';
  projectName?: string;
  error?: string;
}

export interface ProjectContextValue {
  state: ProjectState;
  summary: WorkspaceSummaryResult;
  dispatch: Dispatch<ProjectAction>;
  undo: () => string | null;
  redo: () => string | null;
  undoSteps: (steps: number) => { count: number; targetLabel: string } | null;
  redoSteps: (steps: number) => { count: number; targetLabel: string } | null;
  canUndo: boolean;
  canRedo: boolean;
  undoHistory: readonly HistoryEntryMeta[];
  redoHistory: readonly HistoryEntryMeta[];
  lastUndoLabel: string | null;
  lastRedoLabel: string | null;
  activeItemId: string | null;
  setActiveItemId: (itemId: string | null) => void;
  addPipeAndFocus: (afterId?: string | null) => string;
  addDividerAndFocus: (
    title?: string,
    color?: DividerColorId,
    afterId?: string | null,
  ) => string;
  duplicateItemAndFocus: (itemId?: string | null) => string | null;
  deleteItemAndFocus: (itemId?: string | null) => void;
  toggleTheme: () => void;
  savedFileTarget: SavedFileTarget | null;
  savedFileName: string | null;
  isDirty: boolean;
  autosavePrefs: AutosavePreferences;
  setAutosavePrefs: (
    next: AutosavePreferences | ((prev: AutosavePreferences) => AutosavePreferences),
  ) => void;
  lastSavedAt: number | null;
  isSavingFile: boolean;
  saveProject: () => Promise<ProjectFileSaveResult>;
  saveProjectAs: () => Promise<ProjectFileSaveResult>;
  openProjectFile: () => Promise<ProjectFileOpenResult>;
  loadExternalProject: (project: ProjectState, target?: SavedFileTarget | null) => void;
  startNewProjectClean: () => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

function hasOnlyThemeChanged(prev: ProjectState, next: ProjectState): boolean {
  if (prev === next) return false;
  return (
    prev.schemaVersion === next.schemaVersion &&
    prev.metadata === next.metadata &&
    prev.unitSystem === next.unitSystem &&
    prev.siFlowUnit === next.siFlowUnit &&
    prev.siPressureUnit === next.siPressureUnit &&
    prev.customViscosityUnit === next.customViscosityUnit &&
    prev.fluid === next.fluid &&
    prev.defaultMaterialId === next.defaultMaterialId &&
    prev.itemColors === next.itemColors &&
    prev.linkParentChildQuantity === next.linkParentChildQuantity &&
    prev.autoSizeNewPipes === next.autoSizeNewPipes &&
    prev.kvCatalog === next.kvCatalog &&
    prev.pumpSettings === next.pumpSettings &&
    prev.items === next.items
  );
}

function isProjectDifferentFromDefault(project: ProjectState): boolean {
  const fresh = createDefaultProject();
  if (
    project.metadata.projectName !== fresh.metadata.projectName ||
    project.metadata.projectNumber !== fresh.metadata.projectNumber ||
    project.metadata.systemTag !== fresh.metadata.systemTag ||
    project.items.length !== fresh.items.length
  ) {
    return true;
  }
  const first = project.items[0];
  const freshFirst = fresh.items[0];
  if (!first || !freshFirst || first.kind !== 'PIPE' || freshFirst.kind !== 'PIPE') {
    return true;
  }
  return (
    first.name !== freshFirst.name ||
    first.nps !== freshFirst.nps ||
    first.flowM3s !== freshFirst.flowM3s ||
    first.lengthM !== freshFirst.lengthM ||
    first.quantity !== freshFirst.quantity ||
    first.materialId !== freshFirst.materialId
  );
}

function resolveInitialDirtyState(initialState: ProjectState): boolean {
  const storedDirty = loadDirtyStateFromStorage();
  if (storedDirty !== null) {
    return storedDirty;
  }
  const storedProject = loadProjectFromStorage();
  if (storedProject && isProjectDifferentFromDefault(initialState)) {
    return true;
  }
  return false;
}

function initProjectHistory(): ProjectHistoryState {
  const stored = loadProjectFromStorage();
  if (stored) {
    applyThemeToDocument(stored.theme);
    return createInitialHistoryState(stored);
  }
  const fresh = createDefaultProject();
  const savedBranding = loadSavedCompanyBranding();
  const initial: ProjectState = savedBranding
    ? {
        ...fresh,
        metadata: {
          ...fresh.metadata,
          companyName: savedBranding.companyName,
          companyLogoDataUrl: savedBranding.companyLogoDataUrl,
          companyLogoWidth: savedBranding.companyLogoWidth,
          companyLogoHeight: savedBranding.companyLogoHeight,
        },
      }
    : fresh;
  applyThemeToDocument(initial.theme);
  return createInitialHistoryState(initial);
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [history, historyDispatch] = useReducer(
    projectHistoryReducer,
    undefined,
    initProjectHistory,
  );
  const state = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const undoHistory = useMemo(() => [...history.pastMeta].reverse(), [history.pastMeta]);
  const redoHistory = history.futureMeta;
  const lastUndoLabel = undoHistory[0]?.label ?? null;
  const lastRedoLabel = redoHistory[0]?.label ?? null;

  const [savedFileTarget, setSavedFileTarget] = useState<SavedFileTarget | null>(null);
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(() => resolveInitialDirtyState(state));
  const [autosavePrefs, setAutosavePrefsState] = useState<AutosavePreferences>(() =>
    loadAutosavePreferences(),
  );
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [isSavingFile, setIsSavingFile] = useState<boolean>(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const revisionRef = useRef<number>(isDirty ? 1 : 0);
  const savedRevisionRef = useRef<number>(0);
  const prevStateRef = useRef<ProjectState>(state);
  const markCleanOnNextStateRef = useRef<boolean>(false);

  const stateRef = useRef<ProjectState>(state);
  stateRef.current = state;
  const isDirtyRef = useRef<boolean>(isDirty);
  isDirtyRef.current = isDirty;
  const savedFileTargetRef = useRef<SavedFileTarget | null>(savedFileTarget);
  savedFileTargetRef.current = savedFileTarget;
  const isSavingRef = useRef<boolean>(isSavingFile);
  isSavingRef.current = isSavingFile;

  const setAutosavePrefs = useCallback(
    (next: AutosavePreferences | ((prev: AutosavePreferences) => AutosavePreferences)) => {
      setAutosavePrefsState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        const normalized = normalizeAutosavePreferences(resolved);
        saveAutosavePreferences(normalized);
        return normalized;
      });
    },
    [],
  );

  const dispatch: Dispatch<ProjectAction> = useCallback((action) => {
    historyDispatch(action);
  }, []);

  const undo = useCallback(() => {
    if (history.pastMeta.length === 0) return null;
    const label = history.pastMeta[history.pastMeta.length - 1]?.label ?? null;
    historyDispatch({ type: 'UNDO' });
    return label;
  }, [history.pastMeta]);

  const redo = useCallback(() => {
    if (history.futureMeta.length === 0) return null;
    const label = history.futureMeta[0]?.label ?? null;
    historyDispatch({ type: 'REDO' });
    return label;
  }, [history.futureMeta]);

  const undoSteps = useCallback(
    (steps: number) => {
      if (history.pastMeta.length === 0) return null;
      const normalized = Number.isFinite(steps) ? Math.floor(steps) : 1;
      const count = Math.min(Math.max(1, normalized), history.pastMeta.length);
      const targetLabel =
        history.pastMeta[history.pastMeta.length - count]?.label ?? 'previous state';
      historyDispatch({ type: 'UNDO_STEPS', steps: count });
      return { count, targetLabel };
    },
    [history.pastMeta],
  );

  const redoSteps = useCallback(
    (steps: number) => {
      if (history.futureMeta.length === 0) return null;
      const normalized = Number.isFinite(steps) ? Math.floor(steps) : 1;
      const count = Math.min(Math.max(1, normalized), history.futureMeta.length);
      const targetLabel = history.futureMeta[count - 1]?.label ?? 'next state';
      historyDispatch({ type: 'REDO_STEPS', steps: count });
      return { count, targetLabel };
    },
    [history.futureMeta],
  );

  const [activeItemId, setActiveItemId] = useState<string | null>(
    () => state.items[0]?.id ?? null,
  );

  // Keep activeItemId valid whenever items change (e.g. delete, undo, or load project)
  const resolvedActiveItemId = useMemo(() => {
    if (activeItemId && state.items.some((it) => it.id === activeItemId)) {
      return activeItemId;
    }
    return state.items[0]?.id ?? null;
  }, [state.items, activeItemId]);

  useEffect(() => {
    if (resolvedActiveItemId !== activeItemId) {
      setActiveItemId(resolvedActiveItemId);
    }
  }, [resolvedActiveItemId, activeItemId]);

  // Track non-theme project edits monotonically for dirty-state detection
  useEffect(() => {
    if (prevStateRef.current === state) {
      return;
    }
    const themeOnly = hasOnlyThemeChanged(prevStateRef.current, state);
    prevStateRef.current = state;

    if (markCleanOnNextStateRef.current) {
      markCleanOnNextStateRef.current = false;
      savedRevisionRef.current = revisionRef.current;
      isDirtyRef.current = false;
      setIsDirty(false);
      return;
    }

    if (!themeOnly) {
      revisionRef.current += 1;
      isDirtyRef.current = true;
      setIsDirty(true);
    }
  }, [state]);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    applyThemeToDocument(state.theme);
  }, [state.theme]);

  // Persist unsaved-changes state across page reloads until saved to a project file
  useEffect(() => {
    saveDirtyStateToStorage(isDirty);
  }, [isDirty]);

  // Debounce localStorage persistence and run serialization during browser idle time
  useEffect(() => {
    let cancelIdle: (() => void) | null = null;
    const timerId = globalThis.setTimeout(() => {
      cancelIdle = scheduleIdleTask(() => {
        saveProjectToStorage(state);
      });
    }, 450);

    return () => {
      globalThis.clearTimeout(timerId);
      cancelIdle?.();
    };
  }, [state]);

  // Background autosave interval for file-backed dirty projects
  useEffect(() => {
    if (!autosavePrefs.enabled) {
      return;
    }
    const intervalMs = Math.max(1, autosavePrefs.intervalMinutes) * 60_000;
    let cancelIdle: (() => void) | null = null;

    const intervalId = globalThis.setInterval(() => {
      const target = savedFileTargetRef.current;
      if (!target || !isDirtyRef.current || isSavingRef.current) {
        return;
      }

      cancelIdle?.();
      cancelIdle = scheduleIdleTask(() => {
        cancelIdle = null;
        const activeTarget = savedFileTargetRef.current;
        if (!mountedRef.current || !activeTarget || !isDirtyRef.current || isSavingRef.current) {
          return;
        }

        const capturedRevision = revisionRef.current;
        const text = JSON.stringify(stateRef.current, null, 2);

        isSavingRef.current = true;
        setIsSavingFile(true);

        void saveProjectTextToTarget(activeTarget, text)
          .then(() => {
            if (!mountedRef.current) return;
            setLastSavedAt(Date.now());
            savedRevisionRef.current = Math.max(savedRevisionRef.current, capturedRevision);
            if (revisionRef.current === capturedRevision) {
              isDirtyRef.current = false;
              setIsDirty(false);
            }
          })
          .catch(() => {
            // Leave isDirty true if background autosave fails
          })
          .finally(() => {
            isSavingRef.current = false;
            if (mountedRef.current) {
              setIsSavingFile(false);
            }
          });
      });
    }, intervalMs);

    return () => {
      globalThis.clearInterval(intervalId);
      cancelIdle?.();
    };
  }, [autosavePrefs.enabled, autosavePrefs.intervalMinutes]);

  const loadExternalProject = useCallback(
    (project: ProjectState, target: SavedFileTarget | null = null) => {
      markCleanOnNextStateRef.current = true;
      revisionRef.current += 1;
      savedRevisionRef.current = revisionRef.current;
      isDirtyRef.current = false;
      setIsDirty(false);
      savedFileTargetRef.current = target;
      setSavedFileTarget(target);
      setSavedFileName(target?.name ?? null);
      setLastSavedAt(null);
      historyDispatch({ type: 'LOAD_PROJECT', project });
      setActiveItemId(project.items[0]?.id ?? null);
    },
    [],
  );

  const startNewProjectClean = useCallback(() => {
    markCleanOnNextStateRef.current = true;
    revisionRef.current += 1;
    savedRevisionRef.current = revisionRef.current;
    isDirtyRef.current = false;
    setIsDirty(false);
    savedFileTargetRef.current = null;
    setSavedFileTarget(null);
    setSavedFileName(null);
    setLastSavedAt(null);
    historyDispatch({ type: 'RESET_PROJECT' });
    setActiveItemId(null);
  }, []);

  const saveProjectAs = useCallback(async (): Promise<ProjectFileSaveResult> => {
    if (isSavingRef.current) {
      return { saved: false, error: 'A save operation is already in progress.' };
    }
    const capturedRevision = revisionRef.current;
    const current = stateRef.current;
    const text = JSON.stringify(current, null, 2);
    const suggestedName = buildProjectFilename(current);

    isSavingRef.current = true;
    setIsSavingFile(true);
    try {
      const result = await saveProjectFileAs(text, suggestedName);
      if (result.cancelled || !result.saved) {
        return { saved: false, cancelled: result.cancelled ?? true };
      }

      if (result.target) {
        savedFileTargetRef.current = result.target;
        if (mountedRef.current) {
          setSavedFileTarget(result.target);
        }
      }
      const nextName = result.filename ?? result.target?.name ?? suggestedName;
      if (mountedRef.current) {
        setSavedFileName(nextName);
        setLastSavedAt(Date.now());
      }
      savedRevisionRef.current = Math.max(savedRevisionRef.current, capturedRevision);
      if (revisionRef.current === capturedRevision) {
        isDirtyRef.current = false;
        if (mountedRef.current) {
          setIsDirty(false);
        }
      }
      return { saved: true, filename: nextName };
    } catch (err) {
      return {
        saved: false,
        error: err instanceof Error ? err.message : 'Failed to save project file.',
      };
    } finally {
      isSavingRef.current = false;
      if (mountedRef.current) {
        setIsSavingFile(false);
      }
    }
  }, []);

  const saveProject = useCallback(async (): Promise<ProjectFileSaveResult> => {
    const target = savedFileTargetRef.current;
    if (!target) {
      return saveProjectAs();
    }
    if (isSavingRef.current) {
      return { saved: false, error: 'A save operation is already in progress.' };
    }

    const capturedRevision = revisionRef.current;
    const text = JSON.stringify(stateRef.current, null, 2);

    isSavingRef.current = true;
    setIsSavingFile(true);
    try {
      await saveProjectTextToTarget(target, text);
      if (mountedRef.current) {
        setLastSavedAt(Date.now());
      }
      savedRevisionRef.current = Math.max(savedRevisionRef.current, capturedRevision);
      if (revisionRef.current === capturedRevision) {
        isDirtyRef.current = false;
        if (mountedRef.current) {
          setIsDirty(false);
        }
      }
      return { saved: true, filename: target.name };
    } catch (err) {
      return {
        saved: false,
        error: err instanceof Error ? err.message : 'Failed to save project file.',
      };
    } finally {
      isSavingRef.current = false;
      if (mountedRef.current) {
        setIsSavingFile(false);
      }
    }
  }, [saveProjectAs]);

  const openProjectFile = useCallback(async (): Promise<ProjectFileOpenResult> => {
    try {
      const result = await openProjectFileWithPicker();
      if (result.status === 'cancelled') {
        return { status: 'cancelled' };
      }
      if (result.status === 'fallback') {
        return { status: 'fallback' };
      }

      const parsed = parseProjectJson(result.text ?? '');
      if (!parsed.ok) {
        return { status: 'error', error: parsed.error };
      }

      loadExternalProject(parsed.state, result.target ?? null);
      return {
        status: 'opened',
        projectName: parsed.state.metadata.projectName,
      };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to open project file.',
      };
    }
  }, [loadExternalProject]);

  // Compute full workspace hydraulics deterministically from canonical SI state
  const summary = useMemo(() => calculateWorkspace(state), [state]);

  const addPipeAndFocus = useCallback(
    (afterId?: string | null) => {
      const insertAfter = afterId !== undefined ? afterId : null;
      const newPipe = createNewPipeItem(state, insertAfter);
      dispatch({ type: 'ADD_ITEM', item: newPipe, afterId: insertAfter });
      setActiveItemId(newPipe.id);
      return newPipe.id;
    },
    [state, dispatch],
  );

  const addDividerAndFocus = useCallback(
    (title = 'New Section', color: DividerColorId = 'sky', afterId?: string | null) => {
      const insertAfter = afterId !== undefined ? afterId : null;
      const newDiv = createNewDividerItem(title, color);
      dispatch({ type: 'ADD_ITEM', item: newDiv, afterId: insertAfter });
      setActiveItemId(newDiv.id);
      return newDiv.id;
    },
    [dispatch],
  );

  const duplicateItemAndFocus = useCallback(
    (itemId?: string | null) => {
      if (state.items.length === 0) return null;
      const targetId = itemId ?? resolvedActiveItemId ?? state.items[state.items.length - 1]?.id;
      const source = state.items.find((it) => it.id === targetId) ?? state.items[state.items.length - 1];
      if (!source) return null;
      const prefix =
        source.kind === 'PIPE'
          ? 'pipe'
          : source.kind === 'FITTING'
            ? 'fit'
            : source.kind === 'EQUIPMENT'
              ? 'eq'
              : 'div';
      const newId = createUniqueId(prefix);
      dispatch({ type: 'DUPLICATE_ITEM', itemId: source.id, newId });
      setActiveItemId(newId);
      return newId;
    },
    [state.items, resolvedActiveItemId, dispatch],
  );

  const deleteItemAndFocus = useCallback(
    (itemId?: string | null) => {
      const targetId = itemId ?? resolvedActiveItemId;
      if (!targetId) return;
      const idx = state.items.findIndex((it) => it.id === targetId);
      if (idx < 0) return;
      const nextFocus =
        state.items[idx + 1]?.id ?? state.items[idx - 1]?.id ?? null;
      dispatch({ type: 'DELETE_ITEM', itemId: targetId });
      setActiveItemId(nextFocus);
    },
    [state.items, resolvedActiveItemId, dispatch],
  );

  const toggleTheme = useCallback(() => {
    dispatch({ type: 'TOGGLE_THEME' });
  }, [dispatch]);

  const value = useMemo<ProjectContextValue>(
    () => ({
      state,
      summary,
      dispatch,
      undo,
      redo,
      undoSteps,
      redoSteps,
      canUndo,
      canRedo,
      undoHistory,
      redoHistory,
      lastUndoLabel,
      lastRedoLabel,
      activeItemId: resolvedActiveItemId,
      setActiveItemId,
      addPipeAndFocus,
      addDividerAndFocus,
      duplicateItemAndFocus,
      deleteItemAndFocus,
      toggleTheme,
      savedFileTarget,
      savedFileName,
      isDirty,
      autosavePrefs,
      setAutosavePrefs,
      lastSavedAt,
      isSavingFile,
      saveProject,
      saveProjectAs,
      openProjectFile,
      loadExternalProject,
      startNewProjectClean,
    }),
    [
      state,
      summary,
      dispatch,
      undo,
      redo,
      undoSteps,
      redoSteps,
      canUndo,
      canRedo,
      undoHistory,
      redoHistory,
      lastUndoLabel,
      lastRedoLabel,
      resolvedActiveItemId,
      addPipeAndFocus,
      addDividerAndFocus,
      duplicateItemAndFocus,
      deleteItemAndFocus,
      toggleTheme,
      savedFileTarget,
      savedFileName,
      isDirty,
      autosavePrefs,
      setAutosavePrefs,
      lastSavedAt,
      isSavingFile,
      saveProject,
      saveProjectAs,
      openProjectFile,
      loadExternalProject,
      startNewProjectClean,
    ],
  );

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error('useProject must be used inside a ProjectProvider');
  }
  return ctx;
}
