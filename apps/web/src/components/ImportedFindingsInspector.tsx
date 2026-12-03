import React, { useMemo } from 'react';
import { LAYER_META, type Finding, type FluoroReport, type LayerId } from '@fluorodiff/core/schema';

export interface FileFindingsGroup {
  file: string;
  findings: Finding[];
  blockingCount: number;
}

export function groupFindingsByFile(
  findings: readonly Finding[],
  activeLayers: ReadonlySet<LayerId>,
): FileFindingsGroup[] {
  const byFile = new Map<string, Finding[]>();
  for (const finding of findings) {
    if (!activeLayers.has(finding.layer)) continue;
    const list = byFile.get(finding.file) ?? [];
    list.push(finding);
    byFile.set(finding.file, list);
  }

  return Array.from(byFile.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, list]) => {
      const sorted = [...list].sort((a, b) => a.line - b.line || a.column - b.column);
      return {
        file,
        findings: sorted,
        blockingCount: sorted.filter((f) => !f.waived).length,
      };
    });
}

export interface ImportedFindingsInspectorProps {
  report: FluoroReport;
  fileName: string | null;
  activeLayers: ReadonlySet<LayerId>;
  selectedFile: string;
  selectedFindingId: string | null;
  onSelectFinding: (findingId: string, file: string) => void;
}

export const ImportedFindingsInspector: React.FC<ImportedFindingsInspectorProps> = ({
  report,
  fileName,
  activeLayers,
  selectedFile,
  selectedFindingId,
  onSelectFinding,
}) => {
  const groups = useMemo(
    () => groupFindingsByFile(report.findings, activeLayers),
    [report.findings, activeLayers],
  );

  const visibleCount = useMemo(
    () => groups.reduce((sum, g) => sum + g.findings.length, 0),
    [groups],
  );

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="diff-viewport"
      aria-label="Imported FluoroReport Forensic Findings Inspector"
    >
      <div className="diff-file-header">
        <h1 className="diff-file-path">
          <span>Forensic Findings Inspector · </span>
          <span translate="no">{report.prIdentifier}</span>
          {fileName && <span className="pr-provenance-title"> ({fileName})</span>}
        </h1>
        <span className="diff-file-meta">
          {visibleCount} finding{visibleCount === 1 ? '' : 's'} shown · Click any finding to inspect
        </span>
      </div>

      <div className="imported-inspector">
        {groups.length === 0 ? (
          <div className="drawer-card">
            <h3 className="drawer-card-title">
              <span className="fg-clean" aria-hidden="true">
                ✓
              </span>
              <span>No Findings Match Active Layer Filters</span>
            </h3>
            <p className="drawer-card-muted">
              Enable layer pills [1]–[4] above to inspect findings in this local{' '}
              <code>FluoroReport.json</code>.
            </p>
          </div>
        ) : (
          groups.map((group) => {
            const isSelectedFile = group.file === selectedFile;
            return (
              <section
                key={group.file}
                className={`inspector-file-group ${isSelectedFile ? 'inspector-file-selected' : ''}`}
                aria-label={`Findings in ${group.file}`}
              >
                <div className="inspector-file-header">
                  <code translate="no">{group.file}</code>
                  <span className="cap-badge">
                    {group.blockingCount} blocking · {group.findings.length} total
                  </span>
                </div>

                <div className="inspector-finding-list">
                  {group.findings.map((finding) => {
                    const isSelected = finding.id === selectedFindingId;
                    return (
                      <button
                        key={finding.id}
                        type="button"
                        className={`inspector-finding-row fluoro-${finding.layer} ${
                          isSelected ? 'row-selected' : ''
                        }`}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => onSelectFinding(finding.id, finding.file)}
                      >
                        <span
                          className={`inspector-glyph fg-${finding.layer}`}
                          aria-label={LAYER_META[finding.layer].name}
                        >
                          {finding.glyph}
                        </span>

                        <span className="inspector-finding-main">
                          <span className="inspector-finding-top">
                            <strong>
                              <span translate="no">{finding.ruleId}</span> · {finding.title}
                              {finding.waived ? ' (WAIVED)' : ''}
                            </strong>
                            <span className="inspector-finding-badges">
                              <span className="cap-badge" translate="no">
                                L{finding.line}:{finding.column}
                              </span>
                              <span className="cap-badge">{finding.layer}</span>
                              <span className="cap-badge">{finding.severity.toUpperCase()}</span>
                            </span>
                          </span>

                          <span className="inspector-finding-msg">{finding.message}</span>

                          {finding.coverageMeta && (
                            <span className="inspector-metrics">
                              LCOV Hits: <strong>{finding.coverageMeta.lcovHits}</strong> · Strong
                              Assertions: <strong>{finding.coverageMeta.strongAssertions}</strong> ·
                              Weak: <strong>{finding.coverageMeta.weakAssertions}</strong> · Mock
                              Ratio:{' '}
                              <strong>{finding.coverageMeta.mockDensityRatio.toFixed(2)}</strong>
                            </span>
                          )}

                          {finding.taintTrace && finding.taintTrace.length >= 2 && (
                            <span className="inspector-metrics">
                              Taint Trace ({finding.taintTrace.length} hops):{' '}
                              <code translate="no">
                                {finding.taintTrace.map((h) => h.symbol).join(' → ')}
                              </code>
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </main>
  );
};
