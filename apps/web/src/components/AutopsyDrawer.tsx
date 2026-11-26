import React from 'react';
import { LAYER_META, type Finding, type FluoroReport } from '@fluorodiff/core/schema';
import type { CuratedFixture } from '@fluorodiff/fixtures';
import type { DrawerTab, LiveRepairState, WorkbenchMode } from '../state/workbenchStore';
import { TaintAutopsyStrip } from './TaintAutopsyStrip';
import { CliReplayVerifier } from './CliReplayVerifier';

export interface AutopsyDrawerProps {
  mode: WorkbenchMode;
  drawerTab: DrawerTab;
  fixture: CuratedFixture | null;
  report: FluoroReport | null;
  findings: readonly Finding[];
  selectedFinding: Finding | null;
  liveRepair: LiveRepairState;
  analysisMode: 'full_typecheck' | 'syntactic_intra_pr';
  onChangeTab: (tab: DrawerTab) => void;
  onSelectFinding: (findingId: string, file: string) => void;
  onJumpToLocation: (file: string, line: number, col: number) => void;
  onRunLiveAstRepair: (targetFindings: Finding[]) => void;
  onResetLiveRepair: () => void;
}

export const AutopsyDrawer: React.FC<AutopsyDrawerProps> = ({
  mode,
  drawerTab,
  fixture,
  report,
  findings,
  selectedFinding,
  liveRepair,
  analysisMode,
  onChangeTab,
  onSelectFinding,
  onJumpToLocation,
  onRunLiveAstRepair,
  onResetLiveRepair,
}) => {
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

  return (
    <aside className="autopsy-drawer" aria-label="Forensic Autopsy and Repair Drawer">
      <div className="drawer-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className="drawer-tab"
          aria-selected={drawerTab === 'autopsy'}
          onClick={() => onChangeTab('autopsy')}
        >
          Autopsy &amp; Live Repair
        </button>
        {mode === 'mode-a' && fixture && (
          <button
            type="button"
            role="tab"
            className="drawer-tab"
            aria-selected={drawerTab === 'replay'}
            onClick={() => onChangeTab('replay')}
          >
            Kiro CLI Replay (SHA-256)
          </button>
        )}
      </div>

      <div className="drawer-body">
        {drawerTab === 'replay' && fixture ? (
          <CliReplayVerifier replay={fixture.repairReplay} />
        ) : (
          <>
            {liveRepair.active && (
              <div className="drawer-card" style={{ borderColor: 'var(--status-clean-fg)' }}>
                <div className="meta-row">
                  <strong className="fg-clean">
                    ✓ Cleared {liveRepair.clearedFindingIds.length} L4 defect(s) ·{' '}
                    {liveRepair.elapsedMs}ms
                  </strong>
                  <button type="button" className="btn" onClick={onResetLiveRepair}>
                    Reset Fixture
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                  Transformed in isolated Web Worker via <code>applyBrowserAstRepair</code> and
                  re-scanned live with <code>@fluorodiff/core/browser</code>.
                </p>
              </div>
            )}

            {liveRepair.error && (
              <div className="drawer-card" style={{ borderColor: 'var(--layer-3-fg)' }}>
                <strong>Live Repair Error:</strong> {liveRepair.error}
              </div>
            )}

            {mode === 'mode-a' && repairableFindings.length > 0 && (
              <div className="drawer-card">
                <div className="meta-row">
                  <strong>Live In-Browser TS AST Repair</strong>
                  <span className="cap-badge">$0 · Worker AST</span>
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
                  {liveRepair.running
                    ? 'Running TS AST Repair + Live Re-Scan…'
                    : selectedIsRepairable && selectedFinding
                      ? `⚡ Run Live In-Browser AST Repair (${selectedFinding.ruleId})`
                      : `⚡ Run Live In-Browser AST Repair (${repairableFindings.length} L4 findings)`}
                </button>
              </div>
            )}

            {selectedFinding ? (
              <div className="drawer-card">
                {sameLineFindings.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {sameLineFindings.map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        className={`inline-chip fg-${sf.layer}`}
                        onClick={() => onSelectFinding(sf.id, sf.file)}
                        aria-current={sf.id === selectedFinding.id ? 'true' : undefined}
                      >
                        {sf.glyph} {sf.ruleId}
                      </button>
                    ))}
                  </div>
                )}

                <h3 className="drawer-card-title">
                  <span className={`fg-${selectedFinding.layer}`}>{selectedFinding.glyph}</span>
                  <span>{selectedFinding.title}</span>
                </h3>

                <div className="meta-row">
                  <code>
                    {selectedFinding.ruleId} · {LAYER_META[selectedFinding.layer].name}
                  </code>
                  <span className="cap-badge">{selectedFinding.severity.toUpperCase()}</span>
                </div>

                <div className="meta-row">
                  <span>Location</span>
                  <button
                    type="button"
                    className="btn"
                    style={{ height: 24, padding: '0 8px', fontSize: 11 }}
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

                <p style={{ margin: 0, fontSize: 12.5 }}>{selectedFinding.message}</p>

                {selectedFinding.taintTrace && selectedFinding.taintTrace.length >= 2 && (
                  <TaintAutopsyStrip
                    finding={selectedFinding}
                    analysisMode={analysisMode}
                    onJumpToLocation={onJumpToLocation}
                  />
                )}

                {selectedFinding.coverageMeta && (
                  <div className="code-block-mini">
                    LCOV Hits: {selectedFinding.coverageMeta.lcovHits} | Strong Assertions:{' '}
                    {selectedFinding.coverageMeta.strongAssertions} | Weak:{' '}
                    {selectedFinding.coverageMeta.weakAssertions} | Helper-Resolved:{' '}
                    {selectedFinding.coverageMeta.helperAssertionsResolved} | Mock Ratio:{' '}
                    {selectedFinding.coverageMeta.mockDensityRatio.toFixed(2)}
                  </div>
                )}

                <div>
                  <strong style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Remediation
                  </strong>
                  <p style={{ margin: '4px 0 0', fontSize: 12 }}>{selectedFinding.remediation}</p>
                </div>
              </div>
            ) : (
              <div className="drawer-card">
                <h3 className="drawer-card-title">
                  <span className="fg-clean">✓</span> Zero Blocking Findings Selected
                </h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                  Click any fluorescent gutter glyph in the diff or select a finding below.
                </p>
              </div>
            )}

            {report && report.waivedAuditLog.length > 0 && (
              <div className="drawer-card">
                <h3 className="drawer-card-title">
                  <span className="fg-L1">◆</span> MCP Elicitation Waivers (
                  {report.waivedAuditLog.length})
                </h3>
                {report.waivedAuditLog.map((w) => (
                  <div key={w.waiverId} className="code-block-mini">
                    <strong>{w.waiverId}</strong> · {w.file}
                    {'\n'}Approved by: {w.approvedBy} ({w.elicitationSessionId})
                    {'\n'}Reason: {w.reason}
                  </div>
                ))}
              </div>
            )}

            <div className="drawer-card">
              <h3 className="drawer-card-title">All Findings ({findings.length})</h3>
              <div className="finding-list">
                {findings.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    No findings in current view.
                  </span>
                ) : (
                  findings.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="finding-list-btn"
                      aria-current={selectedFinding?.id === f.id ? 'true' : undefined}
                      onClick={() => onSelectFinding(f.id, f.file)}
                    >
                      <span className={`fg-${f.layer}`} style={{ fontWeight: 700 }}>
                        {f.glyph}
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600 }}>
                          {f.ruleId}: {f.title} {f.waived ? '(WAIVED)' : ''}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            fontFamily: 'var(--font-code)',
                          }}
                        >
                          {f.file}:{f.line}
                        </div>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
