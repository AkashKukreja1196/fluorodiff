import React, { useEffect, useRef } from 'react';
import { LAYER_META, type Finding, type LayerId } from '@fluorodiff/core/schema';
import {
  resolveLineStack,
  type ParsedDiffFile,
} from '../state/priorityStacking';
import { TaintAutopsyStrip } from './TaintAutopsyStrip';
import type { WorkbenchTheme } from '../state/workbenchStore';

export interface UnifiedDiffViewportProps {
  theme: WorkbenchTheme;
  file: ParsedDiffFile | null;
  findings: readonly Finding[];
  activeLayers: ReadonlySet<LayerId>;
  selectedFindingId: string | null;
  clearedLines: readonly number[];
  analysisMode: 'full_typecheck' | 'syntactic_intra_pr';
  jumpTarget: { file: string; line: number; nonce: number } | null;
  emptyState?: React.ReactNode;
  onToggleTheme?: () => void;
  onSelectFinding: (findingId: string, file: string) => void;
  onJumpToLocation: (file: string, line: number, col: number) => void;
}

export const UnifiedDiffViewport: React.FC<UnifiedDiffViewportProps> = ({
  theme,
  file,
  findings,
  activeLayers,
  selectedFindingId,
  clearedLines,
  analysisMode,
  jumpTarget,
  emptyState,
  onToggleTheme,
  onSelectFinding,
  onJumpToLocation,
}) => {
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());
  const isUv = theme === 'uv';

  useEffect(() => {
    if (!jumpTarget || !file || jumpTarget.file !== file.path) return;
    const targetRow = rowRefs.current.get(jumpTarget.line);
    if (!targetRow) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    targetRow.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [jumpTarget, file]);

  if (!file) {
    return (
      <main id="main-content" tabIndex={-1} className="diff-viewport" aria-label="Unified Diff Viewport">
        {emptyState ?? (
          <div className="empty-hero">
            <p className="empty-hero-lead">
              Select a file from the rail or scan a public GitHub PR to inspect its forensic diff.
            </p>
          </div>
        )}
      </main>
    );
  }

  const clearedSet = new Set(clearedLines);
  const fileFindingCount = findings.filter(
    (f) => f.file === file.path && activeLayers.has(f.layer) && !f.waived,
  ).length;

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="diff-viewport"
      aria-label={`Unified diff for ${file.path}`}
    >
      <div className="diff-file-header">
        <h1 className="diff-file-path" translate="no">
          {file.path}
        </h1>
        <div className="diff-file-meta">
          {isUv ? (
            <span>Stacking: L3 ✕ &gt; L4 ⊘ &gt; L2 ▲ &gt; L1 ◆</span>
          ) : fileFindingCount > 0 && onToggleTheme ? (
            <>
              <span>
                {fileFindingCount} hidden defect{fileFindingCount === 1 ? '' : 's'} in file
              </span>
              <button type="button" className="btn btn-sm" onClick={onToggleTheme}>
                <kbd className="kbd-badge" aria-hidden="true">
                  B
                </kbd>
                <span>Turn Off Lights</span>
              </button>
            </>
          ) : (
            <span>Sunlit Diff · Press [B] for Blacklight</span>
          )}
        </div>
      </div>

      <div className="diff-viewport-canvas">
        <table className="diff-table">
          <tbody>
          {file.rows.map((row, idx) => {
            const lineNum = row.newLine;
            const stack =
              lineNum !== null
                ? resolveLineStack(findings, file.path, lineNum, activeLayers)
                : null;
            const isCleared = lineNum !== null && !stack && clearedSet.has(lineNum);
            const isSelected = Boolean(
              stack && stack.all.some((f) => f.id === selectedFindingId),
            );

            const rowClasses = [
              'diff-row',
              `line-${row.kind}`,
              stack ? `fluoro-${stack.primary.layer}` : '',
              isCleared ? 'fluoro-cleared' : '',
              isSelected ? 'row-selected' : '',
            ]
              .filter(Boolean)
              .join(' ');

            const primaryTaintFinding =
              isUv && stack
                ? stack.all.find(
                    (f) => f.layer === 'L3' && f.taintTrace && f.taintTrace.length >= 2,
                  )
                : undefined;

            const srLineLabel = stack
              ? `Line ${lineNum} has ${stack.all.length} finding${stack.all.length > 1 ? 's' : ''}: primary ${LAYER_META[stack.primary.layer].name} (${stack.primary.layer})${
                  stack.secondary.length > 0
                    ? `, plus ${stack.secondary.map((s) => `${LAYER_META[s.layer].name} (${s.layer})`).join(', ')}`
                    : ''
                }. Press Enter to inspect.`
              : undefined;

            const signChar =
              row.kind === 'add' ? '+' : row.kind === 'del' ? '-' : row.kind === 'ctx' ? ' ' : '';

            return (
              <React.Fragment key={`${file.path}:${idx}`}>
                <tr
                  ref={(el) => {
                    if (lineNum !== null) {
                      if (el) rowRefs.current.set(lineNum, el);
                      else rowRefs.current.delete(lineNum);
                    }
                  }}
                  className={rowClasses}
                >
                  <td className="cell-gutter">
                    {stack ? (
                      <button
                        type="button"
                        className={`gutter-btn fg-${stack.primary.layer}`}
                        aria-label={srLineLabel}
                        aria-hidden={!isUv || undefined}
                        tabIndex={isUv ? 0 : -1}
                        onClick={() => onSelectFinding(stack.primary.id, file.path)}
                      >
                        <span className="gutter-glyph-core" aria-hidden="true">
                          {stack.primary.glyph}
                        </span>
                        {stack.secondary.length > 0 && (
                          <span className="gutter-stack-count">+{stack.secondary.length}</span>
                        )}
                      </button>
                    ) : isCleared ? (
                      <span
                        className="gutter-btn fg-clean"
                        role="img"
                        aria-label="Cleared by Live In-Browser AST Repair"
                        aria-hidden={!isUv || undefined}
                        title="Cleared by Live In-Browser AST Repair"
                      >
                        <span className="gutter-glyph-core" aria-hidden="true">
                          ✓
                        </span>
                      </span>
                    ) : null}
                  </td>
                  <td className="cell-lineno">{row.oldLine ?? ''}</td>
                  <td className="cell-lineno cell-lineno-new">{row.newLine ?? ''}</td>
                  <td className="cell-code">
                    <div className="code-line-wrap">
                      <span className="code-line-text" translate="no">
                        {signChar && (
                          <span className="diff-sign" aria-hidden="true">
                            {signChar}
                          </span>
                        )}
                        <span>{row.text}</span>
                      </span>

                      {stack && stack.secondary.length > 0 && (
                        <span className="secondary-chips" aria-hidden={!isUv || undefined}>
                          {stack.secondary.map((sec) => (
                            <button
                              key={sec.id}
                              type="button"
                              className={`inline-chip fg-${sec.layer}`}
                              tabIndex={isUv ? 0 : -1}
                              onClick={() => onSelectFinding(sec.id, file.path)}
                            >
                              <span aria-hidden="true">{sec.glyph}</span>
                              <span>{LAYER_META[sec.layer].name}</span>
                            </button>
                          ))}
                        </span>
                      )}

                      {isCleared && isUv && (
                        <span className="inline-chip fg-clean">
                          ✓ Cleared by Live AST Repair
                        </span>
                      )}
                    </div>
                  </td>
                </tr>

                {primaryTaintFinding && (
                  <tr className="inline-autopsy-row">
                    <td colSpan={4}>
                      <TaintAutopsyStrip
                        finding={primaryTaintFinding}
                        analysisMode={analysisMode}
                        onJumpToLocation={onJumpToLocation}
                      />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
          </tbody>
        </table>
      </div>
    </main>
  );
};
