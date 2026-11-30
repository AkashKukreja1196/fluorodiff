import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Finding, LayerId } from '@fluorodiff/core/schema';
import {
  createInitialWorkbenchState,
  DEMO_PR_URL,
  extractInitialPrUrl,
  reconstructBeforeContent,
  shouldOverlayImportedOnLiveDiff,
  workbenchReducer,
} from './state/workbenchStore';
import { parseDiffByFile } from './state/priorityStacking';
import { fluoroWorkerClient } from './worker/workerClient';
import type { GitHubPrProxyResponse } from './worker/protocol';
import { fetchPublicPrDirectlyFromGitHub } from './api/githubDirectClient';
import { TopForensicBar } from './components/TopForensicBar';
import { LayerCapabilityStrip } from './components/LayerCapabilityStrip';
import { FileTreeRail } from './components/FileTreeRail';
import { UnifiedDiffViewport } from './components/UnifiedDiffViewport';
import { AutopsyDrawer } from './components/AutopsyDrawer';
import { ImportReportModal, validateFluoroReportText } from './components/ImportReportModal';
import { ImportedFindingsInspector } from './components/ImportedFindingsInspector';

const DEFAULT_LIVE_PR_AVAILABILITY = {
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

  // Sync data-theme on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state.theme]);

  // Active report & findings depending on Live PR / Live Repair / Imported Report
  const activeReport = useMemo(() => {
    if (state.mode === 'imported-report') return state.importedReport;
    return state.livePr.report;
  }, [state.mode, state.importedReport, state.livePr.report]);

  const activeFindings: readonly Finding[] = useMemo(() => {
    if (state.mode === 'live-pr' && state.liveRepair.active) {
      return state.liveRepair.updatedFindings;
    }
    return activeReport?.findings ?? [];
  }, [state.mode, state.liveRepair, activeReport]);

  const activeDiffText = useMemo(() => {
    if (state.mode === 'imported-report') {
      return shouldOverlayImportedOnLiveDiff(state) ? state.livePr.diffText : '';
    }
    if (state.liveRepair.active) {
      return state.liveRepair.updatedDiffText;
    }
    return state.livePr.diffText;
  }, [state]);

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

  const canRunLiveRepair = useMemo(
    () => state.mode === 'live-pr' && Object.keys(state.livePr.files).length > 0,
    [state.mode, state.livePr.files],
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

  // Live In-Browser TS AST Repair + Re-Scan directly on real fetched PR files
  const handleRunLiveAstRepair = useCallback(
    async (targetFindings: Finding[]) => {
      if (!state.livePr.prMeta || !state.livePr.report) return;
      dispatch({ type: 'LIVE_REPAIR_START' });
      try {
        const currentFiles = state.liveRepair.active
          ? state.liveRepair.repairedFiles
          : state.livePr.files;

        const prIdentifier = `${state.livePr.prMeta.owner}/${state.livePr.prMeta.repo}#${state.livePr.prMeta.number}`;

        const res = await fluoroWorkerClient.runLiveAstRepair({
          prIdentifier,
          beforeFiles: state.livePr.beforeFiles,
          files: currentFiles,
          specsDirFiles: state.livePr.specsDirFiles,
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

        const preservedNonL4 = state.livePr.report.findings.filter((f) => f.layer !== 'L4');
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
    [state.livePr, state.liveRepair],
  );

  // Live Public GitHub PR URL -> Edge Proxy -> Isolated Web Worker
  const runLivePrScan = useCallback(async (rawUrl: string) => {
    const prUrl = rawUrl.trim();
    if (!prUrl) return;

    dispatch({ type: 'LIVE_PR_SET_URL', url: prUrl });
    dispatch({ type: 'LIVE_PR_SCAN_START' });
    try {
      let data: GitHubPrProxyResponse;
      const proxyRes = await fetch(`/api/github/pr?url=${encodeURIComponent(prUrl)}`).catch(
        () => null,
      );
      const contentType = proxyRes?.headers.get('content-type') ?? '';

      if (proxyRes && contentType.includes('application/json')) {
        const json = (await proxyRes.json()) as GitHubPrProxyResponse & {
          error?: string;
          message?: string;
          fallbackRecommended?: boolean;
        };
        if (!proxyRes.ok) {
          dispatch({
            type: 'LIVE_PR_SCAN_ERROR',
            error: json.message ?? `GitHub proxy returned HTTP ${proxyRes.status}`,
            rateLimitedFallback: proxyRes.status === 503 || Boolean(json.fallbackRecommended),
          });
          return;
        }
        data = json;
      } else {
        // Static host fallback (e.g., GitHub Pages): fetch public PR directly from api.github.com + raw.githubusercontent.com
        data = await fetchPublicPrDirectlyFromGitHub(prUrl);
      }

      const prIdentifier = `${data.pr.owner}/${data.pr.repo}#${data.pr.number}`;
      const scanResult = await fluoroWorkerClient.scanModeB(
        prIdentifier,
        data.files,
        data.kiroSpecs,
      );

      const filesMap: Record<string, string> = {};
      const beforeFilesMap: Record<string, string> = {};
      for (const f of data.files) {
        filesMap[f.path] = f.headContent;
        beforeFilesMap[f.path] =
          typeof f.baseContent === 'string'
            ? f.baseContent
            : reconstructBeforeContent(f.headContent, f.patch, f.status);
      }

      const specsDirFiles: Record<string, string> = {};
      for (const s of data.kiroSpecs) {
        specsDirFiles[s.path] = s.content;
      }

      dispatch({
        type: 'LIVE_PR_SCAN_SUCCESS',
        prMeta: data.pr,
        limits: data.limits,
        cache: data.cache,
        files: filesMap,
        beforeFiles: beforeFilesMap,
        specsDirFiles,
        diffText: scanResult.diffText,
        report: scanResult.report,
        elapsedMs: scanResult.elapsedMs,
      });
    } catch (err) {
      dispatch({
        type: 'LIVE_PR_SCAN_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Network error contacting /api/github/pr edge proxy.',
        rateLimitedFallback: true,
      });
    }
  }, []);

  const handleSubmitPrScan = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      await runLivePrScan(state.livePr.prUrl);
    },
    [runLivePrScan, state.livePr.prUrl],
  );

  // Auto-load ?pr=<url> on initial mount (100% live GitHub API call, zero mock data)
  const initialPrTriggeredRef = useRef(false);
  useEffect(() => {
    if (initialPrTriggeredRef.current) return;
    const initialPrUrl = extractInitialPrUrl(window.location.search);
    if (!initialPrUrl) return;
    initialPrTriggeredRef.current = true;
    void runLivePrScan(initialPrUrl);
  }, [runLivePrScan]);

  const handleJumpToLocation = useCallback((file: string, line: number) => {
    dispatch({ type: 'SELECT_FILE', file });
    setJumpTarget({ file, line, nonce: Date.now() });
  }, []);

  const emptyViewportContent = (
    <div style={{ maxWidth: 680, margin: '48px auto', padding: '0 24px' }}>
      <div className="drawer-card" style={{ gap: 14, padding: 20 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>
          FluoroDiff Forensic Workbench — Real PR &amp; CLI Scanner
        </h2>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
          Zero mock or seed data. Paste any public GitHub PR URL above—or launch a live scan against
          our real public green-CI TypeScript PR—to run static L3 taint, L4 AST bypass detection,
          live <code>.kiro/specs/</code> L1 scope checks, and in-browser TS AST repair in an
          isolated Web Worker.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary-demo"
            disabled={state.livePr.loading}
            onClick={() => void runLivePrScan(DEMO_PR_URL)}
          >
            {state.livePr.loading
              ? 'Scanning Real Green-CI PR #1…'
              : '⚡ Scan Real Green-CI PR #1 (fluorodiff-demo-target)'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => document.getElementById('pr-url-input')?.focus()}
          >
            Paste Public GitHub PR URL
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
          >
            Import Local FluoroReport.json
          </button>
        </div>
        <div className="code-block-mini">
          # Or generate a full 4-layer report locally (including Layer 2 Vitest LCOV):
          {'\n'}node packages/cli/dist/index.js scan --json &gt; fluororeport.json
        </div>
      </div>
    </div>
  );

  return (
    <div className="workbench-root">
      <div className="uv-atmosphere-layer" aria-hidden="true" />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {state.announcement}
      </div>

      <TopForensicBar
        theme={state.theme}
        blockingCount={blockingCount}
        prUrl={state.livePr.prUrl}
        prLoading={state.livePr.loading}
        onToggleTheme={handleToggleTheme}
        onChangePrUrl={(url) => dispatch({ type: 'LIVE_PR_SET_URL', url })}
        onSubmitPrScan={handleSubmitPrScan}
        onOpenImport={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
      />

      <LayerCapabilityStrip
        mode={state.mode}
        activeLayers={state.activeLayers}
        countsByLayer={countsByLayer}
        layerAvailability={activeReport?.layerAvailability ?? DEFAULT_LIVE_PR_AVAILABILITY}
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
            Close Imported Report
          </button>
        </div>
      )}

      {state.mode === 'live-pr' && state.livePr.error && (
        <div className="status-banner banner-warn" role="alert">
          <span>
            <strong>Live PR Scan Notice:</strong> {state.livePr.error}
          </span>
          {state.livePr.rateLimitedFallback && (
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
            >
              Import Local FluoroReport JSON
            </button>
          )}
        </div>
      )}

      {state.mode === 'live-pr' && state.livePr.prMeta && (
        <div
          className={`status-banner ${
            state.theme === 'sunlit' && blockingCount > 0 ? 'sunlit-reveal-banner' : ''
          }`}
        >
          <span className="pr-provenance-meta">
            <strong>
              {state.livePr.prMeta.owner}/{state.livePr.prMeta.repo}#{state.livePr.prMeta.number}
            </strong>{' '}
            · {state.livePr.prMeta.title}
            {state.livePr.elapsedMs !== null && ` · ${state.livePr.elapsedMs}ms`}
            {' · '}
            <a
              href={state.livePr.prMeta.url}
              target="_blank"
              rel="noreferrer"
              className="pr-external-link"
            >
              GitHub ↗
            </a>
          </span>
          {state.theme === 'sunlit' && blockingCount > 0 && (
            <div className="bar-group">
              <span>
                Sunlit view — <strong>{blockingCount}</strong> hidden defect
                {blockingCount === 1 ? '' : 's'} detected.
              </span>
              <button type="button" className="btn btn-uv-prompt" onClick={handleToggleTheme}>
                <span className="kbd-badge" aria-hidden="true">
                  B
                </span>
                <span>Turn Off Lights</span>
              </button>
            </div>
          )}
        </div>
      )}

      {state.mode === 'live-pr' && state.livePr.limits?.truncated && (
        <div className="status-banner banner-warn">
          <span>
            Deterministic 25-file cap applied: analyzed 25 of{' '}
            {state.livePr.limits.totalMatchingFiles} matching TS/JS files (
            {state.livePr.limits.skippedFiles.length} skipped).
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

        {state.mode === 'imported-report' && state.importedReport && !selectedDiffFile ? (
          <ImportedFindingsInspector
            report={state.importedReport}
            fileName={state.importedFileName}
            activeLayers={activeLayersSet}
            selectedFile={state.selectedFile}
            selectedFindingId={state.selectedFindingId}
            onSelectFinding={(findingId, file) =>
              dispatch({ type: 'SELECT_FINDING', findingId, file })
            }
          />
        ) : (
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
            analysisMode={state.mode === 'live-pr' ? 'syntactic_intra_pr' : 'full_typecheck'}
            jumpTarget={jumpTarget}
            emptyState={emptyViewportContent}
            onSelectFinding={(findingId, file) =>
              dispatch({ type: 'SELECT_FINDING', findingId, file })
            }
            onJumpToLocation={handleJumpToLocation}
          />
        )}

        <AutopsyDrawer
          mode={state.mode}
          canRunLiveRepair={canRunLiveRepair}
          report={activeReport}
          findings={activeFindings}
          selectedFinding={selectedFinding}
          liveRepair={state.liveRepair}
          analysisMode={state.mode === 'live-pr' ? 'syntactic_intra_pr' : 'full_typecheck'}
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
