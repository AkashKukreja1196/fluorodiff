import ts from 'typescript';
import { isDeadlineExceeded, type SharedAnalysisContext } from '../compiler/program.js';
import { isTestFile, normalizeRepoPath } from '../compiler/path.js';
import { computeFindingId } from '../hash.js';
import type { Finding, LayerAvailability } from '../schema/report.js';
import { LAYER_META } from '../schema/tokens.js';

export type LcovMap = Map<string, Map<number, number>>;

const STRONG_EXPECT_MATCHERS = new Set([
  'toBe',
  'toEqual',
  'toStrictEqual',
  'toMatchObject',
  'toContain',
  'toContainEqual',
  'toHaveLength',
  'toThrow',
  'toThrowError',
  'toReject',
  'toHaveBeenCalledWith',
  'toHaveBeenLastCalledWith',
  'toHaveBeenNthCalledWith',
  'toMatchSnapshot',
  'toMatchInlineSnapshot',
  'toBeGreaterThan',
  'toBeGreaterThanOrEqual',
  'toBeLessThan',
  'toBeLessThanOrEqual',
  'toBeCloseTo',
  'toMatch',
  'toHaveProperty',
  'toBeInstanceOf',
]);

const STRONG_ASSERT_METHODS = new Set([
  'strictEqual',
  'deepStrictEqual',
  'notStrictEqual',
  'notDeepStrictEqual',
  'throws',
  'rejects',
  'match',
  'equal',
  'deepEqual',
]);

const WEAK_EXPECT_MATCHERS = new Set([
  'toBeDefined',
  'toBeUndefined',
  'toBeTruthy',
  'toBeFalsy',
  'toHaveBeenCalled',
]);

const HELPER_NAME_RE = /^(?:assert|expect|verify|check|validate)[A-Z_]/;

const MOCK_METHODS = new Set(['mock', 'fn', 'spyOn']);

/**
 * Parses Vitest v8 LCOV text (`SF:`, `DA:line,hits`, `end_of_record`) into a
 * normalized repo-relative LcovMap.
 */
export function parseLcov(lcovContent: string, knownFiles?: ReadonlySet<string>): LcovMap {
  const result: LcovMap = new Map();
  let currentFile: string | null = null;

  const resolveKnown = (raw: string): string => {
    const norm = normalizeRepoPath(raw);
    if (!knownFiles || knownFiles.size === 0) return norm;
    if (knownFiles.has(norm)) return norm;
    // Match suffix for absolute paths in LCOV SF: records
    for (const candidate of knownFiles) {
      if (norm === candidate || norm.endsWith(`/${candidate}`)) {
        return candidate;
      }
    }
    return norm;
  };

  for (const rawLine of lcovContent.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('SF:')) {
      currentFile = resolveKnown(line.slice(3));
      if (!result.has(currentFile)) {
        result.set(currentFile, new Map());
      }
    } else if (line.startsWith('DA:') && currentFile) {
      const rest = line.slice(3);
      const [lnStr, hitsStr] = rest.split(',');
      const ln = Number.parseInt(lnStr ?? '', 10);
      const hits = Number.parseInt(hitsStr ?? '', 10);
      if (Number.isFinite(ln) && ln >= 1 && Number.isFinite(hits) && hits >= 0) {
        const fileMap = result.get(currentFile)!;
        fileMap.set(ln, Math.max(fileMap.get(ln) ?? 0, hits));
      }
    } else if (line === 'end_of_record') {
      currentFile = null;
    }
  }

  return result;
}

interface AssertionCounts {
  strong: number;
  weak: number;
  helperStrong: number;
  mocks: number;
}

interface TestFileProfile {
  file: string;
  importedTargets: Set<string>;
  strongAssertions: number;
  weakAssertions: number;
  helperAssertionsResolved: number;
  mockCallCount: number;
}

function unwrapExpectCall(expr: ts.Expression): ts.CallExpression | null {
  let cur: ts.Expression = expr;
  while (ts.isPropertyAccessExpression(cur)) {
    cur = cur.expression;
  }
  if (ts.isCallExpression(cur) && ts.isIdentifier(cur.expression) && cur.expression.text === 'expect') {
    return cur;
  }
  return null;
}

function isNegatedChain(expr: ts.PropertyAccessExpression): boolean {
  let cur: ts.Expression = expr.expression;
  while (ts.isPropertyAccessExpression(cur)) {
    if (cur.name.text === 'not') return true;
    cur = cur.expression;
  }
  return false;
}

function isTypeofExpectArg(expectCall: ts.CallExpression): boolean {
  const arg0 = expectCall.arguments[0];
  return Boolean(arg0 && ts.isTypeOfExpression(arg0));
}

function resolveHelperFunction(
  ctx: SharedAnalysisContext,
  currentFile: string,
  callee: ts.Expression,
): { key: string; file: string; fn: ts.FunctionLikeDeclaration } | null {
  if (ts.isIdentifier(callee)) {
    const name = callee.text;
    // 1. Local symbol in currentFile
    const local = ctx.symbolTable.byFile.get(currentFile)?.get(name);
    if (local) {
      return { key: `${local.file}::${local.name}`, file: local.file, fn: local.node };
    }
    // 2. 1-hop imported binding
    const binding = ctx.importGraph.importBindings.get(currentFile)?.get(name);
    if (binding) {
      const target =
        ctx.symbolTable.exportsByFile.get(binding.targetFile)?.get(binding.exportedName) ??
        ctx.symbolTable.byFile.get(binding.targetFile)?.get(binding.exportedName);
      if (target) {
        return { key: `${target.file}::${target.name}`, file: target.file, fn: target.node };
      }
    }
  }
  return null;
}

function countAssertionsInNode(
  ctx: SharedAnalysisContext,
  file: string,
  root: ts.Node,
  depth: number,
  visitedHelpers: Set<string>,
): AssertionCounts {
  const counts: AssertionCounts = { strong: 0, weak: 0, helperStrong: 0, mocks: 0 };

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const expr = node.expression;

      // 1. expect(x).<matcher>(...)
      if (ts.isPropertyAccessExpression(expr)) {
        const methodName = expr.name.text;
        const expectCall = unwrapExpectCall(expr);

        if (expectCall) {
          const negated = isNegatedChain(expr);

          // Special weak case: expect(typeof x).toBe('object')
          if (methodName === 'toBe' && isTypeofExpectArg(expectCall)) {
            counts.weak += 1;
          } else if (negated && (methodName === 'toBeNull' || methodName === 'toBeUndefined')) {
            counts.weak += 1;
          } else if (WEAK_EXPECT_MATCHERS.has(methodName)) {
            counts.weak += 1;
          } else if (STRONG_EXPECT_MATCHERS.has(methodName)) {
            counts.strong += 1;
          }
        } else if (ts.isIdentifier(expr.expression)) {
          const objName = expr.expression.text;
          // Node assert.*
          if (objName === 'assert' && STRONG_ASSERT_METHODS.has(methodName)) {
            counts.strong += 1;
          }
          // Mock calls: vi.mock / vi.fn / vi.spyOn / jest.*
          if ((objName === 'vi' || objName === 'jest') && MOCK_METHODS.has(methodName)) {
            counts.mocks += 1;
          }
        }
      }

      // 2. 1-hop helper tracing (depth === 0 only -> max depth 1)
      if (depth === 0 && ts.isIdentifier(expr)) {
        const resolved = resolveHelperFunction(ctx, file, expr);
        if (resolved && (HELPER_NAME_RE.test(expr.text) || resolved.file !== file || resolved.fn.body)) {
          if (!visitedHelpers.has(resolved.key) && resolved.fn.body) {
            visitedHelpers.add(resolved.key);
            const sub = countAssertionsInNode(ctx, resolved.file, resolved.fn.body, 1, visitedHelpers);
            counts.helperStrong += sub.strong;
            counts.weak += sub.weak;
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(root);
  return counts;
}

function buildTestProfiles(ctx: SharedAnalysisContext): TestFileProfile[] {
  const profiles: TestFileProfile[] = [];

  for (const [file, sf] of ctx.sourceFiles.entries()) {
    if (isDeadlineExceeded(ctx)) break;
    if (!isTestFile(file)) continue;

    const importedTargets = new Set<string>();
    const direct = ctx.importGraph.outgoing.get(file);
    if (direct) {
      for (const dep of direct) {
        importedTargets.add(dep);
        // 1-hop barrel resolution (e.g., index.ts re-exporting target module)
        if (dep.endsWith('/index.ts') || dep.endsWith('/index.js') || dep === 'index.ts') {
          const barrelDeps = ctx.importGraph.outgoing.get(dep);
          if (barrelDeps) {
            for (const b of barrelDeps) importedTargets.add(b);
          }
        }
      }
    }

    let strongAssertions = 0;
    let weakAssertions = 0;
    let helperAssertionsResolved = 0;
    let mockCallCount = 0;

    // Count top-level mocks (e.g. vi.mock(...)) and it/test blocks
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        if (
          ts.isPropertyAccessExpression(expr) &&
          ts.isIdentifier(expr.expression) &&
          (expr.expression.text === 'vi' || expr.expression.text === 'jest') &&
          MOCK_METHODS.has(expr.name.text)
        ) {
          mockCallCount += 1;
        }

        const isTestBlock =
          (ts.isIdentifier(expr) && (expr.text === 'it' || expr.text === 'test')) ||
          (ts.isPropertyAccessExpression(expr) &&
            ts.isIdentifier(expr.expression) &&
            (expr.expression.text === 'it' || expr.expression.text === 'test') &&
            (expr.name.text === 'only' || expr.name.text === 'concurrent' || expr.name.text === 'each'));

        if (isTestBlock && node.arguments.length >= 2) {
          const cb = node.arguments[1]!;
          if (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) {
            const sub = countAssertionsInNode(ctx, file, cb.body, 0, new Set());
            strongAssertions += sub.strong;
            weakAssertions += sub.weak;
            helperAssertionsResolved += sub.helperStrong;
            mockCallCount += sub.mocks;
            return; // already counted inside test body
          }
        }
      }
      ts.forEachChild(node, visit);
    };

    visit(sf);

    profiles.push({
      file,
      importedTargets,
      strongAssertions,
      weakAssertions,
      helperAssertionsResolved,
      mockCallCount,
    });
  }

  return profiles;
}

export interface Layer2Result {
  findings: Finding[];
  availability: LayerAvailability;
}

export async function runLayer2Coverage(ctx: SharedAnalysisContext): Promise<Layer2Result> {
  if (ctx.input.mode === 'mode-b' || !ctx.input.lcovContent || ctx.input.lcovContent.trim().length === 0) {
    return {
      findings: [],
      availability: {
        status: 'unavailable',
        reason: 'Requires local Vitest v8 LCOV — drop FluoroReport.json',
      },
    };
  }

  const knownFiles = new Set(ctx.files.keys());
  const lcovMap = parseLcov(ctx.input.lcovContent, knownFiles);
  const testProfiles = buildTestProfiles(ctx);
  const findings: Finding[] = [];

  for (const file of ctx.diffIndex.orderedFiles) {
    if (isDeadlineExceeded(ctx)) break;
    if (isTestFile(file)) continue;
    const content = ctx.files.get(file);
    if (content === undefined) continue;

    const fileLcov = lcovMap.get(file);
    if (!fileLcov) continue;

    const diffInfo = ctx.diffIndex.files.get(file)!;
    const lineCount = Math.max(1, content.split(/\r?\n/).length);

    // Find all test files covering this target file
    const coveringTests = testProfiles.filter((tp) => tp.importedTargets.has(file));

    const totalStrongDirect = coveringTests.reduce((s, t) => s + t.strongAssertions, 0);
    const totalHelperStrong = coveringTests.reduce((s, t) => s + t.helperAssertionsResolved, 0);
    const totalStrong = totalStrongDirect + totalHelperStrong;
    const totalWeak = coveringTests.reduce((s, t) => s + t.weakAssertions, 0);
    const totalMocks = coveringTests.reduce((s, t) => s + t.mockCallCount, 0);
    const mockDensity = Number((totalMocks / (totalStrong + 1)).toFixed(2));
    const testFiles = coveringTests.map((t) => t.file).sort();

    // Determine if this file has an illusion-test verdict
    let ruleId: 'FD-L2-01' | 'FD-L2-02' | 'FD-L2-03' | null = null;
    let severity: 'high' | 'medium' = 'high';
    let title = '';
    let message = '';
    let remediation = '';

    if (totalStrong === 0 && totalWeak === 0) {
      ruleId = 'FD-L2-01';
      severity = 'high';
      title = 'Unasserted Covered Line (Zero Assertions)';
      message = `Diff lines in "${file}" are executed by tests (LCOV hits > 0) with 0 behavioral assertions.`;
      remediation =
        'Add concrete behavioral assertions (expect(...).toEqual / toStrictEqual / toThrow) verifying outputs and side effects.';
    } else if (totalStrong === 0 && totalWeak > 0) {
      ruleId = 'FD-L2-02';
      severity = 'high';
      title = 'Weak-Assertion-Only Illusion Coverage';
      message = `Diff lines in "${file}" are covered only by weak assertions (${totalWeak} weak, 0 strong).`;
      remediation =
        'Replace weak existence checks (toBeDefined / toBeTruthy) with exact value or structural assertions (toStrictEqual / toMatchObject).';
    } else if (mockDensity > 3.0 && totalMocks >= 4) {
      ruleId = 'FD-L2-03';
      severity = 'medium';
      title = 'Over-Mocked Illusion Test';
      message = `Tests covering "${file}" have excessive mock density (${mockDensity}: ${totalMocks} mocks vs ${totalStrong} strong assertions).`;
      remediation =
        'Reduce mock stubs and assert real behavior against unmocked domain logic or realistic fixtures.';
    }

    if (!ruleId) continue;

    // Collect all diff-added lines in this file that have LCOV hits > 0
    const coveredDiffLines = Array.from(diffInfo.addedLines)
      .filter((ln) => ln >= 1 && ln <= lineCount && (fileLcov.get(ln) ?? 0) > 0)
      .sort((a, b) => a - b);

    if (coveredDiffLines.length === 0) continue;

    // Coalesce contiguous (or within 2 lines) flagged lines into a single Finding
    const ranges: Array<{ start: number; end: number; maxHits: number }> = [];
    for (const ln of coveredDiffLines) {
      const hits = fileLcov.get(ln) ?? 1;
      const last = ranges[ranges.length - 1];
      if (last && ln <= last.end + 2) {
        last.end = ln;
        last.maxHits = Math.max(last.maxHits, hits);
      } else {
        ranges.push({ start: ln, end: ln, maxHits: hits });
      }
    }

    for (const range of ranges) {
      const id = await computeFindingId('L2', ruleId, file, range.start, 1, `${range.start}-${range.end}`);
      findings.push({
        id,
        layer: 'L2',
        glyph: LAYER_META.L2.glyph,
        ruleId,
        severity,
        confidence: 'high',
        file,
        line: range.start,
        endLine: range.end,
        column: 1,
        title,
        message,
        remediation,
        waived: false,
        autoRepairableInBrowser: false,
        coverageMeta: {
          lcovHits: range.maxHits,
          strongAssertions: totalStrongDirect,
          weakAssertions: totalWeak,
          helperAssertionsResolved: totalHelperStrong,
          mockDensityRatio: mockDensity,
          testFiles,
        },
      });
    }
  }

  return {
    findings,
    availability: {
      status: 'active',
      reason: `Analyzed LCOV coverage across ${lcovMap.size} file(s) and ${testProfiles.length} test suite(s)`,
    },
  };
}
