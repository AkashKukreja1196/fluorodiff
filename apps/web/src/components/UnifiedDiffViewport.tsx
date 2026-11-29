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
      <main className="diff-viewport" aria-label="Unified Diff Viewport">
        {emptyState ?? (
          <div style={{ padding: 24, color: 'var(--text-muted)' }}>
            Select a file from the rail or scan a public GitHub PR to inspect its forensic diff.
          </div>
        )}
      </main>
    );
  }

  const clearedSet = new Set(clearedLines);

  return (
    <main className="diff-viewport" aria-label={`Unified diff for ${file.path}`}>
      <div className="diff-file-header">
        <strong>{file.path}</strong>
        <span style={{ color: 'var(--text-muted)' }}>
          {isUv
            ? 'Ultraviolet Darkroom active · Deterministic stacking L3 > L4 > L2 > L1'
            : 'Sunlit Diff View · Press [B] to reveal ultraviolet findings'}
        </span>
      </div>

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
                        tabIndex={isUv ? 0 : -1}
                        onClick={() => onSelectFinding(stack.primary.id, file.path)}
                      >
                        <span aria-hidden="true">{stack.primary.glyph}</span>
                        {stack.secondary.length > 0 && (
                          <span className="gutter-stack-count">+{stack.secondary.length}</span>
                        )}
                      </button>
                    ) : isCleared ? (
                      <span
                        className="gutter-btn fg-clean"
                        title="Cleared by Live In-Browser AST Repair"
                      >
                        ✓
                      </span>
                    ) : null}
                  </td>
                  <td className="cell-lineno">{row.oldLine ?? ''}</td>
                  <td className="cell-lineno">{row.newLine ?? ''}</td>
                  <td className="cell-code">
                    <div className="code-line-wrap">
                      <span>
                        {row.kind === 'add'
                          ? '+'
                          : row.kind === 'del'
                            ? '-'
                            : row.kind === 'ctx'
                              ? ' '
                              : ''}
                        {row.text}
                      </span>

                      {stack && stack.secondary.length > 0 && (
                        <span className="secondary-chips">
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
    </main>
  );
};
