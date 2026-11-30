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
      <div className="bar-group">
        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true" />
          <span>FluoroDiff</span>
        </div>

        <form className="pr-url-form" onSubmit={onSubmitPrScan}>
          <label htmlFor="pr-url-input" className="sr-only">
            Public GitHub PR URL
          </label>
          <input
            id="pr-url-input"
            type="url"
            className="pr-url-input"
            placeholder="https://github.com/owner/repo/pull/123"
            value={prUrl}
            onChange={(e) => onChangePrUrl(e.target.value)}
            required
          />
          <button type="submit" className="btn" disabled={prLoading || !prUrl.trim()}>
            {prLoading ? 'Scanning…' : 'Scan Public PR'}
          </button>
        </form>
      </div>

      <div className="bar-group">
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
          <span className="kbd-badge" aria-hidden="true">
            B
          </span>
          <span>
            {isUv
              ? `Ultraviolet Darkroom · ${blockingCount} exposed`
              : showRevealPrompt
                ? `Press [B] · Reveal ${blockingCount} hidden defect${blockingCount === 1 ? '' : 's'}`
                : 'Ultraviolet Darkroom'}
          </span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={onOpenImport}
          title="Import local FluoroReport JSON (100% client-side)"
        >
          Import JSON
        </button>
      </div>
    </header>
  );
};
