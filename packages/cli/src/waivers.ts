import crypto from 'node:crypto';
import fs from 'node:fs';
import { z } from 'zod';
import { type ScopeWaiverRecord, WAIVER_GENESIS_HASH } from '@fluorodiff/core';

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
        diffSha256,
        elicitationSessionId: `mcp-elicit-${entry.waiverId}`,
      });
    }
  }
  return result;
}
