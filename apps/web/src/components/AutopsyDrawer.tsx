import React, { useEffect, useRef, useState } from 'react';
import { LAYER_META, type Finding, type FluoroReport } from '@fluorodiff/core/schema';
import type { LiveRepairState, WorkbenchMode } from '../state/workbenchStore';
import { TaintAutopsyStrip } from './TaintAutopsyStrip';

export interface AutopsyDrawerProps {
  mode: WorkbenchMode;
  canRunLiveRepair: boolean;
  report: FluoroReport | null;
  findings: readonly Finding[];
  selectedFinding: Finding | null;
  navigableCount: number;
  navigableIndex: number;
  liveRepair: LiveRepairState;
  analysisMode: 'full_typecheck' | 'syntactic_intra_pr';
  githubToken: string;
  rateLimitedAlert: boolean;
  prLoading: boolean;
  onSelectFinding: (findingId: string, file: string) => void;
  onPrevFinding: () => void;
  onNextFinding: () => void;
  onJumpToLocation: (file: string, line: number, col: number) => void;
  onRunLiveAstRepair: (targetFindings: Finding[]) => void;
  onResetLiveRepair: () => void;
  onApplyGithubToken: (token: string) => void;
  onClearGithubToken: () => void;
}

export const AutopsyDrawer: React.FC<AutopsyDrawerProps> = ({
  mode,
  canRunLiveRepair,
  report,
  findings,
  selectedFinding,
  navigableCount,
  navigableIndex,
  liveRepair,
  analysisMode,
  githubToken,
  rateLimitedAlert,
  prLoading,
  onSelectFinding,
  onPrevFinding,
  onNextFinding,
  onJumpToLocation,
  onRunLiveAstRepair,
  onResetLiveRepair,
  onApplyGithubToken,
  onClearGithubToken,
}) => {
  const [tokenDraft, setTokenDraft] = useState(githubToken);
  const [tokenOpen, setTokenOpen] = useState(rateLimitedAlert);
  const activeFindingBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setTokenDraft(githubToken);
  }, [githubToken]);

  useEffect(() => {
    if (rateLimitedAlert) {
      setTokenOpen(true);
    }
  }, [rateLimitedAlert]);

  useEffect(() => {
    if (!selectedFinding || !activeFindingBtnRef.current) return;
    activeFindingBtnRef.current.scrollIntoView({
      block: 'nearest',
      behavior: 'auto',
    });
  }, [selectedFinding?.id]);

  const repairableFindings = findings.filter(
    (f) =>
      !f.waived &&
      (f.autoRepairableInBrowser ||
        f.ruleId === 'FD-L4-01' ||
        f.ruleId === 'FD-L4-03' ||
        f.ruleId === 'FD-L4-04'),
  );

  const selectedIsRepairable = Boolean(
    selectedFinding &&
      !selectedFinding.waived &&
      (selectedFinding.autoRepairableInBrowser ||
        selectedFinding.ruleId === 'FD-L4-01' ||
        selectedFinding.ruleId === 'FD-L4-03' ||
        selectedFinding.ruleId === 'FD-L4-04'),
  );

  const sameLineFindings = selectedFinding
    ? findings.filter(
        (f) => f.file === selectedFinding.file && f.line === selectedFinding.line && !f.waived,
      )
    : [];

  const handleTokenSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const cleaned = tokenDraft.trim();
    if (!cleaned) return;
    onApplyGithubToken(cleaned);
  };

  return (
    <aside className="autopsy-drawer" aria-label="Forensic Autopsy and Repair Drawer">
      <div className="drawer-header">
        <h2 className="drawer-header-title">Forensic Autopsy</h2>
        {navigableCount > 0 && (
          <div className="drawer-nav-controls" aria-label="Finding navigation">
            <span className="drawer-nav-counter">
              {navigableIndex >= 0 ? navigableIndex + 1 : 0} / {navigableCount}
            </span>
            <button
              type="button"
              className="drawer-nav-btn"
              onClick={onPrevFinding}
              aria-label="Previous finding (K)"
              title="Previous finding (Shortcut: K)"
            >
              ↑ K
            </button>
            <button
              type="button"
              className="drawer-nav-btn"
              onClick={onNextFinding}
              aria-label="Next finding (J)"
              title="Next finding (Shortcut: J)"
            >
              ↓ J
            </button>
          </div>
        )}
      </div>

      <div className="drawer-body">
        {liveRepair.active && (
          <div className="drawer-card drawer-card-cleared" role="status">
            <div className="meta-row">
              <strong className="fg-clean">
                ✓ Cleared {liveRepair.clearedFindingIds.length} L4 defect
                {liveRepair.clearedFindingIds.length === 1 ? '' : 's'} · {liveRepair.elapsedMs}ms
              </strong>
              <button type="button" className="btn btn-sm" onClick={onResetLiveRepair}>
                Reset Diff
              </button>
            </div>
            <p className="drawer-card-muted">
              Transformed in isolated Web Worker via <code>applyBrowserAstRepair</code> and
              re-scanned live with <code>@fluorodiff/core/browser</code>.
            </p>
          </div>
        )}

        {liveRepair.error && (
          <div className="drawer-card drawer-card-error" role="alert">
            <strong className="fg-L3">Live Repair Error</strong>
            <p className="drawer-card-copy">{liveRepair.error}</p>
          </div>
        )}

        {mode === 'live-pr' && canRunLiveRepair && repairableFindings.length > 0 && (
          <div className="drawer-card">
            <div className="meta-row">
              <strong style={{ color: 'var(--text-primary)' }}>Live TS AST Repair</strong>
              <span className="cap-badge">$0 · Web Worker</span>
            </div>
            <button
              type="button"
              className="btn btn-repair"
              disabled={liveRepair.running}
              onClick={() =>
                onRunLiveAstRepair(
                  selectedIsRepairable && selectedFinding
                    ? [selectedFinding]
                    : repairableFindings,
                )
              }
            >
              <svg className="btn-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M9.5 1.75L3.5 9H8L6.5 14.25L12.5 7H8L9.5 1.75Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span>
                {liveRepair.running
                  ? 'Running TS AST Repair + Live Re-Scan…'
                  : selectedIsRepairable && selectedFinding
                    ? `Run Live In-Browser AST Repair (${selectedFinding.ruleId})`
                    : `Run Live In-Browser AST Repair (${repairableFindings.length} L4 findings)`}
              </span>
            </button>
          </div>
        )}

        {selectedFinding ? (
          <div className="drawer-card">
            {sameLineFindings.length > 1 && (
              <div className="stack-chip-row" role="group" aria-label="Findings stacked on this line">
                {sameLineFindings.map((sf) => (
                  <button
                    key={sf.id}
                    type="button"
                    className={`inline-chip fg-${sf.layer}`}
                    onClick={() => onSelectFinding(sf.id, sf.file)}
                    aria-current={sf.id === selectedFinding.id ? 'true' : undefined}
                  >
                    <span aria-hidden="true">{sf.glyph}</span>
                    <span translate="no">{sf.ruleId}</span>
                  </button>
                ))}
              </div>
            )}

            <h3 className="drawer-card-title">
              <span className={`fg-${selectedFinding.layer}`} aria-hidden="true">
                {selectedFinding.glyph}
              </span>
              <span>{selectedFinding.title}</span>
            </h3>

            <div className="drawer-meta-grid">
              <div className="drawer-meta-cell">
                <span className="drawer-meta-label">Rule ID</span>
                <span className="drawer-meta-val" translate="no">
                  {selectedFinding.ruleId}
                </span>
              </div>
              <div className="drawer-meta-cell">
                <span className="drawer-meta-label">Layer</span>
                <span className="drawer-meta-val">
                  {selectedFinding.layer} · {LAYER_META[selectedFinding.layer].name}
                </span>
              </div>
              <div className="drawer-meta-cell">
                <span className="drawer-meta-label">Severity</span>
                <span className="drawer-meta-val">{selectedFinding.severity.toUpperCase()}</span>
              </div>
              <div className="drawer-meta-cell">
                <span className="drawer-meta-label">Confidence</span>
                <span className="drawer-meta-val">{selectedFinding.confidence}</span>
              </div>
            </div>

            <div className="meta-row">
              <span>Location</span>
              <button
                type="button"
                className="btn btn-sm"
                translate="no"
                onClick={() =>
                  onJumpToLocation(
                    selectedFinding.file,
                    selectedFinding.line,
                    selectedFinding.column,
                  )
                }
              >
                {selectedFinding.file}:{selectedFinding.line}:{selectedFinding.column}
              </button>
            </div>

            <p className="drawer-card-copy">{selectedFinding.message}</p>

            {selectedFinding.taintTrace && selectedFinding.taintTrace.length >= 2 && (
              <TaintAutopsyStrip
                finding={selectedFinding}
                analysisMode={analysisMode}
                onJumpToLocation={onJumpToLocation}
              />
            )}

            {selectedFinding.coverageMeta && (
              <div className="lcov-metrics-grid" aria-label="Layer 2 LCOV Coverage Telemetry">
                <div className="lcov-metric-box">
                  <span>LCOV Hits</span>
                  <strong>{selectedFinding.coverageMeta.lcovHits}</strong>
                </div>
                <div className="lcov-metric-box">
                  <span>Strong Asserts</span>
                  <strong>{selectedFinding.coverageMeta.strongAssertions}</strong>
                </div>
                <div className="lcov-metric-box">
                  <span>Weak Asserts</span>
                  <strong>{selectedFinding.coverageMeta.weakAssertions}</strong>
                </div>
                <div className="lcov-metric-box">
                  <span>Helper Asserts</span>
                  <strong>{selectedFinding.coverageMeta.helperAssertionsResolved}</strong>
                </div>
                <div className="lcov-metric-box">
                  <span>Mock Ratio</span>
                  <strong>{selectedFinding.coverageMeta.mockDensityRatio.toFixed(2)}</strong>
                </div>
              </div>
            )}

            <div className="drawer-remediation-well">
              <span className="drawer-meta-label">Remediation</span>
              <p className="drawer-card-copy">{selectedFinding.remediation}</p>
            </div>
          </div>
        ) : (
          <div className="drawer-card">
            <h3 className="drawer-card-title">
              {!report ? (
                <span>No PR Loaded Yet</span>
              ) : findings.length === 0 ? (
                <>
                  <span className="fg-clean" aria-hidden="true">
                    ✓
                  </span>
                  <span>Zero Blocking Findings</span>
                </>
              ) : (
                <span>Select a Finding to Inspect</span>
              )}
            </h3>
            <p className="drawer-card-muted">
              {report
                ? 'Click any fluorescent gutter glyph in the diff, press J / K, or choose a finding below.'
                : 'Paste a public GitHub PR URL above or click Scan Real Green-CI PR #1 to begin forensic analysis.'}
            </p>
          </div>
        )}

        {report && report.waivedAuditLog.length > 0 && (
          <div className="drawer-card">
            <h3 className="drawer-card-title">
              <span className="fg-L1" aria-hidden="true">
                ◆
              </span>
              <span>MCP Elicitation Waivers ({report.waivedAuditLog.length})</span>
            </h3>
            {report.waivedAuditLog.map((w) => (
              <div key={w.waiverId} className="code-block-mini">
                <strong translate="no">{w.waiverId}</strong> · <span translate="no">{w.file}</span>
                {'\n'}Approved by: {w.approvedBy} ({w.elicitationSessionId})
                {'\n'}Reason: {w.reason}
              </div>
            ))}
          </div>
        )}

        <div className="drawer-card">
          <div className="meta-row">
            <h3 className="drawer-card-title">All Findings ({findings.length})</h3>
            {navigableCount > 0 && <span className="cap-badge">J / K</span>}
          </div>
          <div className="finding-list">
            {findings.length === 0 ? (
              <span className="drawer-card-muted">No findings in current view.</span>
            ) : (
              findings.map((f) => {
                const isSelected = selectedFinding?.id === f.id;
                return (
                  <button
                    key={f.id}
                    ref={isSelected ? activeFindingBtnRef : null}
                    type="button"
                    className="finding-list-btn"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelectFinding(f.id, f.file)}
                  >
                    <span className={`finding-list-glyph fg-${f.layer}`} aria-hidden="true">
                      {f.glyph}
                    </span>
                    <span className="finding-list-content">
                      <span className="finding-list-title">
                        <span translate="no">{f.ruleId}</span>: {f.title}
                        {f.waived ? ' (WAIVED)' : ''}
                      </span>
                      <span className="finding-list-loc" translate="no">
                        {f.file}:{f.line}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <details
          className={`token-disclosure ${rateLimitedAlert ? 'token-disclosure-alert' : ''}`}
          open={tokenOpen}
          onToggle={(e) => setTokenOpen(e.currentTarget.open)}
        >
          <summary className="token-disclosure-summary">
            <span>GitHub Read-Only Token (optional)</span>
            <span className="cap-badge">
              {githubToken ? 'Memory Active' : rateLimitedAlert ? 'Rate Limit' : '60/hr Public'}
            </span>
          </summary>
          <form className="token-disclosure-body" onSubmit={handleTokenSubmit}>
            <label htmlFor="github-pat-input" className="drawer-meta-label">
              Personal access token (raises 60/hr unauthenticated limit)
            </label>
            <input
              id="github-pat-input"
              name="githubToken"
              type="password"
              className="token-input"
              autoComplete="off"
              spellCheck={false}
              placeholder="ghp_… or github_pat_…"
              value={tokenDraft}
              onChange={(e) => setTokenDraft(e.target.value)}
            />
            <div className="token-actions">
              <button
                type="submit"
                className="btn btn-sm"
                disabled={prLoading || !tokenDraft.trim()}
              >
                {prLoading ? 'Rescanning…' : 'Apply & Rescan'}
              </button>
              {githubToken && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setTokenDraft('');
                    onClearGithubToken();
                  }}
                >
                  Clear Token
                </button>
              )}
            </div>
            <p className="drawer-card-muted">
              Held in memory only; never persisted to browser storage and cleared on tab reload.
            </p>
          </form>
        </details>
      </div>
    </aside>
  );
};
