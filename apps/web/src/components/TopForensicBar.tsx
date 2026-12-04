import React, { useEffect, useRef, useState } from 'react';
import type { WorkbenchTheme } from '../state/workbenchStore';

export interface TopForensicBarProps {
  theme: WorkbenchTheme;
  blockingCount: number;
  prUrl: string;
  prLoading: boolean;
  isHomeView?: boolean;
  onToggleTheme: () => void;
  onChangePrUrl: (url: string) => void;
  onSubmitPrScan: (e: React.FormEvent) => void;
  onScanDemoPr?: () => void;
  onOpenImport: () => void;
  onReturnHome?: () => void;
}

export const TopForensicBar: React.FC<TopForensicBarProps> = ({
  theme,
  blockingCount,
  prUrl,
  prLoading,
  isHomeView = false,
  onToggleTheme,
  onChangePrUrl,
  onSubmitPrScan,
  onScanDemoPr,
  onOpenImport,
  onReturnHome,
}) => {
  const isUv = theme === 'uv';
  const showRevealPrompt = !isUv && blockingCount > 0;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileMenuOpen(false);
        menuToggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleMobileSubmit = (e: React.FormEvent): void => {
    setMobileMenuOpen(false);
    onSubmitPrScan(e);
  };

  const brandContent = (
    <>
      <svg className="brand-prism" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 1.75L14.25 12.75H1.75L8 1.75Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="9.5" r="1.6" fill="currentColor" />
      </svg>
      <span>FluoroDiff</span>
    </>
  );

  return (
    <header className="top-forensic-bar">
      <div className="top-bar-row">
        <div className="bar-group bar-group-primary">
          {!isHomeView && onReturnHome ? (
            <button
              type="button"
              className="brand-mark brand-mark-btn"
              onClick={onReturnHome}
              title="Return to FluoroDiff homepage"
            >
              {brandContent}
            </button>
          ) : (
            <div className="brand-mark">{brandContent}</div>
          )}

          <form className="pr-url-form desktop-only-form" onSubmit={onSubmitPrScan}>
            <label htmlFor="pr-url-input" className="sr-only">
              Public GitHub PR URL
            </label>
            <input
              id="pr-url-input"
              name="prUrl"
              type="url"
              className="pr-url-input"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://github.com/owner/repo/pull/1…"
              value={prUrl}
              onChange={(e) => onChangePrUrl(e.target.value)}
              required
            />
            <button
              type="submit"
              className="btn btn-scan-submit"
              disabled={prLoading || !prUrl.trim()}
            >
              {prLoading ? 'Scanning…' : 'Scan PR'}
            </button>
          </form>
        </div>

        <nav className="bar-group bar-group-actions" aria-label="Primary actions">
          <button
            id="uv-toggle-btn"
            type="button"
            role="switch"
            aria-checked={isUv}
            aria-keyshortcuts="b"
            className={`btn btn-uv-toggle ${showRevealPrompt ? 'btn-uv-prompt' : ''}`}
            onClick={onToggleTheme}
            title="Toggle Sunlit / Ultraviolet Darkroom (Shortcut: B)"
          >
            <kbd className="kbd-badge" aria-hidden="true">
              B
            </kbd>
            <span className="lamp-filament" aria-hidden="true" />
            <span className="uv-toggle-label">
              {isUv
                ? isHomeView
                  ? 'Darkroom active'
                  : `Darkroom · ${blockingCount} exposed`
                : showRevealPrompt
                  ? `Expose ${blockingCount} hidden defect${blockingCount === 1 ? '' : 's'}`
                  : 'Blacklight'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-ghost desktop-only-action"
            onClick={onOpenImport}
            title="Import local FluoroReport JSON (100% client-side)"
          >
            Import JSON
          </button>

          <a
            href="https://github.com/AkashKukreja1196/fluorodiff"
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost desktop-only-action"
          >
            GitHub
          </a>

          <button
            ref={menuToggleRef}
            type="button"
            className="btn btn-ghost mobile-menu-btn"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => {
              setMobileMenuOpen((prev) => {
                const next = !prev;
                if (next) {
                  setTimeout(() => mobileInputRef.current?.focus(), 0);
                }
                return next;
              });
            }}
          >
            {mobileMenuOpen ? (
              <svg className="btn-icon" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path
                  d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg className="btn-icon" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path
                  d="M3 5H15M3 9H15M3 13H15"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </nav>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          className="mobile-nav-drawer"
          role="region"
          aria-label="Mobile navigation menu"
        >
          <form className="pr-url-form mobile-pr-form" onSubmit={handleMobileSubmit}>
            <label htmlFor="mobile-pr-url-input" className="mobile-field-label">
              Scan any public GitHub PR
            </label>
            <div className="mobile-pr-input-row">
              <input
                ref={mobileInputRef}
                id="mobile-pr-url-input"
                name="mobilePrUrl"
                type="url"
                className="pr-url-input"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://github.com/owner/repo/pull/1…"
                value={prUrl}
                onChange={(e) => onChangePrUrl(e.target.value)}
                required
              />
              <button
                type="submit"
                className="btn btn-scan-submit"
                disabled={prLoading || !prUrl.trim()}
              >
                {prLoading ? 'Scanning…' : 'Scan PR'}
              </button>
            </div>
          </form>

          <div className="mobile-nav-actions">
            {onScanDemoPr && (
              <button
                type="button"
                className="btn btn-primary-demo mobile-nav-action-btn"
                disabled={prLoading}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onScanDemoPr();
                }}
              >
                {prLoading ? 'Scanning Real PR #1…' : 'Scan Real Green-CI PR #1'}
              </button>
            )}
            <button
              type="button"
              className="btn mobile-nav-action-btn"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenImport();
              }}
            >
              Import Local FluoroReport.json
            </button>
            <a
              href="https://github.com/AkashKukreja1196/fluorodiff"
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost mobile-nav-action-btn"
              onClick={() => setMobileMenuOpen(false)}
            >
              View Source on GitHub
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
