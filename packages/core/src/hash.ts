import type { ScopeWaiverRecord } from './schema/input.js';

const encoder = new TextEncoder();

export const WAIVER_GENESIS_HASH = '0'.repeat(64);

/**
 * Pure WebCrypto SHA-256 hex digest.
 * Works identically in Node 22+/26 and Browser Web Workers with zero node:* imports.
 */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = encoder.encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const view = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < view.length; i++) {
    hex += view[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Canonical JSON serialization with lexicographically sorted object keys
 * so that reportHash is invariant under key insertion order.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const pairs: string[] = [];
  for (const key of keys) {
    const val = obj[key];
    if (val === undefined) continue;
    pairs.push(`${JSON.stringify(key)}:${canonicalStringify(val)}`);
  }
  return `{${pairs.join(',')}}`;
}

/**
 * Deterministic 12-char hex finding ID derived from immutable coordinates.
 */
export async function computeFindingId(
  layer: string,
  ruleId: string,
  file: string,
  line: number,
  column: number,
  symbol: string,
): Promise<string> {
  const hash = await sha256Hex(`${layer}|${ruleId}|${file}|${line}|${column}|${symbol}`);
  return hash.slice(0, 12);
}

/**
 * Computes the SHA-256 chain hash for a ScopeWaiverRecord.
 */
export async function computeWaiverChainHash(
  waiver: Omit<ScopeWaiverRecord, 'entryHash'>,
  prevHash: string = WAIVER_GENESIS_HASH,
): Promise<string> {
  const payload = canonicalStringify({
    prevHash,
    waiverId: waiver.waiverId,
    fileGlob: waiver.fileGlob,
    reason: waiver.reason,
    approvedBy: waiver.approvedBy,
    approvedAt: waiver.approvedAt,
    expiresAt: waiver.expiresAt ?? null,
    diffSha256: waiver.diffSha256,
    elicitationSessionId: waiver.elicitationSessionId,
  });
  return sha256Hex(payload);
}

/**
 * Verifies an ordered list of hash-chained waiver records.
 * Records without entryHash/prevHash (legacy or unsigned test fixtures) are allowed
 * unless a chain link is explicitly present and mismatched.
 */
export async function verifyWaiverChain(
  waivers: readonly ScopeWaiverRecord[],
): Promise<{ valid: boolean; invalidWaiverIds: string[] }> {
  const invalidWaiverIds: string[] = [];
  let expectedPrev = WAIVER_GENESIS_HASH;

  for (const w of waivers) {
    if (w.entryHash !== undefined || w.prevHash !== undefined) {
      const prev = w.prevHash ?? WAIVER_GENESIS_HASH;
      const computed = await computeWaiverChainHash(w, prev);
      if (prev !== expectedPrev || w.entryHash !== computed) {
        invalidWaiverIds.push(w.waiverId);
      } else {
        expectedPrev = w.entryHash;
      }
    }
  }

  return { valid: invalidWaiverIds.length === 0, invalidWaiverIds };
}
