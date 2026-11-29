import ts from 'typescript';
import { isDeadlineExceeded, type SharedAnalysisContext } from '../compiler/program.js';
import { rangeOverlapsDiff } from '../compiler/diff.js';
import { computeFindingId } from '../hash.js';
import type { ParsedKiroContract } from './layer1-scope.js';
import type { Finding, LayerAvailability, TaintHop } from '../schema/report.js';
import { LAYER_META } from '../schema/tokens.js';

type TaintState =
  | { status: 'clean' }
  | { status: 'sanitized'; sanitizer: string }
  | { status: 'untrusted'; sourceKind: string; hops: TaintHop[] };

const CLEAN: TaintState = { status: 'clean' };

/**
 * `process.env.*` taint is restricted to shell (FD-L3-01), eval (FD-L3-02), and SQL (FD-L3-03) sinks.
 * It does not flag XSS (FD-L3-04), path traversal (FD-L3-05), or SSRF (FD-L3-06).
 */
const ENV_ALLOWED_SINK_RULES = new Set(['FD-L3-01', 'FD-L3-02', 'FD-L3-03']);

function isEnvSource(state: TaintState): boolean {
  return state.status === 'untrusted' && state.sourceKind.includes('process.env');
}

function joinTaint(a: TaintState, b: TaintState): TaintState {
  if (a.status === 'untrusted' && b.status === 'untrusted') {
    if (isEnvSource(a) && !isEnvSource(b)) return b;
    return a;
  }
  if (a.status === 'untrusted') return a;
  if (b.status === 'untrusted') return b;
  if (a.status === 'sanitized') return a;
  if (b.status === 'sanitized') return b;
  return CLEAN;
}

function mergeBranchEnv(target: Map<string, TaintState>, branch: ReadonlyMap<string, TaintState>): void {
  for (const [k, v] of branch.entries()) {
    const prev = target.get(k);
    if (!prev) {
      if (v.status === 'untrusted') {
        target.set(k, v);
      }
    } else {
      target.set(k, joinTaint(prev, v));
    }
  }
}

function getLineCol(sf: ts.SourceFile, pos: number): { line: number; column: number } {
  const lc = sf.getLineAndCharacterOfPosition(pos);
  return { line: lc.line + 1, column: lc.character + 1 };
}

function makeSnippet(sf: ts.SourceFile, node: ts.Node): string {
  return node.getText(sf).replace(/\s+/g, ' ').trim().slice(0, 200);
}

function makeHop(
  kind: TaintHop['kind'],
  file: string,
  sf: ts.SourceFile,
  node: ts.Node,
  symbol: string,
  depth: number,
): TaintHop {
  const { line, column } = getLineCol(sf, node.getStart(sf));
  return {
    kind,
    file,
    line,
    column,
    symbol: symbol.slice(0, 80),
    snippet: makeSnippet(sf, node),
    depth: Math.min(3, Math.max(0, depth)),
  };
}

const HTTP_REQ_PROPS = new Set(['body', 'query', 'params', 'headers', 'cookies']);
const PR_PAYLOAD_PROPS = new Set(['title', 'body', 'patch', 'files']);
const LOCATION_PROPS = new Set(['search', 'hash']);

const SANITIZER_CALL_NAMES = new Set([
  'escapeHtml',
  'encodeURIComponent',
  'Number',
  'parseInt',
  'parseFloat',
  'Boolean',
  'assertSafeRepoPath',
]);

const SANITIZER_METHOD_NAMES = new Set(['parse', 'safeParse', 'sanitize', 'basename']);

const SQL_SINK_METHODS = new Set(['query', 'execute', '$queryRawUnsafe', 'queryRaw', 'executeRaw', 'unsafe']);
const FS_SINK_METHODS = new Set([
  'readFile',
  'readFileSync',
  'writeFile',
  'writeFileSync',
  'rm',
  'rmSync',
  'unlink',
  'unlinkSync',
]);
const EXEC_SINK_METHODS = new Set(['exec', 'execSync']);
const SPAWN_SINK_METHODS = new Set(['spawn', 'spawnSync']);

function getPropertyChain(expr: ts.Expression): string[] {
  const parts: string[] = [];
  let cur: ts.Expression = expr;
  while (ts.isPropertyAccessExpression(cur)) {
    parts.unshift(cur.name.text);
    cur = cur.expression;
  }
  if (ts.isIdentifier(cur)) {
    parts.unshift(cur.text);
  }
  return parts;
}

function isSourceExpression(expr: ts.Expression, customSources: readonly string[]): string | null {
  if (ts.isPropertyAccessExpression(expr)) {
    const chain = getPropertyChain(expr);
    const joined = chain.join('.');
    if (
      chain.length >= 2 &&
      (chain[0] === 'req' || chain[0] === 'request') &&
      HTTP_REQ_PROPS.has(chain[1]!)
    ) {
      return `http:${joined}`;
    }
    if (chain.length >= 2 && chain[0] === 'prPayload' && PR_PAYLOAD_PROPS.has(chain[1]!)) {
      return `github:${joined}`;
    }
    if (chain.length >= 2 && chain[0] === 'process' && (chain[1] === 'argv' || chain[1] === 'env')) {
      return `env:${joined}`;
    }
    if (chain.length >= 2 && chain[0] === 'params' && chain[1] === 'arguments') {
      return `mcp:${joined}`;
    }
    if (chain.length >= 3 && chain[0] === 'request' && chain[1] === 'params' && chain[2] === 'arguments') {
      return `mcp:${joined}`;
    }
    if (chain.length >= 3 && chain[0] === 'window' && chain[1] === 'location' && LOCATION_PROPS.has(chain[2]!)) {
      return `web:${joined}`;
    }
    if (chain.length >= 2 && chain[0] === 'location' && LOCATION_PROPS.has(chain[1]!)) {
      return `web:${joined}`;
    }
    for (const pat of customSources) {
      if (pat && joined.startsWith(pat.split('(')[0]!.replace(/\*$/, ''))) {
        return `custom:${joined}`;
      }
    }
  }

  if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression)) {
    const chain = getPropertyChain(expr.expression);
    const method = expr.expression.name.text;
    if ((chain[0] === 'req' || chain[0] === 'request') && (method === 'json' || method === 'text')) {
      return `http:${chain.join('.')}()`;
    }
    if (method === 'get' && chain.some((c) => c.toLowerCase().includes('searchparams'))) {
      return `web:${chain.join('.')}()`;
    }
  }

  return null;
}

function getSanitizerName(expr: ts.Expression, customSanitizers: readonly string[]): string | null {
  if (ts.isTaggedTemplateExpression(expr)) {
    const tagText = getPropertyChain(expr.tag).join('.');
    if (tagText === 'sql' || tagText === 'Prisma.sql') {
      return `${tagText}\`...\``;
    }
  }

  if (ts.isCallExpression(expr)) {
    const callee = expr.expression;
    if (ts.isIdentifier(callee)) {
      if (SANITIZER_CALL_NAMES.has(callee.text) || customSanitizers.includes(callee.text)) {
        return callee.text;
      }
    } else if (ts.isPropertyAccessExpression(callee)) {
      const method = callee.name.text;
      const chain = getPropertyChain(callee).join('.');
      // JSON.parse(tainted) propagates taint and must NEVER be treated as a sanitizer
      if (chain === 'JSON.parse' || chain.endsWith('.JSON.parse')) {
        return null;
      }
      if (SANITIZER_METHOD_NAMES.has(method)) {
        return chain || method;
      }
      if (chain.includes('knex') && method === 'where') {
        return 'knex.where';
      }
      if (chain.includes('prisma') && method.startsWith('find')) {
        return chain;
      }
      if (customSanitizers.some((s) => chain === s || chain.endsWith(`.${s}`))) {
        return chain;
      }
    }
  }

  return null;
}

interface SinkMatch {
  ruleId: string;
  title: string;
  remediation: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  taintedArg: ts.Expression;
  sinkSymbol: string;
}

function matchesCustomSinkPattern(calleeName: string, pattern: string): boolean {
  if (!calleeName || !pattern) return false;
  if (calleeName === pattern) return true;
  try {
    const re = new RegExp(`^(?:${pattern})$`);
    return re.test(calleeName);
  } catch {
    return false;
  }
}

function hasShellTrueOption(node: ts.CallExpression): boolean {
  for (const arg of node.arguments.slice(1)) {
    if (ts.isObjectLiteralExpression(arg)) {
      for (const prop of arg.properties) {
        if (
          ts.isPropertyAssignment(prop) &&
          ts.isIdentifier(prop.name) &&
          prop.name.text === 'shell' &&
          prop.initializer.kind === ts.SyntaxKind.TrueKeyword
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function matchCallSink(
  node: ts.CallExpression,
  customSinks: ParsedKiroContract['customSinks'] = [],
): SinkMatch | null {
  const callee = node.expression;
  const arg0 = node.arguments[0];
  if (!arg0) return null;

  if (ts.isIdentifier(callee)) {
    if (EXEC_SINK_METHODS.has(callee.text)) {
      return {
        ruleId: 'FD-L3-01',
        title: 'Command Injection Sink',
        remediation: 'Use execFile/spawn with an argument array and shell: false, validating inputs via Zod.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: callee.text,
      };
    }
    if (SPAWN_SINK_METHODS.has(callee.text) && hasShellTrueOption(node)) {
      return {
        ruleId: 'FD-L3-01',
        title: 'Command Injection Sink (shell: true)',
        remediation: 'Remove shell: true and pass validated arguments as a fixed array.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: `${callee.text}({shell:true})`,
      };
    }
    if (callee.text === 'eval') {
      return {
        ruleId: 'FD-L3-02',
        title: 'Code Injection Sink (eval)',
        remediation: 'Never pass untrusted input to eval(). Use safe JSON parsing or an explicit allowlist.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: 'eval',
      };
    }
    if (callee.text === 'fetch') {
      return {
        ruleId: 'FD-L3-06',
        title: 'Server-Side Request Forgery (SSRF)',
        remediation: 'Validate URL host against a strict allowlist before calling fetch().',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: 'fetch',
      };
    }
    if (FS_SINK_METHODS.has(callee.text)) {
      return {
        ruleId: 'FD-L3-05',
        title: 'Path Traversal Sink',
        remediation: 'Restrict file paths with path.basename() or verify resolved.startsWith(allowedRoot + path.sep).',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: callee.text,
      };
    }
  }

  if (ts.isPropertyAccessExpression(callee)) {
    const chain = getPropertyChain(callee);
    const method = callee.name.text;
    const joined = chain.join('.');

    if (EXEC_SINK_METHODS.has(method)) {
      return {
        ruleId: 'FD-L3-01',
        title: 'Command Injection Sink',
        remediation: 'Use execFile/spawn with shell: false and validate inputs with Zod.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: joined,
      };
    }
    if (SPAWN_SINK_METHODS.has(method) && hasShellTrueOption(node)) {
      return {
        ruleId: 'FD-L3-01',
        title: 'Command Injection Sink (shell: true)',
        remediation: 'Set shell: false and pass validated arguments as an array.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: `${joined}({shell:true})`,
      };
    }
    if (joined === 'vm.runInContext' || method === 'runInContext') {
      return {
        ruleId: 'FD-L3-02',
        title: 'Code Injection Sink (vm.runInContext)',
        remediation: 'Avoid executing untrusted strings in vm contexts.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: joined,
      };
    }
    if (SQL_SINK_METHODS.has(method)) {
      // Parameterized SQL db.query("SELECT ... $1", [tainted]) is safe when arg0 is static!
      // Only flag when arg0 itself is tainted (template literal, + concat, or tainted var).
      if (ts.isNoSubstitutionTemplateLiteral(arg0) || ts.isStringLiteral(arg0)) {
        return null;
      }
      return {
        ruleId: 'FD-L3-03',
        title: 'SQL Injection Sink',
        remediation: 'Use parameterized queries (db.query("SELECT ... WHERE id = $1", [id])) or tagged sql`...`.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: joined,
      };
    }
    if (joined === 'document.write') {
      return {
        ruleId: 'FD-L3-04',
        title: 'DOM XSS Sink (document.write)',
        remediation: 'Sanitize HTML with DOMPurify.sanitize() or use textContent.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: joined,
      };
    }
    if (FS_SINK_METHODS.has(method)) {
      return {
        ruleId: 'FD-L3-05',
        title: 'Path Traversal Sink',
        remediation: 'Use path.basename() or verify resolved path stays within allowedRoot.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: joined,
      };
    }
    if ((chain[0] === 'axios' && (method === 'get' || method === 'post' || method === 'request')) || method === 'fetch') {
      return {
        ruleId: 'FD-L3-06',
        title: 'Server-Side Request Forgery (SSRF)',
        remediation: 'Validate target hostname against an explicit allowlist before issuing outbound requests.',
        severity: 'critical',
        taintedArg: arg0,
        sinkSymbol: joined,
      };
    }
  }

  // Check custom sinks wired from .kiro/specs/fluorodiff-contract.json
  if (customSinks.length > 0) {
    const calleeName = ts.isIdentifier(callee)
      ? callee.text
      : ts.isPropertyAccessExpression(callee)
        ? getPropertyChain(callee).join('.')
        : '';
    if (calleeName) {
      for (const custom of customSinks) {
        if (matchesCustomSinkPattern(calleeName, custom.pattern)) {
          return {
            ruleId: custom.ruleId,
            title: `Custom Taint Sink (${custom.ruleId})`,
            remediation: `Validate or sanitize untrusted input before passing it to ${calleeName}.`,
            severity: custom.severity,
            taintedArg: arg0,
            sinkSymbol: calleeName,
          };
        }
      }
    }
  }

  return null;
}

function normalizeHopChain(rawHops: TaintHop[], sinkHop: TaintHop): TaintHop[] {
  // Deduplicate by (file, line, column, kind) to guarantee strictly acyclic trace
  const seen = new Set<string>();
  const deduped: TaintHop[] = [];
  for (const h of rawHops) {
    const key = `${h.kind}|${h.file}|${h.line}|${h.column}|${h.symbol}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(h);
  }

  if (deduped.length === 0) return [sinkHop];

  const source = { ...deduped[0]!, kind: 'source' as const, depth: 0 };
  // Keep up to 3 transform hops so total length is 2..5
  const transforms = deduped
    .slice(1)
    .filter((h) => h.file !== sinkHop.file || h.line !== sinkHop.line || h.column !== sinkHop.column)
    .slice(0, 3)
    .map((h, idx) => ({
      ...h,
      kind: 'transform' as const,
      depth: Math.min(3, Math.max(1, h.depth || idx + 1)),
    }));

  const finalSink: TaintHop = {
    ...sinkHop,
    kind: 'sink',
    depth: Math.min(3, transforms.length > 0 ? transforms[transforms.length - 1]!.depth : 1),
  };

  return [source, ...transforms, finalSink];
}

function resolveCalleeTarget(
  ctx: SharedAnalysisContext,
  currentFile: string,
  callee: ts.Expression,
): { key: string; file: string; name: string; fn: ts.FunctionLikeDeclaration } | null {
  // 1. Mode A TypeChecker resolution
  if (ctx.input.mode === 'mode-a' && ctx.typeChecker) {
    let sym = ctx.typeChecker.getSymbolAtLocation(callee);
    if (sym) {
      if ((sym.flags & ts.SymbolFlags.Alias) !== 0) {
        try {
          sym = ctx.typeChecker.getAliasedSymbol(sym);
        } catch {
          // fall through to intra-PR symbol table
        }
      }
      const decls = sym.getDeclarations() ?? [];
      for (const decl of decls) {
        let fn: ts.FunctionLikeDeclaration | null = null;
        if (ts.isFunctionDeclaration(decl) && decl.body) {
          fn = decl;
        } else if (
          ts.isVariableDeclaration(decl) &&
          decl.initializer &&
          (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))
        ) {
          fn = decl.initializer;
        } else if (ts.isMethodDeclaration(decl) && decl.body) {
          fn = decl;
        }
        if (fn) {
          const sf = fn.getSourceFile();
          const targetFile = sf.fileName;
          if (ctx.sourceFiles.has(targetFile)) {
            const name = sym.getName();
            return { key: `${targetFile}::${name}`, file: targetFile, name, fn };
          }
        }
      }
    }
  }

  // 2. Syntactic + IntraPrSymbolTable fallback (Mode B and Mode A fallback)
  if (ts.isIdentifier(callee)) {
    const name = callee.text;
    const local = ctx.symbolTable.byFile.get(currentFile)?.get(name);
    if (local) {
      return { key: `${local.file}::${local.name}`, file: local.file, name: local.name, fn: local.node };
    }
    const binding = ctx.importGraph.importBindings.get(currentFile)?.get(name);
    if (binding) {
      const target =
        ctx.symbolTable.exportsByFile.get(binding.targetFile)?.get(binding.exportedName) ??
        ctx.symbolTable.byFile.get(binding.targetFile)?.get(binding.exportedName);
      if (target) {
        return { key: `${target.file}::${target.name}`, file: target.file, name: target.name, fn: target.node };
      }
    }
  } else if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    const ns = callee.expression.text;
    const member = callee.name.text;
    const binding = ctx.importGraph.importBindings.get(currentFile)?.get(ns);
    if (binding && binding.exportedName === '*') {
      const target = ctx.symbolTable.exportsByFile.get(binding.targetFile)?.get(member);
      if (target) {
        return { key: `${target.file}::${target.name}`, file: target.file, name: target.name, fn: target.node };
      }
    }
  }

  return null;
}

/**
 * Checks if an `if` statement is an early-return sanitizer guard:
 * e.g. `if (!resolved.startsWith(root)) throw ...` or `if (!schema.safeParse(x).success) return;`
 * Returns variable names sanitized for subsequent statements in the enclosing block.
 */
function extractDominatingGuardSanitizers(ifStmt: ts.IfStatement): Array<{ varName: string; sanitizer: string }> {
  // Check that thenStatement terminates (return or throw)
  const terminates = (stmt: ts.Statement): boolean => {
    if (ts.isReturnStatement(stmt) || ts.isThrowStatement(stmt)) return true;
    if (ts.isBlock(stmt)) {
      return stmt.statements.some((s) => ts.isReturnStatement(s) || ts.isThrowStatement(s));
    }
    return false;
  };
  if (!terminates(ifStmt.thenStatement)) return [];

  const cond = ifStmt.expression;
  if (ts.isPrefixUnaryExpression(cond) && cond.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = cond.operand;
    // !resolved.startsWith(...)
    if (ts.isCallExpression(inner) && ts.isPropertyAccessExpression(inner.expression)) {
      if (inner.expression.name.text === 'startsWith' && ts.isIdentifier(inner.expression.expression)) {
        return [{ varName: inner.expression.expression.text, sanitizer: 'startsWith(root)' }];
      }
    }
    // !result.success (from safeParse)
    if (ts.isPropertyAccessExpression(inner) && inner.name.text === 'success') {
      if (ts.isCallExpression(inner.expression) && ts.isPropertyAccessExpression(inner.expression.expression)) {
        if (inner.expression.expression.name.text === 'safeParse' && inner.expression.arguments[0]) {
          const arg0 = inner.expression.arguments[0];
          if (ts.isIdentifier(arg0)) {
            return [{ varName: arg0.text, sanitizer: 'safeParse' }];
          }
        }
      }
    }
  }
  return [];
}

export interface Layer3Result {
  findings: Finding[];
  availability: LayerAvailability;
}

export async function runLayer3Taint(
  ctx: SharedAnalysisContext,
  contract: ParsedKiroContract,
): Promise<Layer3Result> {
  const maxDepth = Math.min(3, ctx.limits.maxTaintDepth);
  const confidence: 'high' | 'medium' = ctx.input.mode === 'mode-a' ? 'high' : 'medium';
  const emittedKeys = new Set<string>();
  const pendingFindings: Array<{
    ruleId: SinkMatch['ruleId'];
    severity: SinkMatch['severity'];
    file: string;
    line: number;
    column: number;
    title: string;
    message: string;
    remediation: string;
    symbol: string;
    taintTrace: TaintHop[];
  }> = [];

  const recordSinkFinding = (
    file: string,
    sf: ts.SourceFile,
    sinkNode: ts.Node,
    sink: SinkMatch,
    taint: Extract<TaintState, { status: 'untrusted' }>,
    depth: number,
  ): void => {
    // Restrict process.env.* taint to shell (FD-L3-01), eval (FD-L3-02), and SQL (FD-L3-03) sinks
    if (taint.sourceKind.includes('process.env') && !ENV_ALLOWED_SINK_RULES.has(sink.ruleId)) {
      return;
    }

    const sinkHop = makeHop('sink', file, sf, sinkNode, sink.sinkSymbol, depth);
    const trace = normalizeHopChain(taint.hops, sinkHop);
    if (trace.length < 2) return;

    // Diff-scoping: at least one hop must lie on a diff-modified file/line
    const touchesDiff = trace.some((hop) => {
      const diffInfo = ctx.diffIndex.files.get(hop.file);
      return rangeOverlapsDiff(diffInfo, hop.line, hop.line);
    });
    if (!touchesDiff) return;

    const dedupeKey = `${sink.ruleId}|${file}|${sinkHop.line}|${sink.sinkSymbol}`;
    if (emittedKeys.has(dedupeKey)) return;
    emittedKeys.add(dedupeKey);

    pendingFindings.push({
      ruleId: sink.ruleId,
      severity: sink.severity,
      file,
      line: sinkHop.line,
      column: sinkHop.column,
      title: sink.title,
      message: `Untrusted data (${taint.sourceKind}) flows into ${sink.sinkSymbol} across ${trace.length - 1} hop(s) without sanitization.`,
      remediation: sink.remediation,
      symbol: sink.sinkSymbol,
      taintTrace: trace,
    });
  };

  const evaluateExpr = (
    file: string,
    sf: ts.SourceFile,
    expr: ts.Expression,
    env: Map<string, TaintState>,
    depth: number,
    callStack: Set<string>,
  ): TaintState => {
    // 1. Check sanitizer first
    const sanitizer = getSanitizerName(expr, contract.customSanitizers);
    if (sanitizer) {
      return { status: 'sanitized', sanitizer };
    }

    // 2. Check direct source
    const sourceKind = isSourceExpression(expr, contract.customSources);
    if (sourceKind) {
      return {
        status: 'untrusted',
        sourceKind,
        hops: [makeHop('source', file, sf, expr, sourceKind, depth)],
      };
    }

    // 3. Identifier lookup
    if (ts.isIdentifier(expr)) {
      return env.get(expr.text) ?? CLEAN;
    }

    // 4. Unwrap wrappers
    if (
      ts.isParenthesizedExpression(expr) ||
      ts.isAwaitExpression(expr) ||
      ts.isAsExpression(expr) ||
      ts.isNonNullExpression(expr) ||
      ts.isSatisfiesExpression(expr)
    ) {
      return evaluateExpr(file, sf, expr.expression, env, depth, callStack);
    }

    // 5. Property access (obj.prop inherits taint from obj)
    if (ts.isPropertyAccessExpression(expr)) {
      return evaluateExpr(file, sf, expr.expression, env, depth, callStack);
    }

    if (ts.isElementAccessExpression(expr)) {
      return evaluateExpr(file, sf, expr.expression, env, depth, callStack);
    }

    // 6. Template expression (`SELECT * FROM users WHERE id = ${x}`)
    if (ts.isTemplateExpression(expr)) {
      let acc: TaintState = CLEAN;
      for (const span of expr.templateSpans) {
        const sub = evaluateExpr(file, sf, span.expression, env, depth, callStack);
        acc = joinTaint(acc, sub);
      }
      if (acc.status === 'untrusted') {
        return {
          status: 'untrusted',
          sourceKind: acc.sourceKind,
          hops: [...acc.hops, makeHop('transform', file, sf, expr, 'template-interpolation', depth)],
        };
      }
      return acc;
    }

    // 7. Binary expression (+ concatenation, ||, ??, assignment)
    if (ts.isBinaryExpression(expr)) {
      if (expr.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        const rhs = evaluateExpr(file, sf, expr.right, env, depth, callStack);
        if (ts.isIdentifier(expr.left)) {
          env.set(expr.left.text, rhs);
        }
        // Check innerHTML assignment sink
        if (
          ts.isPropertyAccessExpression(expr.left) &&
          expr.left.name.text === 'innerHTML' &&
          rhs.status === 'untrusted'
        ) {
          recordSinkFinding(
            file,
            sf,
            expr,
            {
              ruleId: 'FD-L3-04',
              title: 'DOM XSS Sink (innerHTML)',
              remediation: 'Sanitize HTML with DOMPurify.sanitize() or assign to textContent instead.',
              severity: 'critical',
              taintedArg: expr.right,
              sinkSymbol: 'innerHTML',
            },
            rhs,
            depth,
          );
        }
        return rhs;
      }

      const left = evaluateExpr(file, sf, expr.left, env, depth, callStack);
      const right = evaluateExpr(file, sf, expr.right, env, depth, callStack);
      const joined = joinTaint(left, right);
      if (joined.status === 'untrusted' && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        return {
          status: 'untrusted',
          sourceKind: joined.sourceKind,
          hops: [...joined.hops, makeHop('transform', file, sf, expr, 'string-concat', depth)],
        };
      }
      return joined;
    }

    // 8. Conditional expression (cond ? a : b) — conservative join
    if (ts.isConditionalExpression(expr)) {
      const t = evaluateExpr(file, sf, expr.whenTrue, env, depth, callStack);
      const f = evaluateExpr(file, sf, expr.whenFalse, env, depth, callStack);
      return joinTaint(t, f);
    }

    // 9. Object / Array literals
    if (ts.isObjectLiteralExpression(expr)) {
      for (const prop of expr.properties) {
        if (ts.isPropertyAssignment(prop)) {
          const val = evaluateExpr(file, sf, prop.initializer, env, depth, callStack);
          if (val.status === 'untrusted') return val;
        } else if (ts.isShorthandPropertyAssignment(prop)) {
          const val = env.get(prop.name.text) ?? CLEAN;
          if (val.status === 'untrusted') return val;
        }
      }
      return CLEAN;
    }

    if (ts.isArrayLiteralExpression(expr)) {
      for (const el of expr.elements) {
        const val = evaluateExpr(file, sf, el, env, depth, callStack);
        if (val.status === 'untrusted') return val;
      }
      return CLEAN;
    }

    // 10. new Function(tainted)
    if (ts.isNewExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === 'Function') {
      for (const arg of expr.arguments ?? []) {
        const t = evaluateExpr(file, sf, arg, env, depth, callStack);
        if (t.status === 'untrusted') {
          recordSinkFinding(
            file,
            sf,
            expr,
            {
              ruleId: 'FD-L3-02',
              title: 'Code Injection Sink (new Function)',
              remediation: 'Do not construct dynamic functions from untrusted input.',
              severity: 'critical',
              taintedArg: arg,
              sinkSymbol: 'new Function',
            },
            t,
            depth,
          );
        }
      }
      return CLEAN;
    }

    // 11. Call expression: check sink, JSON.parse, string transforms, and interprocedural calls
    if (ts.isCallExpression(expr)) {
      // 11a. Check direct sink (built-in + contract.customSinks)
      const sinkMatch = matchCallSink(expr, contract.customSinks);
      if (sinkMatch) {
        const argTaint = evaluateExpr(file, sf, sinkMatch.taintedArg, env, depth, callStack);
        if (argTaint.status === 'untrusted') {
          recordSinkFinding(file, sf, expr, sinkMatch, argTaint, depth);
        }
        return CLEAN;
      }

      // 11b. JSON.parse(tainted) propagates taint
      if (
        ts.isPropertyAccessExpression(expr.expression) &&
        ts.isIdentifier(expr.expression.expression) &&
        expr.expression.expression.text === 'JSON' &&
        expr.expression.name.text === 'parse' &&
        expr.arguments[0]
      ) {
        const sub = evaluateExpr(file, sf, expr.arguments[0], env, depth, callStack);
        if (sub.status === 'untrusted') {
          return {
            status: 'untrusted',
            sourceKind: sub.sourceKind,
            hops: [...sub.hops, makeHop('transform', file, sf, expr, 'JSON.parse', depth)],
          };
        }
        return CLEAN;
      }

      // 11c. String method transforms (tainted.trim(), tainted.toLowerCase(), etc.)
      if (ts.isPropertyAccessExpression(expr.expression)) {
        const recv = evaluateExpr(file, sf, expr.expression.expression, env, depth, callStack);
        if (recv.status === 'untrusted') {
          return {
            status: 'untrusted',
            sourceKind: recv.sourceKind,
            hops: [...recv.hops, makeHop('transform', file, sf, expr, expr.expression.name.text, depth)],
          };
        }
      }

      // 11d. Evaluate arguments for interprocedural propagation (bounded depth <= maxDepth)
      const argStates = expr.arguments.map((a) => evaluateExpr(file, sf, a, env, depth, callStack));
      const hasUntrustedArg = argStates.some((s) => s.status === 'untrusted');

      if (hasUntrustedArg && depth < maxDepth) {
        const target = resolveCalleeTarget(ctx, file, expr.expression);
        if (target && !callStack.has(target.key)) {
          const targetSf = ctx.sourceFiles.get(target.file);
          if (targetSf) {
            const paramEnv = new Map<string, TaintState>();
            target.fn.parameters.forEach((param, idx) => {
              const st = argStates[idx];
              if (st && st.status === 'untrusted' && ts.isIdentifier(param.name)) {
                const callHop = makeHop('transform', file, sf, expr, `call:${target.name}`, depth + 1);
                paramEnv.set(param.name.text, {
                  status: 'untrusted',
                  sourceKind: st.sourceKind,
                  hops: [...st.hops, callHop],
                });
              }
            });

            const nextStack = new Set(callStack);
            nextStack.add(target.key);
            return analyzeFunctionBody(target.file, targetSf, target.fn, paramEnv, depth + 1, nextStack);
          }
        }
      }
    }

    return CLEAN;
  };

  const bindPattern = (pattern: ts.BindingName, state: TaintState, env: Map<string, TaintState>): void => {
    if (ts.isIdentifier(pattern)) {
      env.set(pattern.text, state);
    } else if (ts.isObjectBindingPattern(pattern)) {
      for (const el of pattern.elements) {
        bindPattern(el.name, state, env);
      }
    } else if (ts.isArrayBindingPattern(pattern)) {
      for (const el of pattern.elements) {
        if (ts.isBindingElement(el)) {
          bindPattern(el.name, state, env);
        }
      }
    }
  };

  const checkJsxDangerouslySetInnerHtml = (
    file: string,
    sf: ts.SourceFile,
    node: ts.Node,
    env: Map<string, TaintState>,
    depth: number,
    callStack: Set<string>,
  ): void => {
    const walk = (n: ts.Node): void => {
      if (ts.isJsxAttribute(n) && ts.isIdentifier(n.name) && n.name.text === 'dangerouslySetInnerHTML') {
        if (n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression) {
          const t = evaluateExpr(file, sf, n.initializer.expression, env, depth, callStack);
          if (t.status === 'untrusted') {
            recordSinkFinding(
              file,
              sf,
              n,
              {
                ruleId: 'FD-L3-04',
                title: 'React XSS Sink (dangerouslySetInnerHTML)',
                remediation: 'Sanitize HTML with DOMPurify.sanitize() before rendering via dangerouslySetInnerHTML.',
                severity: 'critical',
                taintedArg: n.initializer.expression,
                sinkSymbol: 'dangerouslySetInnerHTML',
              },
              t,
              depth,
            );
          }
        }
      }
      ts.forEachChild(n, walk);
    };
    walk(node);
  };

  const analyzeStatements = (
    file: string,
    sf: ts.SourceFile,
    statements: readonly ts.Statement[],
    env: Map<string, TaintState>,
    depth: number,
    callStack: Set<string>,
  ): TaintState => {
    let returnTaint: TaintState = CLEAN;

    for (const stmt of statements) {
      if (isDeadlineExceeded(ctx)) break;
      if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          const initState = decl.initializer
            ? evaluateExpr(file, sf, decl.initializer, env, depth, callStack)
            : CLEAN;
          bindPattern(decl.name, initState, env);
        }
      } else if (ts.isExpressionStatement(stmt)) {
        evaluateExpr(file, sf, stmt.expression, env, depth, callStack);
        // Also inspect MCP server.tool(..., async (args) => { ... }) callback bodies
        if (ts.isCallExpression(stmt.expression) && ts.isPropertyAccessExpression(stmt.expression.expression)) {
          const method = stmt.expression.expression.name.text;
          if (method === 'tool' || method === 'registerTool' || method === 'setRequestHandler') {
            for (const arg of stmt.expression.arguments) {
              if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) {
                const cbEnv = new Map(env);
                const param0 = arg.parameters[0];
                if (param0) {
                  const mcpState: TaintState = {
                    status: 'untrusted',
                    sourceKind: `mcp:${method}`,
                    hops: [makeHop('source', file, sf, param0, `mcp:${method}`, depth)],
                  };
                  bindPattern(param0.name, mcpState, cbEnv);
                }
                analyzeFunctionBody(file, sf, arg, cbEnv, depth, callStack);
              }
            }
          }
        }
      } else if (ts.isReturnStatement(stmt)) {
        if (stmt.expression) {
          const r = evaluateExpr(file, sf, stmt.expression, env, depth, callStack);
          returnTaint = joinTaint(returnTaint, r);
          checkJsxDangerouslySetInnerHtml(file, sf, stmt.expression, env, depth, callStack);
        }
      } else if (ts.isIfStatement(stmt)) {
        // Check dominating early-return guards (safeParse, startsWith)
        const guards = extractDominatingGuardSanitizers(stmt);
        const thenEnv = new Map(env);
        const elseEnv = new Map(env);

        const thenRet = ts.isBlock(stmt.thenStatement)
          ? analyzeStatements(file, sf, stmt.thenStatement.statements, thenEnv, depth, callStack)
          : analyzeStatements(file, sf, [stmt.thenStatement], thenEnv, depth, callStack);
        returnTaint = joinTaint(returnTaint, thenRet);

        if (stmt.elseStatement) {
          const elseRet = ts.isBlock(stmt.elseStatement)
            ? analyzeStatements(file, sf, stmt.elseStatement.statements, elseEnv, depth, callStack)
            : analyzeStatements(file, sf, [stmt.elseStatement], elseEnv, depth, callStack);
          returnTaint = joinTaint(returnTaint, elseRet);

          // Conservative join across both branches
          const allVars = new Set([...thenEnv.keys(), ...elseEnv.keys()]);
          for (const v of allVars) {
            env.set(v, joinTaint(thenEnv.get(v) ?? CLEAN, elseEnv.get(v) ?? CLEAN));
          }
        } else {
          // Only then-branch ran; merge conservatively with original env
          for (const [k, v] of thenEnv.entries()) {
            if (v.status === 'untrusted') {
              env.set(k, v);
            }
          }
        }

        // Apply dominating early-return sanitizers to remaining statements in block
        for (const g of guards) {
          env.set(g.varName, { status: 'sanitized', sanitizer: g.sanitizer });
        }
      } else if (ts.isBlock(stmt)) {
        const blockEnv = new Map(env);
        const r = analyzeStatements(file, sf, stmt.statements, blockEnv, depth, callStack);
        mergeBranchEnv(env, blockEnv);
        returnTaint = joinTaint(returnTaint, r);
      } else if (ts.isTryStatement(stmt)) {
        const tryEnv = new Map(env);
        returnTaint = joinTaint(
          returnTaint,
          analyzeStatements(file, sf, stmt.tryBlock.statements, tryEnv, depth, callStack),
        );
        mergeBranchEnv(env, tryEnv);
        if (stmt.catchClause) {
          const catchEnv = new Map(env);
          returnTaint = joinTaint(
            returnTaint,
            analyzeStatements(file, sf, stmt.catchClause.block.statements, catchEnv, depth, callStack),
          );
          mergeBranchEnv(env, catchEnv);
        }
        if (stmt.finallyBlock) {
          const finEnv = new Map(env);
          returnTaint = joinTaint(
            returnTaint,
            analyzeStatements(file, sf, stmt.finallyBlock.statements, finEnv, depth, callStack),
          );
          for (const [k, v] of finEnv.entries()) {
            env.set(k, v);
          }
        }
      } else if (
        ts.isForStatement(stmt) ||
        ts.isForOfStatement(stmt) ||
        ts.isForInStatement(stmt) ||
        ts.isWhileStatement(stmt) ||
        ts.isDoStatement(stmt)
      ) {
        const loopEnv = new Map(env);
        if (ts.isForOfStatement(stmt) || ts.isForInStatement(stmt)) {
          const iterState = evaluateExpr(file, sf, stmt.expression, loopEnv, depth, callStack);
          if (ts.isVariableDeclarationList(stmt.initializer)) {
            for (const decl of stmt.initializer.declarations) {
              bindPattern(decl.name, iterState, loopEnv);
            }
          } else if (ts.isIdentifier(stmt.initializer)) {
            loopEnv.set(stmt.initializer.text, iterState);
          }
        } else if (ts.isForStatement(stmt) && stmt.initializer) {
          if (ts.isVariableDeclarationList(stmt.initializer)) {
            for (const decl of stmt.initializer.declarations) {
              const initState = decl.initializer
                ? evaluateExpr(file, sf, decl.initializer, loopEnv, depth, callStack)
                : CLEAN;
              bindPattern(decl.name, initState, loopEnv);
            }
          } else {
            evaluateExpr(file, sf, stmt.initializer, loopEnv, depth, callStack);
          }
        }
        const bodyStmts = ts.isBlock(stmt.statement) ? stmt.statement.statements : [stmt.statement];
        returnTaint = joinTaint(returnTaint, analyzeStatements(file, sf, bodyStmts, loopEnv, depth, callStack));
        mergeBranchEnv(env, loopEnv);
      }
    }

    return returnTaint;
  };

  const analyzeFunctionBody = (
    file: string,
    sf: ts.SourceFile,
    fn: ts.FunctionLikeDeclaration,
    initialEnv: Map<string, TaintState>,
    depth: number,
    callStack: Set<string>,
  ): TaintState => {
    if (!fn.body) return CLEAN;
    if (ts.isBlock(fn.body)) {
      return analyzeStatements(file, sf, fn.body.statements, initialEnv, depth, callStack);
    }
    const r = evaluateExpr(file, sf, fn.body, initialEnv, depth, callStack);
    checkJsxDangerouslySetInnerHtml(file, sf, fn.body, initialEnv, depth, callStack);
    return r;
  };

  // Seed analysis on all files in diffIndex plus their 1-hop callers/callees
  const seedFiles = new Set<string>(ctx.diffIndex.orderedFiles);
  for (const f of ctx.diffIndex.orderedFiles) {
    const out = ctx.importGraph.outgoing.get(f);
    if (out) for (const d of out) seedFiles.add(d);
    const inc = ctx.importGraph.incoming.get(f);
    if (inc) for (const d of inc) seedFiles.add(d);
  }

  const orderedSeeds = Array.from(seedFiles).sort();
  for (const file of orderedSeeds) {
    if (isDeadlineExceeded(ctx)) break;
    const sf = ctx.sourceFiles.get(file);
    if (!sf) continue;

    // 1. Top-level statements
    const topEnv = new Map<string, TaintState>();
    analyzeStatements(file, sf, sf.statements, topEnv, 0, new Set([`${file}::<top>`]));

    // 2. All functions in the file
    const fileSymbols = ctx.symbolTable.byFile.get(file);
    if (fileSymbols) {
      const sortedNames = Array.from(fileSymbols.keys()).sort();
      for (const name of sortedNames) {
        if (isDeadlineExceeded(ctx)) break;
        const entry = fileSymbols.get(name)!;
        const fnEnv = new Map<string, TaintState>(topEnv);
        analyzeFunctionBody(file, sf, entry.node, fnEnv, 0, new Set([`${file}::${name}`]));
      }
    }
  }

  const findings: Finding[] = [];
  for (const p of pendingFindings) {
    const id = await computeFindingId('L3', p.ruleId, p.file, p.line, p.column, p.symbol);
    findings.push({
      id,
      layer: 'L3',
      glyph: LAYER_META.L3.glyph,
      ruleId: p.ruleId,
      severity: p.severity,
      confidence,
      file: p.file,
      line: p.line,
      endLine: p.line,
      column: p.column,
      title: p.title,
      message: p.message,
      remediation: p.remediation,
      waived: false,
      autoRepairableInBrowser: false,
      taintTrace: p.taintTrace,
    });
  }

  return {
    findings,
    availability:
      ctx.input.mode === 'mode-a'
        ? {
            status: 'active',
            reason: `Type-aware interprocedural compiler taint (depth <= ${maxDepth})`,
          }
        : {
            status: 'degraded',
            reason: 'Syntactic + intra-PR symbol-table taint (no node_modules)',
          },
  };
}
