import type { Finding, FluoroReport, LayerId } from '@fluorodiff/core/schema';
import { CURATED_FIXTURE_MAP, DEFAULT_FIXTURE_ID, type CuratedFixtureId } from '@fluorodiff/fixtures';
import type { GitHubPrProxyResponse } from '../worker/protocol';

export type WorkbenchTheme = 'sunlit' | 'uv';
export type WorkbenchMode = 'mode-a' | 'mode-b';
export type DrawerTab = 'autopsy' | 'replay';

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

export interface ModeBState {
  prUrl: string;
  loading: boolean;
  prMeta: GitHubPrProxyResponse['pr'] | null;
  limits: GitHubPrProxyResponse['limits'] | null;
  cache: GitHubPrProxyResponse['cache'] | null;
  diffText: string;
  report: FluoroReport | null;
  elapsedMs: number | null;
  error: string | null;
  rateLimitedFallback: boolean;
}

export interface WorkbenchState {
  theme: WorkbenchTheme;
  mode: WorkbenchMode;
  fixtureId: CuratedFixtureId;
  activeLayers: Record<LayerId, boolean>;
  selectedFile: string;
  selectedFindingId: string | null;
  drawerTab: DrawerTab;
  fileRailCollapsed: boolean;
  showImportModal: boolean;
  importedReport: FluoroReport | null;
  importedFileName: string | null;
  liveRepair: LiveRepairState;
  modeB: ModeBState;
  announcement: string;
}

export type WorkbenchAction =
  | { type: 'TOGGLE_THEME' }
  | { type: 'SET_THEME'; theme: WorkbenchTheme }
  | { type: 'SET_MODE'; mode: WorkbenchMode }
  | { type: 'SELECT_FIXTURE'; fixtureId: CuratedFixtureId }
  | { type: 'TOGGLE_LAYER'; layer: LayerId }
  | { type: 'SELECT_FILE'; file: string }
  | { type: 'SELECT_FINDING'; findingId: string | null; file?: string }
  | { type: 'SET_DRAWER_TAB'; tab: DrawerTab }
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
  | { type: 'MODE_B_SET_URL'; url: string }
  | { type: 'MODE_B_SCAN_START' }
  | {
      type: 'MODE_B_SCAN_SUCCESS';
      prMeta: GitHubPrProxyResponse['pr'];
      limits: GitHubPrProxyResponse['limits'];
      cache: GitHubPrProxyResponse['cache'];
      diffText: string;
      report: FluoroReport;
      elapsedMs: number;
    }
  | { type: 'MODE_B_SCAN_ERROR'; error: string; rateLimitedFallback?: boolean }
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

export function createInitialWorkbenchState(): WorkbenchState {
  const defaultFixture = CURATED_FIXTURE_MAP[DEFAULT_FIXTURE_ID];
  const firstFile =
    defaultFixture.report.findings[0]?.file ?? Object.keys(defaultFixture.files)[0] ?? '';

  return {
    theme: 'sunlit',
    mode: 'mode-a',
    fixtureId: DEFAULT_FIXTURE_ID,
    activeLayers: { L1: true, L2: true, L3: true, L4: true },
    selectedFile: firstFile,
    selectedFindingId: defaultFixture.report.findings[0]?.id ?? null,
    drawerTab: 'autopsy',
    fileRailCollapsed: false,
    showImportModal: false,
    importedReport: null,
    importedFileName: null,
    liveRepair: EMPTY_LIVE_REPAIR,
    modeB: {
      prUrl: '',
      loading: false,
      prMeta: null,
      limits: null,
      cache: null,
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

    case 'SET_MODE':
      return {
        ...state,
        mode: action.mode,
        drawerTab: action.mode === 'mode-b' ? 'autopsy' : state.drawerTab,
      };

    case 'SELECT_FIXTURE': {
      const fixture = CURATED_FIXTURE_MAP[action.fixtureId];
      const firstFile = fixture.report.findings[0]?.file ?? Object.keys(fixture.files)[0] ?? '';
      return {
        ...state,
        mode: 'mode-a',
        fixtureId: action.fixtureId,
        importedReport: null,
        importedFileName: null,
        liveRepair: EMPTY_LIVE_REPAIR,
        selectedFile: firstFile,
        selectedFindingId: fixture.report.findings[0]?.id ?? null,
        drawerTab: 'autopsy',
      };
    }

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
        drawerTab: 'autopsy',
      };

    case 'SET_DRAWER_TAB':
      return { ...state, drawerTab: action.tab };

    case 'TOGGLE_FILE_RAIL':
      return { ...state, fileRailCollapsed: !state.fileRailCollapsed };

    case 'SET_IMPORT_MODAL':
      return { ...state, showImportModal: action.open };

    case 'SET_IMPORTED_REPORT': {
      const firstFile = action.report.findings[0]?.file ?? state.selectedFile;
      return {
        ...state,
        mode: 'mode-a',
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
      const fixture = CURATED_FIXTURE_MAP[state.fixtureId];
      return {
        ...state,
        importedReport: null,
        importedFileName: null,
        selectedFile: fixture.report.findings[0]?.file ?? Object.keys(fixture.files)[0] ?? '',
        selectedFindingId: fixture.report.findings[0]?.id ?? null,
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
        announcement: 'Fixture reset to original un-repaired state.',
      };

    case 'MODE_B_SET_URL':
      return {
        ...state,
        modeB: {
          ...state.modeB,
          prUrl: action.url,
          error: null,
        },
      };

    case 'MODE_B_SCAN_START':
      return {
        ...state,
        mode: 'mode-b',
        modeB: {
          ...state.modeB,
          loading: true,
          error: null,
          rateLimitedFallback: false,
        },
      };

    case 'MODE_B_SCAN_SUCCESS': {
      const firstFile = action.report.findings[0]?.file ?? '';
      return {
        ...state,
        mode: 'mode-b',
        theme: 'uv',
        selectedFile: firstFile,
        selectedFindingId: action.report.findings[0]?.id ?? null,
        modeB: {
          ...state.modeB,
          loading: false,
          prMeta: action.prMeta,
          limits: action.limits,
          cache: action.cache,
          diffText: action.diffText,
          report: action.report,
          elapsedMs: action.elapsedMs,
          error: null,
          rateLimitedFallback: false,
        },
        announcement: `Mode B live scan completed in ${action.elapsedMs}ms: ${action.report.summary.totalBlocking} findings detected.`,
      };
    }

    case 'MODE_B_SCAN_ERROR':
      return {
        ...state,
        modeB: {
          ...state.modeB,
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
