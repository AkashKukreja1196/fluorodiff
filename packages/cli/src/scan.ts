import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeFullRepo,
  type FluoroReport,
  FluoroReportSchema,
} from '@fluorodiff/core';
import { loadRepoScanInput, type LoadRepoScanOptions } from './repo-loader.js';

export const EXIT_CLEAN = 0;
export const EXIT_BLOCKING_FINDINGS = 1;
export const EXIT_POLICY_TAMPER = 2;
export const EXIT_ERROR = 3;

export interface ScanCommandOptions extends LoadRepoScanOptions {
  format?: 'json' | 'text';
  out?: string;
  allowFindings?: boolean;
  failOnBlocking?: boolean;
}

export interface ScanCommandResult {
  exitCode: number;
  report?: FluoroReport;
  outputText: string;
  errorMessage?: string;
}

export function computeScanExitCode(
  report: FluoroReport,
  options: { allowFindings?: boolean } = {},
): number {
  if (report.policyAlert.tampered) {
    return EXIT_POLICY_TAMPER;
  }
  if (report.summary.totalBlocking > 0 && !options.allowFindings) {
    return EXIT_BLOCKING_FINDINGS;
  }
  return EXIT_CLEAN;
}

export function formatReportText(report: FluoroReport): string {
  const lines: string[] = [
    `FluoroDiff Forensic Report v${report.schemaVersion} (${report.mode})`,
    `PR: ${report.prIdentifier} | Files: ${report.summary.filesAnalyzed} | Blocking: ${report.summary.totalBlocking} | Waived: ${report.summary.totalWaived}`,
    `Layers: L3(✕)=${report.summary.byLayer.L3}  L4(⊘)=${report.summary.byLayer.L4}  L2(▲)=${report.summary.byLayer.L2}  L1(◆)=${report.summary.byLayer.L1}`,
    `Report SHA-256: ${report.reportHash}`,
  ];

  if (report.policyAlert.tampered) {
    lines.push(
      `POLICY ALERT (EXIT 2): Protected files modified: ${report.policyAlert.files.join(', ')}`,
    );
  }

  for (const f of report.findings) {
    const status = f.waived ? '[WAIVED]' : `[${f.severity.toUpperCase()}]`;
    lines.push(
      `  ${f.glyph} ${status} [${f.layer}/${f.ruleId}] ${f.file}:${f.line} — ${f.title}`,
    );
    lines.push(`      ${f.message}`);
    lines.push(`      Fix: ${f.remediation}`);
  }

  return lines.join('\n');
}

export async function runScanCommand(options: ScanCommandOptions): Promise<ScanCommandResult> {
  try {
    const { input, waiverErrors } = await loadRepoScanInput(options);
    if (waiverErrors.length > 0) {
      return {
        exitCode: EXIT_ERROR,
        outputText: '',
        errorMessage: `Waiver hash-chain verification failed:\n${waiverErrors.join('\n')}`,
      };
    }

    const rawReport = await analyzeFullRepo(input);
    const report = FluoroReportSchema.parse(rawReport);

    if (options.out) {
      const outPath = path.isAbsolute(options.out)
        ? options.out
        : path.resolve(options.repoRoot, options.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }

    const format = options.format ?? 'json';
    const outputText =
      format === 'text' ? formatReportText(report) : JSON.stringify(report, null, 2);

    const allowFindings = options.failOnBlocking ? false : Boolean(options.allowFindings);
    const exitCode = computeScanExitCode(report, { allowFindings });

    return {
      exitCode,
      report,
      outputText,
    };
  } catch (err) {
    return {
      exitCode: EXIT_ERROR,
      outputText: '',
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
