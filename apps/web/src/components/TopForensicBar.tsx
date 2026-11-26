import React from 'react';
import { CURATED_FIXTURES, type CuratedFixtureId } from '@fluorodiff/fixtures';
import type { WorkbenchMode, WorkbenchTheme } from '../state/workbenchStore';

export interface TopForensicBarProps {
  theme: WorkbenchTheme;
  mode: WorkbenchMode;
  fixtureId: CuratedFixtureId;
  ciBadge: string;
  blockingCount: number;
  prUrl: string;
  modeBLoading: boolean;
  onToggleTheme: () => void;
  onChangeMode: (mode: WorkbenchMode) => void;
  onSelectFixture: (id: CuratedFixtureId) => void;
  onChangePrUrl: (url: string) => void;
  onSubmitPrScan: (e: React.FormEvent) => void;
  onOpenImport: () => void;
}

export const TopForensicBar: React.FC<TopForensicBarProps> = ({
  theme,
  mode,
  fixtureId,
  ciBadge,
  blockingCount,
  prUrl,
  modeBLoading,
  onToggleTheme,
  onChangeMode,
  onSelectFixture,
  onChangePrUrl,
  onSubmitPrScan,
  onOpenImport,
}) => {
  const isUv = theme === 'uv';

  return (
    <header className="top-forensic-bar">
      <div className="bar-group">
        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true" />
          <span>FluoroDiff</span>
        </div>

        <div className="mode-tabs" role="tablist" aria-label="Workbench Analysis Mode">
          <button
            type="button"
            role="tab"
            className="mode-tab"
            aria-selected={mode === 'mode-a'}
            onClick={() => onChangeMode('mode-a')}
          >
            Mode A: Forensic
          </button>
          <button
            type="button"
            role="tab"
            className="mode-tab"
            aria-selected={mode === 'mode-b'}
            onClick={() => onChangeMode('mode-b')}
          >
            Mode B: Live PR Scan
          </button>
        </div>

        {mode === 'mode-a' ? (
          <>
            <label htmlFor="fixture-selector" className="sr-only">
              Select curated forensic fixture
            </label>
            <select
              id="fixture-selector"
              className="fixture-select"
              value={fixtureId}
              onChange={(e) => onSelectFixture(e.target.value as CuratedFixtureId)}
            >
              {CURATED_FIXTURES.map((f) => (
                <option key={f.id} value={f.id}>
                  PR #{f.prNumber} — {f.title}
                </option>
              ))}
            </select>
            <span className="ci-green-pill" title="GitHub Actions CI Status">
              {ciBadge}
            </span>
          </>
        ) : (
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
            <button type="submit" className="btn" disabled={modeBLoading || !prUrl.trim()}>
              {modeBLoading ? 'Scanning…' : 'Scan Public PR'}
            </button>
          </form>
        )}
      </div>

      <div className="bar-group">
        <button
          id="uv-toggle-btn"
          type="button"
          role="switch"
          aria-checked={isUv}
          aria-keyshortcuts="b"
          className="btn btn-uv-toggle"
          onClick={onToggleTheme}
          title="Toggle Sunlit / Ultraviolet Darkroom (Shortcut: B)"
        >
          <span className="kbd-badge" aria-hidden="true">
            B
          </span>
          <span>
            {isUv
              ? `Ultraviolet Darkroom · ${blockingCount} exposed`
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
