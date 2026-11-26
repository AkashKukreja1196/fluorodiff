import { sha256Hex } from '@fluorodiff/core/browser';
import curatedFixturesData from './generated/curated-fixtures.json' with { type: 'json' };
import type { CuratedFixture, CuratedFixtureId, FixtureRepairReplay } from './types.js';

export type {
  AcceptEvalReceipt,
  CuratedFixture,
  CuratedFixtureId,
  FixtureRepairReplay,
  FixtureRepairReplayPayload,
} from './types.js';
export { buildCuratedFixtures } from './build-fixtures.js';
export { buildFileUnifiedDiff, buildRepoUnifiedDiff } from './diff-util.js';

export const DEFAULT_FIXTURE_ID: CuratedFixtureId = 'checkout-mcp-pr-418';

export const CURATED_FIXTURES: readonly CuratedFixture[] =
  curatedFixturesData as unknown as CuratedFixture[];

export const CURATED_FIXTURE_MAP: Readonly<Record<CuratedFixtureId, CuratedFixture>> =
  Object.fromEntries(CURATED_FIXTURES.map((f) => [f.id, f])) as Record<
    CuratedFixtureId,
    CuratedFixture
  >;

export function getFixtureById(id: string): CuratedFixture | undefined {
  return CURATED_FIXTURES.find((f) => f.id === id);
}

/**
 * Verifies a FixtureRepairReplay payload hash client-side using WebCrypto SHA-256.
 * Zero node:* imports — safe for browser and Web Workers.
 */
export async function verifyReplayHash(replay: FixtureRepairReplay): Promise<boolean> {
  const computed = await sha256Hex(replay.canonicalPayloadJson);
  return computed === replay.payloadSha256;
}
