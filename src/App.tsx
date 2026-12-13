import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ClipboardPaste,
  FilterX,
  Info,
  Link2,
  Plus,
  Snowflake,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_ITEM_COLORS,
  DEFAULT_PDF_EXPORT_OPTIONS,
  type HookupKitId,
  type ItemColorId,
  type NominalPipeSize,
  type PdfExportOptions,
  type PipeMaterialId,
  type SampleProjectSpec,
  type StandardsDrawerTab,
  type WorkspaceEquipmentItem,
  type WorkspaceFittingItem,
  type WorkspaceItem,
  type WorkspaceItemResult,
} from './types';
import {
  ITEM_COLOR_LIST,
  formatPipeSizeLabel,
  getItemColorTokens,
  normalizePipeMaterialId,
} from './data';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  ProjectProvider,
  ShortcutsProvider,
  applyThemeToDocument,
  findNearestPipeContext,
  getSubtreeIds,
  parseProjectJson,
  useProject,
  useShortcuts,
} from './state';
import {
  DEFAULT_WORKSPACE_FILTER,
  autoSizePipeForFlow,
  filterWorkspaceItems,
  getEffectiveRefMap,
  isWorkspaceFilterActive,
  type WorkspaceFilterState,
} from './engine';
import {
  AboutModal,
  AppFooter,
  MenuBar,
  PdfExportModal,
  ProjectInfoModal,
  PwaUpdateBanner,
  SettingsModal,
  UnsavedChangesModal,
  WorkspaceToolbar,
  usePwaInstall,
} from './components/layout';
import {
  DividerRow,
  DragPreviewBadge,
  EquipmentItemRow,
  FittingItemRow,
  PipeRow,
  ResultsPanel,
  RiserModal,
  SelectionActionBar,
  WorkspaceFilterBar,
  buildWorkspaceHierarchy,
  usePointerRowDrag,
  type ParentOption,
} from './components/workspace';
import { EquipmentModal, HookupKitModal } from './components/circuit';
import { FittingPickerModal } from './components/fittings';
import { StandardsDrawer } from './components/references/StandardsDrawer';
import { BlurFade } from './components/magicui';
import { exportProjectToExcel } from './export/excelExporter';
import { exportProjectToPdf } from './export/pdfExporter';

interface ToastMessage {
  id: number;
  kind: 'success' | 'info' | 'error';
  text: string;
}

type ItemColorKind = 'pipe' | 'fitting' | 'equipment';

type PendingLeaveAction =
  | { kind: 'NEW_PROJECT' }
  | { kind: 'OPEN_PROJECT' }
  | { kind: 'LOAD_SAMPLE'; sample: SampleProjectSpec }
  | { kind: 'CLOSE_WINDOW' };

function cloneWorkspaceItem(item: WorkspaceItem): WorkspaceItem {
  if (item.kind === 'FITTING') {
    return { ...item, geometry: { ...item.geometry } };
  }
  return { ...item };
}

function isEditableField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

function CalculatorWorkspace() {
  const {
    state,
    summary,
    dispatch,
    undo,
    redo,
    undoSteps,
    redoSteps,
    canUndo,
    canRedo,
    activeItemId,
    setActiveItemId,
    addPipeAndFocus,
    addDividerAndFocus,
    duplicateItemAndFocus,
    deleteItemAndFocus,
    toggleTheme,
    isDirty,
    autosavePrefs,
    setAutosavePrefs,
    saveProject,
    saveProjectAs,
    openProjectFile,
    loadExternalProject,
    startNewProjectClean,
  } = useProject();
  const { setHandlers, isRecording } = useShortcuts();

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingScrollTargetRef = useRef<{ itemId?: string; bottom?: boolean } | null>(null);
  const colorPickerRef = useRef<HTMLDivElement | null>(null);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);
  const isDirtyRef = useRef<boolean>(isDirty);
  isDirtyRef.current = isDirty;

  // Multi-select & Clipboard states
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const lastSelectedAnchorIdRef = useRef<string | null>(null);
  const [clipboardItems, setClipboardItems] = useState<WorkspaceItem[]>([]);

  // Link-picker mode (click-to-pick parent for selected fitting/equipment items)
  const [linkPickerActive, setLinkPickerActive] = useState(false);

  // Top legend color-picker popover state
  const [openColorPicker, setOpenColorPicker] = useState<ItemColorKind | null>(null);

  // Workspace Search / Filter / Sort state
  const [filterState, setFilterState] = useState<WorkspaceFilterState>(
    DEFAULT_WORKSPACE_FILTER,
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Ensure document theme class stays synchronized on mount & updates
  useEffect(() => {
    applyThemeToDocument(state.theme);
  }, [state.theme]);

  // Prune selection whenever items are removed
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(state.items.map((it) => it.id));
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.items]);

  // Close color popover on outside click
  useEffect(() => {
    if (!openColorPicker) return;
    const handleMouseDown = (event: globalThis.MouseEvent) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(event.target as Node)) {
        setOpenColorPicker(null);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [openColorPicker]);

  // Smoothly scroll newly added items into view
  useEffect(() => {
    const pending = pendingScrollTargetRef.current;
    if (!pending) return;
    pendingScrollTargetRef.current = null;
    const targetId =
      pending.itemId ?? (pending.bottom ? state.items[state.items.length - 1]?.id : undefined);
    if (!targetId) return;
    const rafId = window.requestAnimationFrame(() => {
      const el =
        rowRefs.current.get(targetId) ??
        document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(targetId)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [state.items]);

  // Modal & Drawer States
  const [fittingModal, setFittingModal] = useState<{
    initialFitting: WorkspaceFittingItem | null;
    defaultParentId?: string | null;
  } | null>(null);

  const [equipmentModal, setEquipmentModal] = useState<{
    initialItem: WorkspaceEquipmentItem | null;
    defaultParentId?: string | null;
  } | null>(null);

  const [hookupModal, setHookupModal] = useState<{
    kitId?: HookupKitId;
    tag?: string;
    defaultParentId?: string | null;
    defaultNps?: NominalPipeSize;
    defaultFlowM3s?: number;
    defaultMaterialId?: PipeMaterialId;
  } | null>(null);

  const [riserModalOpen, setRiserModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [projectInfoOpen, setProjectInfoOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<PendingLeaveAction | null>(null);
  const [isResolvingUnsaved, setIsResolvingUnsaved] = useState(false);
  const [pdfOptions, setPdfOptions] = useState<PdfExportOptions>(() => ({
    ...DEFAULT_PDF_EXPORT_OPTIONS,
  }));

  const [standardsDrawer, setStandardsDrawer] = useState<{
    isOpen: boolean;
    tab: StandardsDrawerTab;
    refId?: string;
  }>({
    isOpen: false,
    tab: 'PIPE_DIMENSIONS',
  });

  const anyModalOrDrawerOpen = Boolean(
    fittingModal ||
      equipmentModal ||
      hookupModal ||
      riserModalOpen ||
      settingsOpen ||
      aboutOpen ||
      projectInfoOpen ||
      pdfModalOpen ||
      pendingLeaveAction ||
      standardsDrawer.isOpen,
  );

  // Export Loading States
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Toast Notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const { canInstall: canInstallApp, promptInstall } = usePwaInstall();
  const pushToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const itemColors = state.itemColors ?? DEFAULT_ITEM_COLORS;
  const refMap = useMemo(() => getEffectiveRefMap(state.items), [state.items]);

  const itemById = useMemo(
    () => new Map<string, WorkspaceItem>(state.items.map((it) => [it.id, it])),
    [state.items],
  );

  const resultMap = useMemo(
    () => new Map<string, WorkspaceItemResult>(summary.items.map((r) => [r.itemId, r])),
    [summary.items],
  );

  // Hierarchy maps for cycle-safe parent-child locking, sibling moves, and drag-and-drop
  const hierarchy = useMemo(() => buildWorkspaceHierarchy(state.items), [state.items]);

  const filteredView = useMemo(
    () => filterWorkspaceItems(state.items, summary, filterState),
    [state.items, summary, filterState],
  );
  const filterActive = isWorkspaceFilterActive(filterState);
  const dragDisabled = linkPickerActive || filterActive || filterState.sortBy !== 'ORDER';
  const dragDisabledReason = linkPickerActive
    ? 'Finish or cancel parent link picker to reorder'
    : filterActive || filterState.sortBy !== 'ORDER'
      ? 'Clear filters and set sort to Workspace Order to drag-reorder'
      : undefined;

  const allParentOptions = useMemo<ParentOption[]>(() => {
    const options: ParentOption[] = [];
    for (const item of state.items) {
      if (item.kind === 'PIPE') {
        options.push({
          id: item.id,
          kind: 'PIPE',
          ref: refMap.get(item.id) ?? 'Pipe',
          name: item.name,
          nps: item.nps,
          flowM3s: item.flowM3s,
          materialId: item.materialId,
        });
      } else if (item.kind === 'EQUIPMENT') {
        const res = resultMap.get(item.id);
        options.push({
          id: item.id,
          kind: 'EQUIPMENT',
          ref: refMap.get(item.id) ?? 'Equipment',
          name: item.name,
          nps: res && res.kind === 'EQUIPMENT' ? res.resolvedNps : item.nps,
          flowM3s: res && res.kind === 'EQUIPMENT' ? res.resolvedFlowM3s : item.flowM3s,
          materialId:
            (res && res.kind === 'EQUIPMENT' ? res.resolvedMaterialId : undefined) ??
            state.defaultMaterialId,
        });
      }
    }
    return options;
  }, [state.items, refMap, resultMap, state.defaultMaterialId]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedIdsInOrder = useMemo(
    () => state.items.filter((it) => selectedIdSet.has(it.id)).map((it) => it.id),
    [state.items, selectedIdSet],
  );

  const {
    draggedIds,
    dropTarget,
    dragPreview,
    handlePointerDown: handleRowsPointerDown,
  } = usePointerRowDrag({
    items: state.items,
    hierarchy,
    selectedIds: selectedIdSet,
    selectedIdsInOrder,
    disabled: dragDisabled,
    bottomObstacleHeight: selectedIdsInOrder.length > 0 ? 72 : 0,
    getItemLabel: (item) => {
      if (item.kind === 'DIVIDER') return item.title.trim() || 'Section Divider';
      const ref = refMap.get(item.id);
      const name = item.name.trim();
      if (ref && name) return `${ref} - ${name}`;
      return name || ref || item.kind;
    },
    onReorder: (itemIds, targetIndex) => {
      dispatch({ type: 'REORDER_ITEMS', itemIds, targetIndex });
    },
  });

  const draggedIdSet = useMemo(() => new Set(draggedIds), [draggedIds]);

  // V4 Insert After Selected Item (when selected) vs Bottom (when none selected)
  const insertAfterId = useMemo(
    () =>
      selectedIdsInOrder.length > 0
        ? selectedIdsInOrder[selectedIdsInOrder.length - 1]
        : null,
    [selectedIdsInOrder],
  );

  // Seed default pipe/parent context from selected item (or its parent) when selected
  const defaultPipeContext = useMemo(() => {
    if (insertAfterId) {
      const sel = itemById.get(insertAfterId);
      if (sel?.kind === 'PIPE') {
        return {
          parentId: sel.id,
          equipmentDefaultParentId: sel.id as string | null,
          nps: sel.nps,
          flowM3s: sel.flowM3s,
          materialId: sel.materialId,
        };
      }
      if (sel?.kind === 'FITTING') {
        const res = resultMap.get(sel.id);
        const validParent = hierarchy.validParentMap.get(sel.id) ?? null;
        return {
          parentId: validParent,
          equipmentDefaultParentId: validParent,
          nps: res?.kind === 'FITTING' ? res.resolvedNps : sel.nps,
          flowM3s: res?.kind === 'FITTING' ? res.resolvedFlowM3s : sel.flowM3s,
          materialId: res?.kind === 'FITTING' ? res.resolvedMaterialId : sel.materialId,
        };
      }
      if (sel?.kind === 'EQUIPMENT') {
        const res = resultMap.get(sel.id);
        const validParent = hierarchy.validParentMap.get(sel.id) ?? null;
        return {
          parentId: sel.id,
          equipmentDefaultParentId: validParent,
          nps: res?.kind === 'EQUIPMENT' ? res.resolvedNps : sel.nps,
          flowM3s: res?.kind === 'EQUIPMENT' ? res.resolvedFlowM3s : sel.flowM3s,
          materialId:
            (res?.kind === 'EQUIPMENT' ? res.resolvedMaterialId : undefined) ??
            state.defaultMaterialId,
        };
      }
    }

    const nearest = findNearestPipeContext(state, insertAfterId ?? activeItemId);
    return {
      parentId: nearest?.id ?? null,
      equipmentDefaultParentId: nearest?.id ?? null,
      nps: nearest?.nps ?? ('4"' as NominalPipeSize),
      flowM3s: nearest?.flowM3s ?? 0.012,
      materialId: nearest?.materialId ?? state.defaultMaterialId,
    };
  }, [insertAfterId, itemById, resultMap, hierarchy.validParentMap, state, activeItemId]);

  const linkableSelectedIds = useMemo(
    () =>
      selectedIdsInOrder.filter((id) => {
        const item = itemById.get(id);
        return item && (item.kind === 'FITTING' || item.kind === 'EQUIPMENT');
      }),
    [selectedIdsInOrder, itemById],
  );

  // Eligible parent rows (PIPE or EQUIPMENT not in selected set and not a descendant of any selected item)
  const eligibleLinkParentIds = useMemo(() => {
    const eligible = new Set<string>();
    if (linkableSelectedIds.length === 0) return eligible;

    const blockedIds = new Set<string>(selectedIdsInOrder);
    for (const selId of linkableSelectedIds) {
      for (const subId of getSubtreeIds(state.items, selId)) {
        blockedIds.add(subId);
      }
    }

    for (const item of state.items) {
      if ((item.kind === 'PIPE' || item.kind === 'EQUIPMENT') && !blockedIds.has(item.id)) {
        eligible.add(item.id);
      }
    }
    return eligible;
  }, [state.items, selectedIdsInOrder, linkableSelectedIds]);

  // Auto-exit link picker when selection no longer has linkable items or eligible parents
  useEffect(() => {
    if (linkPickerActive && (linkableSelectedIds.length === 0 || eligibleLinkParentIds.size === 0)) {
      setLinkPickerActive(false);
    }
  }, [linkPickerActive, linkableSelectedIds.length, eligibleLinkParentIds.size]);

  const selectionMetrics = useMemo(() => {
    let totalDpPa = 0;
    let totalHeadM = 0;
    let nonDividerCount = 0;
    let frozenCount = 0;
    const unfrozenPipeIds: string[] = [];

    for (const item of state.items) {
      if (!selectedIdSet.has(item.id)) continue;
      if (item.kind === 'DIVIDER') continue;
      nonDividerCount += 1;
      const res = resultMap.get(item.id);
      if (!res || res.kind === 'DIVIDER') continue;
      if (res.isFrozen || item.frozen) {
        frozenCount += 1;
      } else {
        if (item.kind === 'PIPE') {
          unfrozenPipeIds.push(item.id);
        }
        totalDpPa += res.totalDpPa;
        totalHeadM += res.totalHeadM;
      }
    }

    // Match MOVE_ITEMS scope-locking rules for selection Up/Down button states
    const highestSelectedIds: string[] = [];
    for (const id of selectedIdsInOrder) {
      let hasSelectedAncestor = false;
      let curParent = hierarchy.validParentMap.get(id) ?? null;
      const seen = new Set<string>([id]);
      while (curParent && !seen.has(curParent)) {
        if (selectedIdSet.has(curParent)) {
          hasSelectedAncestor = true;
          break;
        }
        seen.add(curParent);
        curParent = hierarchy.validParentMap.get(curParent) ?? null;
      }
      if (!hasSelectedAncestor) {
        highestSelectedIds.push(id);
      }
    }

    let canMoveUp = false;
    let canMoveDown = false;
    if (highestSelectedIds.length > 0) {
      const scopes = new Set<string | null>(
        highestSelectedIds.map((id) => hierarchy.validParentMap.get(id) ?? null),
      );
      if (scopes.size === 1) {
        const [scope] = scopes;
        const siblings = hierarchy.siblingRootsByScope.get(scope) ?? [];
        const highestSet = new Set(highestSelectedIds);
        const indices: number[] = [];
        siblings.forEach((sibId, i) => {
          if (highestSet.has(sibId)) indices.push(i);
        });
        if (indices.length > 0 && indices.length < siblings.length) {
          canMoveUp = indices[0] > 0;
          canMoveDown = indices[indices.length - 1] < siblings.length - 1;
        }
      }
    }

    const shouldUnfreezeAll = nonDividerCount > 0 && frozenCount === nonDividerCount;

    return {
      totalDpPa,
      totalHeadM,
      nonDividerCount,
      frozenCount,
      unfrozenPipeIds,
      canMoveUp,
      canMoveDown,
      shouldUnfreezeAll,
    };
  }, [state.items, selectedIdSet, selectedIdsInOrder, resultMap, hierarchy]);

  const totalFrozenCount = useMemo(
    () => state.items.filter((it) => it.kind !== 'DIVIDER' && Boolean(it.frozen)).length,
    [state.items],
  );

  const allSelected = state.items.length > 0 && selectedIdsInOrder.length === state.items.length;

  const scrollToRow = useCallback(
    (itemId: string) => {
      setActiveItemId(itemId);
      const el = rowRefs.current.get(itemId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    },
    [setActiveItemId],
  );

  // Escape handles color popover -> link-picker mode -> clear multi-selection
  useEffect(() => {
    if (anyModalOrDrawerOpen) return;
    if (!openColorPicker && !linkPickerActive && selectedIds.length === 0) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openColorPicker) {
        setOpenColorPicker(null);
        return;
      }
      if (linkPickerActive) {
        setLinkPickerActive(false);
        return;
      }
      if (selectedIds.length > 0) {
        setSelectedIds([]);
        lastSelectedAnchorIdRef.current = null;
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [openColorPicker, linkPickerActive, selectedIds.length, anyModalOrDrawerOpen]);

  // Selection Handlers
  const handleToggleSelect = useCallback(
    (itemId: string, event: MouseEvent) => {
      if (event.shiftKey && lastSelectedAnchorIdRef.current) {
        const anchorIdx = state.items.findIndex((it) => it.id === lastSelectedAnchorIdRef.current);
        const clickedIdx = state.items.findIndex((it) => it.id === itemId);
        if (anchorIdx >= 0 && clickedIdx >= 0) {
          const start = Math.min(anchorIdx, clickedIdx);
          const end = Math.max(anchorIdx, clickedIdx);
          const rangeIds = state.items.slice(start, end + 1).map((it) => it.id);
          setSelectedIds((prev) => {
            const merged = new Set(prev);
            for (const id of rangeIds) merged.add(id);
            return Array.from(merged);
          });
          lastSelectedAnchorIdRef.current = itemId;
          return;
        }
      }

      setSelectedIds((prev) =>
        prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
      );
      lastSelectedAnchorIdRef.current = itemId;
    },
    [state.items],
  );

  const handleToggleSelectAll = useCallback(() => {
    if (allSelected) {
      setSelectedIds([]);
      setLinkPickerActive(false);
      lastSelectedAnchorIdRef.current = null;
    } else {
      const allIds = state.items.map((it) => it.id);
      setSelectedIds(allIds);
      lastSelectedAnchorIdRef.current = allIds[allIds.length - 1] ?? null;
    }
  }, [allSelected, state.items]);

  const handleClearSelection = useCallback(() => {
    setSelectedIds([]);
    setLinkPickerActive(false);
    lastSelectedAnchorIdRef.current = null;
  }, []);

  const handleConfirmLinkParent = useCallback(
    (parentId: string) => {
      if (!linkPickerActive || linkableSelectedIds.length === 0) return;
      if (!eligibleLinkParentIds.has(parentId)) return;

      const count = linkableSelectedIds.length;
      const parentRef = refMap.get(parentId) ?? 'parent';
      dispatch({
        type: 'LINK_ITEMS',
        itemIds: linkableSelectedIds,
        parentId,
      });
      setLinkPickerActive(false);
      setSelectedIds([]);
      lastSelectedAnchorIdRef.current = null;
      setActiveItemId(parentId);
      pushToast(
        'success',
        `Linked ${count} ${count === 1 ? 'item' : 'items'} to ${parentRef}`,
      );
    },
    [
      linkPickerActive,
      linkableSelectedIds,
      eligibleLinkParentIds,
      refMap,
      dispatch,
      setActiveItemId,
      pushToast,
    ],
  );

  // Bulk Selection Actions
  const handleCopySelected = useCallback(() => {
    const itemsToCopy = state.items
      .filter((it) => selectedIdSet.has(it.id))
      .map(cloneWorkspaceItem);
    if (itemsToCopy.length === 0) return;
    setClipboardItems(itemsToCopy);
    pushToast(
      'success',
      `Copied ${itemsToCopy.length} ${itemsToCopy.length === 1 ? 'item' : 'items'}`,
    );
  }, [state.items, selectedIdSet, pushToast]);

  const handlePasteClipboard = useCallback(() => {
    if (clipboardItems.length === 0) return;
    pendingScrollTargetRef.current = insertAfterId
      ? { itemId: insertAfterId }
      : { bottom: true };
    dispatch({
      type: 'PASTE_ITEMS',
      items: clipboardItems.map(cloneWorkspaceItem),
      afterId: insertAfterId,
    });
    pushToast(
      'success',
      `Pasted ${clipboardItems.length} ${clipboardItems.length === 1 ? 'item' : 'items'} ${
        insertAfterId ? 'after selection' : 'at bottom'
      }`,
    );
  }, [clipboardItems, insertAfterId, dispatch, pushToast]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedIdsInOrder.length === 0) return;
    dispatch({ type: 'DUPLICATE_ITEMS', itemIds: selectedIdsInOrder });
    pushToast(
      'info',
      `Duplicated ${selectedIdsInOrder.length} ${selectedIdsInOrder.length === 1 ? 'item' : 'items'}`,
    );
  }, [selectedIdsInOrder, dispatch, pushToast]);

  const handleMoveSelected = useCallback(
    (direction: 'UP' | 'DOWN') => {
      if (selectedIdsInOrder.length === 0) return;
      dispatch({ type: 'MOVE_ITEMS', itemIds: selectedIdsInOrder, direction });
    },
    [selectedIdsInOrder, dispatch],
  );

  const handleAutoSizeSelectedPipes = useCallback(() => {
    const targetIds = selectionMetrics.unfrozenPipeIds;
    if (targetIds.length === 0) return;

    const targetIdSet = new Set(targetIds);
    let resizedCount = 0;
    for (const item of state.items) {
      if (item.kind !== 'PIPE' || !targetIdSet.has(item.id) || item.frozen) continue;
      const nextNps = autoSizePipeForFlow(
        item.flowM3s,
        normalizePipeMaterialId(item.materialId),
        summary.fluid,
        state.pumpSettings.ashraeVelocityProfile,
        {
          maxFrictionRatePaPerM: state.pumpSettings.autoSizeMaxFrictionPaPerM,
          roughnessOverrideMm: item.roughnessOverrideMm,
        },
      );
      if (nextNps !== item.nps) {
        resizedCount += 1;
      }
    }

    if (resizedCount === 0) {
      pushToast('info', 'Selected pipes are already optimally sized');
      return;
    }

    dispatch({ type: 'AUTO_SIZE_PIPES', itemIds: targetIds });
    pushToast(
      'success',
      `Auto-sized ${resizedCount} ${resizedCount === 1 ? 'pipe' : 'pipes'}`,
    );
  }, [
    selectionMetrics.unfrozenPipeIds,
    state.items,
    summary.fluid,
    state.pumpSettings.ashraeVelocityProfile,
    state.pumpSettings.autoSizeMaxFrictionPaPerM,
    dispatch,
    pushToast,
  ]);

  const handleToggleFreezeSelected = useCallback(() => {
    if (selectionMetrics.nonDividerCount === 0) return;
    const targetFrozen = !selectionMetrics.shouldUnfreezeAll;
    dispatch({
      type: 'SET_FROZEN_ITEMS',
      itemIds: selectedIdsInOrder,
      frozen: targetFrozen,
    });
    pushToast(
      'info',
      targetFrozen
        ? `Froze ${selectionMetrics.nonDividerCount} ${selectionMetrics.nonDividerCount === 1 ? 'item' : 'items'}`
        : `Unfroze ${selectionMetrics.nonDividerCount} ${selectionMetrics.nonDividerCount === 1 ? 'item' : 'items'}`,
    );
  }, [selectionMetrics, selectedIdsInOrder, dispatch, pushToast]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIdsInOrder.length === 0) return;
    const count = selectedIdsInOrder.length;
    dispatch({ type: 'DELETE_ITEMS', itemIds: selectedIdsInOrder });
    setSelectedIds([]);
    setLinkPickerActive(false);
    lastSelectedAnchorIdRef.current = null;
    pushToast('info', `Deleted ${count} ${count === 1 ? 'item' : 'items'}`);
  }, [selectedIdsInOrder, dispatch, pushToast]);

  // Guard Tauri window close and browser unload when project has unsaved changes
  useEffect(() => {
    if (typeof window === 'undefined' || !isTauri()) return;
    let active = true;
    let unlisten: (() => void) | undefined;

    void getCurrentWindow()
      .onCloseRequested((event) => {
        if (isDirtyRef.current) {
          event.preventDefault();
          setPendingLeaveAction({ kind: 'CLOSE_WINDOW' });
        }
      })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Project & File Actions
  const handleSaveProject = useCallback(async () => {
    const res = await saveProject();
    if (res.cancelled) return;
    if (!res.saved) {
      pushToast('error', res.error ?? 'Failed to save project file.');
      return;
    }
    pushToast('success', res.filename ? `Saved ${res.filename}` : 'Saved project file');
  }, [saveProject, pushToast]);

  const handleSaveProjectAs = useCallback(async () => {
    const res = await saveProjectAs();
    if (res.cancelled) return;
    if (!res.saved) {
      pushToast('error', res.error ?? 'Failed to save project file.');
      return;
    }
    pushToast('success', res.filename ? `Saved ${res.filename}` : 'Saved project file');
  }, [saveProjectAs, pushToast]);

  const handleToggleAutosave = useCallback(() => {
    const nextEnabled = !autosavePrefs.enabled;
    setAutosavePrefs((prev) => ({ ...prev, enabled: nextEnabled }));
    pushToast(
      'info',
      nextEnabled
        ? `Autosave turned On (every ${autosavePrefs.intervalMinutes} min)`
        : 'Autosave turned Off',
    );
  }, [autosavePrefs.enabled, autosavePrefs.intervalMinutes, setAutosavePrefs, pushToast]);

  const handleLoadJsonFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseProjectJson(text);
        if (!parsed.ok) {
          pushToast('error', parsed.error);
          return;
        }
        loadExternalProject(parsed.state, null);
        setSelectedIds([]);
        setLinkPickerActive(false);
        lastSelectedAnchorIdRef.current = null;
        pushToast('success', `Loaded "${parsed.state.metadata.projectName}"`);
      };
      reader.onerror = () => pushToast('error', 'Failed to read project file.');
      reader.readAsText(file);
    },
    [loadExternalProject, pushToast],
  );

  const executeOpenProject = useCallback(async (fromUnsavedSave = false) => {
    const canUseNativeOrFsPicker =
      (typeof window !== 'undefined' && isTauri()) ||
      (typeof window !== 'undefined' &&
        typeof (window as Window & { showOpenFilePicker?: unknown }).showOpenFilePicker ===
          'function');

    if (!canUseNativeOrFsPicker) {
      if (fromUnsavedSave) {
        pushToast('info', 'Project saved. Click File -> Open Project to select your file.');
        return;
      }
      fallbackFileInputRef.current?.click();
      return;
    }

    const res = await openProjectFile();
    if (res.status === 'cancelled') return;
    if (res.status === 'fallback') {
      if (fromUnsavedSave) {
        pushToast('info', 'Project saved. Click File -> Open Project to select your file.');
        return;
      }
      fallbackFileInputRef.current?.click();
      return;
    }
    if (res.status === 'error') {
      const msg = res.error ?? '';
      if (
        fromUnsavedSave &&
        (msg.toLowerCase().includes('activation') ||
          msg.toLowerCase().includes('gesture') ||
          msg.toLowerCase().includes('security'))
      ) {
        pushToast('info', 'Project saved. Click File -> Open Project to select your file.');
        return;
      }
      pushToast('error', msg || 'Failed to open project file.');
      return;
    }

    setSelectedIds([]);
    setLinkPickerActive(false);
    lastSelectedAnchorIdRef.current = null;
    pushToast('success', `Loaded "${res.projectName || 'Untitled Project'}"`);
  }, [openProjectFile, pushToast]);

  const executeLoadSample = useCallback(
    (sample: SampleProjectSpec) => {
      loadExternalProject(sample.project, null);
      setSelectedIds([]);
      setLinkPickerActive(false);
      lastSelectedAnchorIdRef.current = null;
      pushToast('info', `Loaded ${sample.shortName}`);
    },
    [loadExternalProject, pushToast],
  );

  const executeNewProject = useCallback(() => {
    startNewProjectClean();
    setSelectedIds([]);
    setLinkPickerActive(false);
    lastSelectedAnchorIdRef.current = null;
    pushToast('info', 'Started new project');
  }, [startNewProjectClean, pushToast]);

  const handleOpenProject = useCallback(() => {
    if (isDirtyRef.current) {
      setPendingLeaveAction({ kind: 'OPEN_PROJECT' });
      return;
    }
    void executeOpenProject();
  }, [executeOpenProject]);

  const handleExportExcel = useCallback(async () => {
    if (isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      const res = await exportProjectToExcel(state, summary);
      if (res.cancelled) return;
      if (res.saved) {
        pushToast(
          'success',
          res.filename ? `Exported ${res.filename}` : 'Exported Excel workbook (.xlsx)',
        );
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? `Excel export failed: ${err.message}` : 'Excel export failed',
      );
    } finally {
      setIsExportingExcel(false);
    }
  }, [state, summary, isExportingExcel, pushToast]);

  const handleExportPdfWithOptions = useCallback(
    async (options: PdfExportOptions) => {
      if (isExportingPdf) return;
      setIsExportingPdf(true);
      try {
        const res = await exportProjectToPdf(state, summary, options);
        if (res.cancelled) return;
        if (res.saved) {
          setPdfModalOpen(false);
          pushToast(
            'success',
            res.filename ? `Exported ${res.filename}` : 'Exported PDF report (.pdf)',
          );
        }
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed',
        );
      } finally {
        setIsExportingPdf(false);
      }
    },
    [state, summary, isExportingPdf, pushToast],
  );

  const handleLoadSample = useCallback(
    (sample: SampleProjectSpec) => {
      if (isDirtyRef.current) {
        setPendingLeaveAction({ kind: 'LOAD_SAMPLE', sample });
        return;
      }
      executeLoadSample(sample);
    },
    [executeLoadSample],
  );

  const handleNewProject = useCallback(() => {
    if (isDirtyRef.current) {
      setPendingLeaveAction({ kind: 'NEW_PROJECT' });
      return;
    }
    executeNewProject();
  }, [executeNewProject]);

  const handleRequestCloseWindow = useCallback(() => {
    if (isDirtyRef.current) {
      setPendingLeaveAction({ kind: 'CLOSE_WINDOW' });
      return;
    }
    if (typeof window !== 'undefined' && isTauri()) {
      void getCurrentWindow().close().catch(() => {});
    }
  }, []);

  const executePendingLeaveAction = useCallback(
    async (action: PendingLeaveAction, afterSave = false) => {
      setPendingLeaveAction(null);
      switch (action.kind) {
        case 'NEW_PROJECT':
          executeNewProject();
          break;
        case 'LOAD_SAMPLE':
          executeLoadSample(action.sample);
          break;
        case 'OPEN_PROJECT':
          await executeOpenProject(afterSave);
          break;
        case 'CLOSE_WINDOW':
          if (typeof window !== 'undefined' && isTauri()) {
            await getCurrentWindow().destroy().catch(() => {});
          }
          break;
      }
    },
    [executeNewProject, executeLoadSample, executeOpenProject],
  );

  const handleUnsavedSaveAndContinue = useCallback(async () => {
    if (!pendingLeaveAction || isResolvingUnsaved) return;
    setIsResolvingUnsaved(true);
    try {
      const res = await saveProject();
      if (res.cancelled) {
        return;
      }
      if (!res.saved) {
        pushToast('error', res.error ?? 'Failed to save project file.');
        return;
      }
      pushToast('success', res.filename ? `Saved ${res.filename}` : 'Saved project file');
      await executePendingLeaveAction(pendingLeaveAction, true);
    } finally {
      setIsResolvingUnsaved(false);
    }
  }, [
    pendingLeaveAction,
    isResolvingUnsaved,
    saveProject,
    pushToast,
    executePendingLeaveAction,
  ]);

  const handleUnsavedDontSave = useCallback(() => {
    if (!pendingLeaveAction || isResolvingUnsaved) return;
    void executePendingLeaveAction(pendingLeaveAction);
  }, [pendingLeaveAction, isResolvingUnsaved, executePendingLeaveAction]);

  const handleUnsavedCancel = useCallback(() => {
    if (isResolvingUnsaved) return;
    setPendingLeaveAction(null);
  }, [isResolvingUnsaved]);

  // Add Handlers (insert right after selected item when selected, else append to bottom)
  const handleAddPipe = useCallback(() => {
    const newId = addPipeAndFocus(insertAfterId);
    pendingScrollTargetRef.current = { itemId: newId };
    pushToast('info', 'Added pipe row');
  }, [addPipeAndFocus, insertAfterId, pushToast]);

  const handleOpenAddFitting = useCallback(() => {
    setFittingModal({
      initialFitting: null,
      defaultParentId: defaultPipeContext.parentId,
    });
  }, [defaultPipeContext.parentId]);

  const handleOpenAddEquipment = useCallback(() => {
    setEquipmentModal({
      initialItem: null,
      defaultParentId: defaultPipeContext.equipmentDefaultParentId,
    });
  }, [defaultPipeContext.equipmentDefaultParentId]);

  const handleAddDivider = useCallback(() => {
    const newId = addDividerAndFocus('New Section', 'sky', insertAfterId);
    pendingScrollTargetRef.current = { itemId: newId };
    pushToast('info', 'Added section divider');
  }, [addDividerAndFocus, insertAfterId, pushToast]);

  const handleOpenHookupKitToolbar = useCallback(() => {
    setHookupModal({
      kitId: 'PUMP_CHW_HOOKUP',
      defaultParentId: defaultPipeContext.parentId,
      defaultNps: defaultPipeContext.nps,
      defaultFlowM3s: defaultPipeContext.flowM3s,
      defaultMaterialId: defaultPipeContext.materialId,
    });
  }, [defaultPipeContext]);

  const handleDuplicateActive = useCallback(() => {
    const newId = duplicateItemAndFocus(activeItemId);
    if (newId) {
      pushToast('info', 'Duplicated row');
    }
  }, [duplicateItemAndFocus, activeItemId, pushToast]);

  const handleDeleteActive = useCallback(() => {
    if (!activeItemId) return;
    deleteItemAndFocus(activeItemId);
    pushToast('info', 'Deleted row');
  }, [activeItemId, deleteItemAndFocus, pushToast]);

  // Physical Keyboard Delete key deletes selected item(s) or active item
  useEffect(() => {
    if (anyModalOrDrawerOpen || isRecording) return;

    const handleDeleteKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete') return;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (isEditableField(e.target)) return;

      if (selectedIdsInOrder.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (activeItemId) {
        e.preventDefault();
        handleDeleteActive();
      }
    };

    window.addEventListener('keydown', handleDeleteKey);
    return () => window.removeEventListener('keydown', handleDeleteKey);
  }, [
    anyModalOrDrawerOpen,
    isRecording,
    selectedIdsInOrder.length,
    activeItemId,
    handleDeleteSelected,
    handleDeleteActive,
  ]);

  // '/' keyboard shortcut focuses the workspace filter search input
  useEffect(() => {
    if (anyModalOrDrawerOpen || isRecording) return;

    const handleSlashFocus = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (isEditableField(e.target)) return;
      if (!searchInputRef.current) return;

      e.preventDefault();
      searchInputRef.current.focus();
      searchInputRef.current.select();
    };

    window.addEventListener('keydown', handleSlashFocus);
    return () => window.removeEventListener('keydown', handleSlashFocus);
  }, [anyModalOrDrawerOpen, isRecording]);

  const handleUndoWithToast = useCallback(() => {
    if (!canUndo) return;
    setLinkPickerActive(false);
    const undone = undo();
    if (undone) {
      pushToast('info', `Undid: ${undone}`);
    }
  }, [canUndo, undo, pushToast]);

  const handleRedoWithToast = useCallback(() => {
    if (!canRedo) return;
    setLinkPickerActive(false);
    const redone = redo();
    if (redone) {
      pushToast('info', `Redid: ${redone}`);
    }
  }, [canRedo, redo, pushToast]);

  const handleUndoStepsWithToast = useCallback(
    (steps: number) => {
      if (!canUndo) return;
      setLinkPickerActive(false);
      const res = undoSteps(steps);
      if (!res) return;
      pushToast(
        'info',
        res.count === 1
          ? `Undid: ${res.targetLabel}`
          : `Undid ${res.count} changes (back before ${res.targetLabel})`,
      );
    },
    [canUndo, undoSteps, pushToast],
  );

  const handleRedoStepsWithToast = useCallback(
    (steps: number) => {
      if (!canRedo) return;
      setLinkPickerActive(false);
      const res = redoSteps(steps);
      if (!res) return;
      pushToast(
        'info',
        res.count === 1
          ? `Redid: ${res.targetLabel}`
          : `Redid ${res.count} changes (through ${res.targetLabel})`,
      );
    },
    [canRedo, redoSteps, pushToast],
  );

  // Register all V4 customizable keyboard shortcuts (including Undo & Redo)
  useEffect(() => {
    setHandlers({
      undo: () => {
        if (anyModalOrDrawerOpen || isEditableField(document.activeElement)) return;
        handleUndoWithToast();
      },
      redo: () => {
        if (anyModalOrDrawerOpen || isEditableField(document.activeElement)) return;
        handleRedoWithToast();
      },
      addPipe: handleAddPipe,
      addFitting: handleOpenAddFitting,
      addEquipment: handleOpenAddEquipment,
      addRiser: () => setRiserModalOpen(true),
      addDivider: handleAddDivider,
      duplicateLastRow: handleDuplicateActive,
      deleteActiveItem: handleDeleteActive,
      toggleUnits: () => {
        dispatch({ type: 'TOGGLE_UNIT_SYSTEM' });
        pushToast(
          'info',
          `Switched to ${
            state.unitSystem === 'SI'
              ? 'US (GPM / ft / psi)'
              : `SI (mm / m / ${state.siPressureUnit})`
          }`,
        );
      },
      toggleDarkMode: () => {
        toggleTheme();
      },
      openReferences: () => {
        setStandardsDrawer((prev) => ({ ...prev, isOpen: !prev.isOpen }));
      },
      openSettings: () => {
        setSettingsOpen((prev) => !prev);
      },
      saveJson: () => {
        void handleSaveProject();
      },
      exportExcel: () => {
        void handleExportExcel();
      },
      exportPdf: () => {
        setPdfModalOpen(true);
      },
    });
  }, [
    setHandlers,
    anyModalOrDrawerOpen,
    handleUndoWithToast,
    handleRedoWithToast,
    handleAddPipe,
    handleOpenAddFitting,
    handleOpenAddEquipment,
    handleAddDivider,
    handleDuplicateActive,
    handleDeleteActive,
    dispatch,
    state.unitSystem,
    state.siPressureUnit,
    toggleTheme,
    pushToast,
    handleSaveProject,
    handleExportExcel,
  ]);

  const hasSelection = selectedIdsInOrder.length > 0;

  // Filtered parent options for EquipmentModal (exclude edited equipment + its descendants)
  const equipmentModalParentOptions = useMemo(() => {
    if (!equipmentModal?.initialItem) return allParentOptions;
    const excluded = new Set(getSubtreeIds(state.items, equipmentModal.initialItem.id));
    return allParentOptions.filter((opt) => !excluded.has(opt.id));
  }, [equipmentModal, state.items, allParentOptions]);

  const legendItems: readonly { kind: ItemColorKind; label: string; colorId: ItemColorId }[] = [
    { kind: 'pipe', label: 'Pipe', colorId: itemColors.pipe },
    { kind: 'fitting', label: 'Fitting', colorId: itemColors.fitting },
    { kind: 'equipment', label: 'Equipment', colorId: itemColors.equipment },
  ];

  return (
    <div className="apple-canvas flex h-screen flex-col overflow-hidden text-[var(--color-foreground)] transition-colors">
      {/* 1. Fixed Top Ribbon: Menu Bar + Compact Workspace Toolbar */}
      <div
        data-sticky-header="true"
        className="relative z-40 shrink-0 shadow-[0_1px_0_var(--color-border)]"
      >
        <MenuBar
          onNewProject={handleNewProject}
          onLoadSample={handleLoadSample}
          onOpenProject={handleOpenProject}
          onLoadJsonFile={handleLoadJsonFile}
          onSaveProject={() => void handleSaveProject()}
          onSaveProjectAs={() => void handleSaveProjectAs()}
          onToggleAutosave={handleToggleAutosave}
          fileInputRef={fallbackFileInputRef}
          onExportExcel={() => void handleExportExcel()}
          onExportPdf={() => setPdfModalOpen(true)}
          isExportingExcel={isExportingExcel}
          isExportingPdf={isExportingPdf}
          onOpenProjectInfo={() => setProjectInfoOpen(true)}
          onOpenReferences={() =>
            setStandardsDrawer({ isOpen: true, tab: 'PIPE_DIMENSIONS' })
          }
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
          onRequestClose={handleRequestCloseWindow}
          onUndo={handleUndoWithToast}
          onRedo={handleRedoWithToast}
          onUndoSteps={handleUndoStepsWithToast}
          onRedoSteps={handleRedoStepsWithToast}
          canInstallApp={canInstallApp}
          onInstallApp={() => {
            void promptInstall().then((outcome) => {
              if (outcome === 'accepted') {
                pushToast('success', 'Installing HeadFlow app...');
              } else if (outcome === 'manual') {
                pushToast(
                  'info',
                  'Click the Install icon in your browser address bar (or Menu -> Apps -> Install HeadFlow)',
                );
              }
            });
          }}
        />

        <WorkspaceToolbar
          onAddPipe={handleAddPipe}
          onAddFitting={handleOpenAddFitting}
          onAddEquipment={handleOpenAddEquipment}
          onAddRiser={() => setRiserModalOpen(true)}
          onAddDivider={handleAddDivider}
          onOpenHookupKit={handleOpenHookupKitToolbar}
        />
      </div>

      {/* 3. Main Flat Color-Coded Workspace + 4. Bottom Results Panel */}
      <div
        data-workspace-scroll="true"
        className="workspace-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        <main
          className={`mx-auto max-w-[1440px] px-4 py-4 sm:px-6 ${
            hasSelection ? 'pb-28' : 'pb-16'
          }`}
        >
        {/* Interactive Color-Picker Legend & Multi-Select / Clipboard Strip */}
        <div className="relative z-[35] mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-muted)]">
          <div className="flex flex-wrap items-center gap-2" ref={colorPickerRef}>
            {legendItems.map((entry) => {
              const tokens = getItemColorTokens(entry.colorId);
              const isOpen = openColorPicker === entry.kind;
              return (
                <div key={entry.kind} className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenColorPicker((prev) => (prev === entry.kind ? null : entry.kind))
                    }
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    title={`Click to change ${entry.label} row color (${tokens.label})`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                      isOpen
                        ? 'border-[var(--accent-border)] bg-white dark:bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-xs ring-2 ring-[var(--accent-ring)]'
                        : 'border-black/[0.12] bg-white shadow-xs dark:border-white/[0.12] dark:bg-[var(--color-surface)] text-[var(--color-foreground)]/85 hover:border-[var(--accent-border)] hover:bg-white dark:hover:bg-[var(--color-surface-elevated)]'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full shadow-2xs ${tokens.swatchBg}`} />
                    <span>{entry.label}</span>
                    <ChevronDown
                      className={`h-2.5 w-2.5 opacity-60 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      role="dialog"
                      aria-label={`Choose ${entry.label} color`}
                      className="apple-sheet animate-apple-sheet-in absolute left-0 top-full z-50 mt-1.5 w-56 rounded-2xl p-3 shadow-2xl"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                          {entry.label} Row Color
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--color-foreground)]">
                          {tokens.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {ITEM_COLOR_LIST.map((swatch) => {
                          const active = swatch.id === entry.colorId;
                          return (
                            <button
                              key={swatch.id}
                              type="button"
                              onClick={() => {
                                dispatch({
                                  type: 'SET_ITEM_COLOR',
                                  kind: entry.kind,
                                  color: swatch.id,
                                });
                                setOpenColorPicker(null);
                              }}
                              title={swatch.label}
                              aria-label={`${entry.label} color ${swatch.label}`}
                              aria-pressed={active}
                              className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 transition cursor-pointer ${
                                active
                                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                                  : 'border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-foreground)]/[0.04]'
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full shadow-xs ${swatch.swatchBg}`}
                              >
                                {active && (
                                  <Check
                                    className="h-3 w-3 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.4)]"
                                    strokeWidth={3}
                                  />
                                )}
                              </span>
                              <span className="text-[9px] font-medium text-[var(--color-muted)]">
                                {swatch.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {state.items.length > 0 && (
              <>
                <span className="h-3.5 w-px bg-[var(--color-border)]" />
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--surface-glass)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-muted)] transition hover:border-[var(--accent-border)] hover:bg-[var(--color-surface)] hover:text-[var(--accent-primary)] cursor-pointer"
                >
                  {allSelected ? (
                    <CheckSquare className="h-3 w-3 text-[var(--accent-primary)]" />
                  ) : (
                    <Square className="h-3 w-3" />
                  )}
                  <span>{allSelected ? 'Deselect All' : 'Select All'}</span>
                </button>
              </>
            )}

            {clipboardItems.length > 0 && (
              <button
                type="button"
                onClick={handlePasteClipboard}
                title={`Paste ${clipboardItems.length} copied item${clipboardItems.length === 1 ? '' : 's'} ${
                  insertAfterId ? 'after selection' : 'at bottom'
                }`}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-105 cursor-pointer"
              >
                <ClipboardPaste className="h-3 w-3" />
                <span className="eng-num">Paste ({clipboardItems.length})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 eng-num">
            {totalFrozenCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#32ADE6]/35 bg-[#32ADE6]/10 px-2.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:border-[#32ADE6]/40 dark:bg-[#32ADE6]/15 dark:text-sky-300">
                <Snowflake className="h-2.5 w-2.5" />
                {totalFrozenCount} frozen
              </span>
            )}
            <span>{state.items.filter((i) => i.kind !== 'DIVIDER').length} items</span>
          </div>
        </div>

        {/* Click-to-Pick-Parent Prompt Bar */}
        {linkPickerActive && linkableSelectedIds.length > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="sticky top-[92px] z-30 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-950 shadow-lg backdrop-blur-xl backdrop-saturate-180 dark:border-emerald-400/35 dark:bg-emerald-950/80 dark:text-emerald-100"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#0A0A0C]">
                <Link2 className="h-3.5 w-3.5" />
              </span>
              <span>
                Select a parent Pipe or Equipment row to link{' '}
                <strong className="eng-num">{linkableSelectedIds.length}</strong>{' '}
                {linkableSelectedIds.length === 1 ? 'item' : 'items'} (Esc to cancel)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLinkPickerActive(false)}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-white/90 px-2.5 py-1 text-xs font-semibold text-emerald-900 transition hover:bg-white dark:border-emerald-400/30 dark:bg-[#1C1C1E]/90 dark:text-emerald-200 dark:hover:bg-[#2C2C2E] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          </div>
        )}

        {/* Workspace Search, Filter & Sort Bar */}
        {state.items.length > 0 && (
          <div className="mb-3">
            <WorkspaceFilterBar
              items={state.items}
              summary={summary}
              filter={filterState}
              filterResult={filteredView}
              unitSystem={state.unitSystem}
              siPressureUnit={state.siPressureUnit}
              onChange={setFilterState}
              searchInputRef={searchInputRef}
            />
          </div>
        )}

        {/* Workspace Rows */}
        {state.items.length === 0 ? (
          <BlurFade duration={0.28}>
            <div className="apple-card relative z-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] px-6 py-16 text-center">
              <p className="text-base font-semibold tracking-[-0.015em] text-[var(--color-foreground)]">
                No items in workspace yet
              </p>
              <p className="mt-1.5 max-w-md text-xs text-[var(--color-muted)]">
                Add a Pipe, Fitting, Equipment, or generate a Riser to begin calculating pump head.
              </p>
              <button
                type="button"
                onClick={handleAddPipe}
                className="theme-accent-btn mt-5 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition active:brightness-95 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add First Pipe
              </button>
            </div>
          </BlurFade>
        ) : filteredView.filteredItems.length === 0 ? (
          <div className="apple-card relative z-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] px-4 py-12 text-center">
            <FilterX className="mb-2 h-7 w-7 text-[var(--color-muted)]" />
            <p className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]">
              No workspace items match the current filters
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Total pump head calculations remain unchanged across all{' '}
              <span className="eng-num">
                {state.items.filter((i) => i.kind !== 'DIVIDER').length}
              </span>{' '}
              items.
            </p>
            <button
              type="button"
              onClick={() => setFilterState(DEFAULT_WORKSPACE_FILTER)}
              className="theme-accent-btn mt-4 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
            >
              <X className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          </div>
        ) : (
          <div className="relative z-10 space-y-1.5" onPointerDown={handleRowsPointerDown}>
            {filteredView.filteredItems.map((item) => {
              const res = resultMap.get(item.id);
              if (!res) return null;

              const scope = hierarchy.validParentMap.get(item.id) ?? null;
              const siblings = hierarchy.siblingRootsByScope.get(scope) ?? [];
              const sibPos = siblings.indexOf(item.id);
              const canMoveUp = sibPos > 0;
              const canMoveDown = sibPos >= 0 && sibPos < siblings.length - 1;
              const nestingDepth = hierarchy.nestingDepthMap.get(item.id) ?? 0;

              const isSelected = selectedIdSet.has(item.id);
              const isDragging = draggedIdSet.has(item.id);
              const isContextOnly = filteredView.contextOnlyIds.has(item.id);
              const showDropBefore =
                dropTarget?.itemId === item.id && dropTarget.position === 'before';
              const showDropAfter =
                dropTarget?.itemId === item.id && dropTarget.position === 'after';

              const isEligibleLinkParent =
                linkPickerActive && eligibleLinkParentIds.has(item.id);
              const linkPickerRowState: 'eligible' | 'ineligible' | null = linkPickerActive
                ? isEligibleLinkParent
                  ? 'eligible'
                  : 'ineligible'
                : null;

              return (
                <div
                  key={item.id}
                  data-item-id={item.id}
                  data-workspace-row-id={item.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(item.id, el);
                    else rowRefs.current.delete(item.id);
                  }}
                  onClickCapture={
                    isEligibleLinkParent
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleConfirmLinkParent(item.id);
                        }
                      : undefined
                  }
                  title={
                    isContextOnly
                      ? 'Shown as parent/section context for matching child items'
                      : undefined
                  }
                  className={`relative ${isContextOnly ? 'opacity-75' : ''}`}
                >
                  {isContextOnly && (
                    <span
                      aria-label="Context parent"
                      className="pointer-events-none absolute -top-2 right-3 z-10 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]/95 px-2 py-0 text-[9px] font-semibold uppercase tracking-wide text-[var(--color-muted)] shadow-2xs"
                    >
                      Context
                    </span>
                  )}

                  {showDropBefore && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 left-0 right-0 z-20 h-0.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-ring)]"
                    />
                  )}

                  {item.kind === 'DIVIDER' && res.kind === 'DIVIDER' && (
                    <DividerRow
                      item={item}
                      result={res}
                      unitSystem={state.unitSystem}
                      siPressureUnit={state.siPressureUnit}
                      isActive={activeItemId === item.id}
                      isSelected={isSelected}
                      isDragging={isDragging}
                      dragDisabled={dragDisabled}
                      dragDisabledReason={dragDisabledReason}
                      dimmedForLinkPicker={linkPickerActive}
                      canMoveUp={canMoveUp}
                      canMoveDown={canMoveDown}
                      onFocus={() => setActiveItemId(item.id)}
                      onToggleSelect={(e) => handleToggleSelect(item.id, e)}
                      onUpdate={(patch) =>
                        dispatch({ type: 'UPDATE_ITEM', itemId: item.id, patch })
                      }
                      onDelete={() => deleteItemAndFocus(item.id)}
                      onMove={(direction) =>
                        dispatch({ type: 'MOVE_ITEM', itemId: item.id, direction })
                      }
                    />
                  )}

                  {item.kind === 'PIPE' && res.kind === 'PIPE' && (() => {
                    const recommendedNps = autoSizePipeForFlow(
                      item.flowM3s,
                      normalizePipeMaterialId(item.materialId),
                      summary.fluid,
                      state.pumpSettings.ashraeVelocityProfile,
                      {
                        maxFrictionRatePaPerM: state.pumpSettings.autoSizeMaxFrictionPaPerM,
                        roughnessOverrideMm: item.roughnessOverrideMm,
                      },
                    );
                    return (
                      <PipeRow
                        item={item}
                        result={res}
                        fluid={summary.fluid}
                        unitSystem={state.unitSystem}
                        siFlowUnit={state.siFlowUnit}
                        siPressureUnit={state.siPressureUnit}
                        colorId={itemColors.pipe}
                        isActive={activeItemId === item.id}
                        isSelected={isSelected}
                        isDragging={isDragging}
                        dragDisabled={dragDisabled}
                        dragDisabledReason={dragDisabledReason}
                        linkPickerState={linkPickerRowState}
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        recommendedNps={recommendedNps}
                        onAutoSize={() => {
                          dispatch({ type: 'AUTO_SIZE_PIPES', itemIds: [item.id] });
                          pushToast(
                            'success',
                            `Auto-sized ${res.effectiveRef} to ${formatPipeSizeLabel(
                              recommendedNps,
                              state.unitSystem,
                              'mm',
                            )}`,
                          );
                        }}
                        onFocus={() => setActiveItemId(item.id)}
                        onToggleSelect={(e) => handleToggleSelect(item.id, e)}
                        onToggleFreeze={() =>
                          dispatch({ type: 'TOGGLE_FREEZE_ITEM', itemId: item.id })
                        }
                        onPickAsLinkParent={() => handleConfirmLinkParent(item.id)}
                        onUpdate={(patch) =>
                          dispatch({ type: 'UPDATE_ITEM', itemId: item.id, patch })
                        }
                        onDuplicate={() => duplicateItemAndFocus(item.id)}
                        onDelete={() => deleteItemAndFocus(item.id)}
                        onMove={(direction) =>
                          dispatch({ type: 'MOVE_ITEM', itemId: item.id, direction })
                        }
                      />
                    );
                  })()}

                  {item.kind === 'FITTING' && res.kind === 'FITTING' && (
                    <FittingItemRow
                      item={item}
                      result={res}
                      parentOptions={allParentOptions}
                      fluid={summary.fluid}
                      unitSystem={state.unitSystem}
                      siFlowUnit={state.siFlowUnit}
                      siPressureUnit={state.siPressureUnit}
                      colorId={itemColors.fitting}
                      parentColorId={
                        res.parentKind === 'EQUIPMENT' ? itemColors.equipment : itemColors.pipe
                      }
                      nestingDepth={nestingDepth}
                      isActive={activeItemId === item.id}
                      isSelected={isSelected}
                      isDragging={isDragging}
                      dragDisabled={dragDisabled}
                      dragDisabledReason={dragDisabledReason}
                      dimmedForLinkPicker={linkPickerActive}
                      canMoveUp={canMoveUp}
                      canMoveDown={canMoveDown}
                      onFocus={() => setActiveItemId(item.id)}
                      onToggleSelect={(e) => handleToggleSelect(item.id, e)}
                      onToggleFreeze={() =>
                        dispatch({ type: 'TOGGLE_FREEZE_ITEM', itemId: item.id })
                      }
                      onFocusParent={scrollToRow}
                      onUpdate={(patch) =>
                        dispatch({ type: 'UPDATE_ITEM', itemId: item.id, patch })
                      }
                      onLinkParent={(parentId) =>
                        dispatch({ type: 'LINK_ITEM', itemId: item.id, parentId })
                      }
                      onUnlink={() => {
                        dispatch({ type: 'UNLINK_ITEM_AFTER_PARENT', itemId: item.id });
                        pushToast(
                          'info',
                          `Unlinked ${item.name || res.effectiveRef} from ${res.parentRef ?? 'parent'}`,
                        );
                      }}
                      onOpenVisualPicker={() => setFittingModal({ initialFitting: item })}
                      onDuplicate={() => duplicateItemAndFocus(item.id)}
                      onDelete={() => deleteItemAndFocus(item.id)}
                      onMove={(direction) =>
                        dispatch({ type: 'MOVE_ITEM', itemId: item.id, direction })
                      }
                    />
                  )}

                  {item.kind === 'EQUIPMENT' && res.kind === 'EQUIPMENT' && (
                    <EquipmentItemRow
                      item={item}
                      result={res}
                      parentOptions={allParentOptions.filter(
                        (opt) => !getSubtreeIds(state.items, item.id).includes(opt.id),
                      )}
                      fluid={summary.fluid}
                      defaultMaterialId={state.defaultMaterialId}
                      unitSystem={state.unitSystem}
                      siFlowUnit={state.siFlowUnit}
                      siPressureUnit={state.siPressureUnit}
                      colorId={itemColors.equipment}
                      parentColorId={
                        res.parentKind === 'EQUIPMENT' ? itemColors.equipment : itemColors.pipe
                      }
                      nestingDepth={nestingDepth}
                      isActive={activeItemId === item.id}
                      isSelected={isSelected}
                      isDragging={isDragging}
                      dragDisabled={dragDisabled}
                      dragDisabledReason={dragDisabledReason}
                      linkPickerState={linkPickerRowState}
                      canMoveUp={canMoveUp}
                      canMoveDown={canMoveDown}
                      onFocus={() => setActiveItemId(item.id)}
                      onToggleSelect={(e) => handleToggleSelect(item.id, e)}
                      onToggleFreeze={() =>
                        dispatch({ type: 'TOGGLE_FREEZE_ITEM', itemId: item.id })
                      }
                      onPickAsLinkParent={() => handleConfirmLinkParent(item.id)}
                      onFocusParent={scrollToRow}
                      onUpdate={(patch) =>
                        dispatch({ type: 'UPDATE_ITEM', itemId: item.id, patch })
                      }
                      onLinkParent={(parentId) =>
                        dispatch({ type: 'LINK_ITEM', itemId: item.id, parentId })
                      }
                      onUnlink={() => {
                        dispatch({ type: 'UNLINK_ITEM_AFTER_PARENT', itemId: item.id });
                        pushToast(
                          'info',
                          `Unlinked ${item.name || res.effectiveRef} from ${res.parentRef ?? 'parent'}`,
                        );
                      }}
                      onOpenHookupKit={(kitId, tag) =>
                        setHookupModal({
                          kitId,
                          tag,
                          defaultParentId: item.id,
                          defaultNps: res.resolvedNps,
                          defaultFlowM3s: res.resolvedFlowM3s,
                          defaultMaterialId: res.resolvedMaterialId ?? state.defaultMaterialId,
                        })
                      }
                      onDuplicate={() => duplicateItemAndFocus(item.id)}
                      onDelete={() => deleteItemAndFocus(item.id)}
                      onMove={(direction) =>
                        dispatch({ type: 'MOVE_ITEM', itemId: item.id, direction })
                      }
                    />
                  )}

                  {showDropAfter && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-1 left-0 right-0 z-20 h-0.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-ring)]"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 4. Bottom Results Summary Panel */}
        <ResultsPanel />

        {/* 5. Quiet Workspace Footer */}
        <AppFooter onOpenAbout={() => setAboutOpen(true)} />
        </main>
      </div>

      {/* Floating Multi-Selection & Live Total ΔP Bar */}
      <SelectionActionBar
        selectedCount={selectedIdsInOrder.length}
        selectedNonDividerCount={selectionMetrics.nonDividerCount}
        selectedFrozenCount={selectionMetrics.frozenCount}
        selectedUnfrozenPipeCount={selectionMetrics.unfrozenPipeIds.length}
        linkableCount={linkableSelectedIds.length}
        canLinkToAnyParent={eligibleLinkParentIds.size > 0}
        isLinkPickerActive={linkPickerActive}
        totalDpPa={selectionMetrics.totalDpPa}
        totalHeadM={selectionMetrics.totalHeadM}
        unitSystem={state.unitSystem}
        siPressureUnit={state.siPressureUnit}
        clipboardCount={clipboardItems.length}
        canMoveUp={selectionMetrics.canMoveUp}
        canMoveDown={selectionMetrics.canMoveDown}
        shouldUnfreezeAll={selectionMetrics.shouldUnfreezeAll}
        onStartLinkPicker={() => setLinkPickerActive(true)}
        onCancelLinkPicker={() => setLinkPickerActive(false)}
        onCopy={handleCopySelected}
        onPaste={handlePasteClipboard}
        onDuplicate={handleDuplicateSelected}
        onMoveUp={() => handleMoveSelected('UP')}
        onMoveDown={() => handleMoveSelected('DOWN')}
        onAutoSizeSelectedPipes={handleAutoSizeSelectedPipes}
        onToggleFreeze={handleToggleFreezeSelected}
        onDelete={handleDeleteSelected}
        onClear={handleClearSelection}
      />

      {/* Modals & Drawers */}
      {fittingModal && (
        <FittingPickerModal
          isOpen
          onClose={() => setFittingModal(null)}
          onSave={(fitting) => {
            if (fittingModal.initialFitting) {
              dispatch({ type: 'UPDATE_ITEM', itemId: fitting.id, patch: fitting });
              pushToast('info', `Updated ${fitting.name}`);
            } else {
              pendingScrollTargetRef.current = { itemId: fitting.id };
              dispatch({
                type: 'ADD_ITEM',
                item: fitting,
                afterId: insertAfterId,
              });
              setActiveItemId(fitting.id);
              pushToast('info', `Added ${fitting.name}`);
            }
            setFittingModal(null);
          }}
          initialFitting={fittingModal.initialFitting}
          parentOptions={allParentOptions}
          defaultParentId={fittingModal.defaultParentId ?? null}
          defaultNps={defaultPipeContext.nps}
          defaultFlowM3s={defaultPipeContext.flowM3s}
          defaultMaterialId={defaultPipeContext.materialId}
          fluid={summary.fluid}
          unitSystem={state.unitSystem}
          siFlowUnit={state.siFlowUnit}
          siPressureUnit={state.siPressureUnit}
        />
      )}

      {equipmentModal && (
        <EquipmentModal
          isOpen
          onClose={() => setEquipmentModal(null)}
          onSave={(item, hookupKit) => {
            if (equipmentModal.initialItem) {
              dispatch({ type: 'UPDATE_ITEM', itemId: item.id, patch: item });
              pushToast('info', `Updated ${item.name}`);
            } else if (hookupKit && hookupKit.items.length > 0) {
              pendingScrollTargetRef.current = { itemId: item.id };
              dispatch({
                type: 'ADD_ITEMS',
                items: [item, ...hookupKit.items],
                afterId: insertAfterId,
              });
              setActiveItemId(item.id);
              pushToast(
                'success',
                `Added ${item.name} + ${hookupKit.kitName} (${hookupKit.items.length} items)`,
              );
            } else {
              pendingScrollTargetRef.current = { itemId: item.id };
              dispatch({
                type: 'ADD_ITEM',
                item,
                afterId: insertAfterId,
              });
              setActiveItemId(item.id);
              pushToast('info', `Added ${item.name}`);
            }
            setEquipmentModal(null);
          }}
          initialItem={equipmentModal.initialItem}
          parentOptions={equipmentModalParentOptions}
          defaultParentId={equipmentModal.defaultParentId ?? null}
          defaultNps={defaultPipeContext.nps}
          defaultFlowM3s={defaultPipeContext.flowM3s}
          defaultMaterialId={defaultPipeContext.materialId}
          fluid={summary.fluid}
          unitSystem={state.unitSystem}
          siFlowUnit={state.siFlowUnit}
          siPressureUnit={state.siPressureUnit}
        />
      )}

      {hookupModal && (
        <HookupKitModal
          isOpen
          onClose={() => setHookupModal(null)}
          initialKitId={hookupModal.kitId}
          initialTag={hookupModal.tag}
          parentOptions={allParentOptions}
          defaultParentId={hookupModal.defaultParentId ?? null}
          defaultNps={hookupModal.defaultNps ?? defaultPipeContext.nps}
          defaultFlowM3s={hookupModal.defaultFlowM3s ?? defaultPipeContext.flowM3s}
          defaultMaterialId={hookupModal.defaultMaterialId ?? defaultPipeContext.materialId}
          unitSystem={state.unitSystem}
          siFlowUnit={state.siFlowUnit}
          onApply={(kitName, items) => {
            if (items[0]) {
              pendingScrollTargetRef.current = { itemId: items[0].id };
            }
            dispatch({
              type: 'ADD_ITEMS',
              items,
              afterId: insertAfterId,
            });
            if (items[0]) setActiveItemId(items[0].id);
            pushToast('success', `Added ${kitName} (${items.length} items)`);
          }}
        />
      )}

      <RiserModal
        isOpen={riserModalOpen}
        onClose={() => setRiserModalOpen(false)}
        defaultFlowM3s={defaultPipeContext.flowM3s}
        defaultNps={defaultPipeContext.nps}
        defaultMaterialId={defaultPipeContext.materialId}
        fluid={summary.fluid}
        ashraeVelocityProfile={state.pumpSettings.ashraeVelocityProfile}
        maxFrictionRatePaPerM={state.pumpSettings.autoSizeMaxFrictionPaPerM ?? null}
        linkParentChildQuantity={state.linkParentChildQuantity}
        unitSystem={state.unitSystem}
        siFlowUnit={state.siFlowUnit}
        siPressureUnit={state.siPressureUnit}
        onGenerate={(items) => {
          if (items[0]) {
            pendingScrollTargetRef.current = { itemId: items[0].id };
          }
          dispatch({ type: 'ADD_ITEMS', items, afterId: insertAfterId });
          if (items[0]) setActiveItemId(items[0].id);
          pushToast('success', `Generated riser (${items.length} rows)`);
        }}
      />

      <PdfExportModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        options={pdfOptions}
        onChangeOptions={setPdfOptions}
        onConfirmExport={(opts) => void handleExportPdfWithOptions(opts)}
        isExporting={isExportingPdf}
      />

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AboutModal isOpen={aboutOpen} onClose={() => setAboutOpen(false)} />
      <ProjectInfoModal isOpen={projectInfoOpen} onClose={() => setProjectInfoOpen(false)} />

      <StandardsDrawer
        isOpen={standardsDrawer.isOpen}
        onClose={() => setStandardsDrawer((prev) => ({ ...prev, isOpen: false }))}
        initialTab={standardsDrawer.tab}
        highlightRefId={standardsDrawer.refId}
        activeReferenceIds={summary.activeReferenceIds}
        unitSystem={state.unitSystem}
        kvCatalog={state.kvCatalog}
      />

      <UnsavedChangesModal
        isOpen={Boolean(pendingLeaveAction)}
        projectName={state.metadata.projectName}
        actionDescription={
          pendingLeaveAction?.kind === 'NEW_PROJECT'
            ? 'starting a new project'
            : pendingLeaveAction?.kind === 'OPEN_PROJECT'
              ? 'opening another project'
              : pendingLeaveAction?.kind === 'LOAD_SAMPLE'
                ? 'loading an example project'
                : 'closing HeadFlow'
        }
        saveLabel={
          pendingLeaveAction?.kind === 'NEW_PROJECT'
            ? 'Save & New Project'
            : pendingLeaveAction?.kind === 'OPEN_PROJECT'
              ? 'Save & Open'
              : pendingLeaveAction?.kind === 'LOAD_SAMPLE'
                ? 'Save & Load Example'
                : 'Save & Close'
        }
        isBusy={isResolvingUnsaved}
        onSaveAndContinue={() => void handleUnsavedSaveAndContinue()}
        onDontSave={handleUnsavedDontSave}
        onCancel={handleUnsavedCancel}
      />

      {/* Floating Drag Preview Badge */}
      <DragPreviewBadge preview={dragPreview} />

      {/* Toast Feedback Stack */}
      {toasts.length > 0 && (
        <div
          className={`pointer-events-none fixed right-4 z-40 flex flex-col items-end gap-2 transition-all ${
            hasSelection ? 'bottom-20' : 'bottom-4'
          }`}
        >
          {toasts.map((t) => {
            const iconColor =
              t.kind === 'success'
                ? 'text-emerald-600 dark:text-emerald-400'
                : t.kind === 'error'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-[var(--accent-primary)]';
            const ringStyle =
              t.kind === 'success'
                ? 'border-emerald-500/25 dark:border-emerald-400/25'
                : t.kind === 'error'
                  ? 'border-rose-500/25 dark:border-rose-400/25'
                  : 'border-[var(--color-border)]';
            const Icon =
              t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? XCircle : Info;
            return (
              <div
                key={t.id}
                className={`apple-sheet animate-apple-sheet-in pointer-events-auto flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium tracking-[-0.01em] text-[var(--color-foreground)] shadow-xl ${ringStyle}`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
                <span>{t.text}</span>
              </div>
            );
          })}
        </div>
      )}

      <PwaUpdateBanner />
    </div>
  );
}

export default function App() {
  return (
    <ProjectProvider>
      <ShortcutsProvider>
        <CalculatorWorkspace />
      </ShortcutsProvider>
    </ProjectProvider>
  );
}
