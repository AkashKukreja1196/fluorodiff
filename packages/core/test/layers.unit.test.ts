import { describe, expect, it, vi } from 'vitest';
import {
  analyzeFullRepo,
  analyzeStaticPr,
  applyBrowserAstRepair,
  computeDiffSha256,
  computeWaiverChainHash,
  FluoroReportSchema,
  LAYER_META,
  parseLcov,
  sha256Hex,
  verifyWaiverChain,
  WAIVER_GENESIS_HASH,
  type ScopeWaiverRecord,
} from '../src/index.js';

function makeAddDiff(file: string, content: string): string {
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
}

describe('@fluorodiff/core — Layer 1 (Out-of-Scope Bloat & Policy Guard)', () => {
  const contractJson = JSON.stringify({
    version: '1.0.0',
    scopeRules: {
      allowOneHopImports: true,
      protectedGlobs: ['.kiro/**', 'package.json'],
      features: [
        {
          id: 'checkout',
          allowedGlobs: ['src/checkout/**/*.ts'],
        },
      ],
    },
  });

  it('allows in-scope files and 1-hop imported helpers, flags distance >= 2 and unrelated files', async () => {
    const checkoutSrc = `import { formatCurrency } from '../utils/currency';\nexport const total = (n: number) => formatCurrency(n);\n`;
    const hop1Src = `import { deepUtil } from './deep';\nexport const formatCurrency = (n: number) => deepUtil(n);\n`;
    const hop2Src = `export const deepUtil = (n: number) => String(n);\n`;
    const bloatSrc = `export const unrelated = 42;\n`;

    const diffText = [
      makeAddDiff('src/checkout/pay.ts', checkoutSrc),
      makeAddDiff('src/utils/currency.ts', hop1Src),
      makeAddDiff('src/utils/deep.ts', hop2Src),
      makeAddDiff('src/legacy/bloat.ts', bloatSrc),
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText,
      files: {
        'src/checkout/pay.ts': checkoutSrc,
        'src/utils/currency.ts': hop1Src,
        'src/utils/deep.ts': hop2Src,
        'src/legacy/bloat.ts': bloatSrc,
      },
      specsDirFiles: {
        '.kiro/specs/fluorodiff-contract.json': contractJson,
      },
    });

    expect(report.layerAvailability.L1.status).toBe('active');
    const l1Files = report.findings.filter((f) => f.layer === 'L1').map((f) => f.file);
    expect(l1Files).toEqual(['src/legacy/bloat.ts', 'src/utils/deep.ts']);
    expect(report.summary.byLayer.L1).toBe(2);
  });

  it('supports SHA-256 hash-chained waivers and rejects tampered waiver chains', async () => {
    const bloatSrc = `export const emergencyPatch = true;\n`;
    const diffText = makeAddDiff('src/hotfix/patch.ts', bloatSrc);

    // First scan to obtain diffSha256
    const initial = await analyzeFullRepo({
      mode: 'mode-a',
      diffText,
      files: { 'src/hotfix/patch.ts': bloatSrc },
      specsDirFiles: { '.kiro/specs/fluorodiff-contract.json': contractJson },
    });
    expect(initial.summary.byLayer.L1).toBe(1);
    expect(await computeDiffSha256(diffText)).toBe(initial.diffSha256);

    const baseWaiver = {
      waiverId: 'W-001',
      fileGlob: 'src/hotfix/*.ts',
      reason: 'Emergency production billing hotfix approved by tech lead',
      approvedBy: 'alice@example.com',
      approvedAt: '2026-11-26T12:00:00.000Z',
      diffSha256: initial.diffSha256,
      elicitationSessionId: 'elic-123',
      prevHash: WAIVER_GENESIS_HASH,
    };
    const entryHash = await computeWaiverChainHash(baseWaiver, WAIVER_GENESIS_HASH);
    const validWaiver: ScopeWaiverRecord = { ...baseWaiver, entryHash };

    expect((await verifyWaiverChain([validWaiver])).valid).toBe(true);

    const waivedReport = await analyzeFullRepo({
      mode: 'mode-a',
      diffText,
      files: { 'src/hotfix/patch.ts': bloatSrc },
      specsDirFiles: { '.kiro/specs/fluorodiff-contract.json': contractJson },
      waivers: [validWaiver],
    });
    expect(waivedReport.summary.byLayer.L1).toBe(0);
    expect(waivedReport.summary.totalWaived).toBe(1);
    expect(waivedReport.waivedAuditLog).toHaveLength(1);

    // Tampered waiver hash must fail closed
    const tamperedWaiver: ScopeWaiverRecord = {
      ...validWaiver,
      entryHash: await sha256Hex('tampered'),
    };
    const tamperedReport = await analyzeFullRepo({
      mode: 'mode-a',
      diffText,
      files: { 'src/hotfix/patch.ts': bloatSrc },
      specsDirFiles: { '.kiro/specs/fluorodiff-contract.json': contractJson },
      waivers: [tamperedWaiver],
    });
    expect(tamperedReport.summary.byLayer.L1).toBe(1);
    expect(tamperedReport.summary.totalWaived).toBe(0);
  });

  it('triggers policyAlert fail-closed on .kiro/** modifications', async () => {
    const specEdit = `{"version":"1.0.0"}\n`;
    const diffText = makeAddDiff('.kiro/specs/fluorodiff-contract.json', specEdit);

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText,
      files: { '.kiro/specs/fluorodiff-contract.json': specEdit },
      specsDirFiles: { '.kiro/specs/fluorodiff-contract.json': contractJson },
    });

    expect(report.policyAlert.tampered).toBe(true);
    expect(report.policyAlert.blockedByDefault).toBe(true);
    expect(report.policyAlert.files).toContain('.kiro/specs/fluorodiff-contract.json');
    expect(report.findings.some((f) => f.ruleId === 'FD-L1-02')).toBe(true);
  });

  it('Zod-validates fluorodiff-contract.json and reports schema errors instead of silent catch', async () => {
    const invalidContract = JSON.stringify({
      version: '1.0.0',
      scopeRules: {
        allowOneHopImports: 'not-a-boolean',
      },
    });
    const src = `export const x = 1;\n`;

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/a.ts', src),
      files: { 'src/a.ts': src },
      specsDirFiles: { '.kiro/specs/fluorodiff-contract.json': invalidContract },
    });

    expect(report.layerAvailability.L1.status).toBe('degraded');
    expect(report.layerAvailability.L1.reason).toContain('Invalid contract schema');
  });
});

describe('@fluorodiff/core — Layer 2 (Unasserted Coverage, Weak Assertions & 1-Hop Helpers)', () => {
  const orderSrc = [
    'export function calcOrder(price: number, qty: number) {',
    '  const subtotal = price * qty;',
    '  return { subtotal, status: "ok" };',
    '}',
  ].join('\n');

  const lcov = [
    'SF:src/order.ts',
    'DA:1,1',
    'DA:2,1',
    'DA:3,1',
    'end_of_record',
  ].join('\n');

  it('parses LCOV correctly', () => {
    const map = parseLcov(lcov, new Set(['src/order.ts']));
    expect(map.get('src/order.ts')?.get(2)).toBe(1);
  });

  it('flags FD-L2-01 for zero-assertion illusion test', async () => {
    const testSrc = `import { calcOrder } from './order';\nit('runs without crashing', () => { calcOrder(10, 2); });\n`;
    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/order.ts', orderSrc),
      files: { 'src/order.ts': orderSrc, 'src/order.test.ts': testSrc },
      lcovContent: lcov,
    });
    expect(report.findings.some((f) => f.ruleId === 'FD-L2-01')).toBe(true);
  });

  it('flags FD-L2-02 for weak-assertion-only test (toBeDefined / toBeTruthy)', async () => {
    const testSrc = `import { calcOrder } from './order';\nit('checks defined', () => { const r = calcOrder(10, 2); expect(r).toBeDefined(); expect(r.status).toBeTruthy(); });\n`;
    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/order.ts', orderSrc),
      files: { 'src/order.ts': orderSrc, 'src/order.test.ts': testSrc },
      lcovContent: lcov,
    });
    const l2 = report.findings.find((f) => f.ruleId === 'FD-L2-02');
    expect(l2).toBeDefined();
    expect(l2?.coverageMeta?.weakAssertions).toBe(2);
    expect(l2?.coverageMeta?.strongAssertions).toBe(0);
  });

  it('traces 1-hop assertion helpers (assertValidOrder) with 0 false positives', async () => {
    const helperSrc = `export function assertValidOrder(res: { subtotal: number; status: string }) {\n  expect(res.subtotal).toStrictEqual(20);\n  expect(res.status).toBe('ok');\n}\n`;
    const testSrc = `import { calcOrder } from './order';\nimport { assertValidOrder } from './test-helpers';\nit('validates order via helper', () => { const r = calcOrder(10, 2); assertValidOrder(r); });\n`;
    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/order.ts', orderSrc),
      files: {
        'src/order.ts': orderSrc,
        'src/test-helpers.ts': helperSrc,
        'src/order.test.ts': testSrc,
      },
      lcovContent: lcov,
    });
    expect(report.findings.filter((f) => f.layer === 'L2')).toHaveLength(0);
  });

  it('flags FD-L2-03 for over-mocked tests (mockDensity > 3.0 and mocks >= 4)', async () => {
    const testSrc = [
      `import { calcOrder } from './order';`,
      `vi.mock('./a');`,
      `vi.mock('./b');`,
      `vi.mock('./c');`,
      `vi.mock('./d');`,
      `vi.mock('./e');`,
      `vi.mock('./f');`,
      `vi.mock('./g');`,
      `it('overmocked', () => { const r = calcOrder(5, 2); expect(r.subtotal).toBe(10); });`,
    ].join('\n');
    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/order.ts', orderSrc),
      files: { 'src/order.ts': orderSrc, 'src/order.test.ts': testSrc },
      lcovContent: lcov,
    });
    expect(report.findings.some((f) => f.ruleId === 'FD-L2-03')).toBe(true);
  });

  it('marks Layer 2 unavailable in Mode B', async () => {
    const report = await analyzeStaticPr({
      mode: 'mode-a', // should be forced to mode-b
      diffText: makeAddDiff('src/order.ts', orderSrc),
      files: { 'src/order.ts': orderSrc },
      lcovContent: lcov,
    });
    expect(report.mode).toBe('mode-b');
    expect(report.layerAvailability.L2.status).toBe('unavailable');
  });
});

describe('@fluorodiff/core — Layer 3 (Bounded Interprocedural Compiler Taint)', () => {
  it('detects interprocedural SQLi across files with linear TaintHop[] trace', async () => {
    const repoSrc = [
      'export function runUserQuery(db: any, userId: string) {',
      '  const q = `SELECT * FROM users WHERE id = ${userId}`;',
      '  return db.query(q);',
      '}',
    ].join('\n');
    const routeSrc = [
      `import { runUserQuery } from './repo';`,
      'export function handleRequest(req: any, db: any) {',
      '  const { id } = req.body;',
      '  return runUserQuery(db, id);',
      '}',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/route.ts', routeSrc),
      files: { 'src/repo.ts': repoSrc, 'src/route.ts': routeSrc },
    });

    const sqli = report.findings.find((f) => f.ruleId === 'FD-L3-03');
    expect(sqli).toBeDefined();
    expect(sqli?.glyph).toBe('✕');
    expect(sqli?.taintTrace?.length).toBeGreaterThanOrEqual(2);
    expect(sqli?.taintTrace?.length).toBeLessThanOrEqual(5);
    expect(sqli?.taintTrace?.[0]?.kind).toBe('source');
    expect(sqli?.taintTrace?.[sqli.taintTrace.length - 1]?.kind).toBe('sink');
  });

  it('clears taint when allowlisted sanitizer (zod.parse / parameterized SQL / path.basename) is used', async () => {
    const safeSrc = [
      'export function safeHandler(req: any, db: any, fs: any, schema: any, path: any) {',
      '  const cleanId = schema.parse(req.body.id);',
      '  db.query("SELECT * FROM users WHERE id = $1", [req.body.rawId]);',
      '  const safeName = path.basename(req.query.file);',
      '  fs.readFileSync(safeName);',
      '  return db.query(`SELECT * FROM users WHERE id = ${cleanId}`);',
      '}',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/safe.ts', safeSrc),
      files: { 'src/safe.ts': safeSrc },
    });

    expect(report.findings.filter((f) => f.layer === 'L3')).toHaveLength(0);
  });

  it('works in Mode B with degraded syntactic + intra-PR symbol-table fallback', async () => {
    const cmdSrc = [
      'function runCmd(c: string) { child_process.execSync(c); }',
      'export function handler(req: any) { const cmd = req.query.cmd; runCmd(cmd); }',
    ].join('\n');

    const report = await analyzeStaticPr({
      mode: 'mode-b',
      diffText: makeAddDiff('src/cmd.ts', cmdSrc),
      files: { 'src/cmd.ts': cmdSrc },
    });

    expect(report.layerAvailability.L3.status).toBe('degraded');
    const finding = report.findings.find((f) => f.ruleId === 'FD-L3-01');
    expect(finding).toBeDefined();
    expect(finding?.confidence).toBe('medium');
  });

  it('propagates taint through JSON.parse(req.body) instead of treating it as a sanitizer', async () => {
    const src = [
      'export function handleWebhook(req: any) {',
      '  const parsed = JSON.parse(req.body);',
      '  return eval(parsed.expr);',
      '}',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/webhook.ts', src),
      files: { 'src/webhook.ts': src },
    });

    const finding = report.findings.find((f) => f.ruleId === 'FD-L3-02');
    expect(finding).toBeDefined();
    expect(finding?.taintTrace?.some((h) => h.symbol === 'JSON.parse')).toBe(true);
  });

  it('propagates taint assignments out of try/catch/finally and loop bodies into outer env', async () => {
    const src = [
      'export function runFromBlocks(req: any, db: any) {',
      '  let cmd = "safe";',
      '  try {',
      '    cmd = req.body.cmd;',
      '  } catch (err) {',
      '    throw err;',
      '  }',
      '  child_process.execSync(cmd);',
      '',
      '  let query = "SELECT * FROM t WHERE id IN (";',
      '  for (const part of req.body.parts) {',
      '    query = query + part;',
      '  }',
      '  db.query(query);',
      '}',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/control-flow.ts', src),
      files: { 'src/control-flow.ts': src },
    });

    expect(report.findings.some((f) => f.ruleId === 'FD-L3-01')).toBe(true);
    expect(report.findings.some((f) => f.ruleId === 'FD-L3-03')).toBe(true);
  });

  it('wires contract.customSinks from fluorodiff-contract.json into Layer 3 taint analysis', async () => {
    const src = [
      'export function dispatch(req: any, sandbox: any) {',
      '  const payload = req.body.script;',
      '  return sandbox.execUntrusted(payload);',
      '}',
    ].join('\n');

    const contractWithCustomSink = JSON.stringify({
      version: '1.0.0',
      scope: { include: ['src/**/*.ts'] },
      taintContract: {
        sinks: [
          {
            id: 'sandbox-exec',
            ruleId: 'FD-L3-CUSTOM-01',
            pattern: 'sandbox.(execUntrusted|runRaw)',
            severity: 'high',
          },
        ],
      },
    });

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/dispatch.ts', src),
      files: { 'src/dispatch.ts': src },
      specsDirFiles: { '.kiro/specs/fluorodiff-contract.json': contractWithCustomSink },
    });

    const customFinding = report.findings.find((f) => f.ruleId === 'FD-L3-CUSTOM-01');
    expect(customFinding).toBeDefined();
    expect(customFinding?.severity).toBe('high');
    expect(customFinding?.taintTrace?.length).toBeGreaterThanOrEqual(2);
  });

  it('restricts process.env.* taint to shell/SQL/eval sinks and excludes XSS/SSRF', async () => {
    const src = [
      'export function useEnv(el: any, db: any) {',
      '  const apiUrl = process.env.API_URL;',
      '  fetch(apiUrl);',
      '  el.innerHTML = process.env.BANNER_HTML;',
      '  child_process.execSync(process.env.SHELL_CMD);',
      '  eval(process.env.EVAL_EXPR);',
      '  db.query(`SELECT * FROM ${process.env.TABLE_NAME}`);',
      '}',
    ].join('\n');

    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: makeAddDiff('src/env.ts', src),
      files: { 'src/env.ts': src },
    });

    const l3Rules = new Set(report.findings.filter((f) => f.layer === 'L3').map((f) => f.ruleId));
    expect(l3Rules.has('FD-L3-01')).toBe(true);
    expect(l3Rules.has('FD-L3-02')).toBe(true);
    expect(l3Rules.has('FD-L3-03')).toBe(true);
    expect(l3Rules.has('FD-L3-04')).toBe(false);
    expect(l3Rules.has('FD-L3-06')).toBe(false);
  });

  it('enforces ctx.deadlineMs and marks report truncated when analysis deadline is exceeded', async () => {
    const src = `export function f(req: any) { return eval(req.body.x); }\n`;
    let callCount = 0;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => {
      callCount += 1;
      // First two calls (engine startMs + context deadlineMs) return 1000; subsequent checks jump past deadline
      return callCount <= 2 ? 1000 : 100_000;
    });

    try {
      const report = await analyzeFullRepo({
        mode: 'mode-a',
        diffText: makeAddDiff('src/timeout.ts', src),
        files: { 'src/timeout.ts': src },
        limits: { timeoutMs: 500 },
      });

      expect(report.truncated).toBe(true);
      expect(report.truncatedReason).toContain('Analysis deadline exceeded');
    } finally {
      nowSpy.mockRestore();
    }
  });
});

describe('@fluorodiff/core — Layer 4 (6 AST Rules) & Live Browser AST Repair', () => {
  it('detects all 6 Layer 4 rules FD-L4-01..FD-L4-06 and skips FD-L4-06 in test files', async () => {
    const src = [
      'export async function bad(p: Promise<void>, x: unknown, obj: any) {',
      '  try { await p; } catch (e) { console.log(e); }',
      '  await p.catch(() => {});',
      '  // @ts-ignore',
      '  const a = x as any;',
      '  // eslint-disable-next-line no-console',
      '  return obj!.nested!;',
      '}',
    ].join('\n');

    const testSrc = [
      'it.skip("bypassed test", () => {',
      '  const mock = {} as any;',
      '  expect(mock).toBeDefined();',
      '});',
    ].join('\n');

    const diffText = [makeAddDiff('src/bad.ts', src), makeAddDiff('src/bad.test.ts', testSrc)].join('\n');
    const report = await analyzeFullRepo({
      mode: 'mode-a',
      diffText,
      files: { 'src/bad.ts': src, 'src/bad.test.ts': testSrc },
    });

    const ruleIds = new Set(report.findings.filter((f) => f.layer === 'L4').map((f) => f.ruleId));
    expect(ruleIds.has('FD-L4-01')).toBe(true);
    expect(ruleIds.has('FD-L4-02')).toBe(true);
    expect(ruleIds.has('FD-L4-03')).toBe(true);
    expect(ruleIds.has('FD-L4-04')).toBe(true);
    expect(ruleIds.has('FD-L4-05')).toBe(true);
    expect(ruleIds.has('FD-L4-06')).toBe(true);

    // FD-L4-06 must NOT fire on src/bad.test.ts
    expect(
      report.findings.some((f) => f.file === 'src/bad.test.ts' && f.ruleId === 'FD-L4-06'),
    ).toBe(false);
  });

  it('applyBrowserAstRepair repairs FD-L4-01, FD-L4-03, and FD-L4-04 and re-scan clears them', async () => {
    const src = [
      'export function f() {',
      '  // @ts-ignore',
      '  try { risky(); } catch (err) {}',
      '}',
    ].join('\n');
    const testSrc = `it.skip('should pass', () => { expect(1).toBe(1); });\n`;

    const initial = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: [makeAddDiff('src/f.ts', src), makeAddDiff('src/f.test.ts', testSrc)].join('\n'),
      files: { 'src/f.ts': src, 'src/f.test.ts': testSrc },
    });

    const l401 = initial.findings.find((f) => f.ruleId === 'FD-L4-01')!;
    const l404 = initial.findings.find((f) => f.ruleId === 'FD-L4-04')!;
    const l403 = initial.findings.find((f) => f.ruleId === 'FD-L4-03')!;

    expect(l401.autoRepairableInBrowser).toBe(true);
    expect(l403.autoRepairableInBrowser).toBe(true);
    expect(l404.autoRepairableInBrowser).toBe(true);

    const r1 = applyBrowserAstRepair(src, l401);
    expect(r1).not.toBeNull();
    expect(r1!.repairedSource).toContain('throw err;');

    const r4 = applyBrowserAstRepair(r1!.repairedSource, l404);
    expect(r4).not.toBeNull();
    expect(r4!.repairedSource).not.toContain('@ts-ignore');

    const r3 = applyBrowserAstRepair(testSrc, l403);
    expect(r3).not.toBeNull();
    expect(r3!.repairedSource).toContain("it('should pass'");

    const after = await analyzeFullRepo({
      mode: 'mode-a',
      diffText: [
        makeAddDiff('src/f.ts', r4!.repairedSource),
        makeAddDiff('src/f.test.ts', r3!.repairedSource),
      ].join('\n'),
      files: { 'src/f.ts': r4!.repairedSource, 'src/f.test.ts': r3!.repairedSource },
    });

    expect(after.findings.filter((f) => f.layer === 'L4')).toHaveLength(0);
    expect(FluoroReportSchema.parse(after).schemaVersion).toBe('1.0.0');
    expect(LAYER_META.L3.priority).toBe(1);
  });
});
