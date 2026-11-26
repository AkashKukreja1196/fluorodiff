/**
 * @fluorodiff/core
 * Node entry point for CLI, MCP Server, Hooks, Fixtures, and Crew evaluators.
 */
import { runAnalysis } from './engine.js';
import type { FullRepoAnalyzeInput } from './schema/input.js';
import type { FluoroReport } from './schema/report.js';

export { analyzeStaticPr } from './browser.js';
export { applyBrowserAstRepair, type BrowserAstRepairResult } from './repair/ast-repair.js';
export {
  sha256Hex,
  canonicalStringify,
  computeFindingId,
  computeWaiverChainHash,
  verifyWaiverChain,
  WAIVER_GENESIS_HASH,
} from './hash.js';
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
export { detectPolicyFilesModified, DEFAULT_PROTECTED_POLICY_GLOBS } from './compiler/policy.js';
export { normalizeRepoPath, isTestFile, isTypeScriptOrJsFile } from './compiler/path.js';
export * from './schema/index.js';

/**
 * Full-repository deterministic 4-layer PR analyzer (Mode A or Mode B).
 */
export async function analyzeFullRepo(input: FullRepoAnalyzeInput): Promise<FluoroReport> {
  return runAnalysis(input);
}
