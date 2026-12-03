import type { Finding, FluoroReport } from '@fluorodiff/core/schema';

export interface GitHubPrProxyResponse {
  pr: {
    owner: string;
    repo: string;
    number: number;
    title: string;
    url: string;
    baseSha: string;
    headSha: string;
    author: string;
  };
  files: Array<{
    path: string;
    status: 'added' | 'modified' | 'removed' | 'renamed';
    patch: string;
    headContent: string;
    baseContent?: string;
    byteLength: number;
  }>;
  kiroSpecs: Array<{
    path: string;
    content: string;
  }>;
  limits: {
    maxFiles: 25;
    truncated: boolean;
    totalMatchingFiles: number;
    skippedFiles: Array<{
      path: string;
      reason: 'oversized' | 'minified' | 'binary' | 'cap_reached' | 'fetch_failed';
    }>;
  };
  cache: {
    hit: boolean;
    fetchedAt: string;
    headSha?: string;
    source?: 'edge-proxy' | 'github-direct';
  };
}

export type WorkerRequest =
  | {
      type: 'SCAN_MODE_B';
      requestId: string;
      prIdentifier: string;
      files: GitHubPrProxyResponse['files'];
      kiroSpecs: GitHubPrProxyResponse['kiroSpecs'];
      limits: { maxAstNodes: number };
    }
  | {
      type: 'AST_REPAIR_AND_RESCAN';
      requestId: string;
      prIdentifier: string;
      beforeFiles: Record<string, string>;
      files: Record<string, string>;
      specsDirFiles: Record<string, string>;
      targetFindings: Finding[];
    };

export type WorkerResponse =
  | {
      type: 'SCAN_RESULT';
      requestId: string;
      report: FluoroReport;
      elapsedMs: number;
      diffText: string;
    }
  | {
      type: 'AST_REPAIR_RESULT';
      requestId: string;
      repairedFiles: Record<string, string>;
      updatedUnifiedDiff: string;
      freshFindings: Finding[];
      clearedFindingIds: string[];
      elapsedMs: number;
    }
  | {
      type: 'WORKER_ERROR';
      requestId: string;
      code: 'PARSE_ERROR' | 'BUDGET_EXCEEDED' | 'INTERNAL_ERROR';
      message: string;
    };
