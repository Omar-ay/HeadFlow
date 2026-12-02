import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { GripVertical } from 'lucide-react';
import type { WorkspaceItem } from '../../types';
import {
  buildDragSessionMeta,
  computeAutoScrollVelocity,
  computeReorderTargetIndex,
  findDropRowAtY,
  isDragHandleElement,
  isInteractiveRowElement,
  resolveValidDropTarget,
  type DragSessionMeta,
  type DropTargetState,
  type RowRect,
  type WorkspaceHierarchy,
} from './dragReorderUtils';

const DRAG_ACTIVATION_THRESHOLD_PX = 5;
const DEFAULT_STICKY_HEADER_BOTTOM_PX = 96;
const DEFAULT_STICKY_HEADER_SELECTOR = '[data-sticky-header="true"]';
const WORKSPACE_SCROLL_SELECTOR = '[data-workspace-scroll="true"]';
const ROW_SELECTOR = '[data-workspace-row-id]';

function getWorkspaceScrollElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>(WORKSPACE_SCROLL_SELECTOR);
}

export interface DragPreviewState {
  label: string;
  count: number;
  clientX: number;
  clientY: number;
  isValidDrop: boolean;
}

export interface UsePointerRowDragOptions {
  items: readonly WorkspaceItem[];
  hierarchy: WorkspaceHierarchy;
  selectedIds: ReadonlySet<string> | readonly string[];
  selectedIdsInOrder?: readonly string[];
  disabled?: boolean;
  containerRef?: RefObject<HTMLElement | null>;
  stickyHeaderSelector?: string;
  bottomObstacleHeight?: number;
  getItemLabel?: (item: WorkspaceItem) => string;
  onReorder: (itemIds: string[], targetIndex: number) => void;
}

export interface UsePointerRowDragResult {
  draggedIds: string[];
  dropTarget: DropTargetState | null;
  isDragging: boolean;
  dragPreview: DragPreviewState | null;
  handlePointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  cancelDrag: () => void;
}

interface InternalDragSession {
  pointerId: number;
  rowElement: HTMLElement;
  rowId: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  active: boolean;
  dragMeta: DragSessionMeta | null;
  dropTarget: DropTargetState | null;
  previewLabel: string;
  previewCount: number;
  rafId: number | null;
  lastFrameTime: number | null;
  needsHitTest: boolean;
  prevBodyCursor: string;
  prevBodyUserSelect: string;
  hasCapturedPointer: boolean;
}

function defaultItemLabel(item: WorkspaceItem): string {
  switch (item.kind) {
    case 'DIVIDER':
      return item.title.trim() || 'Section Divider';
    case 'PIPE':
      return item.name.trim() || item.refName.trim() || 'Pipe Run';
    case 'FITTING':
      return item.name.trim() || item.refName.trim() || 'Fitting';
    case 'EQUIPMENT':
      return item.name.trim() || item.refName.trim() || 'Equipment';
  }
}

function sameDropTarget(a: DropTargetState | null, b: DropTargetState | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.itemId === b.itemId && a.position === b.position;
}

function collectRowRects(): RowRect[] {
  const rects: RowRect[] = [];
  const elements = document.querySelectorAll<HTMLElement>(ROW_SELECTOR);
  for (const el of elements) {
    const id = el.getAttribute('data-workspace-row-id');
    if (!id) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) continue;
    rects.push({ id, top: rect.top, bottom: rect.bottom });
  }
  return rects;
}

/**
 * Pointer-events row drag-and-drop hook supporting 5px movement threshold,
 * locked parent-child drop validation, native wheel/trackpad scrolling during
 * drag, and delta-time-normalized edge auto-scrolling.
 */
export function usePointerRowDrag({
  items,
  hierarchy,
  selectedIds,
  selectedIdsInOrder,
  disabled = false,
  containerRef,
  stickyHeaderSelector = DEFAULT_STICKY_HEADER_SELECTOR,
  bottomObstacleHeight = 0,
  getItemLabel = defaultItemLabel,
  onReorder,
}: UsePointerRowDragOptions): UsePointerRowDragResult {
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const hierarchyRef = useRef(hierarchy);
  hierarchyRef.current = hierarchy;

  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  const selectedOrderRef = useRef(selectedIdsInOrder);
  selectedOrderRef.current = selectedIdsInOrder;

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const stickySelectorRef = useRef(stickyHeaderSelector);
  stickySelectorRef.current = stickyHeaderSelector;

  const bottomObstacleRef = useRef(bottomObstacleHeight);
  bottomObstacleRef.current = bottomObstacleHeight;

  const getItemLabelRef = useRef(getItemLabel);
  getItemLabelRef.current = getItemLabel;

  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const sessionRef = useRef<InternalDragSession | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

  const evaluateDropAtY = useCallback((clientY: number, session: InternalDragSession) => {
    const meta = session.dragMeta;
    if (!meta || meta.rawIds.length === 0) {
      session.dropTarget = null;
      setDropTarget((prev) => (prev ? null : prev));
      return null;
    }

    const rowRects = collectRowRects();
    const hit = findDropRowAtY(clientY, rowRects);
    const resolved = hit
      ? resolveValidDropTarget(
          meta,
          hit.targetId,
          hit.position === 'before',
          hierarchyRef.current,
        )
      : null;

    session.dropTarget = resolved;
    setDropTarget((prev) => (sameDropTarget(prev, resolved) ? prev : resolved));
    setDragPreview((prev) =>
      prev
        ? prev.isValidDrop === Boolean(resolved)
          ? prev
          : { ...prev, isValidDrop: Boolean(resolved) }
        : prev,
    );
    return resolved;
  }, []);

  const teardownSession = useCallback(() => {
    if (cleanupListenersRef.current) {
      cleanupListenersRef.current();
      cleanupListenersRef.current = null;
    }

    const session = sessionRef.current;
    sessionRef.current = null;

    if (session) {
      if (session.rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(session.rafId);
      }
      if (session.active && typeof document !== 'undefined') {
        document.body.style.cursor = session.prevBodyCursor;
        document.body.style.userSelect = session.prevBodyUserSelect;
      }
      if (session.hasCapturedPointer) {
        try {
          if (session.rowElement.hasPointerCapture(session.pointerId)) {
            session.rowElement.releasePointerCapture(session.pointerId);
          }
        } catch {
          // Pointer capture may already be released by the browser
        }
      }
    }

    setDraggedIds((prev) => (prev.length === 0 ? prev : []));
    setDropTarget((prev) => (prev === null ? prev : null));
    setDragPreview((prev) => (prev === null ? prev : null));
  }, []);

  const cancelDrag = useCallback(() => {
    teardownSession();
  }, [teardownSession]);

  const startSessionFromPointerDown = useCallback(
    (nativeEvent: PointerEvent) => {
      if (disabledRef.current) return;
      if (nativeEvent.pointerType === 'mouse' && nativeEvent.button !== 0) return;

      const target = nativeEvent.target;
      if (!(target instanceof Element)) return;

      const rowEl = target.closest<HTMLElement>(ROW_SELECTOR);
      if (!rowEl) return;

      const rowId = rowEl.getAttribute('data-workspace-row-id');
      if (!rowId) return;

      const onDragHandle = isDragHandleElement(target);
      if (!onDragHandle && isInteractiveRowElement(target)) {
        return;
      }

      // Clean up any stale session before starting a new one
      teardownSession();

      const session: InternalDragSession = {
        pointerId: nativeEvent.pointerId,
        rowElement: rowEl,
        rowId,
        startX: nativeEvent.clientX,
        startY: nativeEvent.clientY,
        lastX: nativeEvent.clientX,
        lastY: nativeEvent.clientY,
        active: false,
        dragMeta: null,
        dropTarget: null,
        previewLabel: '',
        previewCount: 1,
        rafId: null,
        lastFrameTime: null,
        needsHitTest: false,
        prevBodyCursor: '',
        prevBodyUserSelect: '',
        hasCapturedPointer: false,
      };
      sessionRef.current = session;

      const tickAutoScroll = (now: number) => {
        const cur = sessionRef.current;
        if (!cur || !cur.active) return;

        const rawDt = cur.lastFrameTime === null ? 16.67 : now - cur.lastFrameTime;
        cur.lastFrameTime = now;
        const clampedDt = Math.min(64, Math.max(1, rawDt));
        const dtRatio = clampedDt / 16.67;

        const scrollEl = getWorkspaceScrollElement();
        if (scrollEl) {
          const rect = scrollEl.getBoundingClientRect();
          const speed = computeAutoScrollVelocity(
            cur.lastY,
            rect.bottom,
            rect.top,
            bottomObstacleRef.current,
          );

          if (speed !== 0) {
            const prevScrollTop = scrollEl.scrollTop;
            scrollEl.scrollTop += speed * dtRatio;
            if (scrollEl.scrollTop !== prevScrollTop) {
              cur.needsHitTest = true;
            }
          }
        } else {
          const stickyEl = document.querySelector<HTMLElement>(stickySelectorRef.current);
          const stickyBottom = stickyEl
            ? stickyEl.getBoundingClientRect().bottom
            : DEFAULT_STICKY_HEADER_BOTTOM_PX;

          const speed = computeAutoScrollVelocity(
            cur.lastY,
            window.innerHeight,
            stickyBottom,
            bottomObstacleRef.current,
          );

          if (speed !== 0) {
            const prevScrollY = window.scrollY;
            window.scrollBy(0, speed * dtRatio);
            if (window.scrollY !== prevScrollY) {
              cur.needsHitTest = true;
            }
          }
        }

        if (cur.needsHitTest) {
          cur.needsHitTest = false;
          evaluateDropAtY(cur.lastY, cur);
        }

        cur.rafId = window.requestAnimationFrame(tickAutoScroll);
      };

      const activateDrag = (cur: InternalDragSession, moveEvent: PointerEvent) => {
        const currentItems = itemsRef.current;
        const sel = selectedIdsRef.current;
        const isRowSelected = Array.isArray(sel)
          ? sel.includes(cur.rowId)
          : (sel as ReadonlySet<string>).has(cur.rowId);

        let rawIds: string[];
        if (isRowSelected) {
          if (selectedOrderRef.current && selectedOrderRef.current.length > 0) {
            rawIds = [...selectedOrderRef.current];
          } else {
            const selSet = Array.isArray(sel) ? new Set(sel) : (sel as ReadonlySet<string>);
            rawIds = currentItems.filter((it) => selSet.has(it.id)).map((it) => it.id);
          }
        } else {
          rawIds = [cur.rowId];
        }

        const dragMeta = buildDragSessionMeta(
          currentItems,
          rawIds,
          hierarchyRef.current,
        );
        if (dragMeta.rawIds.length === 0) {
          teardownSession();
          return false;
        }

        const firstItem = currentItems.find((it) => it.id === dragMeta.rawIds[0]);
        cur.previewLabel = firstItem ? getItemLabelRef.current(firstItem) : 'Row';
        cur.previewCount = dragMeta.rawIds.length;
        cur.dragMeta = dragMeta;
        cur.active = true;

        cur.prevBodyCursor = document.body.style.cursor;
        cur.prevBodyUserSelect = document.body.style.userSelect;
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
        window.getSelection()?.removeAllRanges();

        try {
          cur.rowElement.setPointerCapture(cur.pointerId);
          cur.hasCapturedPointer = true;
        } catch {
          cur.hasCapturedPointer = false;
        }

        setDraggedIds(Array.from(dragMeta.expandedSet));
        setDragPreview({
          label: cur.previewLabel,
          count: cur.previewCount,
          clientX: moveEvent.clientX,
          clientY: moveEvent.clientY,
          isValidDrop: false,
        });

        evaluateDropAtY(moveEvent.clientY, cur);
        cur.lastFrameTime = null;
        cur.rafId = window.requestAnimationFrame(tickAutoScroll);
        return true;
      };

      const onWindowPointerMove = (moveEvent: PointerEvent) => {
        const cur = sessionRef.current;
        if (!cur || moveEvent.pointerId !== cur.pointerId) return;

        cur.lastX = moveEvent.clientX;
        cur.lastY = moveEvent.clientY;

        if (!cur.active) {
          const dx = moveEvent.clientX - cur.startX;
          const dy = moveEvent.clientY - cur.startY;
          if (Math.hypot(dx, dy) < DRAG_ACTIVATION_THRESHOLD_PX) {
            return;
          }
          if (!activateDrag(cur, moveEvent)) {
            return;
          }
        }

        moveEvent.preventDefault();
        setDragPreview((prev) =>
          prev
            ? {
                ...prev,
                clientX: moveEvent.clientX,
                clientY: moveEvent.clientY,
              }
            : prev,
        );
        evaluateDropAtY(moveEvent.clientY, cur);
      };

      const onWindowScroll = () => {
        const cur = sessionRef.current;
        if (!cur || !cur.active) return;
        evaluateDropAtY(cur.lastY, cur);
      };

      const onWindowPointerUp = (upEvent: PointerEvent) => {
        const cur = sessionRef.current;
        if (!cur || upEvent.pointerId !== cur.pointerId) return;

        if (cur.active && cur.dragMeta) {
          const finalResolved = evaluateDropAtY(upEvent.clientY, cur);
          if (finalResolved) {
            const targetIndex = computeReorderTargetIndex(
              itemsRef.current,
              cur.dragMeta.rawIds,
              finalResolved,
            );
            if (targetIndex !== null) {
              onReorderRef.current(cur.dragMeta.rawIds, targetIndex);
            }
          }
        }

        teardownSession();
      };

      const onWindowPointerCancel = (cancelEvent: PointerEvent) => {
        const cur = sessionRef.current;
        if (!cur || cancelEvent.pointerId !== cur.pointerId) return;
        teardownSession();
      };

      const onWindowKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== 'Escape') return;
        const cur = sessionRef.current;
        if (!cur) return;
        if (cur.active) {
          keyEvent.preventDefault();
          keyEvent.stopPropagation();
        }
        teardownSession();
      };

      const onWindowBlur = () => {
        if (sessionRef.current) {
          teardownSession();
        }
      };

      const scrollEl = getWorkspaceScrollElement();
      window.addEventListener('pointermove', onWindowPointerMove);
      window.addEventListener('pointerup', onWindowPointerUp);
      window.addEventListener('pointercancel', onWindowPointerCancel);
      window.addEventListener('scroll', onWindowScroll, { passive: true });
      scrollEl?.addEventListener('scroll', onWindowScroll, { passive: true });
      window.addEventListener('keydown', onWindowKeyDown, true);
      window.addEventListener('blur', onWindowBlur);

      cleanupListenersRef.current = () => {
        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', onWindowPointerUp);
        window.removeEventListener('pointercancel', onWindowPointerCancel);
        window.removeEventListener('scroll', onWindowScroll);
        scrollEl?.removeEventListener('scroll', onWindowScroll);
        window.removeEventListener('keydown', onWindowKeyDown, true);
        window.removeEventListener('blur', onWindowBlur);
      };
    },
    [evaluateDropAtY, teardownSession],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      startSessionFromPointerDown(event.nativeEvent);
    },
    [startSessionFromPointerDown],
  );

  // Optional containerRef binding for callers that prefer ref-based attachment
  useEffect(() => {
    const el = containerRef?.current;
    if (!el) return;

    const listener = (e: PointerEvent) => {
      startSessionFromPointerDown(e);
    };
    el.addEventListener('pointerdown', listener);
    return () => {
      el.removeEventListener('pointerdown', listener);
    };
  }, [containerRef, startSessionFromPointerDown]);

  // Abort any in-flight drag immediately if disabled turns true
  useEffect(() => {
    if (disabled && sessionRef.current) {
      teardownSession();
    }
  }, [disabled, teardownSession]);

  // Clean up listeners, rAF, and body styles on unmount
  useEffect(() => {
    return () => {
      teardownSession();
    };
  }, [teardownSession]);

  return {
    draggedIds,
    dropTarget,
    isDragging: dragPreview !== null,
    dragPreview,
    handlePointerDown,
    cancelDrag,
  };
}

export interface DragPreviewBadgeProps {
  preview: DragPreviewState | null;
}

/**
 * Fixed floating preview badge tracking the pointer during an active row drag.
 */
export function DragPreviewBadge({ preview }: DragPreviewBadgeProps) {
  if (!preview) return null;

  const badgeTone = preview.isValidDrop
    ? 'border-black/[0.08] ring-1 ring-[#0071E3]/40 bg-white/92 text-[#1D1D1F] dark:border-white/[0.12] dark:ring-[#0A84FF]/45 dark:bg-[#1C1C1E]/92 dark:text-[#F5F5F7]'
    : 'border-amber-400/75 ring-1 ring-amber-400/30 bg-white/92 text-[#1D1D1F] dark:border-amber-500/60 dark:ring-amber-400/30 dark:bg-[#1C1C1E]/92 dark:text-[#F5F5F7]';

  const countPill =
    preview.count > 1
      ? createElement(
          'span',
          {
            className:
              'eng-num inline-flex items-center rounded-full bg-[#0071E3] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#0A84FF] dark:text-white',
          },
          `${preview.count} items`,
        )
      : null;

  return createElement(
    'div',
    {
      'aria-hidden': 'true',
      style: {
        left: `${preview.clientX + 14}px`,
        top: `${preview.clientY + 14}px`,
      },
      className: `pointer-events-none fixed z-50 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-2xl backdrop-blur-xl ${badgeTone}`,
    },
    createElement(GripVertical, {
      className: 'h-3.5 w-3.5 shrink-0 text-[#8E8E93] dark:text-[#8E8E93]',
    }),
    createElement(
      'span',
      { className: 'max-w-[220px] truncate' },
      preview.label,
    ),
    countPill,
  );
}
