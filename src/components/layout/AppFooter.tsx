import { APP_INFO } from '../../data';

export interface AppFooterProps {
  onOpenAbout: () => void;
}

export function AppFooter({ onOpenAbout }: AppFooterProps) {
  return (
    <footer className="mt-10 border-t border-[var(--color-border)] pt-5 text-[11px] text-[var(--color-muted)]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="tracking-[-0.01em]">
          <span className="font-semibold text-[var(--color-foreground)]">
            {APP_INFO.name}
          </span>{' '}
          <span className="eng-num">v{APP_INFO.version}</span> · © {APP_INFO.copyrightYear}{' '}
          {APP_INFO.copyrightHolder} · {APP_INFO.license}
        </p>

        <nav aria-label="Footer Links" className="flex flex-wrap items-center gap-4">
          <a
            href={APP_INFO.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-[var(--color-foreground)] hover:underline"
          >
            GitHub
          </a>
          <a
            href={APP_INFO.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-[var(--color-foreground)] hover:underline"
          >
            LinkedIn
          </a>
          <a
            href={`mailto:${APP_INFO.email}`}
            className="transition hover:text-[var(--color-foreground)] hover:underline"
          >
            Contact
          </a>
          <button
            type="button"
            onClick={onOpenAbout}
            className="cursor-pointer transition hover:text-[var(--color-foreground)] hover:underline"
          >
            About
          </button>
        </nav>
      </div>

      <p className="mt-2 text-[10px] leading-relaxed text-[var(--color-muted)] opacity-80">
        For preliminary engineering assistance only. Verify final pump selection against manufacturer submittals and project specifications.
      </p>
    </footer>
  );
}
