import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { type ScopeWaiverRecord, WAIVER_GENESIS_HASH } from '@fluorodiff/core';

export const WAIVER_LOG_REL_PATH = '.kiro/specs/waivers.jsonl';

export function getConfiguredWaiverLogPath(explicitPath?: string): string {
  return (
    explicitPath?.trim() ||
    process.env['FLUORODIFF_WAIVER_LOG_PATH']?.trim() ||
    WAIVER_LOG_REL_PATH
  );
}

export function resolveWaiverLogPath(repoPath: string, explicitPath?: string): string {
  const configured = getConfiguredWaiverLogPath(explicitPath);
  return path.isAbsolute(configured) ? configured : path.resolve(repoPath, configured);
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
 * Canonical SHA-256 hash matching `.kiro/hooks/scripts/validate-kiro-schemas.mjs`:
 * sorted top-level keys excluding `entryHash`, JSON.stringify, SHA-256 hex with `sha256:` prefix.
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

export interface WaiverLogReadResult {
  valid: boolean;
  entries: WaiverLogEntry[];
  errors: string[];
  lastHash: string;
}

export function readAndVerifyWaiverLog(
  repoPath: string,
  waiverLogRelPath?: string,
): WaiverLogReadResult {
  const fullPath = resolveWaiverLogPath(repoPath, waiverLogRelPath);
  if (!fs.existsSync(fullPath)) {
    return {
      valid: true,
      entries: [],
      errors: [],
      lastHash: WAIVER_GENESIS_HASH,
    };
  }

  const lines = fs
    .readFileSync(fullPath, 'utf8')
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

export interface AppendWaiverInput {
  waiverId?: string;
  prRef: string;
  featureSpecId: string;
  files: string[];
  reviewerHandle: string;
  decisionRationale: string;
  scopeLimit: 'this-pr-only' | 'this-commit-only';
  expiresInHours: number;
  diffSha256?: string;
  now?: Date;
}

/**
 * Verifies the existing `.kiro/specs/waivers.jsonl` chain (fail-closed on any chain break),
 * computes `prevHash` and `entryHash`, and appends the new JSONL record atomically.
 */
export function appendWaiverRecord(
  repoPath: string,
  input: AppendWaiverInput,
  waiverLogRelPath?: string,
): WaiverLogEntry {
  const targetPath = getConfiguredWaiverLogPath(waiverLogRelPath);
  const existing = readAndVerifyWaiverLog(repoPath, targetPath);
  if (!existing.valid) {
    throw new Error(
      `Refusing to append to tampered waiver log (${targetPath}): ${existing.errors.join('; ')}`,
    );
  }

  const now = input.now ?? new Date();
  const timestamp = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const expiresAt = new Date(now.getTime() + input.expiresInHours * 3_600_000)
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z');

  const waiverId =
    input.waiverId ?? `wvr_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const body: Omit<WaiverLogEntry, 'entryHash'> = {
    waiverId,
    timestamp,
    prRef: input.prRef,
    featureSpecId: input.featureSpecId,
    files: input.files,
    reviewerHandle: input.reviewerHandle,
    decisionRationale: input.decisionRationale,
    scopeLimit: input.scopeLimit,
    expiresAt,
    ...(input.diffSha256 ? { diffSha256: input.diffSha256 } : {}),
    prevHash: existing.lastHash,
  };

  const entryHash = computeCanonicalWaiverEntryHash(body);
  const fullRecord: WaiverLogEntry = WaiverLogEntrySchema.parse({
    ...body,
    entryHash,
  });

  const fullPath = resolveWaiverLogPath(repoPath, targetPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });

  const needsLeadingNewline =
    fs.existsSync(fullPath) &&
    fs.statSync(fullPath).size > 0 &&
    !fs.readFileSync(fullPath, 'utf8').endsWith('\n');

  const line = `${needsLeadingNewline ? '\n' : ''}${JSON.stringify(fullRecord)}\n`;
  fs.appendFileSync(fullPath, line, 'utf8');

  return fullRecord;
}

export function waiverEntriesToCoreRecords(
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
