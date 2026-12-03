/// <reference lib="webworker" />
/**
 * Isolated FluoroDiff Static Scanner & Live AST Repair Web Worker.
 * Imports ONLY @fluorodiff/core/browser (zero node:* built-ins, zero eval/test execution).
 */
import { analyzeStaticPr, applyBrowserAstRepair } from '@fluorodiff/core/browser';
import type { Finding } from '@fluorodiff/core/schema';
import type { GitHubPrProxyResponse, WorkerRequest, WorkerResponse } from './protocol';

export function buildMinimalRepoDiff(
  beforeFiles: Record<string, string>,
  afterFiles: Record<string, string>,
): string {
  const paths = Array.from(new Set([...Object.keys(beforeFiles), ...Object.keys(afterFiles)])).sort();
  const chunks: string[] = [];

  for (const path of paths) {
    const before = beforeFiles[path] ?? '';
    const after = afterFiles[path] ?? '';
    if (before === after) continue;

    const beforeLines = before ? before.split('\n') : [];
    const afterLines = after ? after.split('\n') : [];
    const oldHeader = before ? `a/${path}` : '/dev/null';
    const newHeader = after ? `b/${path}` : '/dev/null';

    let start = 0;
    while (
      start < beforeLines.length &&
      start < afterLines.length &&
      beforeLines[start] === afterLines[start]
    ) {
      start++;
    }

    let endBefore = beforeLines.length - 1;
    let endAfter = afterLines.length - 1;
    while (
      endBefore >= start &&
      endAfter >= start &&
      beforeLines[endBefore] === afterLines[endAfter]
    ) {
      endBefore--;
      endAfter--;
    }

    const ctxStart = Math.max(0, start - 3);
    const ctxEndBefore = Math.min(beforeLines.length - 1, endBefore + 3);
    const ctxEndAfter = Math.min(afterLines.length - 1, endAfter + 3);

    const oldCount = beforeLines.length === 0 ? 0 : ctxEndBefore - ctxStart + 1;
    const newCount = afterLines.length === 0 ? 0 : ctxEndAfter - ctxStart + 1;
    const oldStart = beforeLines.length === 0 ? 0 : ctxStart + 1;
    const newStart = afterLines.length === 0 ? 0 : ctxStart + 1;

    const lines: string[] = [
      `diff --git a/${path} b/${path}`,
      `--- ${oldHeader}`,
      `+++ ${newHeader}`,
      `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`,
    ];

    for (let i = ctxStart; i < start; i++) {
      lines.push(` ${beforeLines[i] ?? ''}`);
    }
    for (let i = start; i <= endBefore; i++) {
      lines.push(`-${beforeLines[i] ?? ''}`);
    }
    for (let i = start; i <= endAfter; i++) {
      lines.push(`+${afterLines[i] ?? ''}`);
    }
    const trailingStart = endBefore + 1;
    for (let i = trailingStart; i <= ctxEndBefore; i++) {
      lines.push(` ${beforeLines[i] ?? ''}`);
    }

    chunks.push(lines.join('\n'));
  }

  return chunks.join('\n');
}

export function buildUnifiedDiffFromPatches(files: GitHubPrProxyResponse['files']): string {
  return files
    .map((f) => {
      const patchBody = f.patch.replace(/[\r\n]+$/, '');
      if (!patchBody.trim()) {
        if (
          f.status !== 'added' &&
          typeof f.baseContent === 'string' &&
          f.baseContent !== f.headContent
        ) {
          return buildMinimalRepoDiff({ [f.path]: f.baseContent }, { [f.path]: f.headContent });
        }
        const lines = f.headContent.split('\n');
        const body = lines.map((l) => `+${l}`).join('\n');
        return `diff --git a/${f.path} b/${f.path}\n--- /dev/null\n+++ b/${f.path}\n@@ -0,0 +1,${lines.length} @@\n${body}`;
      }
      const oldHeader = f.status === 'added' ? '/dev/null' : `a/${f.path}`;
      return `diff --git a/${f.path} b/${f.path}\n--- ${oldHeader}\n+++ b/${f.path}\n${patchBody}`;
    })
    .filter((chunk) => chunk.length > 0)
    .join('\n');
}

function classifyWorkerErrorCode(err: unknown): 'PARSE_ERROR' | 'BUDGET_EXCEEDED' | 'INTERNAL_ERROR' {
  const message = err instanceof Error ? err.message : String(err ?? '');
  if (/budget|exceeded|timed out|timeout|limit/i.test(message)) {
    return 'BUDGET_EXCEEDED';
  }
  if (/parse|syntax|unexpected token/i.test(message)) {
    return 'PARSE_ERROR';
  }
  return 'INTERNAL_ERROR';
}

export async function handleWorkerRequest(req: WorkerRequest): Promise<WorkerResponse> {
  const startedAt = performance.now();

  try {
    if (req.type === 'SCAN_MODE_B') {
      const filesMap: Record<string, string> = {};
      for (const f of req.files) {
        filesMap[f.path] = f.headContent;
      }

      const specsDirFiles: Record<string, string> = {};
      for (const s of req.kiroSpecs) {
        specsDirFiles[s.path] = s.content;
      }

      const diffText = buildUnifiedDiffFromPatches(req.files);
      const report = await analyzeStaticPr({
        mode: 'mode-b',
        prIdentifier: req.prIdentifier,
        diffText,
        files: filesMap,
        specsDirFiles,
        limits: {
          maxFiles: 25,
          maxFileBytes: 256_000,
          maxTaintDepth: 3,
          timeoutMs: 15_000,
        },
      });

      return {
        type: 'SCAN_RESULT',
        requestId: req.requestId,
        report,
        elapsedMs: Math.max(1, Math.round(performance.now() - startedAt)),
        diffText,
      };
    }

    if (req.type === 'AST_REPAIR_AND_RESCAN') {
      const nextFiles: Record<string, string> = { ...req.files };
      const clearedFindingIds: string[] = [];

      // Group target findings by file and apply from bottom-most line upward so line numbers stay stable
      const byFile = new Map<string, Finding[]>();
      for (const finding of req.targetFindings) {
        const list = byFile.get(finding.file) ?? [];
        list.push(finding);
        byFile.set(finding.file, list);
      }

      for (const [filePath, fileFindings] of byFile.entries()) {
        let currentSource = nextFiles[filePath];
        if (typeof currentSource !== 'string') continue;

        const descending = [...fileFindings].sort((a, b) => b.line - a.line);
        for (const finding of descending) {
          const result = applyBrowserAstRepair(currentSource, finding);
          if (result) {
            currentSource = result.repairedSource;
            clearedFindingIds.push(finding.id);
          }
        }
        nextFiles[filePath] = currentSource;
      }

      const updatedUnifiedDiff = buildMinimalRepoDiff(req.beforeFiles, nextFiles);

      // Re-run real static AST + taint scanner on the transformed source files
      const freshReport = await analyzeStaticPr({
        mode: 'mode-b',
        prIdentifier: req.prIdentifier,
        diffText: updatedUnifiedDiff,
        files: nextFiles,
        specsDirFiles: req.specsDirFiles,
        limits: {
          maxFiles: 25,
          maxFileBytes: 524_288,
          maxTaintDepth: 3,
          timeoutMs: 15_000,
        },
      });

      return {
        type: 'AST_REPAIR_RESULT',
        requestId: req.requestId,
        repairedFiles: nextFiles,
        updatedUnifiedDiff,
        freshFindings: freshReport.findings,
        clearedFindingIds,
        elapsedMs: Math.max(1, Math.round(performance.now() - startedAt)),
      };
    }

    return {
      type: 'WORKER_ERROR',
      requestId: (req as { requestId?: string }).requestId ?? 'unknown',
      code: 'INTERNAL_ERROR',
      message: 'Unsupported worker request type.',
    };
  } catch (err) {
    return {
      type: 'WORKER_ERROR',
      requestId: req.requestId,
      code: classifyWorkerErrorCode(err),
      message: err instanceof Error ? err.message : 'Unexpected Web Worker scan failure',
    };
  }
}

if (
  typeof self !== 'undefined' &&
  typeof (self as DedicatedWorkerGlobalScope).postMessage === 'function'
) {
  const workerScope = self as DedicatedWorkerGlobalScope;
  workerScope.onmessage = async (event: MessageEvent<WorkerRequest>): Promise<void> => {
    const response = await handleWorkerRequest(event.data);
    workerScope.postMessage(response);
  };
}
