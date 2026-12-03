import { describe, expect, it } from 'vitest';
import type { Finding, FluoroReport, LayerId } from '@fluorodiff/core/schema';
import {
  createInitialWorkbenchState,
  DEMO_PR_URL,
  extractInitialPrUrl,
  getNavigableFindings,
  reconstructBeforeContent,
  shouldOverlayImportedOnLiveDiff,
  workbenchReducer,
} from '../../src/state/workbenchStore';
import { groupFindingsByFile } from '../../src/components/ImportedFindingsInspector';

function makeFinding(overrides: Partial<Finding> & { id: string; layer: LayerId }): Finding {
  const glyphByLayer: Record<LayerId, Finding['glyph']> = {
    L1: '◆',
    L2: '▲',
    L3: '✕',
    L4: '⊘',
  };
  return {
    id: overrides.id,
    layer: overrides.layer,
    glyph: overrides.glyph ?? glyphByLayer[overrides.layer],
    ruleId: overrides.ruleId ?? `FD-${overrides.layer}-01`,
    severity: overrides.severity ?? 'high',
    confidence: overrides.confidence ?? 'high',
    title: overrides.title ?? `Finding ${overrides.id}`,
    message: overrides.message ?? 'Forensic defect detected.',
    remediation: overrides.remediation ?? 'Fix the defect.',
    file: overrides.file ?? 'src/webhooks/stripeHandler.ts',
    line: overrides.line ?? 10,
    endLine: overrides.endLine ?? overrides.line ?? 10,
    column: overrides.column ?? 1,
    waived: overrides.waived ?? false,
    autoRepairableInBrowser: overrides.autoRepairableInBrowser ?? false,
    coverageMeta: overrides.coverageMeta,
    taintTrace: overrides.taintTrace,
  };
}

function makeReport(prIdentifier: string, findings: Finding[]): FluoroReport {
  return {
    schemaVersion: '1.0.0',
    mode: 'mode-b',
    prIdentifier,
    diffSha256: 'a'.repeat(64),
    reportHash: 'b'.repeat(64),
    durationMs: 15,
    truncated: false,
    policyAlert: {
      tampered: false,
      files: [],
      blockedByDefault: false,
    },
    layerAvailability: {
      L1: { status: 'active', reason: 'Loaded .kiro/specs/fluorodiff-contract.json' },
      L2: { status: 'unavailable', reason: 'Local only' },
      L3: { status: 'degraded', reason: 'LIVE' },
      L4: { status: 'active', reason: 'LIVE' },
    },
    summary: {
      totalBlocking: findings.filter((f) => !f.waived).length,
      totalWaived: findings.filter((f) => f.waived).length,
      filesAnalyzed: new Set(findings.map((f) => f.file)).size,
      byLayer: {
        L1: findings.filter((f) => f.layer === 'L1').length,
        L2: findings.filter((f) => f.layer === 'L2').length,
        L3: findings.filter((f) => f.layer === 'L3').length,
        L4: findings.filter((f) => f.layer === 'L4').length,
      },
    },
    findings,
    lineStacks: [],
    waivedAuditLog: [],
  };
}

describe('workbenchStore P0/P1 behaviors', () => {
  it('extracts valid ?pr= URLs and rejects invalid or missing query params', () => {
    expect(extractInitialPrUrl(`?pr=${encodeURIComponent(DEMO_PR_URL)}`)).toBe(DEMO_PR_URL);
    expect(extractInitialPrUrl('?pr=https://github.com/acme/repo/pull/42/files')).toBe(
      'https://github.com/acme/repo/pull/42/files',
    );
    expect(extractInitialPrUrl('')).toBeNull();
    expect(extractInitialPrUrl('?pr=https://example.com/not-github/pull/1')).toBeNull();
    expect(extractInitialPrUrl('?pr=https://github.com/acme/repo/issues/1')).toBeNull();
  });

  it('preserves theme: sunlit on LIVE_PR_SCAN_SUCCESS so judges experience the [B] UV reveal', () => {
    const initial = createInitialWorkbenchState();
    expect(initial.theme).toBe('sunlit');

    const findings = [
      makeFinding({ id: 'f1', layer: 'L3', file: 'src/webhooks/stripeHandler.ts', line: 24 }),
      makeFinding({ id: 'f2', layer: 'L4', file: 'src/webhooks/stripeHandler.ts', line: 42 }),
    ];
    const report = makeReport('AkashKukreja1196/fluorodiff-demo-target#1', findings);

    const loaded = workbenchReducer(initial, {
      type: 'LIVE_PR_SCAN_SUCCESS',
      prMeta: {
        owner: 'AkashKukreja1196',
        repo: 'fluorodiff-demo-target',
        number: 1,
        title: 'feat: express checkout webhook',
        url: DEMO_PR_URL,
        baseSha: 'base123',
        headSha: 'head456',
        author: 'AkashKukreja1196',
      },
      limits: {
        maxFiles: 25,
        truncated: false,
        totalMatchingFiles: 4,
        skippedFiles: [],
      },
      cache: { hit: false, fetchedAt: '2026-11-30T00:00:00.000Z' },
      files: { 'src/webhooks/stripeHandler.ts': 'export const ok = true;\n' },
      beforeFiles: { 'src/webhooks/stripeHandler.ts': '' },
      specsDirFiles: {},
      diffText:
        'diff --git a/src/webhooks/stripeHandler.ts b/src/webhooks/stripeHandler.ts\n+export const ok = true;\n',
      report,
      elapsedMs: 42,
    });

    expect(loaded.theme).toBe('sunlit');
    expect(loaded.announcement).toContain('Press B');

    const revealed = workbenchReducer(loaded, { type: 'TOGGLE_THEME' });
    expect(revealed.theme).toBe('uv');
  });

  it('overlays imported FluoroReport on live diff only when prIdentifier matches', () => {
    const base = createInitialWorkbenchState();
    const liveReport = makeReport('AkashKukreja1196/fluorodiff-demo-target#1', []);
    const withLivePr = workbenchReducer(base, {
      type: 'LIVE_PR_SCAN_SUCCESS',
      prMeta: {
        owner: 'AkashKukreja1196',
        repo: 'fluorodiff-demo-target',
        number: 1,
        title: 'PR #1',
        url: DEMO_PR_URL,
        baseSha: 'a',
        headSha: 'b',
        author: 'alice',
      },
      limits: { maxFiles: 25, truncated: false, totalMatchingFiles: 1, skippedFiles: [] },
      cache: { hit: false, fetchedAt: '2026-11-30T00:00:00.000Z' },
      files: { 'src/a.ts': 'const a = 1;' },
      beforeFiles: {},
      specsDirFiles: {},
      diffText: 'diff --git a/src/a.ts b/src/a.ts\n+const a = 1;\n',
      report: liveReport,
      elapsedMs: 12,
    });

    const matchingImport = workbenchReducer(withLivePr, {
      type: 'SET_IMPORTED_REPORT',
      report: makeReport('AkashKukreja1196/fluorodiff-demo-target#1', [
        makeFinding({ id: 'l2-1', layer: 'L2', file: 'src/checkout/refund.ts', line: 12 }),
      ]),
      fileName: 'fluororeport.json',
    });
    expect(shouldOverlayImportedOnLiveDiff(matchingImport)).toBe(true);

    const unrelatedImport = workbenchReducer(withLivePr, {
      type: 'SET_IMPORTED_REPORT',
      report: makeReport('other/repo#99', [
        makeFinding({ id: 'l2-2', layer: 'L2', file: 'src/other.ts', line: 5 }),
      ]),
      fileName: 'other-report.json',
    });
    expect(shouldOverlayImportedOnLiveDiff(unrelatedImport)).toBe(false);
  });

  it('navigates active-layer findings deterministically with NEXT_FINDING / PREV_FINDING (J/K)', () => {
    const f1 = makeFinding({ id: 'f-l1', layer: 'L1', file: 'src/a.ts', line: 10 });
    const f2 = makeFinding({ id: 'f-l3', layer: 'L3', file: 'src/b.ts', line: 5 });
    const f3 = makeFinding({ id: 'f-l4', layer: 'L4', file: 'src/b.ts', line: 5 });
    const fWaived = makeFinding({ id: 'f-waived', layer: 'L4', file: 'src/c.ts', line: 1, waived: true });

    const base = createInitialWorkbenchState();
    let state = workbenchReducer(base, {
      type: 'LIVE_PR_SCAN_SUCCESS',
      prMeta: {
        owner: 'acme',
        repo: 'app',
        number: 1,
        title: 'Nav test',
        url: DEMO_PR_URL,
        baseSha: 'a',
        headSha: 'b',
        author: 'dev',
      },
      limits: { maxFiles: 25, truncated: false, totalMatchingFiles: 2, skippedFiles: [] },
      cache: { hit: false, fetchedAt: '2026-12-03T00:00:00.000Z' },
      files: { 'src/a.ts': '', 'src/b.ts': '' },
      beforeFiles: {},
      specsDirFiles: {},
      diffText: '',
      report: makeReport('acme/app#1', [f3, f1, fWaived, f2]),
      elapsedMs: 10,
    });

    // Sorted order: src/a.ts:10 (f-l1), src/b.ts:5 L3 (f-l3), src/b.ts:5 L4 (f-l4) — waived excluded
    expect(getNavigableFindings(state).map((f) => f.id)).toEqual(['f-l1', 'f-l3', 'f-l4']);

    // Clear selection, then NEXT_FINDING selects index 0
    state = workbenchReducer(state, { type: 'SELECT_FINDING', findingId: null });
    state = workbenchReducer(state, { type: 'NEXT_FINDING' });
    expect(state.selectedFindingId).toBe('f-l1');
    expect(state.selectedFile).toBe('src/a.ts');
    expect(state.announcement).toContain('Finding 1 of 3');

    // Next -> f-l3 -> f-l4 -> wraps to f-l1
    state = workbenchReducer(state, { type: 'NEXT_FINDING' });
    expect(state.selectedFindingId).toBe('f-l3');
    expect(state.selectedFile).toBe('src/b.ts');

    state = workbenchReducer(state, { type: 'NEXT_FINDING' });
    expect(state.selectedFindingId).toBe('f-l4');

    state = workbenchReducer(state, { type: 'NEXT_FINDING' });
    expect(state.selectedFindingId).toBe('f-l1');

    // PREV_FINDING wraps backward from index 0 to last (f-l4)
    state = workbenchReducer(state, { type: 'PREV_FINDING' });
    expect(state.selectedFindingId).toBe('f-l4');

    // Toggling off L3 skips f-l3 during navigation
    state = workbenchReducer(state, { type: 'TOGGLE_LAYER', layer: 'L3' });
    state = workbenchReducer(state, { type: 'PREV_FINDING' });
    expect(state.selectedFindingId).toBe('f-l1');
    expect(state.theme).toBe('sunlit');
  });

  it('stores optional githubToken strictly in-memory and supports clean error recovery', () => {
    let state = createInitialWorkbenchState();
    expect(state.livePr.githubToken).toBe('');

    state = workbenchReducer(state, { type: 'SET_GITHUB_TOKEN', token: 'ghp_in_memory_only' });
    expect(state.livePr.githubToken).toBe('ghp_in_memory_only');

    state = workbenchReducer(state, {
      type: 'LIVE_PR_SCAN_ERROR',
      error: 'GitHub API rate limit reached',
      errorCode: 'RATE_LIMITED',
      rateLimitedFallback: true,
    });
    expect(state.livePr.loading).toBe(false);
    expect(state.livePr.error).toContain('rate limit');
    expect(state.livePr.errorCode).toBe('RATE_LIMITED');
    expect(state.livePr.rateLimitedFallback).toBe(true);
    expect(state.livePr.githubToken).toBe('ghp_in_memory_only');

    state = workbenchReducer(state, { type: 'CLEAR_LIVE_PR_ERROR' });
    expect(state.livePr.error).toBeNull();
    expect(state.livePr.errorCode).toBeNull();
    expect(state.livePr.rateLimitedFallback).toBe(false);

    state = workbenchReducer(state, { type: 'LIVE_REPAIR_ERROR', error: 'AST repair timed out' });
    expect(state.liveRepair.error).toBe('AST repair timed out');
    state = workbenchReducer(state, { type: 'CLEAR_LIVE_REPAIR_ERROR' });
    expect(state.liveRepair.error).toBeNull();

    state = workbenchReducer(state, { type: 'CLEAR_GITHUB_TOKEN' });
    expect(state.livePr.githubToken).toBe('');
  });

  it('reconstructBeforeContent handles added files, empty patches, and pure deletion hunks accurately', () => {
    expect(reconstructBeforeContent('const x = 1;', '@@ -0,0 +1 @@\n+const x = 1;', 'added')).toBe('');
    expect(reconstructBeforeContent('unchanged content', '', 'renamed')).toBe('unchanged content');

    // Pure deletion hunk: deleting line 2 ("b") from ["a", "b", "c"] -> head is ["a", "c"]
    const reconstructed = reconstructBeforeContent('a\nc', '@@ -2,1 +1,0 @@\n-b', 'modified');
    expect(reconstructed).toBe('a\nb\nc');

    // Reject pull/0 in extractInitialPrUrl
    expect(extractInitialPrUrl('?pr=https://github.com/acme/repo/pull/0')).toBeNull();
  });
});

describe('ImportedFindingsInspector grouping', () => {
  it('groups findings by file sorted by line number and respects activeLayers', () => {
    const findings: Finding[] = [
      makeFinding({ id: 'b', layer: 'L4', file: 'src/webhooks/stripeHandler.ts', line: 45 }),
      makeFinding({ id: 'a', layer: 'L3', file: 'src/webhooks/stripeHandler.ts', line: 18 }),
      makeFinding({
        id: 'c',
        layer: 'L2',
        file: 'src/checkout/refund.ts',
        line: 9,
        coverageMeta: {
          lcovHits: 12,
          strongAssertions: 0,
          weakAssertions: 1,
          helperAssertionsResolved: 0,
          mockDensityRatio: 0.25,
          testFiles: ['src/checkout/refund.test.ts'],
        },
      }),
      makeFinding({ id: 'd', layer: 'L1', file: 'src/billing/legacyTaxConfig.ts', line: 1 }),
    ];

    const allGroups = groupFindingsByFile(findings, new Set<LayerId>(['L1', 'L2', 'L3', 'L4']));
    expect(allGroups.map((g) => g.file)).toEqual([
      'src/billing/legacyTaxConfig.ts',
      'src/checkout/refund.ts',
      'src/webhooks/stripeHandler.ts',
    ]);
    expect(allGroups[2]!.findings.map((f) => f.line)).toEqual([18, 45]);
    expect(allGroups[1]!.findings[0]!.coverageMeta?.weakAssertions).toBe(1);

    const l2Only = groupFindingsByFile(findings, new Set<LayerId>(['L2']));
    expect(l2Only).toHaveLength(1);
    expect(l2Only[0]!.file).toBe('src/checkout/refund.ts');
    expect(l2Only[0]!.findings[0]!.glyph).toBe('▲');
  });
});
