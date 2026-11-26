import React, { useRef } from 'react';
import type { Finding, TaintHop } from '@fluorodiff/core/schema';

export interface TaintAutopsyStripProps {
  finding: Finding;
  analysisMode: 'full_typecheck' | 'syntactic_intra_pr';
  onJumpToLocation: (file: string, line: number, col: number) => void;
}

function getStageLabel(hop: TaintHop, index: number): string {
  if (hop.kind === 'source') return 'SOURCE';
  if (hop.kind === 'sink') return 'SINK';
  return `HOP ${index}`;
}

export const TaintAutopsyStrip: React.FC<TaintAutopsyStripProps> = ({
  finding,
  analysisMode,
  onJumpToLocation,
}) => {
  const hops = finding.taintTrace ?? [];
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (hops.length < 2) return null;

  const handleKeyDown = (e: React.KeyboardEvent, idx: number): void => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % hops.length;
      cardRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + hops.length) % hops.length;
      cardRefs.current[prev]?.focus();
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
              className="taint-node-card"
              onClick={() => onJumpToLocation(hop.file, hop.line, hop.column)}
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
        <span>
          ⚠ Missing Sanitizer: <code>zod.parse()</code> | <code>parameterized query</code> |{' '}
          <code>DOMPurify.sanitize()</code>
        </span>
        {analysisMode === 'syntactic_intra_pr' && (
          <span className="cap-badge">Syntactic symbol</span>
        )}
      </div>
    </div>
  );
};
