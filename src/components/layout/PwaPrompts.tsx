import { useCallback, useEffect, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'manual';

let capturedInstallPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    capturedInstallPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    capturedInstallPrompt = null;
    capturedInstalled = true;
    notifyListeners();
  });
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    '__TAURI_INTERNALS__' in window ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Tracks browser PWA install availability via `beforeinstallprompt` and `appinstalled`.
 */
export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedInstallPrompt,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(
    () => capturedInstalled || checkIsStandalone(),
  );

  useEffect(() => {
    const sync = () => {
      setDeferredPrompt(capturedInstallPrompt);
      setIsInstalled(capturedInstalled || checkIsStandalone());
    };
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<PwaInstallOutcome> => {
    const promptEvent = deferredPrompt ?? capturedInstallPrompt;
    if (!promptEvent) {
      return 'manual';
    }
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      capturedInstallPrompt = null;
      capturedInstalled = true;
      notifyListeners();
      return 'accepted';
    }
    return 'dismissed';
  }, [deferredPrompt]);

  return {
    canInstall: !isInstalled,
    hasNativePrompt: Boolean(deferredPrompt),
    isInstalled,
    promptInstall,
  };
}

/**
 * Optional non-blocking update banner shown when a new Service Worker version is ready
 * in browser/PWA mode. Disabled inside Tauri desktop so WebView2 never caches stale bundles.
 */
function WebPwaUpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-[var(--color-border)] bg-[var(--surface-glass)] p-3.5 text-[var(--color-foreground)] shadow-[0_14px_38px_rgba(0,0,0,0.18)] backdrop-blur-2xl backdrop-saturate-180 dark:shadow-[0_16px_44px_rgba(0,0,0,0.65)]"
    >
      <div className="flex items-start gap-2.5">
        <div className="theme-accent-pill mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
          <RefreshCw className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-[var(--color-foreground)]">
            Update available
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted)]">
            A newer version of HeadFlow is ready. Reload to update or continue working.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              className="theme-accent-btn cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition active:brightness-95"
            >
              Update Now
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="cursor-pointer rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:bg-[var(--color-surface-elevated)]"
            >
              Later
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Dismiss update notification"
          className="cursor-pointer rounded-full p-1 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function PwaUpdateBanner() {
  if (typeof window !== 'undefined' && isTauri()) {
    return null;
  }
  return <WebPwaUpdateBanner />;
}
