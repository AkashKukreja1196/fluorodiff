#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import {
  evaluateSubagentStop,
  runHookPreToolFromText,
} from './hooks.js';
import {
  checkRepoSymlinks,
  EXIT_SYMLINK_VIOLATION,
  runRepairWrapper,
} from './repair-wrapper.js';
import {
  EXIT_ERROR,
  runScanCommand,
} from './scan.js';
import { verifyWaiversWithReport } from './waivers.js';

export * from './waivers.js';
export * from './repo-loader.js';
export * from './scan.js';
export * from './hooks.js';
export * from './repair-wrapper.js';

export function createCliProgram(): Command {
  const program = new Command();

  program
    .name('fluorodiff')
    .description('FluoroDiff — Deterministic 4-layer TS/JS PR forensic analyzer, Kiro CLI V3 hooks, and fail-closed repair wrapper')
    .version('1.0.0');

  program
    .command('scan')
    .description('Run single-pass 4-layer forensic PR scan (exit 0 clean, 1 blocking, 2 policy tamper, 3 error)')
    .option('--repo <path>', 'Repository root directory', process.cwd())
    .option('--base <ref>', 'Git base ref or SHA')
    .option('--head <ref>', 'Git head ref, SHA, or WORKTREE', 'WORKTREE')
    .option('--staged-or-dirty', 'Scan uncommitted & untracked changes against HEAD', false)
    .option('--diff-file <path>', 'Read unified diff from a file instead of running git diff')
    .option('--contract <path>', 'Path to .kiro/specs/fluorodiff-contract.json', '.kiro/specs/fluorodiff-contract.json')
    .option('--lcov <path>', 'Optional path to Vitest v8 lcov.info for Layer 2')
    .option('--waivers <path>', 'Path to waivers.jsonl (defaults to FLUORODIFF_WAIVER_LOG_PATH or .kiro/specs/waivers.jsonl)')
    .option('--mode <mode>', 'Analysis mode: mode-a | mode-b', 'mode-a')
    .option('--format <format>', 'Output format: json | text', 'json')
    .option('--json', 'Output FluoroReport as JSON (alias for --format json)', false)
    .option('--out <path>', 'Write FluoroReport JSON to file')
    .option('--allow-findings', 'Exit 0 even when blocking findings exist (still exits 2 on policy tamper)', false)
    .option('--fail-on-blocking', 'Exit 1 when blocking findings exist', false)
    .action(async (opts) => {
      const result = await runScanCommand({
        repoRoot: opts.repo,
        base: opts.base,
        head: opts.head,
        stagedOrDirty: opts.stagedOrDirty,
        diffFile: opts.diffFile,
        contractPath: opts.contract,
        lcovPath: opts.lcov,
        waiversPath: opts.waivers,
        mode: opts.mode === 'mode-b' ? 'mode-b' : 'mode-a',
        format: opts.json ? 'json' : opts.format === 'text' ? 'text' : 'json',
        out: opts.out,
        allowFindings: Boolean(opts.allowFindings),
        failOnBlocking: Boolean(opts.failOnBlocking),
      });

      if (result.errorMessage) {
        process.stderr.write(`${result.errorMessage}\n`);
      }
      if (result.outputText) {
        process.stdout.write(`${result.outputText}\n`);
      }
      process.exitCode = result.exitCode;
    });

  program
    .command('preflight')
    .description('Run repo-wide lstat symlink check and verify .kiro/ working tree cleanliness')
    .option('--repo <path>', 'Repository root directory', process.cwd())
    .option('--check-symlinks', 'Verify zero escaping/protected/dangling symlinks', true)
    .option('--verify-kiro-clean', 'Verify .kiro/ has no uncommitted modifications', false)
    .action((opts) => {
      const repoRoot = path.resolve(opts.repo);
      if (opts.checkSymlinks) {
        const sym = checkRepoSymlinks(repoRoot);
        if (!sym.ok) {
          process.stderr.write(`SYMLINK_CHECK_FAILED:\n${sym.violations.join('\n')}\n`);
          process.exitCode = EXIT_SYMLINK_VIOLATION;
          return;
        }
      }
      if (opts.verifyKiroClean) {
        try {
          const status = execFileSync('git', ['status', '--porcelain', '--', '.kiro'], {
            cwd: repoRoot,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          }).trim();
          if (status.length > 0) {
            process.stderr.write(`KIRO_POLICY_DIRTY:\n${status}\n`);
            process.exitCode = 2;
            return;
          }
        } catch (err) {
          process.stderr.write(
            `Failed to verify .kiro/ git status: ${err instanceof Error ? err.message : String(err)}\n`,
          );
          process.exitCode = EXIT_ERROR;
          return;
        }
      }
      process.stdout.write('FluoroDiff preflight PASSED.\n');
      process.exitCode = 0;
    });

  program
    .command('verify-waivers')
    .description('Verify SHA-256 hash-chain integrity of .kiro/specs/waivers.jsonl')
    .option('--waivers <path>', 'Path to waivers.jsonl (defaults to FLUORODIFF_WAIVER_LOG_PATH or .kiro/specs/waivers.jsonl)')
    .option('--report <path>', 'Optional FluoroReport JSON path to cross-check waiver IDs and diffSha256')
    .action((opts) => {
      const res = verifyWaiversWithReport({
        waiversPath: opts.waivers,
        reportPath: opts.report,
        cwd: process.cwd(),
      });
      if (!res.valid) {
        process.stderr.write(`WAIVER_CHAIN_INVALID:\n${res.errors.join('\n')}\n`);
        process.exitCode = EXIT_ERROR;
        return;
      }
      process.stdout.write(
        `Waiver hash-chain verified (${res.entries.length} record(s), head=${res.lastHash.slice(0, 12)}).\n`,
      );
      process.exitCode = 0;
    });

  program
    .command('hook-pre-tool')
    .description('Kiro CLI V3 PreToolUse tamper guard (reads JSON from stdin; exits 2 to block)')
    .action(() => {
      const stdinText = fs.readFileSync(0, 'utf8');
      const decision = runHookPreToolFromText(stdinText);
      if (decision.stderr) {
        process.stderr.write(`${decision.stderr}\n`);
      }
      process.exitCode = decision.exitCode;
    });

  program
    .command('hook-subagent-stop')
    .description('Kiro CLI V3 SubagentStop defect bounce-back hook (exits 2 on blocking findings)')
    .option('--repo <path>', 'Repository root directory', process.cwd())
    .option('--contract <path>', 'Path to .kiro/specs/fluorodiff-contract.json', '.kiro/specs/fluorodiff-contract.json')
    .action(async (opts) => {
      const decision = await evaluateSubagentStop({
        repoRoot: opts.repo,
        contractPath: opts.contract,
      });
      if (decision.stderr) {
        process.stderr.write(`${decision.stderr}\n`);
      }
      process.exitCode = decision.exitCode;
    });

  program
    .command('repair-wrapper')
    .description('4-gate fail-closed wrapper around fluorodiff-exorcist single-pass repair')
    .option('--repo <path>', 'Repository root directory', process.cwd())
    .option('--agent <name>', 'Kiro agent name', 'fluorodiff-exorcist')
    .requiredOption('--report <path>', 'Path to FluoroReport JSON')
    .option('--max-passes <n>', 'Maximum passes (must be 1)', '1')
    .option('--timeout-ms <ms>', 'Agent execution timeout in ms', '120000')
    .action(async (opts) => {
      const res = await runRepairWrapper({
        repoRoot: opts.repo,
        agent: opts.agent,
        reportPath: opts.report,
        maxPasses: Number.parseInt(opts.maxPasses, 10),
        timeoutMs: Number.parseInt(opts.timeoutMs, 10),
      });

      if (res.violations.length > 0) {
        process.stderr.write(`${res.violations.join('\n')}\n`);
      } else {
        process.stdout.write(
          JSON.stringify({
            status: 'ok',
            modifiedFiles: res.modifiedFiles,
          }) + '\n',
        );
      }
      process.exitCode = res.exitCode;
    });

  return program;
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  const program = createCliProgram();
  program.parseAsync(process.argv).catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = EXIT_ERROR;
  });
}
