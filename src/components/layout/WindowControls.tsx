import { useCallback, useEffect, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

export interface DesktopWindowState {
  isDesktop: boolean;
  isMaximized: boolean;
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
  destroy: () => void;
  startDragging: () => void;
}

/**
 * Provides Tauri v2 desktop window state and caption actions when running inside
 * the native desktop shell. Stays a safe no-op in regular web browsers and Vitest.
 */
export function useDesktopWindow(): DesktopWindowState {
  const isDesktop = typeof window !== 'undefined' && isTauri();
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;

    let active = true;
    let unlisten: (() => void) | undefined;
    const appWindow = getCurrentWindow();

    void appWindow
      .isMaximized()
      .then((maximized) => {
        if (active) setIsMaximized(maximized);
      })
      .catch(() => {});

    void appWindow
      .onResized(() => {
        void appWindow
          .isMaximized()
          .then((maximized) => {
            if (active) setIsMaximized(maximized);
          })
          .catch(() => {});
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
  }, [isDesktop]);

  const minimize = useCallback(() => {
    if (!isDesktop) return;
    void getCurrentWindow().minimize().catch(() => {});
  }, [isDesktop]);

  const toggleMaximize = useCallback(() => {
    if (!isDesktop) return;
    void getCurrentWindow().toggleMaximize().catch(() => {});
  }, [isDesktop]);

  const close = useCallback(() => {
    if (!isDesktop) return;
    void getCurrentWindow().close().catch(() => {});
  }, [isDesktop]);

  const destroy = useCallback(() => {
    if (!isDesktop) return;
    void getCurrentWindow().destroy().catch(() => {});
  }, [isDesktop]);

  const startDragging = useCallback(() => {
    if (!isDesktop) return;
    void getCurrentWindow().startDragging().catch(() => {});
  }, [isDesktop]);

  return {
    isDesktop,
    isMaximized,
    minimize,
    toggleMaximize,
    close,
    destroy,
    startDragging,
  };
}

export interface WindowControlsProps {
  isMaximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onRequestClose?: () => void;
}

const CAPTION_BUTTON_BASE =
  'inline-flex h-full w-[46px] cursor-pointer items-center justify-center text-[var(--header-fg)]/75 transition-colors hover:bg-[var(--header-pill-hover)] hover:text-[var(--header-fg)] active:bg-[var(--header-pill-active-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--header-fg)]/45';

/**
 * Flush right-edge Windows-style caption buttons (Minimize, Maximize/Restore, Close)
 * integrated directly into the HeadFlow header bar.
 */
export function WindowControls({
  isMaximized,
  onMinimize,
  onToggleMaximize,
  onClose,
  onRequestClose,
}: WindowControlsProps) {
  return (
    <div className="flex h-full shrink-0 items-stretch" data-no-drag="true">
      <span aria-hidden="true" className="my-auto h-4 w-px shrink-0 bg-[var(--header-border)]" />

      <button
        type="button"
        onClick={onMinimize}
        aria-label="Minimize"
        title="Minimize"
        className={CAPTION_BUTTON_BASE}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M1.75 6H10.25" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
        </svg>
      </button>

      <button
        type="button"
        onClick={onToggleMaximize}
        aria-label={isMaximized ? 'Restore Down' : 'Maximize'}
        title={isMaximized ? 'Restore Down' : 'Maximize'}
        className={CAPTION_BUTTON_BASE}
      >
        {isMaximized ? (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <rect x="1.75" y="3.5" width="6.75" height="6.75" rx="1.35" stroke="currentColor" strokeWidth="1.15" />
            <path
              d="M3.75 3.5V2.9C3.75 2.26 4.26 1.75 4.9 1.75H9.1C9.74 1.75 10.25 2.26 10.25 2.9V7.1C10.25 7.74 9.74 8.25 9.1 8.25H8.5"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="8" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.15" />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={onRequestClose ?? onClose}
        aria-label="Close"
        title="Close"
        className="inline-flex h-full w-[46px] cursor-pointer items-center justify-center text-[var(--header-fg)]/75 transition-colors hover:bg-[#E81123] hover:text-white active:bg-[#C50F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M2.25 2.25L9.75 9.75M9.75 2.25L2.25 9.75" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
