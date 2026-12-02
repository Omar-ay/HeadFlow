import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';
import type {
  DividerColorId,
  ProjectState,
  WorkspaceSummaryResult,
} from '../types';
import { createDefaultProject } from '../data';
import { calculateWorkspace } from '../engine';
import { loadSavedCompanyBranding } from '../lib/branding';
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
  loadProjectFromStorage,
  saveProjectToStorage,
} from './storage';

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
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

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

  const dispatch: Dispatch<ProjectAction> = useCallback(
    (action) => {
      historyDispatch(action);
    },
    [],
  );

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

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    applyThemeToDocument(state.theme);
  }, [state.theme]);

  // Persist canonical SI V2 state automatically to localStorage
  useEffect(() => {
    saveProjectToStorage(state);
  }, [state]);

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
