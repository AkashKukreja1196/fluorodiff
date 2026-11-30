import type { Finding, FluoroReport, LayerId } from '@fluorodiff/core/schema';
import type { GitHubPrProxyResponse } from '../worker/protocol';

export type WorkbenchTheme = 'sunlit' | 'uv';
export type WorkbenchMode = 'live-pr' | 'imported-report';

export const DEMO_PR_URL =
  'https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1';

const GITHUB_PR_URL_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:\/.*)?$/;

export function extractInitialPrUrl(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const candidate = params.get('pr')?.trim() ?? '';
  if (!candidate || !GITHUB_PR_URL_RE.test(candidate)) {
    return null;
  }
  return candidate;
}

export function shouldOverlayImportedOnLiveDiff(state: WorkbenchState): boolean {
  if (state.mode !== 'imported-report' || !state.importedReport) return false;
  if (!state.livePr.prMeta || !state.livePr.diffText.trim()) return false;
  const liveId = `${state.livePr.prMeta.owner}/${state.livePr.prMeta.repo}#${state.livePr.prMeta.number}`;
  return liveId === state.importedReport.prIdentifier;
}

export interface LiveRepairState {
  active: boolean;
  running: boolean;
  repairedFiles: Record<string, string>;
  updatedDiffText: string;
  clearedFindingIds: string[];
  clearedLinesByFile: Record<string, number[]>;
  updatedFindings: Finding[];
  elapsedMs: number;
  error: string | null;
}

export interface LivePrState {
  prUrl: string;
  loading: boolean;
  prMeta: GitHubPrProxyResponse['pr'] | null;
  limits: GitHubPrProxyResponse['limits'] | null;
  cache: GitHubPrProxyResponse['cache'] | null;
  files: Record<string, string>;
  beforeFiles: Record<string, string>;
  specsDirFiles: Record<string, string>;
  diffText: string;
  report: FluoroReport | null;
  elapsedMs: number | null;
  error: string | null;
  rateLimitedFallback: boolean;
}

export interface WorkbenchState {
  theme: WorkbenchTheme;
  mode: WorkbenchMode;
  activeLayers: Record<LayerId, boolean>;
  selectedFile: string;
  selectedFindingId: string | null;
  fileRailCollapsed: boolean;
  showImportModal: boolean;
  importedReport: FluoroReport | null;
  importedFileName: string | null;
  liveRepair: LiveRepairState;
  livePr: LivePrState;
  announcement: string;
}

export type WorkbenchAction =
  | { type: 'TOGGLE_THEME' }
  | { type: 'SET_THEME'; theme: WorkbenchTheme }
  | { type: 'TOGGLE_LAYER'; layer: LayerId }
  | { type: 'SELECT_FILE'; file: string }
  | { type: 'SELECT_FINDING'; findingId: string | null; file?: string }
  | { type: 'TOGGLE_FILE_RAIL' }
  | { type: 'SET_IMPORT_MODAL'; open: boolean }
  | { type: 'SET_IMPORTED_REPORT'; report: FluoroReport; fileName: string }
  | { type: 'CLEAR_IMPORTED_REPORT' }
  | { type: 'LIVE_REPAIR_START' }
  | {
      type: 'LIVE_REPAIR_SUCCESS';
      repairedFiles: Record<string, string>;
      updatedDiffText: string;
      clearedFindingIds: string[];
      clearedLinesByFile: Record<string, number[]>;
      updatedFindings: Finding[];
      elapsedMs: number;
    }
  | { type: 'LIVE_REPAIR_ERROR'; error: string }
  | { type: 'LIVE_REPAIR_RESET' }
  | { type: 'LIVE_PR_SET_URL'; url: string }
  | { type: 'LIVE_PR_SCAN_START' }
  | {
      type: 'LIVE_PR_SCAN_SUCCESS';
      prMeta: GitHubPrProxyResponse['pr'];
      limits: GitHubPrProxyResponse['limits'];
      cache: GitHubPrProxyResponse['cache'];
      files: Record<string, string>;
      beforeFiles: Record<string, string>;
      specsDirFiles: Record<string, string>;
      diffText: string;
      report: FluoroReport;
      elapsedMs: number;
    }
  | { type: 'LIVE_PR_SCAN_ERROR'; error: string; rateLimitedFallback?: boolean }
  | { type: 'SET_ANNOUNCEMENT'; text: string };

const EMPTY_LIVE_REPAIR: LiveRepairState = {
  active: false,
  running: false,
  repairedFiles: {},
  updatedDiffText: '',
  clearedFindingIds: [],
  clearedLinesByFile: {},
  updatedFindings: [],
  elapsedMs: 0,
  error: null,
};

export function reconstructBeforeContent(
  headContent: string,
  patch: string,
  status: string,
): string {
  if (status === 'added' || !patch.trim()) {
    return '';
  }

  const headLines = headContent.split('\n');
  const patchLines = patch.split('\n');
  const beforeLines: string[] = [];
  let headIdx = 0;
  let i = 0;

  while (i < patchLines.length) {
    const header = patchLines[i]!;
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(header);
    if (!match) {
      i += 1;
      continue;
    }

    const newStart = Math.max(1, Number.parseInt(match[3]!, 10));
    const targetHeadIdx = newStart - 1;
    while (headIdx < targetHeadIdx && headIdx < headLines.length) {
      beforeLines.push(headLines[headIdx]!);
      headIdx += 1;
    }

    i += 1;
    while (i < patchLines.length && !patchLines[i]!.startsWith('@@')) {
      const line = patchLines[i]!;
      if (line.startsWith('-')) {
        beforeLines.push(line.slice(1));
      } else if (line.startsWith('+')) {
        headIdx += 1;
      } else if (line.startsWith(' ')) {
        beforeLines.push(line.slice(1));
        headIdx += 1;
      }
      i += 1;
    }
  }

  while (headIdx < headLines.length) {
    beforeLines.push(headLines[headIdx]!);
    headIdx += 1;
  }

  return beforeLines.join('\n');
}

export function createInitialWorkbenchState(): WorkbenchState {
  return {
    theme: 'sunlit',
    mode: 'live-pr',
    activeLayers: { L1: true, L2: true, L3: true, L4: true },
    selectedFile: '',
    selectedFindingId: null,
    fileRailCollapsed: false,
    showImportModal: false,
    importedReport: null,
    importedFileName: null,
    liveRepair: EMPTY_LIVE_REPAIR,
    livePr: {
      prUrl: '',
      loading: false,
      prMeta: null,
      limits: null,
      cache: null,
      files: {},
      beforeFiles: {},
      specsDirFiles: {},
      diffText: '',
      report: null,
      elapsedMs: null,
      error: null,
      rateLimitedFallback: false,
    },
    announcement: '',
  };
}

export function workbenchReducer(state: WorkbenchState, action: WorkbenchAction): WorkbenchState {
  switch (action.type) {
    case 'TOGGLE_THEME': {
      const nextTheme: WorkbenchTheme = state.theme === 'sunlit' ? 'uv' : 'sunlit';
      return {
        ...state,
        theme: nextTheme,
      };
    }

    case 'SET_THEME':
      return { ...state, theme: action.theme };

    case 'TOGGLE_LAYER':
      return {
        ...state,
        activeLayers: {
          ...state.activeLayers,
          [action.layer]: !state.activeLayers[action.layer],
        },
      };

    case 'SELECT_FILE':
      return {
        ...state,
        selectedFile: action.file,
      };

    case 'SELECT_FINDING':
      return {
        ...state,
        selectedFindingId: action.findingId,
        selectedFile: action.file ?? state.selectedFile,
      };

    case 'TOGGLE_FILE_RAIL':
      return { ...state, fileRailCollapsed: !state.fileRailCollapsed };

    case 'SET_IMPORT_MODAL':
      return { ...state, showImportModal: action.open };

    case 'SET_IMPORTED_REPORT': {
      const firstFile = action.report.findings[0]?.file ?? '';
      return {
        ...state,
        mode: 'imported-report',
        importedReport: action.report,
        importedFileName: action.fileName,
        showImportModal: false,
        liveRepair: EMPTY_LIVE_REPAIR,
        selectedFile: firstFile,
        selectedFindingId: action.report.findings[0]?.id ?? null,
        theme: 'uv',
        announcement: `Imported local FluoroReport ${action.fileName} with ${action.report.summary.totalBlocking} blocking findings.`,
      };
    }

    case 'CLEAR_IMPORTED_REPORT': {
      const prFirstFile =
        state.livePr.report?.findings[0]?.file ?? Object.keys(state.livePr.files)[0] ?? '';
      return {
        ...state,
        mode: 'live-pr',
        importedReport: null,
        importedFileName: null,
        selectedFile: prFirstFile,
        selectedFindingId: state.livePr.report?.findings[0]?.id ?? null,
      };
    }

    case 'LIVE_REPAIR_START':
      return {
        ...state,
        liveRepair: {
          ...state.liveRepair,
          running: true,
          error: null,
        },
      };

    case 'LIVE_REPAIR_SUCCESS':
      return {
        ...state,
        liveRepair: {
          active: true,
          running: false,
          repairedFiles: action.repairedFiles,
          updatedDiffText: action.updatedDiffText,
          clearedFindingIds: action.clearedFindingIds,
          clearedLinesByFile: action.clearedLinesByFile,
          updatedFindings: action.updatedFindings,
          elapsedMs: action.elapsedMs,
          error: null,
        },
        announcement: `Cleared ${action.clearedFindingIds.length} Layer 4 finding(s) via live in-browser TS AST repair in ${action.elapsedMs}ms.`,
      };

    case 'LIVE_REPAIR_ERROR':
      return {
        ...state,
        liveRepair: {
          ...state.liveRepair,
          running: false,
          error: action.error,
        },
      };

    case 'LIVE_REPAIR_RESET':
      return {
        ...state,
        liveRepair: EMPTY_LIVE_REPAIR,
        announcement: 'Diff reset to original fetched PR files.',
      };

    case 'LIVE_PR_SET_URL':
      return {
        ...state,
        livePr: {
          ...state.livePr,
          prUrl: action.url,
          error: null,
        },
      };

    case 'LIVE_PR_SCAN_START':
      return {
        ...state,
        mode: 'live-pr',
        importedReport: null,
        importedFileName: null,
        liveRepair: EMPTY_LIVE_REPAIR,
        livePr: {
          ...state.livePr,
          loading: true,
          error: null,
          rateLimitedFallback: false,
        },
      };

    case 'LIVE_PR_SCAN_SUCCESS': {
      const firstFile = action.report.findings[0]?.file ?? Object.keys(action.files)[0] ?? '';
      const hiddenCount = action.report.summary.totalBlocking;
      return {
        ...state,
        mode: 'live-pr',
        theme: 'sunlit',
        selectedFile: firstFile,
        selectedFindingId: action.report.findings[0]?.id ?? null,
        liveRepair: EMPTY_LIVE_REPAIR,
        livePr: {
          ...state.livePr,
          loading: false,
          prMeta: action.prMeta,
          limits: action.limits,
          cache: action.cache,
          files: action.files,
          beforeFiles: action.beforeFiles,
          specsDirFiles: action.specsDirFiles,
          diffText: action.diffText,
          report: action.report,
          elapsedMs: action.elapsedMs,
          error: null,
          rateLimitedFallback: false,
        },
        announcement:
          hiddenCount > 0
            ? `Live PR scan completed in ${action.elapsedMs}ms: ${hiddenCount} hidden finding(s) detected in Sunlit view. Press B to enable Ultraviolet Darkroom.`
            : `Live PR scan completed in ${action.elapsedMs}ms: 0 blocking findings detected.`,
      };
    }

    case 'LIVE_PR_SCAN_ERROR':
      return {
        ...state,
        livePr: {
          ...state.livePr,
          loading: false,
          error: action.error,
          rateLimitedFallback: Boolean(action.rateLimitedFallback),
        },
      };

    case 'SET_ANNOUNCEMENT':
      return { ...state, announcement: action.text };

    default:
      return state;
  }
}
