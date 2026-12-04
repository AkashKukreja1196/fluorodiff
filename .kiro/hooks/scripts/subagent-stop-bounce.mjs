#!/usr/bin/env node
/**
 * Kiro CLI V3 SubagentStop defect bounce-back hook.
 * Scans dirty TS/JS files with FluoroDiff; exits 2 on blocking findings so Kiro CLI
 * bounces the subagent back into a repair turn before human review.
 * Bounded to max 2 bounces via FLUORODIFF_BOUNCE_COUNT.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MAX_BOUNCES = 2;
const TS_JS_RE = /\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i;

function getDirtyTsJsFiles() {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], {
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

function runScan() {
  const cliEntry = path.resolve(process.cwd(), 'packages/cli/dist/index.js');
  if (!fs.existsSync(cliEntry)) {
    return null;
  }
  try {
    const stdout = execFileSync(
      process.execPath,
      [
        cliEntry,
        'scan',
        '--staged-or-dirty',
        '--contract',
        '.kiro/specs/fluorodiff-contract.json',
        '--format',
        'json',
      ],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    return JSON.parse(stdout);
  } catch (err) {
    // CLI exits 1 when blocking findings exist, still emitting valid JSON on stdout.
    if (err && typeof err.stdout === 'string' && err.stdout.trim().startsWith('{')) {
      try {
        return JSON.parse(err.stdout);
      } catch {
        return null;
      }
    }
    return null;
  }
}

function main() {
  const dirtyFiles = getDirtyTsJsFiles();
  if (dirtyFiles.length === 0) {
    process.exit(0);
  }

  const bounceCount = Number.parseInt(process.env.FLUORODIFF_BOUNCE_COUNT || '0', 10) || 0;
  const report = runScan();
  if (!report || !report.summary) {
    process.exit(0);
  }

  const totalBlocking = Number(report.summary.totalBlocking || 0);
  if (totalBlocking === 0 && !report.policyAlert?.tampered) {
    process.exit(0);
  }

  const blockingFindings = Array.isArray(report.findings)
    ? report.findings.filter((f) => !f.waived)
    : [];

  const lines = [
    `FLUORODIFF_BOUNCE: ${totalBlocking} blocking defect(s) detected across ${dirtyFiles.length} modified file(s).`,
  ];

  if (report.policyAlert?.tampered) {
    lines.push(
      `POLICY_ALERT: Protected files modified: ${(report.policyAlert.files || []).join(', ')}`,
    );
  }

  for (const f of blockingFindings.slice(0, 15)) {
    lines.push(
      `  ${f.glyph || '*'} [${f.layer}/${f.ruleId}] ${f.file}:${f.line} — ${f.title} | Fix: ${f.remediation}`,
    );
  }

  if (bounceCount >= MAX_BOUNCES) {
    lines.push(
      `WARNING: Max SubagentStop bounce limit (${MAX_BOUNCES}) reached. Handing off to human reviewer.`,
    );
    process.stderr.write(lines.join('\n') + '\n');
    process.exit(0);
  }

  process.stderr.write(lines.join('\n') + '\n');
  process.exit(2);
}

main();
