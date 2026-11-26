import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeDiffSha256,
  type FullRepoAnalyzeInput,
  isTypeScriptOrJsFile,
  normalizeRepoPath,
  parseUnifiedDiff,
} from '@fluorodiff/core';
import { loadAndVerifyWaiverLog, waiverLogEntriesToCoreWaivers } from './waivers.js';

export interface CollectDiffOptions {
  repoRoot: string;
  base?: string;
  head?: string;
  stagedOrDirty?: boolean;
  diffFile?: string;
}

function runGit(repoRoot: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 25 * 1024 * 1024,
  });
}

function synthesizeNewFileDiff(relPath: string, content: string): string {
  const lines = content.split(/\r?\n/);
  const normalized = normalizeRepoPath(relPath);
  const body = lines.map((line) => `+${line}`).join('\n');
  return [
    `diff --git a/${normalized} b/${normalized}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${normalized}`,
    `@@ -0,0 +1,${lines.length} @@`,
    body,
    '',
  ].join('\n');
}

export function collectGitDiff(options: CollectDiffOptions): string {
  const { repoRoot, base, head, stagedOrDirty, diffFile } = options;

  if (diffFile) {
    const resolved = path.isAbsolute(diffFile) ? diffFile : path.resolve(repoRoot, diffFile);
    return fs.readFileSync(resolved, 'utf8');
  }

  if (stagedOrDirty) {
    let diff = '';
    try {
      diff = runGit(repoRoot, ['diff', 'HEAD', '--unified=3']);
    } catch {
      // Repository may not have an initial commit yet; fall back to staged + unstaged diff.
      const staged = runGit(repoRoot, ['diff', '--cached', '--unified=3']);
      const unstaged = runGit(repoRoot, ['diff', '--unified=3']);
      diff = `${staged}\n${unstaged}`.trim();
    }

    // Include untracked TS/JS/policy files so new AI-generated files are scanned too.
    try {
      const untrackedRaw = runGit(repoRoot, [
        'ls-files',
        '--others',
        '--exclude-standard',
      ]);
      const untrackedFiles = untrackedRaw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      for (const rel of untrackedFiles) {
        const full = path.join(repoRoot, rel);
        if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
        const content = fs.readFileSync(full, 'utf8');
        diff += `\n${synthesizeNewFileDiff(rel, content)}`;
      }
    } catch {
      // Non-fatal if ls-files fails
    }

    return diff;
  }

  const resolvedBase = base || 'HEAD';
  const resolvedHead = head || 'WORKTREE';

  if (resolvedHead === 'WORKTREE') {
    return runGit(repoRoot, ['diff', resolvedBase, '--unified=3']);
  }

  return runGit(repoRoot, ['diff', `${resolvedBase}...${resolvedHead}`, '--unified=3']);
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

function collectTestFilesNearChanged(repoRoot: string, maxTests = 50): string[] {
  const results: string[] = [];
  const skipDirs = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.fluorodiff-work']);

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

export interface LoadRepoScanOptions {
  repoRoot: string;
  base?: string;
  head?: string;
  stagedOrDirty?: boolean;
  diffFile?: string;
  contractPath?: string;
  lcovPath?: string;
  waiversPath?: string;
  mode?: 'mode-a' | 'mode-b';
  prIdentifier?: string;
}

export async function loadRepoScanInput(
  options: LoadRepoScanOptions,
): Promise<{ input: FullRepoAnalyzeInput; waiverErrors: string[] }> {
  const repoRoot = path.resolve(options.repoRoot);
  const mode = options.mode ?? 'mode-a';
  const diffText = collectGitDiff({
    repoRoot,
    base: options.base,
    head: options.head,
    stagedOrDirty: options.stagedOrDirty,
    diffFile: options.diffFile,
  });

  const diffIndex = parseUnifiedDiff(diffText);
  const files: Record<string, string> = {};

  for (const relPath of diffIndex.orderedFiles) {
    const full = path.join(repoRoot, relPath);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      files[relPath] = fs.readFileSync(full, 'utf8');
    }
  }

  // In Mode A, also include test files so Layer 2 can inspect assertions when LCOV is supplied.
  let lcovContent: string | undefined;
  if (mode === 'mode-a' && options.lcovPath) {
    const resolvedLcov = path.isAbsolute(options.lcovPath)
      ? options.lcovPath
      : path.resolve(repoRoot, options.lcovPath);
    if (fs.existsSync(resolvedLcov) && fs.statSync(resolvedLcov).isFile()) {
      lcovContent = fs.readFileSync(resolvedLcov, 'utf8');
      for (const testRel of collectTestFilesNearChanged(repoRoot)) {
        if (!files[testRel] && isTypeScriptOrJsFile(testRel)) {
          const full = path.join(repoRoot, testRel);
          if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            files[testRel] = fs.readFileSync(full, 'utf8');
          }
        }
      }
    }
  }

  const specsDirFiles = walkSpecsDir(repoRoot, options.contractPath);
  const waiversPath = options.waiversPath
    ? path.isAbsolute(options.waiversPath)
      ? options.waiversPath
      : path.resolve(repoRoot, options.waiversPath)
    : path.join(repoRoot, '.kiro', 'specs', 'waivers.jsonl');

  const waiverVerification = loadAndVerifyWaiverLog(waiversPath);
  const diffSha256 = await computeDiffSha256(diffText);
  const waivers = waiverVerification.valid
    ? waiverLogEntriesToCoreWaivers(waiverVerification.entries, diffSha256)
    : [];

  const input: FullRepoAnalyzeInput = {
    mode,
    repoRoot,
    prIdentifier: options.prIdentifier ?? `${options.base ?? 'HEAD'}..${options.head ?? 'WORKTREE'}`,
    diffText,
    files,
    specsDirFiles,
    lcovContent,
    waivers,
  };

  return {
    input,
    waiverErrors: waiverVerification.errors,
  };
}
