import { describe, it, expect } from 'vitest';
import {
  analyzeFullRepo,
  applyBrowserAstRepair,
  FluoroReportSchema,
} from '@fluorodiff/core';
import {
  CURATED_FIXTURES,
  CURATED_FIXTURE_MAP,
  DEFAULT_FIXTURE_ID,
  buildRepoUnifiedDiff,
  getFixtureById,
  verifyReplayHash,
} from '../src/index.js';

describe('@fluorodiff/fixtures — Curated Mode A PR Bundles', () => {
  it('exports exactly 3 curated fixtures with valid FluoroReport v1.0.0 schemas', () => {
    expect(CURATED_FIXTURES).toHaveLength(3);
    expect(getFixtureById(DEFAULT_FIXTURE_ID)?.id).toBe('checkout-mcp-pr-418');
    expect(CURATED_FIXTURE_MAP['checkout-mcp-pr-418']).toBeDefined();
    expect(CURATED_FIXTURE_MAP['auth-webhook-pr-209']).toBeDefined();
    expect(CURATED_FIXTURE_MAP['scope-waiver-pr-512']).toBeDefined();

    for (const fixture of CURATED_FIXTURES) {
      const parsed = FluoroReportSchema.parse(fixture.report);
      expect(parsed.schemaVersion).toBe('1.0.0');
      expect(parsed.mode).toBe('mode-a');
      expect(parsed.policyAlert.tampered).toBe(false);

      const parsedRepaired = FluoroReportSchema.parse(
        fixture.repairReplay.payload.repairedReport,
      );
      expect(parsedRepaired.summary.totalBlocking).toBe(0);
    }
  });

  it('matches live analyzeFullRepo() reportHash byte-for-byte for all 3 fixtures', async () => {
    for (const fixture of CURATED_FIXTURES) {
      const liveReport = await analyzeFullRepo(fixture.analyzeInput);
      expect(liveReport.reportHash).toBe(fixture.report.reportHash);
      expect(liveReport.diffSha256).toBe(fixture.report.diffSha256);
      expect(liveReport.summary).toStrictEqual(fixture.report.summary);
      expect(liveReport.findings).toStrictEqual(fixture.report.findings);
    }
  });

  it('verifies SHA-256 repairReplay payload hashes and accept_eval receipts for all 3 fixtures', async () => {
    for (const fixture of CURATED_FIXTURES) {
      const valid = await verifyReplayHash(fixture.repairReplay);
      expect(valid).toBe(true);
      expect(fixture.repairReplay.payload.acceptEvalReceipt.passed).toBe(true);
      expect(fixture.repairReplay.payload.acceptEvalReceipt.exitCode).toBe(0);
      expect(fixture.repairReplay.payload.acceptEvalReceipt.networkMode).toBe('none');
      expect(fixture.repairReplay.payload.acceptEvalReceipt.readOnlyRootFs).toBe(true);
    }
  });

  it('Fixture 1 (checkout-mcp-pr-418): triggers all 4 layers + L3/L4 line collision + live AST repair (FD-L4-01, FD-L4-04)', async () => {
    const f1 = CURATED_FIXTURE_MAP['checkout-mcp-pr-418'];
    const { report } = f1;

    expect(report.summary.byLayer.L1).toBeGreaterThanOrEqual(1);
    expect(report.summary.byLayer.L2).toBeGreaterThanOrEqual(1);
    expect(report.summary.byLayer.L3).toBeGreaterThanOrEqual(1);
    expect(report.summary.byLayer.L4).toBeGreaterThanOrEqual(2);

    // Verify L3 taint trace across files
    const l3Finding = report.findings.find((f) => f.layer === 'L3');
    expect(l3Finding).toBeDefined();
    expect(l3Finding!.ruleId).toBe('FD-L3-03');
    expect(l3Finding!.taintTrace).toBeDefined();
    expect(l3Finding!.taintTrace!.length).toBeGreaterThanOrEqual(2);
    expect(l3Finding!.taintTrace!.length).toBeLessThanOrEqual(5);

    // Verify multi-layer line collision (L3 > L4 on the same line)
    const collisionStack = report.lineStacks.find(
      (s) => s.primaryLayer === 'L3' && s.allFindingIds.length >= 2,
    );
    expect(collisionStack).toBeDefined();
    expect(collisionStack!.primaryGlyph).toBe('✕');

    // Verify live in-browser AST repair on FD-L4-01 (swallowed catch) and FD-L4-04 (@ts-ignore)
    const l4Catch = report.findings.find((f) => f.ruleId === 'FD-L4-01');
    const l4TsIgnore = report.findings.find((f) => f.ruleId === 'FD-L4-04');
    expect(l4Catch?.autoRepairableInBrowser).toBe(true);
    expect(l4TsIgnore?.autoRepairableInBrowser).toBe(true);

    // Apply both repairs sequentially and re-scan
    let currentFiles = { ...f1.files };
    const catchRepair = applyBrowserAstRepair(currentFiles[l4Catch!.file]!, l4Catch!);
    expect(catchRepair).not.toBeNull();
    currentFiles = { ...currentFiles, [l4Catch!.file]: catchRepair!.repairedSource };

    // Re-scan after first repair to get updated line numbers for FD-L4-04
    const midDiff = buildRepoUnifiedDiff(f1.beforeFiles, currentFiles);
    const midReport = await analyzeFullRepo({
      ...f1.analyzeInput,
      files: currentFiles,
      diffText: midDiff,
    });
    expect(midReport.findings.some((f) => f.ruleId === 'FD-L4-01')).toBe(false);

    const remainingTsIgnore = midReport.findings.find((f) => f.ruleId === 'FD-L4-04');
    expect(remainingTsIgnore).toBeDefined();
    const tsIgnoreRepair = applyBrowserAstRepair(
      currentFiles[remainingTsIgnore!.file]!,
      remainingTsIgnore!,
    );
    expect(tsIgnoreRepair).not.toBeNull();
    currentFiles = {
      ...currentFiles,
      [remainingTsIgnore!.file]: tsIgnoreRepair!.repairedSource,
    };

    const afterDiff = buildRepoUnifiedDiff(f1.beforeFiles, currentFiles);
    const afterReport = await analyzeFullRepo({
      ...f1.analyzeInput,
      files: currentFiles,
      diffText: afterDiff,
    });
    expect(afterReport.findings.some((f) => f.ruleId === 'FD-L4-01')).toBe(false);
    expect(afterReport.findings.some((f) => f.ruleId === 'FD-L4-04')).toBe(false);
  });

  it('Fixture 2 (auth-webhook-pr-209): triggers depth-3 SSRF taint + FD-L4-03 it.skip + live AST repair', async () => {
    const f2 = CURATED_FIXTURE_MAP['auth-webhook-pr-209'];
    const { report } = f2;

    expect(report.summary.byLayer.L3).toBeGreaterThanOrEqual(1);
    expect(report.summary.byLayer.L4).toBeGreaterThanOrEqual(1);

    const ssrfFinding = report.findings.find((f) => f.ruleId === 'FD-L3-06');
    expect(ssrfFinding).toBeDefined();
    expect(ssrfFinding!.taintTrace).toBeDefined();
    expect(ssrfFinding!.taintTrace!.length).toBeGreaterThanOrEqual(3);

    const skipFinding = report.findings.find((f) => f.ruleId === 'FD-L4-03');
    expect(skipFinding).toBeDefined();
    expect(skipFinding!.autoRepairableInBrowser).toBe(true);

    const repair = applyBrowserAstRepair(f2.files[skipFinding!.file]!, skipFinding!);
    expect(repair).not.toBeNull();
    expect(repair!.repairedSource).not.toContain('it.skip(');

    const repairedFiles = { ...f2.files, [skipFinding!.file]: repair!.repairedSource };
    const repairedDiff = buildRepoUnifiedDiff(f2.beforeFiles, repairedFiles);
    const rescan = await analyzeFullRepo({
      ...f2.analyzeInput,
      files: repairedFiles,
      diffText: repairedDiff,
    });
    expect(rescan.findings.some((f) => f.ruleId === 'FD-L4-03')).toBe(false);
  });

  it('Fixture 3 (scope-waiver-pr-512): 0 blocking findings, 1 hash-chained L1 waiver, 0 L2/L3 false positives', () => {
    const f3 = CURATED_FIXTURE_MAP['scope-waiver-pr-512'];
    const { report } = f3;

    expect(report.summary.totalBlocking).toBe(0);
    expect(report.summary.totalWaived).toBe(1);
    expect(report.summary.byLayer.L1).toBe(0);
    expect(report.summary.byLayer.L2).toBe(0);
    expect(report.summary.byLayer.L3).toBe(0);
    expect(report.summary.byLayer.L4).toBe(0);

    expect(report.waivedAuditLog).toHaveLength(1);
    expect(report.waivedAuditLog[0]!.waiverId).toBe('waiver-2026-0512');
    expect(report.waivedAuditLog[0]!.file).toBe('src/billing/currency.ts');

    const waivedFinding = report.findings.find((f) => f.waived);
    expect(waivedFinding).toBeDefined();
    expect(waivedFinding!.layer).toBe('L1');
    expect(waivedFinding!.waiverId).toBe('waiver-2026-0512');
  });
});
