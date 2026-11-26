import { describe, expect, it } from 'vitest';
import { analyzeFullRepo } from '../src/index.js';

function makeDiff(file: string, content: string): string {
  const lines = content.split('\n');
  return [
    `diff --git a/${file} b/${file}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${file}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((l) => `+${l}`),
  ].join('\n');
}

describe('@fluorodiff/core — PBT Regressions (Seed 20261126)', () => {
  it('terminates cleanly on 2-function mutual recursion f(x) -> g(x) -> f(x)', async () => {
    const src = [
      'function f(x: string): void { g(x); }',
      'function g(x: string): void { f(x); eval(x); }',
      'export function handler(req: any) { f(req.body.payload); }',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeDiff('src/mutual.ts', src),
      files: { 'src/mutual.ts': src },
    });

    const l3 = report.findings.find((f) => f.ruleId === 'FD-L3-02');
    expect(l3).toBeDefined();
    expect(l3?.taintTrace?.length).toBeGreaterThanOrEqual(2);
    expect(l3?.taintTrace?.length).toBeLessThanOrEqual(5);
  });

  it('respects block-scoped variable shadowing when sanitized via schema.parse', async () => {
    const src = [
      'export function handler(req: any, schema: any) {',
      '  const x = req.body.input;',
      '  {',
      '    const x = schema.parse(req.body.input);',
      '    eval(x);',
      '  }',
      '  return x;',
      '}',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeDiff('src/shadow.ts', src),
      files: { 'src/shadow.ts': src },
    });

    expect(report.findings.filter((f) => f.layer === 'L3')).toHaveLength(0);
  });
});
