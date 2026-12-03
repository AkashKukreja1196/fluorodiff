import React from 'react';
import type { WorkbenchTheme } from '../state/workbenchStore';

export interface TopForensicBarProps {
  theme: WorkbenchTheme;
  blockingCount: number;
  prUrl: string;
  prLoading: boolean;
  onToggleTheme: () => void;
  onChangePrUrl: (url: string) => void;
  onSubmitPrScan: (e: React.FormEvent) => void;
  onOpenImport: () => void;
}

export const TopForensicBar: React.FC<TopForensicBarProps> = ({
  theme,
  blockingCount,
  prUrl,
  prLoading,
  onToggleTheme,
  onChangePrUrl,
  onSubmitPrScan,
  onOpenImport,
}) => {
  const isUv = theme === 'uv';
  const showRevealPrompt = !isUv && blockingCount > 0;

  return (
    <header className="top-forensic-bar">
      <div className="bar-group bar-group-primary">
        <div className="brand-mark">
          <svg
            className="brand-prism"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M8 1.75L14.25 12.75H1.75L8 1.75Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="8" cy="9.5" r="1.6" fill="currentColor" />
          </svg>
          <span>FluoroDiff</span>
        </div>

        <form className="pr-url-form" onSubmit={onSubmitPrScan}>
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

      <div className="bar-group bar-group-actions">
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
          <span>
            {isUv
              ? `Darkroom · ${blockingCount} exposed`
              : showRevealPrompt
                ? `Expose ${blockingCount} hidden defect${blockingCount === 1 ? '' : 's'}`
                : 'Blacklight'}
          </span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onOpenImport}
          title="Import local FluoroReport JSON (100% client-side)"
        >
          Import JSON
        </button>
      </div>
    </header>
  );
};
