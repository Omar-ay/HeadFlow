import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ShortcutActionId, ShortcutBinding, ShortcutConfig } from '../types';
import {
  DEFAULT_SHORTCUT_BINDINGS,
  DEFAULT_SHORTCUT_CONFIG,
  SHORTCUT_ACTIONS,
  matchesKeyboardEvent,
} from '../data';
import { loadShortcutConfig, saveShortcutConfig } from './storage';

export type ShortcutHandlers = Partial<Record<ShortcutActionId, () => void>>;

export interface ShortcutsContextValue {
  config: ShortcutConfig;
  isMac: boolean;
  isRecording: boolean;
  setIsRecording: (recording: boolean) => void;
  updateBinding: (actionId: ShortcutActionId, binding: ShortcutBinding) => void;
  resetBinding: (actionId: ShortcutActionId) => void;
  resetAllBindings: () => void;
  setHandlers: (handlers: ShortcutHandlers) => void;
}

const ShortcutsContext = createContext<ShortcutsContextValue | null>(null);

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function ShortcutsProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ShortcutConfig>(() => loadShortcutConfig());
  const [isRecording, setIsRecording] = useState(false);
  const handlersRef = useRef<ShortcutHandlers>({});
  const isMac = useMemo(() => isMacPlatform(), []);

  useEffect(() => {
    saveShortcutConfig(config);
  }, [config]);

  const setHandlers = useCallback((handlers: ShortcutHandlers) => {
    handlersRef.current = handlers;
  }, []);

  const updateBinding = useCallback((actionId: ShortcutActionId, binding: ShortcutBinding) => {
    setConfig((prev) => ({
      ...prev,
      bindings: {
        ...prev.bindings,
        [actionId]: { ...binding },
      },
    }));
  }, []);

  const resetBinding = useCallback((actionId: ShortcutActionId) => {
    setConfig((prev) => ({
      ...prev,
      bindings: {
        ...prev.bindings,
        [actionId]: { ...DEFAULT_SHORTCUT_BINDINGS[actionId] },
      },
    }));
  }, []);

  const resetAllBindings = useCallback(() => {
    setConfig({
      version: 2,
      bindings: Object.fromEntries(
        SHORTCUT_ACTIONS.map((a) => [a.id, { ...a.defaultBinding }]),
      ) as Record<ShortcutActionId, ShortcutBinding>,
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isRecording) return;

      const editable = isEditableElement(event.target);

      for (const action of SHORTCUT_ACTIONS) {
        const binding = config.bindings[action.id] ?? DEFAULT_SHORTCUT_CONFIG.bindings[action.id];
        const isPrimaryMatch = matchesKeyboardEvent(event, binding);
        const isSecondaryRedoMatch =
          action.id === 'redo' &&
          !event.altKey &&
          event.shiftKey &&
          (event.ctrlKey || event.metaKey) &&
          event.key.toUpperCase() === 'Z';
        const isMacUndoMatch =
          action.id === 'undo' &&
          isMac &&
          event.metaKey &&
          !event.ctrlKey &&
          !event.altKey &&
          !event.shiftKey &&
          event.key.toUpperCase() === 'Z';

        if (!isPrimaryMatch && !isSecondaryRedoMatch && !isMacUndoMatch) continue;

        const hasModifier =
          binding.ctrl || binding.alt || binding.meta || isSecondaryRedoMatch || isMacUndoMatch;
        // Never hijack unmodified typing inside input/textarea/select fields
        if (editable && !hasModifier) {
          continue;
        }
        // Protect native text-editing Alt+Backspace inside text inputs unless user is outside text fields
        if (
          editable &&
          action.id === 'deleteActiveItem' &&
          binding.key === 'Backspace' &&
          !binding.ctrl &&
          !binding.shift
        ) {
          continue;
        }
        // Preserve native browser text-input undo/redo while focused inside editable fields
        if (editable && (action.id === 'undo' || action.id === 'redo')) {
          continue;
        }

        const handler = handlersRef.current[action.id];
        if (handler) {
          event.preventDefault();
          event.stopPropagation();
          handler();
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [config, isRecording, isMac]);

  const value = useMemo<ShortcutsContextValue>(
    () => ({
      config,
      isMac,
      isRecording,
      setIsRecording,
      updateBinding,
      resetBinding,
      resetAllBindings,
      setHandlers,
    }),
    [config, isMac, isRecording, updateBinding, resetBinding, resetAllBindings, setHandlers],
  );

  return <ShortcutsContext.Provider value={value}>{children}</ShortcutsContext.Provider>;
}

export function useShortcuts(): ShortcutsContextValue {
  const ctx = useContext(ShortcutsContext);
  if (!ctx) {
    throw new Error('useShortcuts must be used inside a ShortcutsProvider');
  }
  return ctx;
}
