import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Info,
  Loader2,
  Redo2,
  Save,
  SaveAll,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { SampleProjectSpec } from '../../types';
import { SAMPLE_PROJECTS, formatShortcutBinding } from '../../data';
import { useProject, useShortcuts } from '../../state';
import { HeadFlowLogo, KeyCap } from '../common';
import { WindowControls, useDesktopWindow } from './WindowControls';

export interface MenuBarProps {
  onNewProject: () => void;
  onLoadSample: (sample: SampleProjectSpec) => void;
  onOpenProject: () => void;
  onLoadJsonFile: (file: File) => void;
  onSaveProject: () => void;
  onSaveProjectAs: () => void;
  onToggleAutosave?: () => void;
  fileInputRef?: RefObject<HTMLInputElement | null>;
  onExportExcel: () => void;
  onExportPdf: () => void;
  isExportingExcel: boolean;
  isExportingPdf: boolean;
  onOpenProjectInfo: () => void;
  onOpenReferences: () => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  onRequestClose?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onUndoSteps?: (steps: number) => void;
  onRedoSteps?: (steps: number) => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
}

export function MenuBar({
  onNewProject,
  onLoadSample,
  onOpenProject,
  onLoadJsonFile,
  onSaveProject,
  onSaveProjectAs,
  onToggleAutosave,
  fileInputRef: externalFileInputRef,
  onExportExcel,
  onExportPdf,
  isExportingExcel,
  isExportingPdf,
  onOpenProjectInfo,
  onOpenReferences,
  onOpenSettings,
  onOpenAbout,
  onRequestClose,
  onUndo,
  onRedo,
  onUndoSteps,
  onRedoSteps,
  canInstallApp = false,
  onInstallApp,
}: MenuBarProps) {
  const {
    state,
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
    isDirty,
    savedFileName,
    autosavePrefs,
    setAutosavePrefs,
  } = useProject();
  const { config, isMac } = useShortcuts();
  const { isDesktop, isMaximized, minimize, toggleMaximize, close, startDragging } =
    useDesktopWindow();
  const [fileOpen, setFileOpen] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyMenuAlign, setHistoryMenuAlign] = useState<'left' | 'right'>('left');
  const [hoveredUndoIdx, setHoveredUndoIdx] = useState<number | null>(null);
  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const historyMenuRef = useRef<HTMLDivElement | null>(null);
  const internalFileInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedFileInputRef = externalFileInputRef ?? internalFileInputRef;

  const syncHistoryMenuAlignment = () => {
    const el = historyMenuRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const MENU_WIDTH_PX = 320;
    const EDGE_PAD_PX = 12;
    if (rect.left + MENU_WIDTH_PX <= window.innerWidth - EDGE_PAD_PX) {
      setHistoryMenuAlign('left');
    } else if (rect.right - MENU_WIDTH_PX >= EDGE_PAD_PX) {
      setHistoryMenuAlign('right');
    } else {
      setHistoryMenuAlign('left');
    }
  };

  useEffect(() => {
    if (!fileOpen) {
      setExamplesOpen(false);
      return;
    }

    const handleMouseDown = (event: MouseEvent) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(event.target as Node)) {
        setFileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [fileOpen]);

  useEffect(() => {
    if (!historyOpen) {
      setHoveredUndoIdx(null);
      return;
    }

    syncHistoryMenuAlignment();

    const handleMouseDown = (event: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(event.target as Node)) {
        setHistoryOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHistoryOpen(false);
      }
    };

    const handleResize = () => {
      syncHistoryMenuAlignment();
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [historyOpen]);

  const closeFileMenu = () => {
    setFileOpen(false);
    setExamplesOpen(false);
  };

  const closeHistoryMenu = () => {
    setHistoryOpen(false);
    setHoveredUndoIdx(null);
  };

  const tip = (actionId: keyof typeof config.bindings, label: string) =>
    `${label} (${formatShortcutBinding(config.bindings[actionId], isMac)})`;

  const undoShortcut = formatShortcutBinding(config.bindings.undo, isMac);
  const redoShortcut = formatShortcutBinding(config.bindings.redo, isMac);
  const undoTitle = lastUndoLabel
    ? `Undo: ${lastUndoLabel} (${undoShortcut})`
    : `Undo (${undoShortcut})`;
  const redoTitle = lastRedoLabel
    ? `Redo: ${lastRedoLabel} (${redoShortcut})`
    : `Redo (${redoShortcut})`;

  const handleUndoClick = () => {
    if (!canUndo) return;
    closeHistoryMenu();
    if (onUndo) {
      onUndo();
    } else {
      undo();
    }
  };

  const handleRedoClick = () => {
    if (!canRedo) return;
    closeHistoryMenu();
    if (onRedo) {
      onRedo();
    } else {
      redo();
    }
  };

  const handleUndoStepsClick = (steps: number) => {
    if (!canUndo) return;
    closeHistoryMenu();
    if (onUndoSteps) {
      onUndoSteps(steps);
    } else {
      undoSteps(steps);
    }
  };

  const handleRedoStepsClick = (steps: number) => {
    if (!canRedo) return;
    closeHistoryMenu();
    if (onRedoSteps) {
      onRedoSteps(steps);
    } else {
      redoSteps(steps);
    }
  };

  const handleHeaderMouseDown = (event: ReactMouseEvent<HTMLElement>) => {
    if (!isDesktop || event.button !== 0 || event.buttons !== 1) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest(
        'button, input, textarea, select, a, [role="menu"], [role="menuitem"], [data-no-drag]',
      )
    ) {
      return;
    }
    event.preventDefault();
    if (event.detail === 2) {
      void toggleMaximize();
    } else if (event.detail === 1) {
      void startDragging();
    }
  };

  return (
    <header
      onMouseDown={handleHeaderMouseDown}
      className={`relative z-30 apple-header-bar ${isDesktop ? 'flex h-11 w-full items-center select-none' : ''}`}
    >
      <div
        className={
          isDesktop
            ? 'flex h-full min-w-0 flex-1 items-center justify-between gap-3 pl-3 pr-2 sm:pl-4 sm:pr-3'
            : 'mx-auto flex h-11 max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-5'
        }
      >
        {/* Left: HeadFlow brand mark + menu bar */}
        <nav aria-label="Main Menu" className="flex items-center gap-0.5 sm:gap-1">
          <div
            className="mr-1 flex items-center"
            title="HeadFlow"
          >
            <HeadFlowLogo
              size={24}
              showWordmark
              onColoredHeader
              wordmarkClassName={isDesktop ? 'hidden sm:inline' : undefined}
            />
          </div>
          <div className="mx-1 sm:mx-1.5 h-4 w-px bg-[var(--header-border)]" aria-hidden="true" />

          {/* File Dropdown */}
          <div className="relative" ref={fileMenuRef}>
            <button
              type="button"
              onClick={() => {
                closeHistoryMenu();
                setFileOpen((prev) => !prev);
              }}
              aria-expanded={fileOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1 rounded-lg px-1.5 sm:px-2.5 py-1 text-xs font-medium tracking-[-0.01em] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 ${
                fileOpen
                  ? 'bg-[var(--header-pill-active-bg)] text-[var(--header-fg)]'
                  : 'text-[var(--header-fg)]/90 hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)]'
              }`}
            >
              <span>File</span>
              <ChevronDown
                className={`h-3 w-3 opacity-75 transition-transform ${fileOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {fileOpen && (
              <div
                role="menu"
                className="apple-sheet animate-apple-sheet-in absolute left-0 top-full z-50 mt-1.5 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl p-1.5 text-[var(--color-foreground)] shadow-2xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFileMenu();
                    onNewProject();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                  <span className="flex-1">New Project</span>
                </button>

                {/* Load Example Submenu */}
                <div
                  className="relative"
                  onMouseEnter={() => setExamplesOpen(true)}
                  onMouseLeave={() => setExamplesOpen(false)}
                >
                  <button
                    type="button"
                    role="menuitem"
                    aria-expanded={examplesOpen}
                    onClick={() => setExamplesOpen((prev) => !prev)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                      examplesOpen
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--color-foreground)] hover:bg-[var(--color-foreground)]/[0.06]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span className="flex-1">Load Example</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                  </button>

                  {examplesOpen && (
                    <div
                      role="menu"
                      className="mt-1 space-y-0.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-1 sm:apple-sheet sm:absolute sm:left-full sm:top-0 sm:ml-1.5 sm:mt-0 sm:w-56 sm:rounded-2xl sm:p-1.5 sm:shadow-2xl"
                    >
                      {SAMPLE_PROJECTS.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            closeFileMenu();
                            onLoadSample(sample);
                          }}
                          className="flex w-full items-center rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                        >
                          <span className="truncate">{sample.shortName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="my-1.5 h-px bg-[var(--color-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFileMenu();
                    onOpenProject();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                  <span className="flex-1">Open Project...</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFileMenu();
                    onSaveProject();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span>Save</span>
                      {isDirty && (
                        <span
                          aria-label="Unsaved changes"
                          title="Unsaved changes"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                        />
                      )}
                    </span>
                    {savedFileName && (
                      <span className="block truncate text-[10px] font-normal text-[var(--color-muted)]">
                        {savedFileName}
                      </span>
                    )}
                  </span>
                  <KeyCap binding={config.bindings.saveJson} isMac={isMac} />
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFileMenu();
                    onSaveProjectAs();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <SaveAll className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                  <span className="flex-1">Save As (.headflow)</span>
                </button>

                <div className="my-1.5 h-px bg-[var(--color-border)]" />

                <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--color-foreground)]">
                  <span className="flex items-center gap-2">
                    <span>Autosave</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        autosavePrefs.enabled
                          ? 'border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-muted)]'
                      }`}
                    >
                      {autosavePrefs.enabled ? 'On' : 'Off'}
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autosavePrefs.enabled}
                    aria-label="Toggle Autosave"
                    onClick={() => {
                      if (onToggleAutosave) {
                        onToggleAutosave();
                      } else {
                        setAutosavePrefs((prev) => ({ ...prev, enabled: !prev.enabled }));
                      }
                    }}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                      autosavePrefs.enabled
                        ? 'bg-[var(--accent-primary)]'
                        : 'bg-[color-mix(in_srgb,var(--color-foreground)_20%,transparent)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full shadow-xs transition ${
                        autosavePrefs.enabled
                          ? 'translate-x-4.5 bg-[var(--accent-on-primary)]'
                          : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>

                <div className="my-1.5 h-px bg-[var(--color-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={isExportingExcel}
                  onClick={() => {
                    closeFileMenu();
                    onExportExcel();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-emerald-500/10 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] disabled:opacity-50 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isExportingExcel ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span className="flex-1">Export to Excel (.xlsx)</span>
                  <KeyCap binding={config.bindings.exportExcel} isMac={isMac} />
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={isExportingPdf}
                  onClick={() => {
                    closeFileMenu();
                    onExportPdf();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isExportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  )}
                  <span className="flex-1">Export to PDF (.pdf)</span>
                  <KeyCap binding={config.bindings.exportPdf} isMac={isMac} />
                </button>

                <div className="my-1.5 h-px bg-[var(--color-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFileMenu();
                    onOpenProjectInfo();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)] transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <Info className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                  <span className="flex-1">Project Info &amp; Branding</span>
                </button>
              </div>
            )}

            <input
              ref={resolvedFileInputRef}
              type="file"
              accept=".headflow,.headflow.json,.json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onLoadJsonFile(file);
                event.target.value = '';
              }}
            />
          </div>

          {/* References */}
          <button
            type="button"
            onClick={onOpenReferences}
            title={tip('openReferences', 'Open References')}
            className="rounded-lg px-1.5 sm:px-2.5 py-1 text-xs font-medium tracking-[-0.01em] text-[var(--header-fg)]/90 transition hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 cursor-pointer"
          >
            References
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            title={tip('openSettings', 'Open Settings')}
            className="rounded-lg px-1.5 sm:px-2.5 py-1 text-xs font-medium tracking-[-0.01em] text-[var(--header-fg)]/90 transition hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 cursor-pointer"
          >
            Settings
          </button>

          {/* About */}
          <button
            type="button"
            onClick={onOpenAbout}
            className="rounded-lg px-1.5 sm:px-2.5 py-1 text-xs font-medium tracking-[-0.01em] text-[var(--header-fg)]/90 transition hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 cursor-pointer"
          >
            About
          </button>

          <span
            aria-hidden="true"
            className="mx-0.5 sm:mx-1 h-4 w-px bg-[var(--header-border)]"
          />

          {/* Split Undo + Action History Popover & Redo Pill Group */}
          <div className="relative" ref={historyMenuRef}>
            <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-[var(--header-border)] bg-[var(--header-pill-bg)] p-0.5">
              <button
                type="button"
                onClick={handleUndoClick}
                disabled={!canUndo}
                title={undoTitle}
                aria-label="Undo"
                className="inline-flex items-center gap-1 rounded-[7px] px-2 py-0.5 text-xs font-medium text-[var(--header-fg)]/95 transition hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Undo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeFileMenu();
                  if (!historyOpen) syncHistoryMenuAlignment();
                  setHistoryOpen((prev) => !prev);
                }}
                disabled={!canUndo && !canRedo}
                aria-label="Undo history"
                aria-expanded={historyOpen}
                aria-haspopup="menu"
                title="Action History"
                className={`inline-flex items-center justify-center rounded-[7px] px-1 py-0.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed ${
                  historyOpen
                    ? 'bg-[var(--header-pill-active-bg)] text-[var(--header-fg)]'
                    : 'text-[var(--header-fg)]/85 hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)]'
                }`}
              >
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${historyOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <span
                aria-hidden="true"
                className="mx-0.5 h-3.5 w-px bg-[var(--header-border)]"
              />
              <button
                type="button"
                onClick={handleRedoClick}
                disabled={!canRedo}
                title={redoTitle}
                aria-label="Redo"
                className="inline-flex items-center gap-1 rounded-[7px] px-2 py-0.5 text-xs font-medium text-[var(--header-fg)]/95 transition hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45 disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Redo</span>
              </button>
            </div>

            {historyOpen && (
              <div
                role="menu"
                aria-label="Action History"
                className={`apple-sheet animate-apple-sheet-in absolute ${
                  historyMenuAlign === 'right' ? 'right-0' : 'left-0'
                } top-full z-50 mt-1.5 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl p-1.5 text-[var(--color-foreground)] shadow-2xl`}
              >
                <div className="flex items-center justify-between px-2.5 py-1.5">
                  <span className="text-xs font-semibold text-[var(--color-foreground)]">
                    Action History
                  </span>
                  <span className="eng-num rounded-full border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-muted)]">
                    {undoHistory.length}
                  </span>
                </div>

                {redoHistory.length > 0 && (
                  <div className="mb-1 border-t border-[var(--color-border)] pt-1">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                      Redo
                    </div>
                    <div className="max-h-32 space-y-0.5 overflow-y-auto">
                      {redoHistory.map((entry, idx) => (
                        <button
                          key={entry.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleRedoStepsClick(idx + 1)}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--color-foreground)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                        >
                          <Redo2 className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {entry.label}
                          </span>
                          <span className="eng-num shrink-0 text-[10px] font-semibold text-[var(--color-muted)]">
                            +{idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="my-1 flex items-center gap-2 px-2">
                  <span className="h-px flex-1 bg-[var(--color-border)]" />
                  <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                    Current State
                  </span>
                  <span className="h-px flex-1 bg-[var(--color-border)]" />
                </div>

                <div
                  className="max-h-72 space-y-0.5 overflow-y-auto py-0.5"
                  onMouseLeave={() => setHoveredUndoIdx(null)}
                >
                  {undoHistory.length === 0 ? (
                    <div className="px-2.5 py-2 text-center text-xs text-[var(--color-muted)]">
                      No earlier steps to undo
                    </div>
                  ) : (
                    undoHistory.map((entry, idx) => {
                      const isHighlighted =
                        hoveredUndoIdx !== null && idx <= hoveredUndoIdx;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="menuitem"
                          onMouseEnter={() => setHoveredUndoIdx(idx)}
                          onFocus={() => setHoveredUndoIdx(idx)}
                          onBlur={() => setHoveredUndoIdx(null)}
                          onClick={() => handleUndoStepsClick(idx + 1)}
                          className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer ${
                            isHighlighted
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'text-[var(--color-foreground)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]'
                          }`}
                        >
                          <Undo2 className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {entry.label}
                          </span>
                          <span
                            className={`eng-num shrink-0 text-[10px] font-semibold ${
                              isHighlighted
                                ? 'text-[var(--accent-primary)]'
                                : 'text-[var(--color-muted)]'
                            }`}
                          >
                            -{idx + 1}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="mt-1 border-t border-[var(--color-border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-muted)]">
                  {hoveredUndoIdx !== null
                    ? `Undo ${hoveredUndoIdx + 1} ${hoveredUndoIdx === 0 ? 'step' : 'steps'}`
                    : 'Click any step to undo back to that point'}
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Right: Optional Install App pill + Minimal inline-editable Project Name pill */}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {canInstallApp && onInstallApp && (
            <button
              type="button"
              onClick={onInstallApp}
              title="Install HeadFlow as a standalone desktop app (works offline)"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--header-border)] bg-[var(--header-pill-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--header-fg)] transition hover:bg-[var(--header-pill-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--header-fg)]/45"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Install App</span>
            </button>
          )}
          <div
            className={`min-w-0 max-w-xs flex-1 items-center justify-end gap-1.5 sm:max-w-sm ${
              isDesktop ? 'hidden md:flex' : 'flex'
            }`}
          >
            {isDirty && (
              <span
                aria-label="Unsaved changes"
                title={
                  savedFileName
                    ? `Unsaved changes (${savedFileName})`
                    : 'Unsaved changes'
                }
                className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.75)]"
              />
            )}
            <input
              type="text"
              value={state.metadata.projectName}
              onChange={(event) =>
                dispatch({ type: 'SET_METADATA', patch: { projectName: event.target.value } })
              }
              aria-label="Project Name"
              placeholder="Untitled Project"
              className="min-w-0 w-full select-text truncate rounded-xl border border-transparent bg-transparent px-3 py-1 text-right text-xs font-semibold tracking-[-0.01em] text-[var(--header-fg)] placeholder:text-[var(--header-muted)] transition hover:border-[var(--header-border)] hover:bg-[var(--header-pill-bg)] focus:border-[var(--header-fg)]/60 focus:bg-[var(--header-pill-active-bg)] focus:text-left focus:text-[var(--header-fg)] focus:outline-none focus:ring-2 focus:ring-[var(--header-fg)]/30"
            />
          </div>
        </div>
      </div>

      {isDesktop && (
        <WindowControls
          isMaximized={isMaximized}
          onMinimize={minimize}
          onToggleMaximize={toggleMaximize}
          onClose={close}
          onRequestClose={onRequestClose}
        />
      )}
    </header>
  );
}
