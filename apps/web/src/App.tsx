import React, { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { Finding, LayerId } from '@fluorodiff/core/schema';
import { CURATED_FIXTURE_MAP } from '@fluorodiff/fixtures';
import {
  createInitialWorkbenchState,
  workbenchReducer,
} from './state/workbenchStore';
import { parseDiffByFile } from './state/priorityStacking';
import { fluoroWorkerClient } from './worker/workerClient';
import type { GitHubPrProxyResponse } from './worker/protocol';
import { TopForensicBar } from './components/TopForensicBar';
import { LayerCapabilityStrip } from './components/LayerCapabilityStrip';
import { FileTreeRail } from './components/FileTreeRail';
import { UnifiedDiffViewport } from './components/UnifiedDiffViewport';
import { AutopsyDrawer } from './components/AutopsyDrawer';
import { ImportReportModal, validateFluoroReportText } from './components/ImportReportModal';

const DEFAULT_MODE_B_AVAILABILITY = {
  L1: { status: 'unavailable' as const, reason: 'No .kiro/specs/ loaded yet.' },
  L2: { status: 'unavailable' as const, reason: 'Local only — drop FluoroReport.json for Layer 2.' },
  L3: { status: 'degraded' as const, reason: 'LIVE · Intra-PR Syntactic + Sanitizer Allowlist' },
  L4: { status: 'active' as const, reason: 'LIVE · 6-Rule TS AST' },
};

export const App: React.FC = () => {
  const [state, dispatch] = useReducer(workbenchReducer, undefined, createInitialWorkbenchState);
  const [jumpTarget, setJumpTarget] = useState<{ file: string; line: number; nonce: number } | null>(
    null,
  );
  const [globalDragActive, setGlobalDragActive] = useState(false);
  const [dropErrorToast, setDropErrorToast] = useState<{
    fileName: string;
    errors: string[];
  } | null>(null);

  const currentFixture = CURATED_FIXTURE_MAP[state.fixtureId];

  // Sync data-theme on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state.theme]);

  // Active report & findings depending on Mode A / Imported / Live Repair / Mode B
  const activeReport = useMemo(() => {
    if (state.mode === 'mode-b') return state.modeB.report;
    if (state.importedReport) return state.importedReport;
    return currentFixture.report;
  }, [state.mode, state.modeB.report, state.importedReport, currentFixture]);

  const activeFindings: readonly Finding[] = useMemo(() => {
    if (state.mode === 'mode-a' && !state.importedReport && state.liveRepair.active) {
      return state.liveRepair.updatedFindings;
    }
    return activeReport?.findings ?? [];
  }, [state.mode, state.importedReport, state.liveRepair, activeReport]);

  const activeDiffText = useMemo(() => {
    if (state.mode === 'mode-b') return state.modeB.diffText;
    if (state.liveRepair.active && !state.importedReport) {
      return state.liveRepair.updatedDiffText;
    }
    return currentFixture.diffText;
  }, [state.mode, state.modeB.diffText, state.liveRepair, state.importedReport, currentFixture]);

  const parsedDiffFiles = useMemo(() => parseDiffByFile(activeDiffText), [activeDiffText]);

  const fileList = useMemo(() => {
    const fromDiff = parsedDiffFiles.map((f) => f.path);
    const fromFindings = activeFindings.map((f) => f.file);
    return Array.from(new Set([...fromDiff, ...fromFindings]));
  }, [parsedDiffFiles, activeFindings]);

  const selectedDiffFile = useMemo(() => {
    return (
      parsedDiffFiles.find((f) => f.path === state.selectedFile) ?? parsedDiffFiles[0] ?? null
    );
  }, [parsedDiffFiles, state.selectedFile]);

  const activeLayersSet = useMemo(() => {
    const set = new Set<LayerId>();
    (Object.keys(state.activeLayers) as LayerId[]).forEach((layer) => {
      if (state.activeLayers[layer]) set.add(layer);
    });
    return set;
  }, [state.activeLayers]);

  const countsByLayer = useMemo<Record<LayerId, number>>(() => {
    const counts: Record<LayerId, number> = { L1: 0, L2: 0, L3: 0, L4: 0 };
    for (const f of activeFindings) {
      if (!f.waived) counts[f.layer] += 1;
    }
    return counts;
  }, [activeFindings]);

  const blockingCount = useMemo(
    () => activeFindings.filter((f) => !f.waived).length,
    [activeFindings],
  );

  const selectedFinding = useMemo(
    () => activeFindings.find((f) => f.id === state.selectedFindingId) ?? null,
    [activeFindings, state.selectedFindingId],
  );

  const handleToggleTheme = useCallback(() => {
    const nextIsUv = state.theme === 'sunlit';
    dispatch({ type: 'TOGGLE_THEME' });
    dispatch({
      type: 'SET_ANNOUNCEMENT',
      text: nextIsUv
        ? `Ultraviolet Darkroom enabled. ${blockingCount} forensic findings revealed across 4 layers.`
        : 'Sunlit diff mode enabled.',
    });
  }, [state.theme, blockingCount]);

  // Global keyboard shortcuts: [B] toggle darkroom, [1..4] toggle layers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleToggleTheme();
      } else if (e.key === '1') {
        dispatch({ type: 'TOGGLE_LAYER', layer: 'L1' });
      } else if (e.key === '2') {
        dispatch({ type: 'TOGGLE_LAYER', layer: 'L2' });
      } else if (e.key === '3') {
        dispatch({ type: 'TOGGLE_LAYER', layer: 'L3' });
      } else if (e.key === '4') {
        dispatch({ type: 'TOGGLE_LAYER', layer: 'L4' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleTheme]);

  // Global drag-and-drop FluoroReport JSON
  useEffect(() => {
    let dragCounter = 0;
    const onDragEnter = (e: DragEvent): void => {
      e.preventDefault();
      dragCounter += 1;
      setGlobalDragActive(true);
    };
    const onDragOver = (e: DragEvent): void => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent): void => {
      e.preventDefault();
      dragCounter -= 1;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setGlobalDragActive(false);
      }
    };
    const onDrop = (e: DragEvent): void => {
      e.preventDefault();
      dragCounter = 0;
      setGlobalDragActive(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.json')) {
        const msg = 'Only .json FluoroReport files are supported.';
        setDropErrorToast({ fileName: file.name, errors: [msg] });
        dispatch({ type: 'SET_ANNOUNCEMENT', text: `Import failed for ${file.name}: ${msg}` });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const res = validateFluoroReportText(text);
        if (res.ok) {
          setDropErrorToast(null);
          dispatch({ type: 'SET_IMPORTED_REPORT', report: res.report, fileName: file.name });
        } else {
          const topErrors = res.errors.slice(0, 3);
          setDropErrorToast({ fileName: file.name, errors: topErrors });
          dispatch({
            type: 'SET_ANNOUNCEMENT',
            text: `Invalid FluoroReport JSON in ${file.name}: ${topErrors.join('; ')}`,
          });
        }
      };
      reader.onerror = () => {
        const msg = 'Unable to read dropped file locally.';
        setDropErrorToast({ fileName: file.name, errors: [msg] });
        dispatch({ type: 'SET_ANNOUNCEMENT', text: `Import failed for ${file.name}: ${msg}` });
      };
      reader.readAsText(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  // Mode A: Live In-Browser TS AST Repair + Re-Scan in isolated Web Worker
  const handleRunLiveAstRepair = useCallback(
    async (targetFindings: Finding[]) => {
      dispatch({ type: 'LIVE_REPAIR_START' });
      try {
        const currentFiles = state.liveRepair.active
          ? state.liveRepair.repairedFiles
          : currentFixture.files;

        const res = await fluoroWorkerClient.runLiveAstRepair({
          prIdentifier: currentFixture.prIdentifier,
          beforeFiles: currentFixture.beforeFiles,
          files: currentFiles,
          specsDirFiles: currentFixture.specsDirFiles,
          targetFindings,
        });

        const clearedSet = new Set([...state.liveRepair.clearedFindingIds, ...res.clearedFindingIds]);
        const clearedLinesByFile: Record<string, number[]> = {
          ...state.liveRepair.clearedLinesByFile,
        };
        for (const f of targetFindings) {
          if (res.clearedFindingIds.includes(f.id)) {
            const existing = clearedLinesByFile[f.file] ?? [];
            if (!existing.includes(f.line)) {
              clearedLinesByFile[f.file] = [...existing, f.line];
            }
          }
        }

        // Preserve Mode A L1/L2/L3 findings while replacing L4 findings with live worker re-scan results
        const preservedNonL4 = currentFixture.report.findings.filter((f) => f.layer !== 'L4');
        const freshL4 = res.freshFindings.filter((f) => f.layer === 'L4');
        const mergedFindings = [...preservedNonL4, ...freshL4];

        dispatch({
          type: 'LIVE_REPAIR_SUCCESS',
          repairedFiles: res.repairedFiles,
          updatedDiffText: res.updatedUnifiedDiff,
          clearedFindingIds: Array.from(clearedSet),
          clearedLinesByFile,
          updatedFindings: mergedFindings,
          elapsedMs: res.elapsedMs,
        });
      } catch (err) {
        dispatch({
          type: 'LIVE_REPAIR_ERROR',
          error: err instanceof Error ? err.message : 'AST repair worker failed',
        });
      }
    },
    [currentFixture, state.liveRepair],
  );

  // Mode B: Public GitHub PR URL -> Cloudflare Edge Proxy -> Isolated Web Worker
  const handleSubmitPrScan = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const prUrl = state.modeB.prUrl.trim();
      if (!prUrl) return;

      dispatch({ type: 'MODE_B_SCAN_START' });
      try {
        const res = await fetch(`/api/github/pr?url=${encodeURIComponent(prUrl)}`);
        const data = (await res.json()) as GitHubPrProxyResponse & {
          error?: string;
          message?: string;
          fallbackRecommended?: boolean;
        };

        if (!res.ok) {
          dispatch({
            type: 'MODE_B_SCAN_ERROR',
            error: data.message ?? `GitHub proxy returned HTTP ${res.status}`,
            rateLimitedFallback: res.status === 503 || Boolean(data.fallbackRecommended),
          });
          return;
        }

        const prIdentifier = `${data.pr.owner}/${data.pr.repo}#${data.pr.number}`;
        const scanResult = await fluoroWorkerClient.scanModeB(
          prIdentifier,
          data.files,
          data.kiroSpecs,
        );

        dispatch({
          type: 'MODE_B_SCAN_SUCCESS',
          prMeta: data.pr,
          limits: data.limits,
          cache: data.cache,
          diffText: scanResult.diffText,
          report: scanResult.report,
          elapsedMs: scanResult.elapsedMs,
        });
      } catch (err) {
        dispatch({
          type: 'MODE_B_SCAN_ERROR',
          error:
            err instanceof Error
              ? err.message
              : 'Network error contacting /api/github/pr edge proxy.',
          rateLimitedFallback: true,
        });
      }
    },
    [state.modeB.prUrl],
  );

  const handleJumpToLocation = useCallback((file: string, line: number) => {
    dispatch({ type: 'SELECT_FILE', file });
    setJumpTarget({ file, line, nonce: Date.now() });
  }, []);

  return (
    <div className="workbench-root">
      <div className="uv-atmosphere-layer" aria-hidden="true" />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {state.announcement}
      </div>

      <TopForensicBar
        theme={state.theme}
        mode={state.mode}
        fixtureId={state.fixtureId}
        ciBadge={currentFixture.ciBadge}
        blockingCount={blockingCount}
        prUrl={state.modeB.prUrl}
        modeBLoading={state.modeB.loading}
        onToggleTheme={handleToggleTheme}
        onChangeMode={(mode) => dispatch({ type: 'SET_MODE', mode })}
        onSelectFixture={(fixtureId) => dispatch({ type: 'SELECT_FIXTURE', fixtureId })}
        onChangePrUrl={(url) => dispatch({ type: 'MODE_B_SET_URL', url })}
        onSubmitPrScan={handleSubmitPrScan}
        onOpenImport={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
      />

      <LayerCapabilityStrip
        mode={state.mode}
        activeLayers={state.activeLayers}
        countsByLayer={countsByLayer}
        layerAvailability={activeReport?.layerAvailability ?? DEFAULT_MODE_B_AVAILABILITY}
        onToggleLayer={(layer) => dispatch({ type: 'TOGGLE_LAYER', layer })}
        onOpenImport={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
      />

      {dropErrorToast && (
        <div className="status-banner banner-error" role="alert">
          <div className="drop-error-content">
            <strong>Invalid FluoroReport JSON ({dropErrorToast.fileName}):</strong>{' '}
            <span>{dropErrorToast.errors.join(' · ')}</span>
          </div>
          <div className="bar-group">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDropErrorToast(null);
                dispatch({ type: 'SET_IMPORT_MODAL', open: true });
              }}
            >
              Open Import Modal
            </button>
            <button
              type="button"
              className="btn"
              aria-label="Dismiss invalid JSON error"
              onClick={() => setDropErrorToast(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {state.importedReport && (
        <div className="status-banner banner-clean">
          <span>
            Inspecting Local FluoroReport: <strong>{state.importedFileName}</strong> (
            {state.importedReport.prIdentifier}) · 100% client-side
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => dispatch({ type: 'CLEAR_IMPORTED_REPORT' })}
          >
            Return to Fixture
          </button>
        </div>
      )}

      {state.mode === 'mode-b' && state.modeB.error && (
        <div className="status-banner banner-warn" role="alert">
          <span>
            <strong>Mode B Notice:</strong> {state.modeB.error}
          </span>
          {state.modeB.rateLimitedFallback && (
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'SET_MODE', mode: 'mode-a' })}
            >
              Switch to Mode A Curated Fixtures
            </button>
          )}
        </div>
      )}

      {state.mode === 'mode-b' && state.modeB.limits?.truncated && (
        <div className="status-banner banner-warn">
          <span>
            Deterministic 25-file cap applied: analyzed 25 of{' '}
            {state.modeB.limits.totalMatchingFiles} matching TS/JS files (
            {state.modeB.limits.skippedFiles.length} skipped).
          </span>
        </div>
      )}

      <div className="workspace-split">
        <FileTreeRail
          files={fileList}
          selectedFile={selectedDiffFile?.path ?? state.selectedFile}
          findings={activeFindings}
          activeLayers={activeLayersSet}
          collapsed={state.fileRailCollapsed}
          onSelectFile={(file) => dispatch({ type: 'SELECT_FILE', file })}
          onToggleCollapse={() => dispatch({ type: 'TOGGLE_FILE_RAIL' })}
        />

        <UnifiedDiffViewport
          theme={state.theme}
          file={selectedDiffFile}
          findings={activeFindings}
          activeLayers={activeLayersSet}
          selectedFindingId={state.selectedFindingId}
          clearedLines={
            selectedDiffFile
              ? state.liveRepair.clearedLinesByFile[selectedDiffFile.path] ?? []
              : []
          }
          analysisMode={state.mode === 'mode-b' ? 'syntactic_intra_pr' : 'full_typecheck'}
          jumpTarget={jumpTarget}
          onSelectFinding={(findingId, file) =>
            dispatch({ type: 'SELECT_FINDING', findingId, file })
          }
          onJumpToLocation={handleJumpToLocation}
        />

        <AutopsyDrawer
          mode={state.mode}
          drawerTab={state.drawerTab}
          fixture={state.mode === 'mode-a' && !state.importedReport ? currentFixture : null}
          report={activeReport}
          findings={activeFindings}
          selectedFinding={selectedFinding}
          liveRepair={state.liveRepair}
          analysisMode={state.mode === 'mode-b' ? 'syntactic_intra_pr' : 'full_typecheck'}
          onChangeTab={(tab) => dispatch({ type: 'SET_DRAWER_TAB', tab })}
          onSelectFinding={(findingId, file) =>
            dispatch({ type: 'SELECT_FINDING', findingId, file })
          }
          onJumpToLocation={handleJumpToLocation}
          onRunLiveAstRepair={handleRunLiveAstRepair}
          onResetLiveRepair={() => dispatch({ type: 'LIVE_REPAIR_RESET' })}
        />
      </div>

      <ImportReportModal
        open={state.showImportModal}
        onClose={() => dispatch({ type: 'SET_IMPORT_MODAL', open: false })}
        onImportSuccess={(report, fileName) =>
          dispatch({ type: 'SET_IMPORTED_REPORT', report, fileName })
        }
      />

      {globalDragActive && (
        <div className="global-drop-overlay" aria-hidden="true">
          <div className="global-drop-card">Drop FluoroReport.json to inspect locally</div>
        </div>
      )}
    </div>
  );
};
