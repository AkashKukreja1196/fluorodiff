import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeFullRepo,
  computeDiffSha256,
  type FluoroReport,
  FluoroReportSchema,
  isTypeScriptOrJsFile,
  normalizeRepoPath,
  parseUnifiedDiff,
} from '@fluorodiff/core';
import {
  readAndVerifyWaiverLog,
  waiverEntriesToCoreRecords,
} from './waiver-store.js';

export interface McpScanParams {
  repoPath: string;
  baseRef: string;
  headRef?: string;
  contractPath?: string;
  lcovPath?: string;
  mode?: 'mode-a' | 'mode-b';
}

function runGit(repoRoot: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 25 * 1024 * 1024,
  });
}

function walkSpecsDir(repoRoot: string, contractPath?: string): Record<string, string> {
  const specsDirFiles: Record<string, string> = {};
  const specsRoot = path.join(repoRoot, '.kiro', 'specs');

  if (fs.existsSync(specsRoot) && fs.statSync(specsRoot).isDirectory()) {
    const stack = [specsRoot];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile() && /\.(json|md|yaml|yml)$/i.test(entry.name)) {
          const rel = normalizeRepoPath(path.relative(repoRoot, full));
          specsDirFiles[rel] = fs.readFileSync(full, 'utf8');
        }
      }
    }
  }

  if (contractPath) {
    const fullContract = path.isAbsolute(contractPath)
      ? contractPath
      : path.resolve(repoRoot, contractPath);
    if (fs.existsSync(fullContract) && fs.statSync(fullContract).isFile()) {
      const rel = normalizeRepoPath(path.relative(repoRoot, fullContract));
      const key = rel.startsWith('..') ? '.kiro/specs/fluorodiff-contract.json' : rel;
      specsDirFiles[key] = fs.readFileSync(fullContract, 'utf8');
    }
  }

  return specsDirFiles;
}

function collectTestFiles(repoRoot: string, maxTests = 50): string[] {
  const results: string[] = [];
  const skipDirs = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

  function walk(dir: string): void {
    if (results.length >= maxTests) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxTests) return;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        walk(path.join(dir, entry.name));
      } else if (entry.isFile() && /\.(test|spec)\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i.test(entry.name)) {
        results.push(normalizeRepoPath(path.relative(repoRoot, path.join(dir, entry.name))));
      }
    }
  }

  walk(repoRoot);
  return results;
}

export async function scanRepoForMcp(params: McpScanParams): Promise<FluoroReport> {
  const repoRoot = path.resolve(params.repoPath);
  if (!fs.existsSync(repoRoot) || !fs.statSync(repoRoot).isDirectory()) {
    throw new Error(`Repository path does not exist or is not a directory: ${repoRoot}`);
  }

  const headRef = params.headRef ?? 'WORKTREE';
  const mode = params.mode ?? 'mode-a';

  const diffText =
    headRef === 'WORKTREE'
      ? runGit(repoRoot, ['diff', params.baseRef, '--unified=3'])
      : runGit(repoRoot, ['diff', `${params.baseRef}...${headRef}`, '--unified=3']);

  const diffIndex = parseUnifiedDiff(diffText);
  const files: Record<string, string> = {};

  for (const relPath of diffIndex.orderedFiles) {
    const full = path.join(repoRoot, relPath);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      files[relPath] = fs.readFileSync(full, 'utf8');
    }
  }

  let lcovContent: string | undefined;
  if (mode === 'mode-a' && params.lcovPath) {
    const fullLcov = path.isAbsolute(params.lcovPath)
      ? params.lcovPath
      : path.resolve(repoRoot, params.lcovPath);
    if (fs.existsSync(fullLcov) && fs.statSync(fullLcov).isFile()) {
      lcovContent = fs.readFileSync(fullLcov, 'utf8');
      for (const testRel of collectTestFiles(repoRoot)) {
        if (!files[testRel] && isTypeScriptOrJsFile(testRel)) {
          const full = path.join(repoRoot, testRel);
          if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            files[testRel] = fs.readFileSync(full, 'utf8');
          }
        }
      }
    }
  }

  const contractPath =
    params.contractPath ??
    process.env['FLUORODIFF_CONTRACT_PATH'] ??
    '.kiro/specs/fluorodiff-contract.json';

  const specsDirFiles = walkSpecsDir(repoRoot, contractPath);
  const waiverRead = readAndVerifyWaiverLog(repoRoot);
  if (!waiverRead.valid) {
    throw new Error(
      `Waiver log hash-chain verification failed: ${waiverRead.errors.join('; ')}`,
    );
  }

  const diffSha256 = await computeDiffSha256(diffText);
  const waivers = waiverEntriesToCoreRecords(waiverRead.entries, diffSha256);

  const report = await analyzeFullRepo({
    mode,
    repoRoot,
    prIdentifier: `${params.baseRef}..${headRef}`,
    diffText,
    files,
    specsDirFiles,
    lcovContent,
    waivers,
  });

  return FluoroReportSchema.parse(report);
}
