import {
  analyzeFullRepo,
  canonicalStringify,
  computeWaiverChainHash,
  parseLcov,
  sha256Hex,
  WAIVER_GENESIS_HASH,
} from '@fluorodiff/core';
import type { FullRepoAnalyzeInput, ScopeWaiverRecord } from '@fluorodiff/core/schema';
import { buildRepoUnifiedDiff, RAW_FIXTURE_DEFINITIONS } from './definitions.js';
import type { CuratedFixture, FixtureRepairReplayPayload } from './types.js';

/**
 * Live-generates all 3 CuratedFixture bundles by invoking @fluorodiff/core's
 * analyzeFullRepo(), computing SHA-256 hash-chained waivers, and generating
 * hash-verified Kiro CLI repair replays.
 */
export async function buildCuratedFixtures(): Promise<CuratedFixture[]> {
  const results: CuratedFixture[] = [];

  for (const def of RAW_FIXTURE_DEFINITIONS) {
    const diffText = buildRepoUnifiedDiff(def.beforeFiles, def.files);

    // Resolve exact canonical diffSha256 from @fluorodiff/core
    const baseInput: FullRepoAnalyzeInput = {
      mode: 'mode-a',
      prIdentifier: def.prIdentifier,
      diffText,
      files: def.files,
      specsDirFiles: def.specsDirFiles,
      lcovContent: def.lcovContent,
      waivers: [],
    };
    const initialReport = await analyzeFullRepo(baseInput);

    // Build SHA-256 hash-chained waivers bound to canonical diffSha256
    const waivers: ScopeWaiverRecord[] = [];
    let prevHash = WAIVER_GENESIS_HASH;
    for (const w of def.waiverSpecs ?? []) {
      const baseRecord: Omit<ScopeWaiverRecord, 'entryHash'> = {
        waiverId: w.waiverId,
        fileGlob: w.fileGlob,
        reason: w.reason,
        approvedBy: w.approvedBy,
        approvedAt: w.approvedAt,
        expiresAt: w.expiresAt,
        diffSha256: initialReport.diffSha256,
        elicitationSessionId: w.elicitationSessionId,
        prevHash,
      };
      const entryHash = await computeWaiverChainHash(baseRecord, prevHash);
      waivers.push({ ...baseRecord, entryHash });
      prevHash = entryHash;
    }

    const analyzeInput: FullRepoAnalyzeInput = {
      ...baseInput,
      waivers,
    };

    const report = waivers.length > 0 ? await analyzeFullRepo(analyzeInput) : initialReport;

    // Generate live hash-verified repair replay by running analyzeFullRepo on repairedFiles
    const repairedDiff = buildRepoUnifiedDiff(def.beforeFiles, def.repairedFiles);
    const repairedBaseInput: FullRepoAnalyzeInput = {
      mode: 'mode-a',
      prIdentifier: def.prIdentifier,
      diffText: repairedDiff,
      files: def.repairedFiles,
      specsDirFiles: def.specsDirFiles,
      lcovContent: def.repairedLcovContent,
      waivers: [],
    };
    const initialRepairedReport = await analyzeFullRepo(repairedBaseInput);

    const repairedWaivers: ScopeWaiverRecord[] = [];
    let repPrev = WAIVER_GENESIS_HASH;
    for (const w of def.waiverSpecs ?? []) {
      const baseRecord: Omit<ScopeWaiverRecord, 'entryHash'> = {
        waiverId: w.waiverId,
        fileGlob: w.fileGlob,
        reason: w.reason,
        approvedBy: w.approvedBy,
        approvedAt: w.approvedAt,
        expiresAt: w.expiresAt,
        diffSha256: initialRepairedReport.diffSha256,
        elicitationSessionId: w.elicitationSessionId,
        prevHash: repPrev,
      };
      const entryHash = await computeWaiverChainHash(baseRecord, repPrev);
      repairedWaivers.push({ ...baseRecord, entryHash });
      repPrev = entryHash;
    }

    const repairedReport =
      repairedWaivers.length > 0
        ? await analyzeFullRepo({ ...repairedBaseInput, waivers: repairedWaivers })
        : initialRepairedReport;

    const lcovParsed = parseLcov(def.repairedLcovContent);
    let totalFound = 0;
    let totalHit = 0;
    for (const fileCov of lcovParsed.values()) {
      totalFound += fileCov.size;
      for (const hits of fileCov.values()) {
        if (hits > 0) totalHit += 1;
      }
    }
    const computedCoveragePercent =
      totalFound > 0 ? Math.round((totalHit / totalFound) * 1000) / 10 : 0;

    const replayPayload: FixtureRepairReplayPayload = {
      fixtureId: def.id,
      agentName: def.replayMeta.agentName,
      workflow: def.replayMeta.workflow,
      summary: def.replayMeta.summary,
      repairedFiles: def.repairedFiles,
      repairedDiff,
      repairedReport,
      acceptEvalReceipt: {
        passed: repairedReport.summary.totalBlocking === 0 && !repairedReport.policyAlert.tampered,
        exitCode: repairedReport.policyAlert.tampered
          ? 2
          : repairedReport.summary.totalBlocking === 0
            ? 0
            : 1,
        command: `docker run --rm --network=none --read-only fluorodiff-eval:1.0.0 --pr ${def.prNumber}`,
        networkMode: 'none',
        readOnlyRootFs: true,
        testsPassed: def.replayMeta.testsPassed,
        testsTotal: def.replayMeta.testsTotal,
        coveragePercent: computedCoveragePercent,
        blockingFindingsBefore: report.summary.totalBlocking,
        blockingFindingsAfter: repairedReport.summary.totalBlocking,
        waivedFindingsAfter: repairedReport.summary.totalWaived,
        evaluatedAt: def.replayMeta.evaluatedAt,
      },
    };

    const canonicalPayloadJson = canonicalStringify(replayPayload);
    const payloadSha256 = await sha256Hex(canonicalPayloadJson);

    results.push({
      id: def.id,
      prNumber: def.prNumber,
      prIdentifier: def.prIdentifier,
      title: def.title,
      subtitle: def.subtitle,
      author: def.author,
      branch: def.branch,
      baseBranch: def.baseBranch,
      ciBadge: def.ciBadge,
      description: def.description,
      expectedLayers: def.expectedLayers,
      highlights: def.highlights,
      supportsLiveBrowserRepair: def.supportsLiveBrowserRepair,
      liveRepairableRules: def.liveRepairableRules,
      beforeFiles: def.beforeFiles,
      files: def.files,
      diffText,
      lcovContent: def.lcovContent,
      specsDirFiles: def.specsDirFiles,
      waivers,
      analyzeInput,
      report,
      repairReplay: {
        payload: replayPayload,
        canonicalPayloadJson,
        payloadSha256,
      },
    });
  }

  return results;
}
