import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  type FluoroReport,
  FluoroReportSchema,
  normalizeRepoPath,
} from '@fluorodiff/core';

export const EXIT_REPAIR_OK = 0;
export const EXIT_SYMLINK_VIOLATION = 10;
export const EXIT_ALLOWLIST_VIOLATION = 11;
export const EXIT_SECRET_DETECTED = 12;
export const EXIT_REPAIR_ERROR = 13;

export interface SymlinkCheckResult {
  ok: boolean;
  violations: string[];
}

export interface SnapshotEntry {
  sha256: string;
  content: Buffer;
}

export type RepoSnapshot = Map<string, SnapshotEntry>;

export interface SecretFinding {
  file: string;
  line: number;
  rule: string;
}

const SKIP_WALK_DIRS = new Set(['node_modules', '.git']);

const PROTECTED_PREFIXES = ['.kiro/', '.git/', '.github/'];
const PROTECTED_EXACT = new Set([
  '.kiro',
  '.git',
  'package.json',
  'pnpm-lock.yaml',
  'tsconfig.json',
  'tsconfig.base.json',
  'vitest.config.ts',
  'stryker.config.mjs',
]);

function isProtectedPath(relPath: string): boolean {
  const norm = normalizeRepoPath(relPath);
  if (PROTECTED_EXACT.has(norm)) return true;
  if (norm.startsWith('Dockerfile')) return true;
  if (/^tsconfig\..*\.json$/i.test(norm)) return true;
  return PROTECTED_PREFIXES.some((prefix) => norm.startsWith(prefix));
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Gate 1 — Repo-Wide Pre-Flight Symlink Check.
 * Walks the repository tree using `lstatSync` (never following symlinks).
 * Fails closed if ANY symlink:
 *  (a) resolves outside `realpathSync(repoRoot)`,
 *  (b) resolves into `.kiro/` or `.git/`, or
 *  (c) is dangling or cyclic.
 */
export function checkRepoSymlinks(repoRoot: string): SymlinkCheckResult {
  const resolvedRoot = path.resolve(repoRoot);
  const realRoot = fs.realpathSync(resolvedRoot);
  const violations: string[] = [];

  function walk(dir: string): void {
    let entries: string[];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return;
    }

    for (const name of entries) {
      const fullPath = path.join(dir, name);
      const relPath = normalizeRepoPath(path.relative(resolvedRoot, fullPath));
      let stat: fs.Stats;
      try {
        stat = fs.lstatSync(fullPath);
      } catch (err) {
        violations.push(`Unreadable path "${relPath}": ${err instanceof Error ? err.message : String(err)}`);
        continue;
      }

      if (stat.isSymbolicLink()) {
        try {
          const realTarget = fs.realpathSync(fullPath);
          const relTarget = path.relative(realRoot, realTarget);
          const normTarget = normalizeRepoPath(relTarget);

          if (relTarget.startsWith('..') || path.isAbsolute(relTarget)) {
            violations.push(`Symlink "${relPath}" escapes repository root -> "${realTarget}"`);
          } else if (
            normTarget === '.kiro' ||
            normTarget.startsWith('.kiro/') ||
            normTarget === '.git' ||
            normTarget.startsWith('.git/')
          ) {
            violations.push(`Symlink "${relPath}" targets protected path "${normTarget}"`);
          }
        } catch {
          violations.push(`Dangling or cyclic symlink detected at "${relPath}"`);
        }
        continue;
      }

      if (stat.isDirectory()) {
        if (SKIP_WALK_DIRS.has(name)) continue;
        walk(fullPath);
      }
    }
  }

  walk(resolvedRoot);
  return {
    ok: violations.length === 0,
    violations,
  };
}

/**
 * Gate 2 — In-Memory Pre-Flight Snapshot.
 * Captures SHA-256 and Buffer contents for all files in the repository (excluding node_modules and .git).
 */
export function captureRepoSnapshot(repoRoot: string): RepoSnapshot {
  const resolvedRoot = path.resolve(repoRoot);
  const snapshot: RepoSnapshot = new Map();

  function walk(dir: string): void {
    let entries: string[];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return;
    }

    for (const name of entries) {
      const fullPath = path.join(dir, name);
      const stat = fs.lstatSync(fullPath);
      if (stat.isSymbolicLink()) continue;

      if (stat.isDirectory()) {
        if (SKIP_WALK_DIRS.has(name)) continue;
        walk(fullPath);
      } else if (stat.isFile()) {
        const rel = normalizeRepoPath(path.relative(resolvedRoot, fullPath));
        const content = fs.readFileSync(fullPath);
        snapshot.set(rel, {
          sha256: sha256Buffer(content),
          content,
        });
      }
    }
  }

  walk(resolvedRoot);
  return snapshot;
}

/**
 * Builds the strict allowlist of writable files from `report.findings` minus all protected globs.
 */
export function buildAllowedWriteSet(report: FluoroReport): Set<string> {
  const allowed = new Set<string>();
  for (const finding of report.findings) {
    if (finding.waived) continue;
    const norm = normalizeRepoPath(finding.file);
    if (!isProtectedPath(norm)) {
      allowed.add(norm);
    }
  }
  return allowed;
}

/**
 * Atomic rollback: restores all modified/deleted files from the in-memory snapshot
 * and removes any files created after snapshot capture.
 */
export function restoreRepoSnapshot(repoRoot: string, snapshot: RepoSnapshot): void {
  const resolvedRoot = path.resolve(repoRoot);
  const currentFiles = new Set<string>();

  function walk(dir: string): void {
    let entries: string[];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return;
    }

    for (const name of entries) {
      const fullPath = path.join(dir, name);
      const stat = fs.lstatSync(fullPath);
      if (stat.isSymbolicLink()) {
        fs.unlinkSync(fullPath);
        continue;
      }
      if (stat.isDirectory()) {
        if (SKIP_WALK_DIRS.has(name)) continue;
        walk(fullPath);
      } else if (stat.isFile()) {
        currentFiles.add(normalizeRepoPath(path.relative(resolvedRoot, fullPath)));
      }
    }
  }

  walk(resolvedRoot);

  // Delete unauthorized newly created files
  for (const rel of currentFiles) {
    if (!snapshot.has(rel)) {
      const full = path.join(resolvedRoot, rel);
      if (fs.existsSync(full)) {
        fs.unlinkSync(full);
      }
    }
  }

  // Restore modified or deleted files from in-memory snapshot
  for (const [rel, entry] of snapshot.entries()) {
    const full = path.join(resolvedRoot, rel);
    if (!fs.existsSync(full)) {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, entry.content);
      continue;
    }
    const currentBuf = fs.readFileSync(full);
    if (sha256Buffer(currentBuf) !== entry.sha256) {
      fs.writeFileSync(full, entry.content);
    }
  }
}

export function shannonEntropy(input: string): number {
  if (input.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const ch of input) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / input.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

const SECRET_REGEXES: ReadonlyArray<{ rule: string; re: RegExp }> = [
  { rule: 'AWS_ACCESS_KEY', re: /(?:A3T[A-Z0-9]|AKIA|ASIA)[A-Z0-9]{16}/ },
  { rule: 'GITHUB_PAT', re: /(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82})/ },
  { rule: 'PRIVATE_KEY_PEM', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  {
    rule: 'PROVIDER_TOKEN',
    re: /(?:sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk_live_[A-Za-z0-9]{24,})/,
  },
];

const HIGH_ENTROPY_ASSIGN_RE =
  /(?:api_?key|secret|password|token)\s*[:=]\s*['"`]([A-Za-z0-9+/=_-]{24,})['"`]/i;

/**
 * Gate 4 — Secret-Pattern Scanner on newly added lines.
 */
export function scanLinesForSecrets(file: string, lines: readonly string[]): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]!;
    let matched = false;
    for (const { rule, re } of SECRET_REGEXES) {
      if (re.test(line)) {
        findings.push({ file, line: idx + 1, rule });
        matched = true;
        break;
      }
    }
    if (!matched) {
      const m = HIGH_ENTROPY_ASSIGN_RE.exec(line);
      if (m && m[1] && shannonEntropy(m[1]) >= 4.2) {
        findings.push({ file, line: idx + 1, rule: 'HIGH_ENTROPY_CREDENTIAL' });
      }
    }
  }
  return findings;
}

export interface RepairAgentRunner {
  (params: {
    repoRoot: string;
    agent: string;
    prompt: string;
    timeoutMs: number;
  }): void | Promise<void>;
}

export interface RepairWrapperOptions {
  repoRoot: string;
  agent?: string;
  reportPath?: string;
  report?: FluoroReport;
  maxPasses?: number;
  timeoutMs?: number;
  runner?: RepairAgentRunner;
}

export interface RepairWrapperResult {
  exitCode: number;
  modifiedFiles: string[];
  violations: string[];
  secretFindings: SecretFinding[];
  rolledBack: boolean;
}

function defaultKiroCliRunner(params: {
  repoRoot: string;
  agent: string;
  prompt: string;
  timeoutMs: number;
}): void {
  // Uses ONLY verified Kiro CLI V3 flags (`kiro-cli chat --no-interactive --agent <agent>`).
  execFileSync('kiro-cli', ['chat', '--no-interactive', '--agent', params.agent], {
    cwd: params.repoRoot,
    input: params.prompt,
    encoding: 'utf8',
    timeout: params.timeoutMs,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function computeAddedLines(beforeContent: string, afterContent: string): string[] {
  const beforeSet = new Set(beforeContent.split(/\r?\n/));
  return afterContent.split(/\r?\n/).filter((line) => !beforeSet.has(line));
}

/**
 * Executes all 4 fail-closed repair-wrapper gates:
 *  Gate 1: Repo-wide `lstat` symlink check (exit 10 on violation)
 *  Gate 2: In-memory SHA-256 snapshot + finding allowlist construction
 *  Gate 3: Single-pass bounded run (`maxPasses === 1`) + post-flight symlink & allowlist diff check (exit 11 + rollback)
 *  Gate 4: Post-repair secret-pattern scan on added lines + atomic rollback (exit 12 + rollback)
 */
export async function runRepairWrapper(
  options: RepairWrapperOptions,
): Promise<RepairWrapperResult> {
  const repoRoot = path.resolve(options.repoRoot);
  const agent = options.agent ?? 'fluorodiff-exorcist';
  const maxPasses = options.maxPasses ?? 1;
  const timeoutMs = options.timeoutMs ?? 120_000;

  if (maxPasses !== 1) {
    return {
      exitCode: EXIT_REPAIR_ERROR,
      modifiedFiles: [],
      violations: [`maxPasses must be 1 for single-pass bounded repair (got ${maxPasses})`],
      secretFindings: [],
      rolledBack: false,
    };
  }

  let report: FluoroReport;
  try {
    if (options.report) {
      report = FluoroReportSchema.parse(options.report);
    } else if (options.reportPath) {
      const resolvedReport = path.isAbsolute(options.reportPath)
        ? options.reportPath
        : path.resolve(repoRoot, options.reportPath);
      const raw = JSON.parse(fs.readFileSync(resolvedReport, 'utf8'));
      report = FluoroReportSchema.parse(raw);
    } else {
      throw new Error('Either report or reportPath is required');
    }
  } catch (err) {
    return {
      exitCode: EXIT_REPAIR_ERROR,
      modifiedFiles: [],
      violations: [`Invalid FluoroReport: ${err instanceof Error ? err.message : String(err)}`],
      secretFindings: [],
      rolledBack: false,
    };
  }

  // Gate 1: Pre-flight repo-wide lstat symlink check
  const preSymlinks = checkRepoSymlinks(repoRoot);
  if (!preSymlinks.ok) {
    return {
      exitCode: EXIT_SYMLINK_VIOLATION,
      modifiedFiles: [],
      violations: preSymlinks.violations,
      secretFindings: [],
      rolledBack: false,
    };
  }

  // Gate 2: In-memory SHA-256 snapshot & allowlist construction
  const snapshot = captureRepoSnapshot(repoRoot);
  const allowedWriteSet = buildAllowedWriteSet(report);

  if (allowedWriteSet.size === 0) {
    return {
      exitCode: EXIT_REPAIR_OK,
      modifiedFiles: [],
      violations: [],
      secretFindings: [],
      rolledBack: false,
    };
  }

  // Gate 3: Single-pass bounded agent invocation
  const prompt = [
    'Repair ONLY the blocking FluoroDiff findings listed below in a single pass.',
    `Allowed files: ${[...allowedWriteSet].join(', ')}`,
    'FluoroReport JSON:',
    JSON.stringify(report),
  ].join('\n\n');

  const runner = options.runner ?? defaultKiroCliRunner;
  try {
    await runner({ repoRoot, agent, prompt, timeoutMs });
  } catch (err) {
    restoreRepoSnapshot(repoRoot, snapshot);
    return {
      exitCode: EXIT_REPAIR_ERROR,
      modifiedFiles: [],
      violations: [`Repair runner failed: ${err instanceof Error ? err.message : String(err)}`],
      secretFindings: [],
      rolledBack: true,
    };
  }

  // Post-flight Gate 1 re-check (catch any symlink planted by the agent)
  const postSymlinks = checkRepoSymlinks(repoRoot);
  if (!postSymlinks.ok) {
    restoreRepoSnapshot(repoRoot, snapshot);
    return {
      exitCode: EXIT_SYMLINK_VIOLATION,
      modifiedFiles: [],
      violations: postSymlinks.violations,
      secretFindings: [],
      rolledBack: true,
    };
  }

  // Post-flight Gate 3 allowlist diff check
  const postSnapshot = captureRepoSnapshot(repoRoot);
  const unauthorized: string[] = [];
  const modifiedFiles: string[] = [];

  for (const [rel, afterEntry] of postSnapshot.entries()) {
    const beforeEntry = snapshot.get(rel);
    if (!beforeEntry) {
      unauthorized.push(`Created unauthorized file: ${rel}`);
    } else if (beforeEntry.sha256 !== afterEntry.sha256) {
      if (!allowedWriteSet.has(rel)) {
        unauthorized.push(`Modified unauthorized file outside allowlist: ${rel}`);
      } else {
        modifiedFiles.push(rel);
      }
    }
  }

  for (const rel of snapshot.keys()) {
    if (!postSnapshot.has(rel)) {
      unauthorized.push(`Deleted file outside allowlist: ${rel}`);
    }
  }

  if (unauthorized.length > 0) {
    restoreRepoSnapshot(repoRoot, snapshot);
    return {
      exitCode: EXIT_ALLOWLIST_VIOLATION,
      modifiedFiles: [],
      violations: unauthorized,
      secretFindings: [],
      rolledBack: true,
    };
  }

  // Gate 4: Post-repair secret-pattern scan on added lines
  const secretFindings: SecretFinding[] = [];
  for (const rel of modifiedFiles) {
    const beforeText = snapshot.get(rel)!.content.toString('utf8');
    const afterText = postSnapshot.get(rel)!.content.toString('utf8');
    const addedLines = computeAddedLines(beforeText, afterText);
    secretFindings.push(...scanLinesForSecrets(rel, addedLines));
  }

  if (secretFindings.length > 0) {
    restoreRepoSnapshot(repoRoot, snapshot);
    return {
      exitCode: EXIT_SECRET_DETECTED,
      modifiedFiles: [],
      violations: secretFindings.map(
        (s) => `SECRET_PATTERN_DETECTED (${s.rule}) in ${s.file}:${s.line}`,
      ),
      secretFindings,
      rolledBack: true,
    };
  }

  return {
    exitCode: EXIT_REPAIR_OK,
    modifiedFiles,
    violations: [],
    secretFindings: [],
    rolledBack: false,
  };
}
