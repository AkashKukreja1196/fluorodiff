import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { runScanCommand } from './scan.js';

export interface PreToolUsePayload {
  hook_event_name?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  cwd?: string;
}

export interface HookDecision {
  exitCode: 0 | 2;
  stderr?: string;
}

const WRITE_TOOLS = new Set([
  'fs_write',
  'patch',
  'write_file',
  'edit_file',
  'str_replace',
  'apply_patch',
]);

const SHELL_TOOLS = new Set(['execute_bash', 'shell', 'run_command', 'bash']);

const BLOCKED_SHELL_PATTERNS: ReadonlyArray<{ re: RegExp; label: string }> = [
  { re: /(?:^|[\s/'"])\.kiro(?:\/|\b)/i, label: '.kiro/ access' },
  { re: /\.git\/hooks/i, label: '.git/hooks modification' },
  { re: /\bln\s+[^\n]*-s\b/i, label: 'symlink creation (ln -s)' },
  { re: /\bchmod\b/i, label: 'permission change (chmod)' },
  { re: /\brm\s+[^\n]*-[^\s]*r[^\s]*f\b|\brm\s+[^\n]*-[^\s]*f[^\s]*r\b/i, label: 'recursive force delete (rm -rf)' },
  { re: /\bgit\s+config\b/i, label: 'git config modification' },
];

function resolveNearestExistingRealpath(targetPath: string): string {
  const parts: string[] = [];
  let cursor = targetPath;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    parts.unshift(path.basename(cursor));
    cursor = parent;
  }
  const realBase = fs.existsSync(cursor) ? fs.realpathSync(cursor) : cursor;
  return parts.length > 0 ? path.join(realBase, ...parts) : realBase;
}

function isProtectedRepoRel(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
  return (
    normalized === '.kiro' ||
    normalized.startsWith('.kiro/') ||
    normalized === '.git' ||
    normalized.startsWith('.git/')
  );
}

function extractTargetPaths(toolInput: Record<string, unknown> | undefined): string[] {
  if (!toolInput) return [];
  const candidates: string[] = [];
  for (const key of ['path', 'file_path', 'filePath', 'target', 'targetPath', 'filename']) {
    const val = toolInput[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      candidates.push(val.trim());
    }
  }
  if (Array.isArray(toolInput['paths'])) {
    for (const item of toolInput['paths']) {
      if (typeof item === 'string' && item.trim().length > 0) {
        candidates.push(item.trim());
      }
    }
  }
  return candidates;
}

function extractShellCommand(toolInput: Record<string, unknown> | undefined): string {
  if (!toolInput) return '';
  for (const key of ['command', 'cmd', 'commandLine', 'script']) {
    const val = toolInput[key];
    if (typeof val === 'string') return val;
  }
  return '';
}

function block(reason: string): HookDecision {
  return {
    exitCode: 2,
    stderr: JSON.stringify({ decision: 'block', reason }),
  };
}

/**
 * Kiro CLI V3 `PreToolUse` tamper guard.
 * Blocks any agent file write targeting `.kiro/**`, `.git/**`, or escaping `realpath(cwd)`,
 * and blocks dangerous shell commands referencing `.kiro`, `.git/hooks`, `ln -s`, `chmod`, `rm -rf`, `git config`.
 */
export function evaluatePreToolUse(payload: PreToolUsePayload): HookDecision {
  const toolName = (payload.tool_name ?? '').trim();
  const cwd = payload.cwd ? path.resolve(payload.cwd) : process.cwd();
  const realCwd = fs.existsSync(cwd) ? fs.realpathSync(cwd) : cwd;

  if (WRITE_TOOLS.has(toolName)) {
    const targets = extractTargetPaths(payload.tool_input);
    for (const target of targets) {
      const resolved = path.resolve(cwd, target);
      const realTarget = resolveNearestExistingRealpath(resolved);

      const relFromResolved = path.relative(cwd, resolved);
      const relFromReal = path.relative(realCwd, realTarget);

      if (
        relFromResolved.startsWith('..') ||
        path.isAbsolute(relFromResolved) ||
        relFromReal.startsWith('..') ||
        path.isAbsolute(relFromReal)
      ) {
        return block(
          `TAMPER_GUARD: Agent write target "${target}" escapes repository root "${realCwd}".`,
        );
      }

      if (isProtectedRepoRel(relFromResolved) || isProtectedRepoRel(relFromReal)) {
        return block(
          `TAMPER_GUARD: Agent writes to /.kiro/ or .git/ are forbidden (target: "${target}").`,
        );
      }
    }
    return { exitCode: 0 };
  }

  if (SHELL_TOOLS.has(toolName)) {
    const cmd = extractShellCommand(payload.tool_input);
    for (const { re, label } of BLOCKED_SHELL_PATTERNS) {
      if (re.test(cmd)) {
        return block(`TAMPER_GUARD: Forbidden shell command pattern (${label}).`);
      }
    }
    return { exitCode: 0 };
  }

  return { exitCode: 0 };
}

export function runHookPreToolFromText(rawStdin: string): HookDecision {
  const trimmed = rawStdin.trim();
  if (!trimmed) {
    return { exitCode: 0 };
  }
  let payload: PreToolUsePayload;
  try {
    payload = JSON.parse(trimmed) as PreToolUsePayload;
  } catch {
    return block('TAMPER_GUARD: Invalid JSON payload on PreToolUse stdin (fail-closed).');
  }
  return evaluatePreToolUse(payload);
}

export interface SubagentStopOptions {
  repoRoot?: string;
  contractPath?: string;
  bounceCount?: number;
  maxBounces?: number;
}

const TS_JS_RE = /\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i;

function getDirtyTsJsFiles(repoRoot: string): string[] {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return out
      .split(/\r?\n/)
      .map((line) => line.slice(3).trim())
      .filter((file) => file.length > 0 && TS_JS_RE.test(file));
  } catch {
    return [];
  }
}

/**
 * Kiro CLI V3 `SubagentStop` defect bounce-back hook.
 * Scans dirty TS/JS files; exits 2 on blocking findings or policy tamper so Kiro CLI
 * bounces the subagent back into a repair turn. Bounded to `maxBounces` (default 2).
 */
export async function evaluateSubagentStop(
  options: SubagentStopOptions = {},
): Promise<HookDecision> {
  const repoRoot = path.resolve(options.repoRoot ?? process.cwd());
  const maxBounces = options.maxBounces ?? 2;
  const bounceCount =
    options.bounceCount ??
    (Number.parseInt(process.env['FLUORODIFF_BOUNCE_COUNT'] ?? '0', 10) || 0);

  const dirtyFiles = getDirtyTsJsFiles(repoRoot);
  if (dirtyFiles.length === 0) {
    return { exitCode: 0 };
  }

  const scanRes = await runScanCommand({
    repoRoot,
    stagedOrDirty: true,
    contractPath: options.contractPath ?? '.kiro/specs/fluorodiff-contract.json',
    format: 'json',
  });

  if (!scanRes.report) {
    return { exitCode: 0 };
  }

  const { report } = scanRes;
  if (report.summary.totalBlocking === 0 && !report.policyAlert.tampered) {
    return { exitCode: 0 };
  }

  const lines: string[] = [
    `FLUORODIFF_BOUNCE: ${report.summary.totalBlocking} blocking defect(s) detected across ${dirtyFiles.length} modified file(s).`,
  ];

  if (report.policyAlert.tampered) {
    lines.push(`POLICY_ALERT: Protected files modified: ${report.policyAlert.files.join(', ')}`);
  }

  for (const f of report.findings.filter((item) => !item.waived).slice(0, 15)) {
    lines.push(
      `  ${f.glyph} [${f.layer}/${f.ruleId}] ${f.file}:${f.line} — ${f.title} | Fix: ${f.remediation}`,
    );
  }

  if (bounceCount >= maxBounces) {
    lines.push(
      `WARNING: Max SubagentStop bounce limit (${maxBounces}) reached. Handing off to human reviewer.`,
    );
    return { exitCode: 0, stderr: lines.join('\n') };
  }

  return { exitCode: 2, stderr: lines.join('\n') };
}
