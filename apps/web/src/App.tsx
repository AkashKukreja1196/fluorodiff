import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { LAYER_META, type Finding, type FluoroReport, type LayerId } from '@fluorodiff/core/schema';
import {
  createInitialWorkbenchState,
  DEMO_PR_URL,
  extractInitialPrUrl,
  getEffectiveFindings,
  getNavigableFindings,
  reconstructBeforeContent,
  shouldOverlayImportedOnLiveDiff,
  workbenchReducer,
} from './state/workbenchStore';
import { parseDiffByFile } from './state/priorityStacking';
import { fluoroWorkerClient } from './worker/workerClient';
import { fetchPublicPrAuto, isGitHubDirectClientError } from './api/githubDirectClient';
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

const HERO_LAYER_SPECS: Array<{
  layer: LayerId;
  glyph: string;
  name: string;
  capability: string;
  summary: string;
}> = [
  {
    layer: 'L3',
    glyph: '✕',
    name: 'Unsafe Data Flow',
    capability: 'Live Intra-PR Taint',
    summary: 'Traces unsanitized request inputs across transforms to dangerous execution sinks.',
  },
  {
    layer: 'L4',
    glyph: '⊘',
    name: 'Silent Failure & Bypass',
    capability: 'Live 6-Rule AST + Repair',
    summary: 'Catches swallowed catch blocks, @ts-ignore suppressions, and repairs AST live.',
  },
  {
    layer: 'L2',
    glyph: '▲',
    name: 'Unasserted Coverage',
    capability: 'Local CLI Vitest LCOV',
    summary: 'Flags green-CI code executed by tests that lack meaningful behavioral assertions.',
  },
  {
    layer: 'L1',
    glyph: '◆',
    name: 'Out-of-Scope Bloat',
    capability: 'Live .kiro/specs/ Contract',
    summary: 'Detects edits outside declared task specs when .kiro/specs/ is present in the PR.',
  },
];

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

  // Sync data-theme on <html> and browser theme-color chrome
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = state.theme === 'uv' ? '#07080d' : '#fcfcfd';
    }
  }, [state.theme]);

  const activeReport = useMemo(() => {
    if (state.mode === 'imported-report') return state.importedReport;
    return state.livePr.report;
  }, [state.mode, state.importedReport, state.livePr.report]);

  const activeFindings = useMemo(() => getEffectiveFindings(state), [state]);
  const navigableFindings = useMemo(() => getNavigableFindings(state), [state]);

  const navigableIndex = useMemo(
    () => navigableFindings.findIndex((f) => f.id === state.selectedFindingId),
    [navigableFindings, state.selectedFindingId],
  );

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

  const handleToggleLayer = useCallback(
    (layer: LayerId) => {
      const nextVisible = !state.activeLayers[layer];
      dispatch({ type: 'TOGGLE_LAYER', layer });
      dispatch({
        type: 'SET_ANNOUNCEMENT',
        text: `Layer ${layer} ${LAYER_META[layer].name} ${nextVisible ? 'shown' : 'hidden'}.`,
      });
    },
    [state.activeLayers],
  );

  const handleStepFinding = useCallback(
    (direction: 'next' | 'prev') => {
      if (navigableFindings.length === 0) return;
      const currentIdx = navigableFindings.findIndex((f) => f.id === state.selectedFindingId);
      const nextIdx =
        direction === 'next'
          ? currentIdx === -1
            ? 0
            : (currentIdx + 1) % navigableFindings.length
          : currentIdx === -1
            ? navigableFindings.length - 1
            : (currentIdx - 1 + navigableFindings.length) % navigableFindings.length;
      const target = navigableFindings[nextIdx];
      dispatch({ type: direction === 'next' ? 'NEXT_FINDING' : 'PREV_FINDING' });
      if (target) {
        setJumpTarget({ file: target.file, line: target.line, nonce: Date.now() });
      }
    },
    [navigableFindings, state.selectedFindingId],
  );

  // Power-user keyboard shortcuts: [B] darkroom, [1..4] layers, [J/K] findings, [Esc] dismiss
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (state.showImportModal) {
          e.preventDefault();
          dispatch({ type: 'SET_IMPORT_MODAL', open: false });
          dispatch({ type: 'SET_ANNOUNCEMENT', text: 'Import modal closed.' });
          return;
        }
        if (dropErrorToast) {
          e.preventDefault();
          setDropErrorToast(null);
          dispatch({ type: 'SET_ANNOUNCEMENT', text: 'Import error notice dismissed.' });
          return;
        }
        if (state.livePr.error) {
          e.preventDefault();
          dispatch({ type: 'CLEAR_LIVE_PR_ERROR' });
          dispatch({ type: 'SET_ANNOUNCEMENT', text: 'Scan notice dismissed.' });
          return;
        }
        if (state.selectedFindingId) {
          e.preventDefault();
          dispatch({ type: 'SELECT_FINDING', findingId: null });
          dispatch({ type: 'SET_ANNOUNCEMENT', text: 'Finding selection cleared.' });
        }
        return;
      }

      if (state.showImportModal) return;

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
        e.preventDefault();
        handleToggleLayer('L1');
      } else if (e.key === '2') {
        e.preventDefault();
        handleToggleLayer('L2');
      } else if (e.key === '3') {
        e.preventDefault();
        handleToggleLayer('L3');
      } else if (e.key === '4') {
        e.preventDefault();
        handleToggleLayer('L4');
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        handleStepFinding('next');
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        handleStepFinding('prev');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.showImportModal,
    state.livePr.error,
    state.selectedFindingId,
    dropErrorToast,
    handleToggleTheme,
    handleToggleLayer,
    handleStepFinding,
  ]);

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

  // Live Public GitHub PR URL -> Environment-Aware Auto Loader -> Isolated Web Worker
  const runLivePrScan = useCallback(
    async (rawUrl: string, tokenOverride?: string) => {
      const prUrl = rawUrl.trim();
      if (!prUrl) return;

      const activeToken =
        tokenOverride !== undefined ? tokenOverride.trim() : state.livePr.githubToken.trim();

      dispatch({ type: 'LIVE_PR_SET_URL', url: prUrl });
      dispatch({ type: 'LIVE_PR_SCAN_START' });
      try {
        const data = await fetchPublicPrAuto(prUrl, activeToken || undefined, {
          bypassCache: Boolean(tokenOverride),
        });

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
        if (isGitHubDirectClientError(err)) {
          dispatch({
            type: 'LIVE_PR_SCAN_ERROR',
            error: err.message,
            errorCode: err.code,
            rateLimitedFallback: err.rateLimited || err.code === 'RATE_LIMITED',
          });
        } else {
          dispatch({
            type: 'LIVE_PR_SCAN_ERROR',
            error:
              err instanceof Error
                ? err.message
                : 'Network error fetching public GitHub pull request.',
            errorCode: 'NETWORK_ERROR',
            rateLimitedFallback: true,
          });
        }
      }
    },
    [state.livePr.githubToken],
  );

  const handleSubmitPrScan = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      await runLivePrScan(state.livePr.prUrl);
    },
    [runLivePrScan, state.livePr.prUrl],
  );

  const handleApplyGithubToken = useCallback(
    (token: string) => {
      dispatch({ type: 'SET_GITHUB_TOKEN', token });
      const targetUrl = state.livePr.prUrl.trim() || DEMO_PR_URL;
      void runLivePrScan(targetUrl, token);
    },
    [state.livePr.prUrl, runLivePrScan],
  );

  // Auto-load ?pr=<url> on initial mount (100% live GitHub API call, stays sunlit until [B])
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

  const handleCloseImportModal = useCallback(() => {
    dispatch({ type: 'SET_IMPORT_MODAL', open: false });
  }, []);

  const handleImportSuccess = useCallback((report: FluoroReport, fileName: string) => {
    dispatch({ type: 'SET_IMPORTED_REPORT', report, fileName });
  }, []);

  const emptyViewportContent = (
    <section className="empty-hero" aria-labelledby="hero-headline">
      <header className="empty-hero-header">
        <h1 id="hero-headline" className="empty-hero-title">
          Expose what green CI hides.
        </h1>
        <p className="empty-hero-lead">
          Paste any public GitHub PR URL above or run a live scan on our real green-CI TypeScript
          PR. Every layer runs deterministically in an isolated Web Worker—zero mocks, zero server
          uploads.
        </p>
      </header>

      <div className="empty-hero-actions">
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
          Paste GitHub PR URL
        </button>
      </div>

      <div className="layer-spec-grid" role="list" aria-label="Four deterministic forensic layers">
        {HERO_LAYER_SPECS.map((spec) => (
          <div key={spec.layer} className="layer-spec-cell" data-layer={spec.layer} role="listitem">
            <div className="layer-spec-head">
              <span className="layer-spec-name">
                <span className="layer-spec-glyph" aria-hidden="true">
                  {spec.glyph}
                </span>
                <span>{spec.name}</span>
              </span>
              <span className="cap-badge" translate="no">
                {spec.layer} · {spec.capability}
              </span>
            </div>
            <p className="layer-spec-desc">{spec.summary}</p>
          </div>
        ))}
      </div>

      <div className="hero-dropzone">
        <div className="hero-dropzone-top">
          <div className="hero-dropzone-copy">
            <strong>Inspect a local 4-layer FluoroReport.json</strong>
            <span>
              Drag and drop anywhere in the window or browse locally—0 bytes leave your browser.
            </span>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
          >
            Import Local FluoroReport.json
          </button>
        </div>
        <div className="code-block-mini" translate="no">
          node packages/cli/dist/index.js scan --json &gt; fluororeport.json
        </div>
      </div>

      <div className="hero-shortcuts" aria-label="Keyboard shortcuts">
        <span className="hero-shortcut-item">
          <kbd className="kbd-badge">B</kbd> Blacklight
        </span>
        <span className="hero-shortcut-item">
          <kbd className="kbd-badge">1–4</kbd> Filter Layers
        </span>
        <span className="hero-shortcut-item">
          <kbd className="kbd-badge">J</kbd>
          <kbd className="kbd-badge">K</kbd> Next / Prev Finding
        </span>
        <span className="hero-shortcut-item">
          <kbd className="kbd-badge">Esc</kbd> Clear
        </span>
      </div>
    </section>
  );

  return (
    <div className="workbench-root">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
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
        onToggleLayer={handleToggleLayer}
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
              className="btn btn-sm"
              onClick={() => {
                setDropErrorToast(null);
                dispatch({ type: 'SET_IMPORT_MODAL', open: true });
              }}
            >
              Open Import Modal
            </button>
            <button
              type="button"
              className="btn btn-sm"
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
            Inspecting Local FluoroReport: <strong translate="no">{state.importedFileName}</strong>{' '}
            (<span translate="no">{state.importedReport.prIdentifier}</span>) · 100% client-side
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => dispatch({ type: 'CLEAR_IMPORTED_REPORT' })}
          >
            Close Imported Report
          </button>
        </div>
      )}

      {state.mode === 'live-pr' && state.livePr.error && (
        <div className="status-banner banner-warn" role="alert">
          <div className="drop-error-content">
            <strong>Live PR Scan Notice:</strong> {state.livePr.error}
          </div>
          <div className="bar-group">
            {state.livePr.rateLimitedFallback && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => dispatch({ type: 'SET_IMPORT_MODAL', open: true })}
              >
                Import Local JSON
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              aria-label="Dismiss scan notice"
              onClick={() => dispatch({ type: 'CLEAR_LIVE_PR_ERROR' })}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {state.mode === 'live-pr' && state.livePr.prMeta && (
        <div
          className={`status-banner ${
            state.theme === 'sunlit' && blockingCount > 0 ? 'sunlit-reveal-banner' : ''
          }`}
        >
          <span className="pr-provenance-meta">
            <strong translate="no">
              {state.livePr.prMeta.owner}/{state.livePr.prMeta.repo}#{state.livePr.prMeta.number}
            </strong>
            <span className="pr-provenance-title">{state.livePr.prMeta.title}</span>
            {state.livePr.elapsedMs !== null && (
              <span className="cap-badge">{state.livePr.elapsedMs}ms</span>
            )}
            {state.livePr.cache?.hit && <span className="cap-badge">cached</span>}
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
              <span className="sunlit-reveal-copy">
                Sunlit view — <strong>{blockingCount}</strong> hidden defect
                {blockingCount === 1 ? '' : 's'} detected.
              </span>
              <button type="button" className="btn btn-sm btn-uv-prompt" onClick={handleToggleTheme}>
                <kbd className="kbd-badge" aria-hidden="true">
                  B
                </kbd>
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
            onToggleTheme={handleToggleTheme}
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
          navigableCount={navigableFindings.length}
          navigableIndex={navigableIndex}
          liveRepair={state.liveRepair}
          analysisMode={state.mode === 'live-pr' ? 'syntactic_intra_pr' : 'full_typecheck'}
          githubToken={state.livePr.githubToken}
          rateLimitedAlert={
            state.livePr.rateLimitedFallback || state.livePr.errorCode === 'UNAUTHORIZED_TOKEN'
          }
          prLoading={state.livePr.loading}
          onSelectFinding={(findingId, file) =>
            dispatch({ type: 'SELECT_FINDING', findingId, file })
          }
          onPrevFinding={() => handleStepFinding('prev')}
          onNextFinding={() => handleStepFinding('next')}
          onJumpToLocation={handleJumpToLocation}
          onRunLiveAstRepair={handleRunLiveAstRepair}
          onResetLiveRepair={() => dispatch({ type: 'LIVE_REPAIR_RESET' })}
          onApplyGithubToken={handleApplyGithubToken}
          onClearGithubToken={() => dispatch({ type: 'CLEAR_GITHUB_TOKEN' })}
        />
      </div>

      <ImportReportModal
        open={state.showImportModal}
        onClose={handleCloseImportModal}
        onImportSuccess={handleImportSuccess}
      />

      {globalDragActive && (
        <div className="global-drop-overlay" aria-hidden="true">
          <div className="global-drop-card">Drop FluoroReport.json to inspect locally</div>
        </div>
      )}
    </div>
  );
};
