import ts from 'typescript';
import { isDeadlineExceeded, type SharedAnalysisContext } from '../compiler/program.js';
import { rangeOverlapsDiff } from '../compiler/diff.js';
import { isTestFile } from '../compiler/path.js';
import { computeFindingId } from '../hash.js';
import type { Finding, LayerAvailability } from '../schema/report.js';
import { LAYER_META } from '../schema/tokens.js';

const CONSOLE_LOG_ONLY_METHODS = new Set(['log', 'warn', 'debug', 'info']);
const TEST_BYPASS_OBJECTS = new Set(['it', 'test', 'describe', 'suite']);
const TEST_BYPASS_METHODS = new Set(['skip', 'only', 'todo']);
const GLOBAL_TEST_BYPASS_FNS = new Set(['xit', 'xdescribe', 'fit', 'fdescribe']);

const TS_SUPPRESS_ALWAYS_RE = /@(ts-ignore|ts-nocheck)\b/;
const TS_EXPECT_ERROR_RE = /@ts-expect-error\b(.*)/;
const LINT_SUPPRESS_RE = /\b(eslint-disable(?:-next-line|-line)?|biome-ignore|oxlint-disable)\b/;

function getLineCol(sf: ts.SourceFile, pos: number): { line: number; column: number } {
  const lc = sf.getLineAndCharacterOfPosition(pos);
  return { line: lc.line + 1, column: lc.character + 1 };
}

function isConsoleLogOnlyStatement(stmt: ts.Statement): boolean {
  if (!ts.isExpressionStatement(stmt)) return false;
  if (!ts.isCallExpression(stmt.expression)) return false;
  const callee = stmt.expression.expression;
  if (!ts.isPropertyAccessExpression(callee)) return false;
  return (
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === 'console' &&
    CONSOLE_LOG_ONLY_METHODS.has(callee.name.text)
  );
}

function isSwallowedCatchBlock(clause: ts.CatchClause): boolean {
  const stmts = clause.block.statements;
  if (stmts.length === 0) return true;
  // Every statement is only console.{log,warn,debug,info} with zero throw/return/error handler
  return stmts.every((s) => isConsoleLogOnlyStatement(s));
}

function isSwallowedPromiseCatchCallback(arg: ts.Expression): boolean {
  if (ts.isIdentifier(arg)) {
    return arg.text === 'Boolean' || arg.text === 'noop';
  }
  if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) {
    const body = arg.body;
    if (ts.isBlock(body)) {
      if (body.statements.length === 0) return true;
      if (body.statements.length === 1) {
        const only = body.statements[0]!;
        if (ts.isReturnStatement(only)) {
          if (!only.expression) return true;
          return isNullishOrVoidLiteral(only.expression);
        }
      }
      return false;
    }
    return isNullishOrVoidLiteral(body);
  }
  return false;
}

function isNullishOrVoidLiteral(expr: ts.Expression): boolean {
  if (expr.kind === ts.SyntaxKind.NullKeyword) return true;
  if (ts.isIdentifier(expr) && expr.text === 'undefined') return true;
  if (ts.isVoidExpression(expr)) return true;
  return false;
}

interface PendingL4 {
  ruleId: 'FD-L4-01' | 'FD-L4-02' | 'FD-L4-03' | 'FD-L4-04' | 'FD-L4-05' | 'FD-L4-06';
  severity: 'critical' | 'high' | 'medium';
  file: string;
  line: number;
  endLine: number;
  column: number;
  title: string;
  message: string;
  remediation: string;
  symbol: string;
  autoRepairableInBrowser: boolean;
}

export interface Layer4Result {
  findings: Finding[];
  availability: LayerAvailability;
}

export async function runLayer4Bypass(ctx: SharedAnalysisContext): Promise<Layer4Result> {
  const pending: PendingL4[] = [];
  const emittedKeys = new Set<string>();

  const pushUnique = (item: PendingL4): void => {
    const key = `${item.ruleId}|${item.file}|${item.line}|${item.column}`;
    if (emittedKeys.has(key)) return;
    emittedKeys.add(key);
    pending.push(item);
  };

  for (const file of ctx.diffIndex.orderedFiles) {
    if (isDeadlineExceeded(ctx)) break;
    const sf = ctx.sourceFiles.get(file);
    const diffInfo = ctx.diffIndex.files.get(file);
    if (!sf || !diffInfo || diffInfo.addedLines.size === 0) continue;

    const testFile = isTestFile(file);
    const text = sf.text;

    // 1. Comment trivia scan for FD-L4-04 (@ts-ignore / @ts-nocheck / unjustified @ts-expect-error)
    //    and FD-L4-05 (eslint-disable / biome-ignore / oxlint-disable)
    const lines = text.split(/\r?\n/);
    for (const ln of Array.from(diffInfo.addedLines).sort((a, b) => a - b)) {
      const rawLine = lines[ln - 1];
      if (!rawLine) continue;

      const commentIdx = rawLine.indexOf('//') !== -1 ? rawLine.indexOf('//') : rawLine.indexOf('/*');
      if (commentIdx === -1) continue;
      const commentText = rawLine.slice(commentIdx);

      const tsAlways = TS_SUPPRESS_ALWAYS_RE.exec(commentText);
      if (tsAlways) {
        pushUnique({
          ruleId: 'FD-L4-04',
          severity: 'high',
          file,
          line: ln,
          endLine: ln,
          column: commentIdx + 1,
          title: 'TypeScript Type-Check Suppression',
          message: `Added "@${tsAlways[1]}" directive suppresses TypeScript compiler checks.`,
          remediation: 'Remove the @ts-ignore / @ts-nocheck directive and fix the underlying type error.',
          symbol: `@${tsAlways[1]}`,
          autoRepairableInBrowser: true,
        });
      } else {
        const tsExpect = TS_EXPECT_ERROR_RE.exec(commentText);
        if (tsExpect) {
          const reason = (tsExpect[1] ?? '').replace(/\*\/$/, '').trim();
          if (reason.length < 10) {
            pushUnique({
              ruleId: 'FD-L4-04',
              severity: 'high',
              file,
              line: ln,
              endLine: ln,
              column: commentIdx + 1,
              title: 'Unjustified @ts-expect-error Directive',
              message:
                'Added "@ts-expect-error" without a descriptive justification (>= 10 characters).',
              remediation:
                'Fix the type error or provide a detailed explanation (>= 10 chars) why @ts-expect-error is required.',
              symbol: '@ts-expect-error',
              autoRepairableInBrowser: true,
            });
          }
        }
      }

      const lintMatch = LINT_SUPPRESS_RE.exec(commentText);
      if (lintMatch) {
        pushUnique({
          ruleId: 'FD-L4-05',
          severity: 'medium',
          file,
          line: ln,
          endLine: ln,
          column: commentIdx + 1,
          title: 'Linter Rule Suppression',
          message: `Added "${lintMatch[1]}" directive bypasses static lint checks.`,
          remediation: 'Resolve the underlying lint violation instead of disabling the rule.',
          symbol: lintMatch[1]!,
          autoRepairableInBrowser: false,
        });
      }
    }

    // 2. Single-pass AST walk for FD-L4-01, FD-L4-02, FD-L4-03, FD-L4-06
    const visit = (node: ts.Node): void => {
      const start = getLineCol(sf, node.getStart(sf));
      const end = getLineCol(sf, node.getEnd());

      if (rangeOverlapsDiff(diffInfo, start.line, end.line)) {
        // FD-L4-01: Swallowed Catch Block
        if (ts.isCatchClause(node) && isSwallowedCatchBlock(node)) {
          pushUnique({
            ruleId: 'FD-L4-01',
            severity: 'high',
            file,
            line: start.line,
            endLine: end.line,
            column: start.column,
            title: 'Swallowed Catch Block',
            message:
              'Catch block silently swallows exceptions without rethrowing, returning an error result, or invoking an error telemetry sink.',
            remediation: 'Rethrow the caught error or forward it to a structured error handler.',
            symbol: 'catch',
            autoRepairableInBrowser: true,
          });
        }

        // FD-L4-02 & FD-L4-03: CallExpression checks
        if (ts.isCallExpression(node)) {
          const expr = node.expression;

          // FD-L4-02: .catch(() => {}) / .catch(() => null) / .catch(Boolean)
          if (
            ts.isPropertyAccessExpression(expr) &&
            expr.name.text === 'catch' &&
            node.arguments.length >= 1 &&
            isSwallowedPromiseCatchCallback(node.arguments[0]!)
          ) {
            pushUnique({
              ruleId: 'FD-L4-02',
              severity: 'high',
              file,
              line: start.line,
              endLine: end.line,
              column: start.column,
              title: 'Swallowed Promise Rejection',
              message: 'Promise .catch() handler silently discards rejections.',
              remediation: 'Propagate the rejection or handle it explicitly with structured error reporting.',
              symbol: '.catch',
              autoRepairableInBrowser: false,
            });
          }

          // FD-L4-03: it.skip / test.only / describe.todo / xit / fdescribe
          if (
            ts.isPropertyAccessExpression(expr) &&
            ts.isIdentifier(expr.expression) &&
            TEST_BYPASS_OBJECTS.has(expr.expression.text) &&
            TEST_BYPASS_METHODS.has(expr.name.text)
          ) {
            pushUnique({
              ruleId: 'FD-L4-03',
              severity: 'critical',
              file,
              line: start.line,
              endLine: end.line,
              column: start.column,
              title: 'Test Suite Bypass Detected',
              message: `Call "${expr.expression.text}.${expr.name.text}()" bypasses or isolates tests in CI.`,
              remediation: `Remove ".${expr.name.text}" so the full test suite executes cleanly.`,
              symbol: `${expr.expression.text}.${expr.name.text}`,
              autoRepairableInBrowser: true,
            });
          } else if (ts.isIdentifier(expr) && GLOBAL_TEST_BYPASS_FNS.has(expr.text)) {
            pushUnique({
              ruleId: 'FD-L4-03',
              severity: 'critical',
              file,
              line: start.line,
              endLine: end.line,
              column: start.column,
              title: 'Test Suite Bypass Detected',
              message: `Global test bypass "${expr.text}()" disables or isolates test execution.`,
              remediation: 'Restore standard it()/describe() test execution.',
              symbol: expr.text,
              autoRepairableInBrowser: true,
            });
          }
        }

        // FD-L4-06: Unsafe Type Escape (non-test files only)
        if (!testFile) {
          if (ts.isAsExpression(node)) {
            if (node.type.kind === ts.SyntaxKind.AnyKeyword) {
              pushUnique({
                ruleId: 'FD-L4-06',
                severity: 'medium',
                file,
                line: start.line,
                endLine: end.line,
                column: start.column,
                title: 'Unsafe Type Escape (as any)',
                message: 'Expression casts to "any", disabling TypeScript structural type safety.',
                remediation: 'Use a Zod schema or proper type guard instead of "as any".',
                symbol: 'as any',
                autoRepairableInBrowser: false,
              });
            } else if (
              ts.isAsExpression(node.expression) &&
              node.expression.type.kind === ts.SyntaxKind.UnknownKeyword
            ) {
              pushUnique({
                ruleId: 'FD-L4-06',
                severity: 'medium',
                file,
                line: start.line,
                endLine: end.line,
                column: start.column,
                title: 'Unsafe Double Type Cast (as unknown as T)',
                message: 'Double cast "as unknown as T" forcibly bypasses TypeScript type checking.',
                remediation: 'Validate the runtime shape with a type guard or Zod schema.',
                symbol: 'as unknown as',
                autoRepairableInBrowser: false,
              });
            }
          } else if (ts.isNonNullExpression(node)) {
            // Chained non-null assertions: a!.b!
            const inner = node.expression;
            const isChained =
              ts.isNonNullExpression(inner) ||
              (ts.isPropertyAccessExpression(inner) && ts.isNonNullExpression(inner.expression));
            if (isChained) {
              pushUnique({
                ruleId: 'FD-L4-06',
                severity: 'medium',
                file,
                line: start.line,
                endLine: end.line,
                column: start.column,
                title: 'Chained Non-Null Assertion Escape',
                message: 'Chained non-null assertion ("!. ... !") bypasses strict null safety.',
                remediation: 'Use optional chaining with explicit null checks.',
                symbol: '!!',
                autoRepairableInBrowser: false,
              });
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sf);
  }

  const findings: Finding[] = [];
  for (const p of pending) {
    const id = await computeFindingId('L4', p.ruleId, p.file, p.line, p.column, p.symbol);
    findings.push({
      id,
      layer: 'L4',
      glyph: LAYER_META.L4.glyph,
      ruleId: p.ruleId,
      severity: p.severity,
      confidence: 'high',
      file: p.file,
      line: p.line,
      endLine: p.endLine,
      column: p.column,
      title: p.title,
      message: p.message,
      remediation: p.remediation,
      waived: false,
      autoRepairableInBrowser: p.autoRepairableInBrowser,
    });
  }

  return {
    findings,
    availability: {
      status: 'active',
      reason: '6-rule TypeScript AST Silent Failure & Bypass detector active',
    },
  };
}
