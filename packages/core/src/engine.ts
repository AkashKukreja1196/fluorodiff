import { createSharedAnalysisContext, isDeadlineExceeded } from './compiler/program.js';
import { canonicalStringify, sha256Hex } from './hash.js';
import { parseKiroSpecs, runLayer1Scope } from './layers/layer1-scope.js';
import { runLayer2Coverage } from './layers/layer2-coverage.js';
import { runLayer3Taint } from './layers/layer3-taint.js';
import { runLayer4Bypass } from './layers/layer4-bypass.js';
import type { FullRepoAnalyzeInput } from './schema/input.js';
import {
  FluoroReportSchema,
  type Finding,
  type FluoroReport,
  type LineStackEntry,
} from './schema/report.js';
import { LAYER_META, LAYER_PRIORITY } from './schema/tokens.js';

function compareFindings(a: Finding, b: Finding): number {
  const fileCmp = a.file.localeCompare(b.file);
  if (fileCmp !== 0) return fileCmp;
  if (a.line !== b.line) return a.line - b.line;
  const prioCmp = LAYER_PRIORITY[a.layer] - LAYER_PRIORITY[b.layer];
  if (prioCmp !== 0) return prioCmp;
  const ruleCmp = a.ruleId.localeCompare(b.ruleId);
  if (ruleCmp !== 0) return ruleCmp;
  if (a.column !== b.column) return a.column - b.column;
  return a.id.localeCompare(b.id);
}

function buildLineStacks(sortedFindings: readonly Finding[]): LineStackEntry[] {
  const byFileLine = new Map<string, Finding[]>();
  for (const f of sortedFindings) {
    const key = `${f.file}\0${f.line}`;
    let list = byFileLine.get(key);
    if (!list) {
      list = [];
      byFileLine.set(key, list);
    }
    list.push(f);
  }

  const stacks: LineStackEntry[] = [];
  const sortedKeys = Array.from(byFileLine.keys()).sort((a, b) => {
    const [fa, la] = a.split('\0');
    const [fb, lb] = b.split('\0');
    const fc = fa!.localeCompare(fb!);
    if (fc !== 0) return fc;
    return Number(la) - Number(lb);
  });

  for (const key of sortedKeys) {
    const group = byFileLine.get(key)!;
    // Group is already sorted by LAYER_PRIORITY (L3 > L4 > L2 > L1), then ruleId
    group.sort((a, b) => {
      const p = LAYER_PRIORITY[a.layer] - LAYER_PRIORITY[b.layer];
      if (p !== 0) return p;
      const r = a.ruleId.localeCompare(b.ruleId);
      if (r !== 0) return r;
      return a.id.localeCompare(b.id);
    });

    const primary = group[0]!;
    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (const item of group) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        uniqueIds.push(item.id);
      }
    }

    stacks.push({
      file: primary.file,
      line: primary.line,
      primaryFindingId: primary.id,
      primaryLayer: primary.layer,
      primaryGlyph: LAYER_META[primary.layer].glyph,
      allFindingIds: uniqueIds,
    });
  }

  return stacks;
}

/**
 * Core deterministic 4-layer analysis orchestrator.
 * Runs identically in Node (Mode A / Mode B) and Browser Web Workers (Mode B).
 */
export async function runAnalysis(rawInput: FullRepoAnalyzeInput): Promise<FluoroReport> {
  const startMs = Date.now();

  // Pre-parse specs to extract any extra protectedGlobs for policy detection
  const preSpecsMap = new Map<string, string>(Object.entries(rawInput.specsDirFiles ?? {}));
  const preContract = parseKiroSpecs(preSpecsMap);

  const ctx = await createSharedAnalysisContext(rawInput, preContract.protectedGlobs);

  const [l1, l2, l4] = await Promise.all([
    runLayer1Scope(ctx),
    runLayer2Coverage(ctx),
    runLayer4Bypass(ctx),
  ]);
  const l3 = isDeadlineExceeded(ctx)
    ? {
        findings: [] as Finding[],
        availability: {
          status: 'degraded' as const,
          reason: `Skipped: analysis deadline exceeded (${ctx.limits.timeoutMs}ms)`,
        },
      }
    : await runLayer3Taint(ctx, l1.contract);

  // Empty diff strictly yields 0 findings and 0 lineStacks (Invariant 2)
  const allFindings: Finding[] = ctx.diffIndex.isEmpty
    ? []
    : [...l1.findings, ...l2.findings, ...l3.findings, ...l4.findings].sort(compareFindings);

  const lineStacks = buildLineStacks(allFindings);
  const waivedAuditLog = ctx.diffIndex.isEmpty
    ? []
    : [...l1.waivedAuditLog].sort((a, b) =>
        a.file.localeCompare(b.file) || a.waiverId.localeCompare(b.waiverId),
      );

  const byLayer = { L1: 0, L2: 0, L3: 0, L4: 0 };
  let totalBlocking = 0;
  let totalWaived = 0;

  for (const f of allFindings) {
    if (f.waived) {
      totalWaived += 1;
    } else {
      totalBlocking += 1;
      byLayer[f.layer] += 1;
    }
  }

  const policyAlert = {
    tampered: ctx.policyDetection.tampered,
    files: ctx.policyDetection.policyFilesModified,
    blockedByDefault: ctx.policyDetection.blockedByDefault,
  };

  const canonicalHashPayload = canonicalStringify({
    schemaVersion: '1.0.0',
    mode: ctx.input.mode,
    diffSha256: ctx.diffSha256,
    policyAlert,
    findings: allFindings,
    lineStacks,
    waivedAuditLog,
  });
  const reportHash = await sha256Hex(canonicalHashPayload);
  const durationMs = Math.max(0, Date.now() - startMs);

  const report: FluoroReport = {
    schemaVersion: '1.0.0',
    mode: ctx.input.mode,
    prIdentifier: ctx.input.prIdentifier,
    diffSha256: ctx.diffSha256,
    reportHash,
    durationMs,
    truncated: ctx.truncated,
    ...(ctx.truncatedReason ? { truncatedReason: ctx.truncatedReason } : {}),
    policyAlert,
    layerAvailability: {
      L1: l1.availability,
      L2: l2.availability,
      L3: l3.availability,
      L4: l4.availability,
    },
    summary: {
      totalBlocking,
      totalWaived,
      byLayer,
      filesAnalyzed: ctx.files.size,
    },
    findings: allFindings,
    lineStacks,
    waivedAuditLog,
  };

  return FluoroReportSchema.parse(report);
}
