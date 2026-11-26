/**
 * @fluorodiff/core/browser
 * Pure Browser / Web Worker entry point.
 * ZERO node:* built-in imports.
 */
import { runAnalysis } from './engine.js';
import type { FullRepoAnalyzeInput } from './schema/input.js';
import type { FluoroReport } from './schema/report.js';

export { applyBrowserAstRepair, type BrowserAstRepairResult } from './repair/ast-repair.js';
export { sha256Hex, canonicalStringify, computeWaiverChainHash, verifyWaiverChain, WAIVER_GENESIS_HASH } from './hash.js';
export { parseKiroSpecs, type ParsedKiroContract } from './layers/layer1-scope.js';
export { parseLcov, type LcovMap } from './layers/layer2-coverage.js';
export {
  parseUnifiedDiff,
  canonicalizeDiffForHash,
  computeDiffSha256,
  type DiffIndex,
  type DiffFileInfo,
  type DiffHunkRange,
} from './compiler/diff.js';
export { normalizeRepoPath, isTestFile, isTypeScriptOrJsFile } from './compiler/path.js';
export * from './schema/index.js';

/**
 * Browser/Worker Mode B static PR analyzer.
 * Forces `mode: 'mode-b'` so Layer 2 reports unavailable (zero untrusted test exec)
 * and Layer 3 uses syntactic + intra-PR symbol-table taint.
 */
export async function analyzeStaticPr(input: FullRepoAnalyzeInput): Promise<FluoroReport> {
  return runAnalysis({
    ...input,
    mode: 'mode-b',
    lcovContent: undefined,
  });
}
