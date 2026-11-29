import React, { useRef, useState } from 'react';
import type { Finding, TaintHop } from '@fluorodiff/core/schema';

export interface TaintAutopsyStripProps {
  finding: Finding;
  analysisMode: 'full_typecheck' | 'syntactic_intra_pr';
  onJumpToLocation: (file: string, line: number, col: number) => void;
}

export function getStageLabel(hop: TaintHop, index: number): string {
  if (hop.kind === 'source') return 'SOURCE';
  if (hop.kind === 'sink') return 'SINK';
  return `HOP ${index}`;
}

export function getNextRovingIndex(
  currentIndex: number,
  key: string,
  totalHops: number,
): number | null {
  if (totalHops <= 0) return null;
  if (key === 'ArrowRight') {
    return (currentIndex + 1) % totalHops;
  }
  if (key === 'ArrowLeft') {
    return (currentIndex - 1 + totalHops) % totalHops;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return totalHops - 1;
  }
  return null;
}

export function getRemediationGuidance(finding: Pick<Finding, 'remediation' | 'ruleId'>): string {
  const trimmed = finding.remediation.trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  return `Validate and sanitize untrusted input before reaching the sink (${finding.ruleId}).`;
}

export const TaintAutopsyStrip: React.FC<TaintAutopsyStripProps> = ({
  finding,
  analysisMode,
  onJumpToLocation,
}) => {
  const hops = finding.taintTrace ?? [];
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  if (hops.length < 2) return null;

  const focusedIndex = activeIndex < hops.length ? activeIndex : 0;
  const remediationGuidance = getRemediationGuidance(finding);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number): void => {
    const nextIdx = getNextRovingIndex(idx, e.key, hops.length);
    if (nextIdx !== null) {
      e.preventDefault();
      setActiveIndex(nextIdx);
      cardRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="taint-strip" aria-label={`Linear taint autopsy for ${finding.title}`}>
      <div className="taint-strip-nodes" role="list">
        {hops.map((hop, idx) => (
          <React.Fragment key={`${hop.file}:${hop.line}:${hop.column}:${idx}`}>
            <button
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              type="button"
              role="listitem"
              tabIndex={idx === focusedIndex ? 0 : -1}
              className="taint-node-card"
              onFocus={() => setActiveIndex(idx)}
              onClick={() => {
                setActiveIndex(idx);
                onJumpToLocation(hop.file, hop.line, hop.column);
              }}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              title={`Jump to ${hop.file}:${hop.line}:${hop.column} — ${hop.snippet}`}
            >
              <div className="taint-node-header">
                <span className="taint-stage-badge">{getStageLabel(hop, idx)}</span>
                <span>{hop.symbol}</span>
              </div>
              <div className="taint-node-loc">
                {hop.file}:{hop.line}:{hop.column}
              </div>
              <div className="taint-node-snippet" title={hop.snippet}>
                {hop.snippet.slice(0, 64)}
              </div>
            </button>
            {idx < hops.length - 1 && (
              <span className="taint-arrow" aria-hidden="true">
                ──▶
              </span>
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="taint-strip-footer">
        <span>⚠ Remediation: {remediationGuidance}</span>
        {analysisMode === 'syntactic_intra_pr' && (
          <span className="cap-badge">Syntactic symbol</span>
        )}
      </div>
    </div>
  );
};
