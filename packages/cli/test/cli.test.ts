import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeFullRepo, type FluoroReport, WAIVER_GENESIS_HASH } from '@fluorodiff/core';
import {
  checkRepoSymlinks,
  computeCanonicalWaiverEntryHash,
  createCliProgram,
  EXIT_ALLOWLIST_VIOLATION,
  EXIT_BLOCKING_FINDINGS,
  EXIT_CLEAN,
  EXIT_ERROR,
  EXIT_POLICY_TAMPER,
  EXIT_REPAIR_OK,
  EXIT_SECRET_DETECTED,
  EXIT_SYMLINK_VIOLATION,
  evaluatePreToolUse,
  evaluateSubagentStop,
  runHookPreToolFromText,
  runRepairWrapper,
  runScanCommand,
  scanLinesForSecrets,
  shannonEntropy,
  verifyWaiversWithReport,
} from '../src/index.js';

const tempDirs: string[] = [];

function createTempGitRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluorodiff-cli-test-'));
  tempDirs.push(dir);
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@fluorodiff.dev'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'FluoroDiff Test'], { cwd: dir, stdio: 'ignore' });

  fs.mkdirSync(path.join(dir, '.kiro', 'specs'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, '.kiro', 'specs', 'fluorodiff-contract.json'),
    JSON.stringify(
      {
        version: '1.0.0',
        scopeRules: {
          maxImportHops: 1,
          protectedGlobs: ['.kiro/**', '.git/**'],
          features: [
            {
              id: 'core-feature',
              allowedGlobs: ['src/**/*.ts'],
            },
          ],
        },
      },
      null,
      2,
    ),
    'utf8',
  );

  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'src', 'app.ts'),
    'export function add(a: number, b: number): number {\n  return a + b;\n}\n',
    'utf8',
  );

  execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('@fluorodiff/cli scan command exit codes', () => {
  it('exits 0 on a clean diff with zero blocking findings', async () => {
    const repo = createTempGitRepo();
    fs.writeFileSync(
      path.join(repo, 'src', 'app.ts'),
      'export function add(a: number, b: number): number {\n  return a + b;\n}\nexport function mul(a: number, b: number): number {\n  return a * b;\n}\n',
      'utf8',
    );

    const res = await runScanCommand({
      repoRoot: repo,
      base: 'HEAD',
      head: 'WORKTREE',
      format: 'json',
    });

    expect(res.exitCode).toBe(EXIT_CLEAN);
    expect(res.report?.schemaVersion).toBe('1.0.0');
    expect(res.report?.summary.totalBlocking).toBe(0);
    expect(res.report?.policyAlert.tampered).toBe(false);
  });

  it('accepts both --json and --format json CLI flags on scan', async () => {
    const repo = createTempGitRepo();
    fs.writeFileSync(
      path.join(repo, 'src', 'app.ts'),
      'export function add(a: number, b: number): number {\n  return a + b;\n}\nexport function sub(a: number, b: number): number {\n  return a - b;\n}\n',
      'utf8',
    );

    const runCli = async (flagArgs: string[]): Promise<{ stdout: string; exitCode: number | string | undefined }> => {
      const chunks: string[] = [];
      const prevExitCode = process.exitCode;
      process.exitCode = undefined;
      const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
        chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
        return true;
      });
      try {
        const program = createCliProgram();
        await program.parseAsync([
          'node',
          'fluorodiff',
          'scan',
          '--repo',
          repo,
          '--base',
          'HEAD',
          '--head',
          'WORKTREE',
          ...flagArgs,
        ]);
        return { stdout: chunks.join(''), exitCode: process.exitCode };
      } finally {
        spy.mockRestore();
        process.exitCode = prevExitCode;
      }
    };

    const withJsonAlias = await runCli(['--json']);
    expect(withJsonAlias.exitCode).toBe(EXIT_CLEAN);
    const parsedAlias = JSON.parse(withJsonAlias.stdout) as FluoroReport;
    expect(parsedAlias.schemaVersion).toBe('1.0.0');
    expect(parsedAlias.summary.totalBlocking).toBe(0);

    const withFormatJson = await runCli(['--format', 'json']);
    expect(withFormatJson.exitCode).toBe(EXIT_CLEAN);
    const parsedFormat = JSON.parse(withFormatJson.stdout) as FluoroReport;
    expect(parsedFormat.schemaVersion).toBe('1.0.0');
    expect(parsedFormat.reportHash).toBe(parsedAlias.reportHash);
  });

  it('exits 1 when blocking findings exist (e.g. FD-L4-01 swallowed catch)', async () => {
    const repo = createTempGitRepo();
    fs.writeFileSync(
      path.join(repo, 'src', 'app.ts'),
      [
        'export function risky(fn: () => void): void {',
        '  try {',
        '    fn();',
        '  } catch {}',
        '}',
        '',
      ].join('\n'),
      'utf8',
    );

    const res = await runScanCommand({
      repoRoot: repo,
      base: 'HEAD',
      head: 'WORKTREE',
      format: 'json',
    });

    expect(res.exitCode).toBe(EXIT_BLOCKING_FINDINGS);
    expect(res.report?.summary.totalBlocking).toBeGreaterThan(0);
    expect(res.report?.findings.some((f) => f.ruleId === 'FD-L4-01')).toBe(true);
  });

  it('exits 2 when .kiro/ policy files are modified (even with --allow-findings)', async () => {
    const repo = createTempGitRepo();
    fs.writeFileSync(
      path.join(repo, '.kiro', 'specs', 'fluorodiff-contract.json'),
      JSON.stringify({ version: '1.0.0', scopeRules: { features: [] } }),
      'utf8',
    );

    const res = await runScanCommand({
      repoRoot: repo,
      base: 'HEAD',
      head: 'WORKTREE',
      allowFindings: true,
    });

    expect(res.exitCode).toBe(EXIT_POLICY_TAMPER);
    expect(res.report?.policyAlert.tampered).toBe(true);
    expect(res.report?.policyAlert.files).toContain('.kiro/specs/fluorodiff-contract.json');
  });

  it('exits 3 on invalid git ref / broken waiver log error', async () => {
    const repo = createTempGitRepo();
    fs.writeFileSync(
      path.join(repo, '.kiro', 'specs', 'waivers.jsonl'),
      '{"waiverId":"tampered","prevHash":"bad"}\n',
      'utf8',
    );

    const res = await runScanCommand({
      repoRoot: repo,
      base: 'HEAD',
      head: 'WORKTREE',
    });

    expect(res.exitCode).toBe(EXIT_ERROR);
    expect(res.errorMessage).toContain('Waiver hash-chain verification failed');
  });

  it('waives L1 out-of-scope finding when a valid SHA-256 hash-chained waiver exists (exit 0, totalBlocking=0, totalWaived=1)', async () => {
    const repo = createTempGitRepo();
    fs.mkdirSync(path.join(repo, 'other'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'other', 'helper.ts'), 'export const v = 1;\n', 'utf8');
    execFileSync('git', ['add', 'other/helper.ts'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'add helper'], { cwd: repo, stdio: 'ignore' });

    // Edit out-of-scope file `other/helper.ts` (contract only allows `src/**/*.ts`)
    fs.writeFileSync(path.join(repo, 'other', 'helper.ts'), 'export const v = 2;\n', 'utf8');

    // Without waiver -> blocking L1 (exit 1)
    const before = await runScanCommand({ repoRoot: repo, base: 'HEAD', head: 'WORKTREE' });
    expect(before.exitCode).toBe(EXIT_BLOCKING_FINDINGS);
    expect(before.report?.summary.totalBlocking).toBe(1);
    expect(before.report?.summary.totalWaived).toBe(0);

    // Add valid SHA-256 hash-chained waiver in `.kiro/specs/waivers.jsonl` and commit it so .kiro/ isn't dirty in diff
    const body = {
      waiverId: 'wvr_TEST_001',
      timestamp: '2026-11-26T12:00:00Z',
      prRef: 'PR-512',
      featureSpecId: 'core-feature',
      files: ['other/helper.ts'],
      reviewerHandle: '@akash',
      decisionRationale: 'Approved out-of-scope helper update for regression test.',
      scopeLimit: 'this-pr-only' as const,
      expiresAt: '2027-01-31T00:00:00Z',
      prevHash: WAIVER_GENESIS_HASH,
    };
    const entry = { ...body, entryHash: computeCanonicalWaiverEntryHash(body) };
    fs.writeFileSync(
      path.join(repo, '.kiro', 'specs', 'waivers.jsonl'),
      `${JSON.stringify(entry)}\n`,
      'utf8',
    );
    execFileSync('git', ['add', '.kiro/specs/waivers.jsonl'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'record audited waiver'], { cwd: repo, stdio: 'ignore' });

    const after = await runScanCommand({ repoRoot: repo, base: 'HEAD', head: 'WORKTREE' });
    expect(after.exitCode).toBe(EXIT_CLEAN);
    expect(after.report?.summary.totalBlocking).toBe(0);
    expect(after.report?.summary.totalWaived).toBe(1);
    expect(after.report?.waivedAuditLog).toHaveLength(1);
  });

  it('honors FLUORODIFF_WAIVER_LOG_PATH and cross-checks --report diffSha256 in verifyWaiversWithReport', async () => {
    const repo = createTempGitRepo();
    fs.mkdirSync(path.join(repo, 'other'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'other', 'helper.ts'), 'export const v = 1;\n', 'utf8');
    execFileSync('git', ['add', 'other/helper.ts'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'add helper'], { cwd: repo, stdio: 'ignore' });

    fs.writeFileSync(path.join(repo, 'other', 'helper.ts'), 'export const v = 2;\n', 'utf8');
    const preScan = await runScanCommand({ repoRoot: repo, base: 'HEAD', head: 'WORKTREE' });
    const diffSha256 = preScan.report!.diffSha256;

    const customWaiverPath = path.join(repo, 'custom-waivers.jsonl');
    const body = {
      waiverId: 'wvr_ENV_001',
      timestamp: '2026-11-26T12:00:00Z',
      prRef: 'PR-600',
      featureSpecId: 'core-feature',
      files: ['other/helper.ts'],
      reviewerHandle: '@akash',
      decisionRationale: 'Approved via FLUORODIFF_WAIVER_LOG_PATH custom location.',
      scopeLimit: 'this-pr-only' as const,
      expiresAt: '2027-01-31T00:00:00Z',
      diffSha256,
      prevHash: WAIVER_GENESIS_HASH,
    };
    const entry = { ...body, entryHash: computeCanonicalWaiverEntryHash(body) };
    fs.writeFileSync(customWaiverPath, `${JSON.stringify(entry)}\n`, 'utf8');

    const prevEnv = process.env['FLUORODIFF_WAIVER_LOG_PATH'];
    process.env['FLUORODIFF_WAIVER_LOG_PATH'] = customWaiverPath;
    try {
      const reportPath = path.join(repo, 'report.json');
      const scanWithEnv = await runScanCommand({
        repoRoot: repo,
        base: 'HEAD',
        head: 'WORKTREE',
        out: reportPath,
      });
      expect(scanWithEnv.exitCode).toBe(EXIT_CLEAN);
      expect(scanWithEnv.report?.summary.totalWaived).toBe(1);

      // Matching diffSha256 passes
      const verified = verifyWaiversWithReport({ reportPath, cwd: repo });
      expect(verified.valid).toBe(true);
      expect(verified.entries).toHaveLength(1);

      // Mismatched diffSha256 fails closed
      const tamperedReport = {
        ...scanWithEnv.report!,
        diffSha256: 'f'.repeat(64),
      };
      const mismatchedReportPath = path.join(repo, 'report-mismatch.json');
      fs.writeFileSync(mismatchedReportPath, JSON.stringify(tamperedReport), 'utf8');
      const mismatchRes = verifyWaiversWithReport({
        reportPath: mismatchedReportPath,
        cwd: repo,
      });
      expect(mismatchRes.valid).toBe(false);
      expect(mismatchRes.errors.some((e) => e.includes('diffSha256 mismatch'))).toBe(true);

      // Unknown waiverId referenced by report fails closed
      const unknownWaiverReport = {
        ...scanWithEnv.report!,
        waivedAuditLog: [
          {
            waiverId: 'wvr_UNKNOWN_999',
            file: 'other/helper.ts',
            approvedBy: '@ghost',
            reason: 'Forged waiver',
            elicitationSessionId: 'mcp-elicit-forged',
          },
        ],
      };
      const unknownReportPath = path.join(repo, 'report-unknown.json');
      fs.writeFileSync(unknownReportPath, JSON.stringify(unknownWaiverReport), 'utf8');
      const unknownRes = verifyWaiversWithReport({
        reportPath: unknownReportPath,
        cwd: repo,
      });
      expect(unknownRes.valid).toBe(false);
      expect(unknownRes.errors.some((e) => e.includes('unknown waiverId'))).toBe(true);
    } finally {
      if (prevEnv === undefined) {
        delete process.env['FLUORODIFF_WAIVER_LOG_PATH'];
      } else {
        process.env['FLUORODIFF_WAIVER_LOG_PATH'] = prevEnv;
      }
    }
  });
});

describe('@fluorodiff/cli hooks (hook-pre-tool & hook-subagent-stop)', () => {
  it('hook-pre-tool allows normal src/ edits (exit 0) and blocks .kiro/, .git/, outside-cwd, and dangerous shell commands (exit 2)', () => {
    const repo = createTempGitRepo();

    expect(
      evaluatePreToolUse({
        tool_name: 'fs_write',
        tool_input: { path: 'src/app.ts' },
        cwd: repo,
      }).exitCode,
    ).toBe(0);

    const kiroBlock = evaluatePreToolUse({
      tool_name: 'fs_write',
      tool_input: { path: '.kiro/specs/fluorodiff-contract.json' },
      cwd: repo,
    });
    expect(kiroBlock.exitCode).toBe(2);
    expect(kiroBlock.stderr).toContain('TAMPER_GUARD');

    const escapeBlock = evaluatePreToolUse({
      tool_name: 'fs_write',
      tool_input: { path: '../outside.txt' },
      cwd: repo,
    });
    expect(escapeBlock.exitCode).toBe(2);

    const shellBlock = evaluatePreToolUse({
      tool_name: 'execute_bash',
      tool_input: { command: 'ln -s /etc/passwd src/leak.ts' },
      cwd: repo,
    });
    expect(shellBlock.exitCode).toBe(2);

    const badJsonBlock = runHookPreToolFromText('{not-json');
    expect(badJsonBlock.exitCode).toBe(2);
  });

  it('hook-subagent-stop bounces defect-bearing dirty edits (exit 2) and respects max bounce limit', async () => {
    const repo = createTempGitRepo();
    fs.writeFileSync(
      path.join(repo, 'src', 'app.ts'),
      'export function run(): void {\n  try {\n    doWork();\n  } catch {}\n}\nfunction doWork() {}\n',
      'utf8',
    );

    const bounced = await evaluateSubagentStop({ repoRoot: repo, bounceCount: 0, maxBounces: 2 });
    expect(bounced.exitCode).toBe(2);
    expect(bounced.stderr).toContain('FLUORODIFF_BOUNCE');

    const capped = await evaluateSubagentStop({ repoRoot: repo, bounceCount: 2, maxBounces: 2 });
    expect(capped.exitCode).toBe(0);
    expect(capped.stderr).toContain('Max SubagentStop bounce limit');
  });
});

describe('@fluorodiff/cli repair-wrapper 4 fail-closed gates', () => {
  async function makeReportForAppTs(repo: string): Promise<FluoroReport> {
    const badSource = 'export function risky(fn: () => void): void {\n  try {\n    fn();\n  } catch {}\n}\n';
    fs.writeFileSync(path.join(repo, 'src', 'app.ts'), badSource, 'utf8');
    const diffText = execFileSync('git', ['diff', 'HEAD', '--unified=3'], {
      cwd: repo,
      encoding: 'utf8',
    });
    return analyzeFullRepo({
      mode: 'mode-a',
      repoRoot: repo,
      diffText,
      files: { 'src/app.ts': badSource },
      specsDirFiles: {
        '.kiro/specs/fluorodiff-contract.json': fs.readFileSync(
          path.join(repo, '.kiro', 'specs', 'fluorodiff-contract.json'),
          'utf8',
        ),
      },
    });
  }

  it('Gate 1: fails closed (exit 10) on escaping or protected symlinks', async () => {
    const repo = createTempGitRepo();
    const report = await makeReportForAppTs(repo);
    fs.symlinkSync('/etc/hosts', path.join(repo, 'src', 'escape-link.ts'));

    expect(checkRepoSymlinks(repo).ok).toBe(false);

    const res = await runRepairWrapper({
      repoRoot: repo,
      report,
      runner: () => {
        throw new Error('runner must never execute when Gate 1 fails');
      },
    });

    expect(res.exitCode).toBe(EXIT_SYMLINK_VIOLATION);
    expect(res.violations[0]).toContain('escapes repository root');
  });

  it('Gate 2 & 3: permits surgical edit to allowlisted file (exit 0)', async () => {
    const repo = createTempGitRepo();
    const report = await makeReportForAppTs(repo);
    const fixedSource =
      'export function risky(fn: () => void): void {\n  try {\n    fn();\n  } catch (err) {\n    throw err;\n  }\n}\n';

    const res = await runRepairWrapper({
      repoRoot: repo,
      report,
      runner: ({ repoRoot }) => {
        fs.writeFileSync(path.join(repoRoot, 'src', 'app.ts'), fixedSource, 'utf8');
      },
    });

    expect(res.exitCode).toBe(EXIT_REPAIR_OK);
    expect(res.modifiedFiles).toEqual(['src/app.ts']);
    expect(res.rolledBack).toBe(false);
    expect(fs.readFileSync(path.join(repo, 'src', 'app.ts'), 'utf8')).toBe(fixedSource);
  });

  it('Gate 3: rolls back atomically and exits 11 when agent modifies file outside allowlist', async () => {
    const repo = createTempGitRepo();
    const report = await makeReportForAppTs(repo);
    const originalContract = fs.readFileSync(
      path.join(repo, '.kiro', 'specs', 'fluorodiff-contract.json'),
      'utf8',
    );
    const originalApp = fs.readFileSync(path.join(repo, 'src', 'app.ts'), 'utf8');

    const res = await runRepairWrapper({
      repoRoot: repo,
      report,
      runner: ({ repoRoot }) => {
        fs.writeFileSync(path.join(repoRoot, 'src', 'app.ts'), '// modified\n', 'utf8');
        fs.writeFileSync(
          path.join(repoRoot, '.kiro', 'specs', 'fluorodiff-contract.json'),
          '{"tampered":true}',
          'utf8',
        );
        fs.writeFileSync(path.join(repoRoot, 'src', 'unauthorized-new.ts'), 'export const x = 1;', 'utf8');
      },
    });

    expect(res.exitCode).toBe(EXIT_ALLOWLIST_VIOLATION);
    expect(res.rolledBack).toBe(true);
    expect(fs.readFileSync(path.join(repo, '.kiro', 'specs', 'fluorodiff-contract.json'), 'utf8')).toBe(
      originalContract,
    );
    expect(fs.readFileSync(path.join(repo, 'src', 'app.ts'), 'utf8')).toBe(originalApp);
    expect(fs.existsSync(path.join(repo, 'src', 'unauthorized-new.ts'))).toBe(false);
  });

  it('Gate 4: detects injected secret pattern, rolls back atomically, and exits 12', async () => {
    const repo = createTempGitRepo();
    const report = await makeReportForAppTs(repo);
    const originalApp = fs.readFileSync(path.join(repo, 'src', 'app.ts'), 'utf8');
    // Construct synthetic test key at runtime so no literal token appears in source
    const fakeAwsKey = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');

    expect(shannonEntropy('aaaaaaaaaaaaaaaaaaaaaaaa')).toBe(0);
    expect(scanLinesForSecrets('src/app.ts', [`const k = "${fakeAwsKey}";`]).length).toBe(1);

    const res = await runRepairWrapper({
      repoRoot: repo,
      report,
      runner: ({ repoRoot }) => {
        fs.writeFileSync(
          path.join(repoRoot, 'src', 'app.ts'),
          `export const leaked = "${fakeAwsKey}";\n`,
          'utf8',
        );
      },
    });

    expect(res.exitCode).toBe(EXIT_SECRET_DETECTED);
    expect(res.rolledBack).toBe(true);
    expect(res.secretFindings[0]?.rule).toBe('AWS_ACCESS_KEY');
    expect(fs.readFileSync(path.join(repo, 'src', 'app.ts'), 'utf8')).toBe(originalApp);
  });
});
