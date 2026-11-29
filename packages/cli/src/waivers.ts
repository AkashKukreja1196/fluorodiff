import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  FluoroReportSchema,
  type ScopeWaiverRecord,
  WAIVER_GENESIS_HASH,
} from '@fluorodiff/core';

export const DEFAULT_WAIVER_LOG_REL_PATH = '.kiro/specs/waivers.jsonl';

export function resolveWaiverLogPath(repoRoot: string, explicitPath?: string): string {
  const configured =
    explicitPath?.trim() ||
    process.env['FLUORODIFF_WAIVER_LOG_PATH']?.trim() ||
    DEFAULT_WAIVER_LOG_REL_PATH;
  return path.isAbsolute(configured) ? configured : path.resolve(repoRoot, configured);
}

export const WaiverLogEntrySchema = z.object({
  waiverId: z.string().min(1),
  timestamp: z.string().min(1),
  prRef: z.string().min(1),
  featureSpecId: z.string().min(1),
  files: z.array(z.string().min(1)).min(1),
  reviewerHandle: z.string().min(1),
  decisionRationale: z.string().min(5).max(500),
  scopeLimit: z.enum(['this-pr-only', 'this-commit-only']),
  expiresAt: z.string().min(1),
  diffSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  prevHash: z.string().regex(/^[a-f0-9]{64}$/),
  entryHash: z.string().regex(/^sha256:[a-f0-9]{64}$/),
});

export type WaiverLogEntry = z.infer<typeof WaiverLogEntrySchema>;

/**
 * Matches `.kiro/hooks/scripts/validate-kiro-schemas.mjs` canonical waiver hash:
 * top-level sorted keys excluding `entryHash`, JSON.stringify, SHA-256 hex prefixed with `sha256:`.
 */
export function computeCanonicalWaiverEntryHash(
  record: Omit<WaiverLogEntry, 'entryHash'>,
): string {
  const sortedKeys = Object.keys(record).sort() as Array<keyof typeof record>;
  const canonical: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    canonical[key] = record[key];
  }
  const digest = crypto
    .createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex');
  return `sha256:${digest}`;
}

export interface WaiverLogVerificationResult {
  valid: boolean;
  entries: WaiverLogEntry[];
  errors: string[];
  lastHash: string;
}

export function loadAndVerifyWaiverLog(waiverLogPath: string): WaiverLogVerificationResult {
  if (!fs.existsSync(waiverLogPath)) {
    return {
      valid: true,
      entries: [],
      errors: [],
      lastHash: WAIVER_GENESIS_HASH,
    };
  }

  const raw = fs.readFileSync(waiverLogPath, 'utf8');
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const entries: WaiverLogEntry[] = [];
  const errors: string[] = [];
  let expectedPrevHash = WAIVER_GENESIS_HASH;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(lines[idx]!);
    } catch (err) {
      errors.push(`Line ${lineNum}: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
      continue;
    }

    const parsed = WaiverLogEntrySchema.safeParse(parsedJson);
    if (!parsed.success) {
      errors.push(`Line ${lineNum}: schema error (${parsed.error.issues.map((i) => i.message).join('; ')})`);
      continue;
    }

    const record = parsed.data;
    if (record.prevHash !== expectedPrevHash) {
      errors.push(
        `Line ${lineNum}: broken hash chain (expected prevHash=${expectedPrevHash}, got ${record.prevHash})`,
      );
    }

    const { entryHash, ...withoutHash } = record;
    const computed = computeCanonicalWaiverEntryHash(withoutHash);
    if (entryHash !== computed) {
      errors.push(`Line ${lineNum}: invalid entryHash (expected ${computed}, got ${entryHash})`);
    }

    entries.push(record);
    expectedPrevHash = entryHash.replace(/^sha256:/, '');
  }

  return {
    valid: errors.length === 0,
    entries,
    errors,
    lastHash: expectedPrevHash,
  };
}

/**
 * Converts verified `.kiro/specs/waivers.jsonl` entries into `@fluorodiff/core` ScopeWaiverRecord objects.
 */
export function waiverLogEntriesToCoreWaivers(
  entries: readonly WaiverLogEntry[],
  diffSha256: string,
): ScopeWaiverRecord[] {
  const result: ScopeWaiverRecord[] = [];
  for (const entry of entries) {
    for (const fileGlob of entry.files) {
      result.push({
        waiverId: entry.waiverId,
        fileGlob,
        reason: entry.decisionRationale,
        approvedBy: entry.reviewerHandle,
        approvedAt: entry.timestamp,
        expiresAt: entry.expiresAt,
        diffSha256: entry.diffSha256 ?? diffSha256,
        elicitationSessionId: `mcp-elicit-${entry.waiverId}`,
      });
    }
  }
  return result;
}

export interface VerifyWaiversWithReportOptions {
  waiversPath?: string;
  reportPath?: string;
  cwd?: string;
}

export function verifyWaiversWithReport(
  options: VerifyWaiversWithReportOptions = {},
): WaiverLogVerificationResult {
  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  const resolvedWaivers = resolveWaiverLogPath(cwd, options.waiversPath);
  const res = loadAndVerifyWaiverLog(resolvedWaivers);

  if (!res.valid || !options.reportPath) {
    return res;
  }

  const resolvedReport = path.isAbsolute(options.reportPath)
    ? options.reportPath
    : path.resolve(cwd, options.reportPath);

  if (!fs.existsSync(resolvedReport)) {
    return {
      ...res,
      valid: false,
      errors: [...res.errors, `Report file not found: ${resolvedReport}`],
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(fs.readFileSync(resolvedReport, 'utf8'));
  } catch (err) {
    return {
      ...res,
      valid: false,
      errors: [
        ...res.errors,
        `Report file is not valid JSON (${err instanceof Error ? err.message : String(err)})`,
      ],
    };
  }

  const parsedReport = FluoroReportSchema.safeParse(parsedJson);
  if (!parsedReport.success) {
    return {
      ...res,
      valid: false,
      errors: [
        ...res.errors,
        `Report schema error (${parsedReport.error.issues.map((i) => i.message).join('; ')})`,
      ],
    };
  }

  const report = parsedReport.data;
  const entriesById = new Map<string, WaiverLogEntry>(
    res.entries.map((entry) => [entry.waiverId, entry]),
  );
  const errors = [...res.errors];
  const checkedDiffMismatch = new Set<string>();

  for (const audit of report.waivedAuditLog) {
    const entry = entriesById.get(audit.waiverId);
    if (!entry) {
      errors.push(
        `Report waivedAuditLog references unknown waiverId "${audit.waiverId}" (file: ${audit.file}).`,
      );
      continue;
    }
    if (entry.diffSha256 && entry.diffSha256 !== report.diffSha256) {
      if (!checkedDiffMismatch.has(entry.waiverId)) {
        checkedDiffMismatch.add(entry.waiverId);
        errors.push(
          `Waiver "${entry.waiverId}" diffSha256 mismatch (waiver=${entry.diffSha256}, report=${report.diffSha256}).`,
        );
      }
    }
  }

  for (const finding of report.findings) {
    if (!finding.waived) continue;
    if (!finding.waiverId) {
      errors.push(
        `Waived finding "${finding.id}" (${finding.file}:${finding.line}) is missing waiverId.`,
      );
      continue;
    }
    const entry = entriesById.get(finding.waiverId);
    if (!entry) {
      errors.push(
        `Waived finding "${finding.id}" references unknown waiverId "${finding.waiverId}".`,
      );
      continue;
    }
    if (entry.diffSha256 && entry.diffSha256 !== report.diffSha256) {
      if (!checkedDiffMismatch.has(entry.waiverId)) {
        checkedDiffMismatch.add(entry.waiverId);
        errors.push(
          `Waiver "${entry.waiverId}" diffSha256 mismatch (waiver=${entry.diffSha256}, report=${report.diffSha256}).`,
        );
      }
    }
  }

  return {
    ...res,
    valid: errors.length === 0,
    errors,
  };
}
