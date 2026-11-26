import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  analyzeFullRepo,
  FluoroReportSchema,
  LAYER_META,
  LAYER_PRIORITY,
  type FullRepoAnalyzeInput,
  type ScopeWaiverRecord,
} from '../src/index.js';

const PBT_SEED = 20261126;

function makeUnifiedDiffForFiles(files: Array<[string, string]>): string {
  return files
    .map(([file, content]) => {
      const lines = content.split('\n');
      const added = lines.map((l) => `+${l}`).join('\n');
      return [
        `diff --git a/${file} b/${file}`,
        'new file mode 100644',
        '--- /dev/null',
        `+++ b/${file}`,
        `@@ -0,0 +1,${lines.length} @@`,
        added,
      ].join('\n');
    })
    .join('\n');
}

const arbTsFileName = fc
  .stringMatching(/^[a-z][a-z0-9]{1,8}$/)
  .map((name) => `src/${name}.ts`);

const arbTsSnippet = fc.oneof(
  fc.constant('export const ok = (x: number) => x + 1;\n'),
  fc.constant('export function swallow() {\n  try { run(); } catch (e) {}\n}\n'),
  fc.constant('// @ts-ignore\nexport const v = 1 as any;\n'),
  fc.constant('export function sql(req: any, db: any) {\n  const id = req.body.id;\n  return db.query(`SELECT * FROM t WHERE id = ${id}`);\n}\n'),
);

describe('@fluorodiff/core — 5 fast-check PBT Invariants', () => {
  it('Invariant 1: Determinism & Permutation Invariance', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(arbTsFileName, { minLength: 1, maxLength: 6 }),
        fc.array(arbTsSnippet, { minLength: 6, maxLength: 6 }),
        async (names, snippets) => {
          const entries: Array<[string, string]> = names.map((n, i) => [n, snippets[i % snippets.length]!]);
          const reversed = [...entries].reverse();

          const specsA: Record<string, string> = {
            '.kiro/specs/fluorodiff-contract.json': JSON.stringify({
              scope: { include: ['src/a*.ts'], allowOneHopImports: true },
            }),
            '.kiro/specs/notes.md': '# Notes\n',
          };
          const specsB: Record<string, string> = {
            '.kiro/specs/notes.md': '# Notes\n',
            '.kiro/specs/fluorodiff-contract.json': JSON.stringify({
              scope: { include: ['src/a*.ts'], allowOneHopImports: true },
            }),
          };

          const r1 = await analyzeFullRepo({
            mode: 'mode-a',
            diffText: makeUnifiedDiffForFiles(entries),
            files: Object.fromEntries(entries),
            specsDirFiles: specsA,
          });
          const r2 = await analyzeFullRepo({
            mode: 'mode-a',
            diffText: makeUnifiedDiffForFiles(reversed),
            files: Object.fromEntries(reversed),
            specsDirFiles: specsB,
          });

          const stripDuration = (r: typeof r1) => ({ ...r, durationMs: 0 });
          expect(r1.reportHash).toBe(r2.reportHash);
          expect(JSON.stringify(stripDuration(r1))).toBe(JSON.stringify(stripDuration(r2)));
        },
      ),
      { seed: PBT_SEED, numRuns: 100, endOnFailure: false },
    );
  });

  it('Invariant 2: Diff-Scope Locality & Empty-Diff Zeroing', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(arbTsFileName, { minLength: 1, maxLength: 5 }),
        fc.array(arbTsSnippet, { minLength: 5, maxLength: 5 }),
        fc.boolean(),
        async (names, snippets, emptyDiff) => {
          const entries: Array<[string, string]> = names.map((n, i) => [n, snippets[i % snippets.length]!]);
          const filesObj = Object.fromEntries(entries);
          const diffText = emptyDiff ? '' : makeUnifiedDiffForFiles(entries);

          const report = await analyzeFullRepo({
            mode: 'mode-a',
            diffText,
            files: filesObj,
          });

          if (emptyDiff) {
            expect(report.findings).toHaveLength(0);
            expect(report.lineStacks).toHaveLength(0);
          } else {
            for (const f of report.findings) {
              expect(Object.prototype.hasOwnProperty.call(filesObj, f.file)).toBe(true);
              const lineCount = filesObj[f.file]!.split(/\r?\n/).length;
              expect(f.line).toBeGreaterThanOrEqual(1);
              expect(f.endLine).toBeGreaterThanOrEqual(f.line);
              expect(f.endLine).toBeLessThanOrEqual(lineCount);
            }
          }
        },
      ),
      { seed: PBT_SEED, numRuns: 100, endOnFailure: false },
    );
  });

  it('Invariant 3: Priority Stacking Totality & Monotonicity (L3 > L4 > L2 > L1)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          triggerL1: fc.boolean(),
          triggerL2: fc.boolean(),
          triggerL3: fc.boolean(),
          triggerL4: fc.boolean(),
        }),
        async ({ triggerL1, triggerL2, triggerL3, triggerL4 }) => {
          // Construct a single-line collision on line 1 of src/collide.ts
          const line1Parts: string[] = [];
          if (triggerL3) {
            line1Parts.push('eval(req.body.code);');
          }
          if (triggerL4) {
            line1Parts.push('try { run(); } catch (e) {}');
          }
          if (line1Parts.length === 0) {
            line1Parts.push('export const x = 1;');
          }
          const src = `${line1Parts.join(' ')}\n`;
          const files: Record<string, string> = { 'src/collide.ts': src };

          const input: FullRepoAnalyzeInput = {
            mode: 'mode-a',
            diffText: makeUnifiedDiffForFiles([['src/collide.ts', src]]),
            files,
            specsDirFiles: triggerL1
              ? {
                  '.kiro/specs/fluorodiff-contract.json': JSON.stringify({
                    scope: { include: ['src/only-other.ts'] },
                  }),
                }
              : {},
            lcovContent: triggerL2 ? 'SF:src/collide.ts\nDA:1,1\nend_of_record\n' : undefined,
          };

          const report = await analyzeFullRepo(input);

          for (const stack of report.lineStacks) {
            const onLine = report.findings.filter(
              (f) => f.file === stack.file && f.line === stack.line,
            );
            expect(onLine.length).toBeGreaterThanOrEqual(1);

            const expectedPrimaryLayer = onLine.reduce((best, cur) =>
              LAYER_PRIORITY[cur.layer] < LAYER_PRIORITY[best.layer] ? cur : best,
            ).layer;

            expect(stack.primaryLayer).toBe(expectedPrimaryLayer);
            expect(stack.primaryGlyph).toBe(LAYER_META[expectedPrimaryLayer].glyph);
            expect(stack.allFindingIds).toContain(stack.primaryFindingId);
            expect(new Set(stack.allFindingIds).size).toBe(stack.allFindingIds.length);
          }
        },
      ),
      { seed: PBT_SEED, numRuns: 150, endOnFailure: false },
    );
  });

  it('Invariant 4: Bounded Taint Termination & Sanitizer Soundness', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 6 }),
        fc.boolean(),
        fc.boolean(),
        async (fnCount, hasCycle, injectSanitizer) => {
          const lines: string[] = [];
          for (let i = 0; i < fnCount; i++) {
            const next = i + 1;
            if (i === fnCount - 1) {
              const val = injectSanitizer ? 'schema.parse(v)' : 'v';
              const cycleCall = hasCycle ? `if (false) fn0(${val}); ` : '';
              lines.push(`function fn${i}(v: any, schema: any) { ${cycleCall}eval(${val}); }`);
            } else {
              const val = i === 0 && injectSanitizer ? 'schema.parse(v)' : 'v';
              lines.push(`function fn${i}(v: any, schema: any) { return fn${next}(${val}, schema); }`);
            }
          }
          lines.push('export function entry(req: any, schema: any) { return fn0(req.body.x, schema); }');

          const src = `${lines.join('\n')}\n`;
          const start = Date.now();
          const report = await analyzeFullRepo({
            mode: 'mode-a',
            diffText: makeUnifiedDiffForFiles([['src/graph.ts', src]]),
            files: { 'src/graph.ts': src },
          });
          const elapsed = Date.now() - start;
          expect(elapsed).toBeLessThan(500);

          const l3Findings = report.findings.filter((f) => f.layer === 'L3');
          if (injectSanitizer) {
            expect(l3Findings).toHaveLength(0);
          }
          for (const f of l3Findings) {
            expect(f.taintTrace).toBeDefined();
            const hops = f.taintTrace!;
            expect(hops.length).toBeGreaterThanOrEqual(2);
            expect(hops.length).toBeLessThanOrEqual(5);
            expect(hops[0]!.kind).toBe('source');
            expect(hops[hops.length - 1]!.kind).toBe('sink');
            for (const h of hops) {
              expect(h.depth).toBeLessThanOrEqual(3);
            }
            const uniqueKeys = new Set(hops.map((h) => `${h.kind}|${h.file}|${h.line}|${h.column}|${h.symbol}`));
            expect(uniqueKeys.size).toBe(hops.length);
          }
        },
      ),
      { seed: PBT_SEED, numRuns: 100, endOnFailure: false },
    );
  });

  it('Invariant 5: Schema Round-Trip & Waiver Isolation', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(arbTsFileName, { minLength: 1, maxLength: 4 }),
        fc.boolean(),
        async (names, touchPolicy) => {
          const entries: Array<[string, string]> = names.map((n) => [
            n,
            'export function f(req: any) { try { eval(req.body.x); } catch (e) {} }\n',
          ]);
          if (touchPolicy) {
            entries.push(['.kiro/specs/tamper.json', '{"tampered":true}\n']);
          }

          const diffText = makeUnifiedDiffForFiles(entries);
          const files = Object.fromEntries(entries);
          const specsDirFiles = {
            '.kiro/specs/fluorodiff-contract.json': JSON.stringify({
              scope: { include: ['src/never-matches.ts'] },
            }),
          };

          const before = await analyzeFullRepo({
            mode: 'mode-a',
            diffText,
            files,
            specsDirFiles,
          });

          // Round-trip check
          const parsed = FluoroReportSchema.parse(JSON.parse(JSON.stringify(before)));
          expect(parsed).toEqual(before);

          // Add a valid waiver matching all src/*.ts files
          const waiver: ScopeWaiverRecord = {
            waiverId: 'W-PBT-1',
            fileGlob: 'src/*.ts',
            reason: 'PBT waiver isolation verification check',
            approvedBy: 'pbt@fluorodiff.dev',
            approvedAt: '2026-11-26T12:00:00.000Z',
            diffSha256: before.diffSha256,
            elicitationSessionId: 'pbt-session',
          };

          const after = await analyzeFullRepo({
            mode: 'mode-a',
            diffText,
            files,
            specsDirFiles,
            waivers: [waiver],
          });

          expect(after.summary.byLayer.L1).toBeLessThanOrEqual(before.summary.byLayer.L1);
          expect(after.summary.byLayer.L2).toBe(before.summary.byLayer.L2);
          expect(after.summary.byLayer.L3).toBe(before.summary.byLayer.L3);
          expect(after.summary.byLayer.L4).toBe(before.summary.byLayer.L4);
          expect(after.policyAlert.tampered).toBe(before.policyAlert.tampered);
        },
      ),
      { seed: PBT_SEED, numRuns: 100, endOnFailure: false },
    );
  });
});
