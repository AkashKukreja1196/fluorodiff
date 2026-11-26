import type {
  FluoroReport,
  FullRepoAnalyzeInput,
  LayerId,
  ScopeWaiverRecord,
} from '@fluorodiff/core/schema';

export type CuratedFixtureId =
  | 'checkout-mcp-pr-418'
  | 'auth-webhook-pr-209'
  | 'scope-waiver-pr-512';

export interface AcceptEvalReceipt {
  passed: boolean;
  exitCode: 0 | 1 | 2;
  command: string;
  networkMode: 'none';
  readOnlyRootFs: boolean;
  testsPassed: number;
  testsTotal: number;
  coveragePercent: number;
  blockingFindingsBefore: number;
  blockingFindingsAfter: number;
  waivedFindingsAfter: number;
  evaluatedAt: string;
}

export interface FixtureRepairReplayPayload {
  fixtureId: CuratedFixtureId;
  agentName: string;
  workflow: string;
  summary: string;
  repairedFiles: Record<string, string>;
  repairedDiff: string;
  repairedReport: FluoroReport;
  acceptEvalReceipt: AcceptEvalReceipt;
}

export interface FixtureRepairReplay {
  payload: FixtureRepairReplayPayload;
  /** Canonical JSON string hashed with SHA-256 for browser crypto.subtle verification. */
  canonicalPayloadJson: string;
  /** Lowercase 64-char hex SHA-256 digest of canonicalPayloadJson. */
  payloadSha256: string;
}

export interface CuratedFixture {
  id: CuratedFixtureId;
  prNumber: number;
  prIdentifier: string;
  title: string;
  subtitle: string;
  author: string;
  branch: string;
  baseBranch: string;
  ciBadge: string;
  description: string;
  expectedLayers: LayerId[];
  highlights: string[];
  supportsLiveBrowserRepair: boolean;
  liveRepairableRules: Array<'FD-L4-01' | 'FD-L4-03' | 'FD-L4-04'>;
  beforeFiles: Record<string, string>;
  files: Record<string, string>;
  diffText: string;
  lcovContent: string;
  specsDirFiles: Record<string, string>;
  waivers: ScopeWaiverRecord[];
  analyzeInput: FullRepoAnalyzeInput;
  report: FluoroReport;
  repairReplay: FixtureRepairReplay;
}
