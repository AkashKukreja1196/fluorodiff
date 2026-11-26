import React, { useEffect, useState } from 'react';
import { verifyReplayHash, type FixtureRepairReplay } from '@fluorodiff/fixtures';

export interface CliReplayVerifierProps {
  replay: FixtureRepairReplay;
}

export const CliReplayVerifier: React.FC<CliReplayVerifierProps> = ({ replay }) => {
  const [verified, setVerified] = useState<'checking' | 'valid' | 'invalid'>('checking');

  useEffect(() => {
    let cancelled = false;
    setVerified('checking');
    verifyReplayHash(replay)
      .then((ok) => {
        if (!cancelled) setVerified(ok ? 'valid' : 'invalid');
      })
      .catch(() => {
        if (!cancelled) setVerified('invalid');
      });
    return () => {
      cancelled = true;
    };
  }, [replay]);

  const { payload, payloadSha256 } = replay;
  const receipt = payload.acceptEvalReceipt;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="drawer-card">
        <div className="meta-row">
          <strong>Kiro CLI 4-Layer Replay</strong>
          <span
            className="cap-badge"
            style={
              verified === 'valid'
                ? {
                    color: 'var(--status-clean-fg)',
                    background: 'var(--status-clean-bg)',
                    borderColor: 'var(--status-clean-fg)',
                  }
                : undefined
            }
          >
            {verified === 'checking'
              ? 'Verifying SHA-256…'
              : verified === 'valid'
                ? '✓ SHA-256 Verified'
                : '✕ Hash Mismatch'}
          </span>
        </div>

        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Verified client-side via <code>crypto.subtle.digest(&apos;SHA-256&apos;)</code> against
          canonical replay payload.
        </p>

        <div className="meta-row">
          <span>Agent</span>
          <code>{payload.agentName}</code>
        </div>
        <div className="meta-row">
          <span>Workflow</span>
          <code>{payload.workflow}</code>
        </div>
        <div className="meta-row">
          <span>Digest</span>
          <code title={payloadSha256}>{payloadSha256.slice(0, 16)}…</code>
        </div>
      </div>

      <div className="drawer-card">
        <h3 className="drawer-card-title">
          <span className="fg-clean">✓</span> Isolated accept_eval Receipt
        </h3>
        <div className="meta-row">
          <span>Network Mode</span>
          <code>--network={receipt.networkMode}</code>
        </div>
        <div className="meta-row">
          <span>Root FS</span>
          <code>{receipt.readOnlyRootFs ? '--read-only' : 'rw'}</code>
        </div>
        <div className="meta-row">
          <span>Tests</span>
          <strong>
            {receipt.testsPassed}/{receipt.testsTotal} ({receipt.coveragePercent}% cov)
          </strong>
        </div>
        <div className="meta-row">
          <span>Blocking Findings</span>
          <strong>
            {receipt.blockingFindingsBefore} → {receipt.blockingFindingsAfter}
          </strong>
        </div>
        <pre className="code-block-mini">{receipt.command}</pre>
      </div>

      <div className="drawer-card">
        <h3 className="drawer-card-title">Verified Repair Summary</h3>
        <p style={{ margin: 0, fontSize: 12 }}>{payload.summary}</p>
        <pre className="code-block-mini">{payload.repairedDiff.slice(0, 2400)}</pre>
      </div>
    </div>
  );
};
