import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink, Mail, X } from 'lucide-react';
import { APP_INFO } from '../../data';
import { HeadFlowLogo } from '../common';
import { ShineBorder } from '../magicui';

export interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function GitHubIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
    >
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

export function AboutModal({ isOpen, onClose }: AboutModalProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setCopiedEmail(false);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(APP_INFO.email);
      setCopiedEmail(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedEmail(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts; mailto link remains clickable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-modal-title"
        className="apple-sheet animate-apple-sheet-in relative flex w-full max-w-md flex-col overflow-hidden rounded-[24px]"
      >
        <ShineBorder
          borderWidth={1.25}
          duration={14}
          shineColor={['var(--accent-primary)', 'var(--accent-secondary)', 'var(--accent-primary)']}
          className="z-20 opacity-75"
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <h2
            id="about-modal-title"
            className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
          >
            About
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About dialog"
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-5">
          {/* 1. Brand Header Block */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <HeadFlowLogo size={36} showWordmark />
              <span className="theme-accent-pill eng-num rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                Version {APP_INFO.version}
              </span>
            </div>
            <p className="text-xs text-[var(--color-muted)]">
              {APP_INFO.tagline}
            </p>
          </div>

          {/* 2. Apple-Style Grouped Author & Links Card */}
          <div className="divide-y divide-[var(--color-border)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[11px] font-medium text-[var(--color-muted)]">
                Author
              </span>
              <p className="text-xs font-semibold text-[var(--color-foreground)]">
                Made by {APP_INFO.author}
              </p>
            </div>

            {/* Email Row */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <a
                href={`mailto:${APP_INFO.email}`}
                className="eng-num theme-accent-text inline-flex min-w-0 items-center gap-2 text-xs transition hover:underline"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                <span className="truncate">{APP_INFO.email}</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopyEmail()}
                aria-label="Copy email address"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-foreground)] shadow-2xs transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)]"
              >
                {copiedEmail ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-[var(--color-muted)]" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            {/* Social Hyperlinks Row */}
            <div className="flex flex-wrap items-center gap-2 p-2.5">
              <a
                href={APP_INFO.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-foreground)] shadow-2xs transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_4%,transparent)]"
              >
                <GitHubIcon />
                <span>GitHub</span>
                <ExternalLink className="h-3 w-3 opacity-55" />
              </a>

              <a
                href={APP_INFO.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="theme-accent-text inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold shadow-2xs transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
              >
                <LinkedInIcon />
                <span>LinkedIn</span>
                <ExternalLink className="h-3 w-3 opacity-55" />
              </a>
            </div>
          </div>

          {/* 3. Engineering Disclaimer Notice */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[var(--color-foreground)]">
              <AlertCircle className="theme-accent-text h-3.5 w-3.5 shrink-0" />
              <span>Engineering Disclaimer</span>
            </div>
            <p>{APP_INFO.disclaimer}</p>
          </div>

          {/* 4. Copyright & Open-Source License */}
          <p className="text-center text-[11px] text-[var(--color-muted)]">
            © {APP_INFO.copyrightYear} {APP_INFO.copyrightHolder} · Open-source under the {APP_INFO.license}
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="theme-accent-btn cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
