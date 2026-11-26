import ts from 'typescript';
import type { Finding } from '../schema/report.js';

export interface BrowserAstRepairResult {
  repairedSource: string;
  patchDiff: string;
}

function buildMinimalUnifiedDiff(file: string, before: string, after: string): string {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  const header = [`--- a/${file}`, `+++ b/${file}`];

  let start = 0;
  while (
    start < beforeLines.length &&
    start < afterLines.length &&
    beforeLines[start] === afterLines[start]
  ) {
    start++;
  }

  let endBefore = beforeLines.length - 1;
  let endAfter = afterLines.length - 1;
  while (
    endBefore >= start &&
    endAfter >= start &&
    beforeLines[endBefore] === afterLines[endAfter]
  ) {
    endBefore--;
    endAfter--;
  }

  const oldCount = Math.max(0, endBefore - start + 1);
  const newCount = Math.max(0, endAfter - start + 1);
  const hunkHeader = `@@ -${start + 1},${oldCount} +${start + 1},${newCount} @@`;

  const body: string[] = [];
  for (let i = start; i <= endBefore; i++) {
    body.push(`-${beforeLines[i]}`);
  }
  for (let i = start; i <= endAfter; i++) {
    body.push(`+${afterLines[i]}`);
  }

  return [...header, hunkHeader, ...body].join('\n');
}

function repairSwallowedCatch(source: string, sf: ts.SourceFile, targetLine: number): string | null {
  let targetClause: ts.CatchClause | null = null;

  const visit = (node: ts.Node): void => {
    if (targetClause) return;
    if (ts.isCatchClause(node)) {
      const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      const endLine = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
      if (targetLine >= startLine && targetLine <= endLine) {
        targetClause = node;
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (!targetClause) return null;
  const clause = targetClause as ts.CatchClause;
  const clauseStart = clause.getStart(sf);
  const clauseEnd = clause.getEnd();

  const varName =
    clause.variableDeclaration && ts.isIdentifier(clause.variableDeclaration.name)
      ? clause.variableDeclaration.name.text
      : 'err';

  // Detect indentation of the catch line
  const lineStartIdx = source.lastIndexOf('\n', clauseStart) + 1;
  const indentMatch = source.slice(lineStartIdx, clauseStart).match(/^(\s*)/);
  const baseIndent = indentMatch?.[1] ?? '';
  const innerIndent = `${baseIndent}  `;

  const replacement = clause.variableDeclaration
    ? `catch (${clause.variableDeclaration.getText(sf)}) {\n${innerIndent}throw ${varName};\n${baseIndent}}`
    : `catch (${varName}) {\n${innerIndent}throw ${varName};\n${baseIndent}}`;

  return source.slice(0, clauseStart) + replacement + source.slice(clauseEnd);
}

function repairTestBypass(source: string, sf: ts.SourceFile, targetLine: number): string | null {
  let editRange: { start: number; end: number; replacement: string } | null = null;

  const visit = (node: ts.Node): void => {
    if (editRange) return;
    if (ts.isCallExpression(node)) {
      const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      const endLine = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
      if (targetLine >= startLine && targetLine <= endLine) {
        const expr = node.expression;
        if (
          ts.isPropertyAccessExpression(expr) &&
          ts.isIdentifier(expr.expression) &&
          (expr.expression.text === 'it' ||
            expr.expression.text === 'test' ||
            expr.expression.text === 'describe' ||
            expr.expression.text === 'suite') &&
          (expr.name.text === 'skip' || expr.name.text === 'only' || expr.name.text === 'todo')
        ) {
          editRange = {
            start: expr.getStart(sf),
            end: expr.getEnd(),
            replacement: expr.expression.text,
          };
          return;
        }
        if (ts.isIdentifier(expr)) {
          const globalMap: Record<string, string> = {
            xit: 'it',
            fit: 'it',
            xdescribe: 'describe',
            fdescribe: 'describe',
          };
          const mapped = globalMap[expr.text];
          if (mapped) {
            editRange = {
              start: expr.getStart(sf),
              end: expr.getEnd(),
              replacement: mapped,
            };
            return;
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (!editRange) return null;
  const r = editRange as { start: number; end: number; replacement: string };
  return source.slice(0, r.start) + r.replacement + source.slice(r.end);
}

function repairTsSuppression(source: string, targetLine: number): string | null {
  const lines = source.split('\n');
  const idx = targetLine - 1;
  if (idx < 0 || idx >= lines.length) return null;

  const line = lines[idx]!;
  if (!/@(?:ts-ignore|ts-nocheck|ts-expect-error)\b/.test(line)) return null;

  // If the line is solely the directive comment, remove the line; otherwise strip the trailing comment
  if (/^\s*(?:\/\/|\/\*)\s*@(?:ts-ignore|ts-nocheck|ts-expect-error)\b/.test(line)) {
    const nextLines = [...lines.slice(0, idx), ...lines.slice(idx + 1)];
    return nextLines.join('\n');
  }

  const cleaned = line.replace(/\s*(?:\/\/|\/\*)\s*@(?:ts-ignore|ts-nocheck|ts-expect-error).*$/, '');
  const nextLines = [...lines.slice(0, idx), cleaned, ...lines.slice(idx + 1)];
  return nextLines.join('\n');
}

/**
 * Live Mode A in-browser TypeScript AST repair for FD-L4-01, FD-L4-03, and FD-L4-04.
 * Pure TypeScript, zero node:* imports.
 */
export function applyBrowserAstRepair(
  source: string,
  finding: Finding,
): BrowserAstRepairResult | null {
  if (
    finding.ruleId !== 'FD-L4-01' &&
    finding.ruleId !== 'FD-L4-03' &&
    finding.ruleId !== 'FD-L4-04'
  ) {
    return null;
  }

  const sf = ts.createSourceFile(finding.file, source, ts.ScriptTarget.ES2022, true);
  let repairedSource: string | null = null;

  if (finding.ruleId === 'FD-L4-01') {
    repairedSource = repairSwallowedCatch(source, sf, finding.line);
  } else if (finding.ruleId === 'FD-L4-03') {
    repairedSource = repairTestBypass(source, sf, finding.line);
  } else if (finding.ruleId === 'FD-L4-04') {
    repairedSource = repairTsSuppression(source, finding.line);
  }

  if (repairedSource === null || repairedSource === source) {
    return null;
  }

  return {
    repairedSource,
    patchDiff: buildMinimalUnifiedDiff(finding.file, source, repairedSource),
  };
}
