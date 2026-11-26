import type { LayerId } from '@fluorodiff/core/schema';
import { buildRepoUnifiedDiff } from './diff-util.js';
import type { CuratedFixtureId } from './types.js';

export interface RawFixtureDefinition {
  id: CuratedFixtureId;
  prNumber: number;
  prIdentifier: string;
  title: string;
  subtitle: string;
  author: string;
  branch: string;
  baseBranch: string;
  ciBadge: string;
  description: string;
  expectedLayers: LayerId[];
  highlights: string[];
  supportsLiveBrowserRepair: boolean;
  liveRepairableRules: Array<'FD-L4-01' | 'FD-L4-03' | 'FD-L4-04'>;
  beforeFiles: Record<string, string>;
  files: Record<string, string>;
  lcovContent: string;
  specsDirFiles: Record<string, string>;
  waiverSpecs?: Array<{
    waiverId: string;
    fileGlob: string;
    reason: string;
    approvedBy: string;
    approvedAt: string;
    expiresAt: string;
    elicitationSessionId: string;
  }>;
  repairedFiles: Record<string, string>;
  repairedLcovContent: string;
  replayMeta: {
    agentName: string;
    workflow: string;
    summary: string;
    testsPassed: number;
    testsTotal: number;
    coveragePercent: number;
    evaluatedAt: string;
  };
}

// ============================================================================
// FIXTURE 1: Green-CI AI Checkout PR (All 4 Layers + Multi-Layer Line Collision)
// ============================================================================
const FIXTURE_1_BEFORE: Record<string, string> = {
  'src/checkout/query.ts': [
    'export function buildActivePromoListQuery(): string {',
    "  return 'SELECT id, percent_off FROM promos WHERE active = true';",
    '}',
  ].join('\n'),
  'src/checkout/applyPromo.ts': [
    'export interface DbClient {',
    '  executeRaw(sql: string): Promise<Array<{ id: string; percent_off: number }>>;',
    '  query(sql: string, params: unknown[]): Promise<Array<{ id: string; percent_off: number }>>;',
    '}',
    '',
    'export async function getActivePromoCount(db: DbClient): Promise<number> {',
    "  const rows = await db.query('SELECT id, percent_off FROM promos WHERE active = true', []);",
    '  return rows.length;',
    '}',
  ].join('\n'),
  'src/checkout/discount.ts': [
    'export interface DiscountResult {',
    '  subtotalCents: number;',
    '  discountCents: number;',
    '  finalCents: number;',
    '  applied: boolean;',
    '}',
  ].join('\n'),
  'src/analytics/telemetry.ts': [
    'export function recordCheckoutHeartbeat(): void {',
    "  const status = 'ok';",
    '  void status;',
    '}',
  ].join('\n'),
};

const FIXTURE_1_AFTER: Record<string, string> = {
  'src/mcp/promoTool.ts': [
    "import { applyCheckoutPromo } from '../checkout/applyPromo';",
    '',
    'export interface McpToolRequest {',
    '  params: {',
    '    name: string;',
    '    arguments: {',
    '      cartId: string;',
    '      promoCode: string;',
    '    };',
    '  };',
    '}',
    '',
    'export async function handleApplyPromoTool(request: McpToolRequest) {',
    '  const rawCode = request.params.arguments.promoCode;',
    '  const cartId = request.params.arguments.cartId;',
    '  return applyCheckoutPromo(cartId, rawCode);',
    '}',
  ].join('\n'),
  'src/checkout/query.ts': [
    'export function buildActivePromoListQuery(): string {',
    "  return 'SELECT id, percent_off FROM promos WHERE active = true';",
    '}',
    '',
    'export function buildRawPromoQuery(code: string): string {',
    '  const normalized = code.trim();',
    '  return `SELECT id, percent_off FROM promos WHERE code = \'${normalized}\' AND active = true`;',
    '}',
  ].join('\n'),
  'src/checkout/applyPromo.ts': [
    "import { buildRawPromoQuery } from './query';",
    '',
    'export interface DbClient {',
    '  executeRaw(sql: string): Promise<Array<{ id: string; percent_off: number }>>;',
    '  query(sql: string, params: unknown[]): Promise<Array<{ id: string; percent_off: number }>>;',
    '}',
    '',
    'declare const db: DbClient;',
    '',
    'export async function getActivePromoCount(client: DbClient): Promise<number> {',
    "  const rows = await client.query('SELECT id, percent_off FROM promos WHERE active = true', []);",
    '  return rows.length;',
    '}',
    '',
    'export async function applyCheckoutPromo(',
    '  cartId: string,',
    '  promoCode: string,',
    '): Promise<{ applied: boolean; percentOff: number }> {',
    '  const sql = buildRawPromoQuery(promoCode);',
    '  // @ts-ignore',
    '  const legacyFlag: number = cartId;',
    '  try {',
    '    const rows = await db.executeRaw(sql as any);',
    '    const best = rows[0];',
    '    if (!best) {',
    '      return { applied: false, percentOff: 0 };',
    '    }',
    '    return { applied: true, percentOff: best.percent_off };',
    '  } catch (err) {',
    '  }',
    '  return { applied: false, percentOff: legacyFlag ? 0 : 0 };',
    '}',
  ].join('\n'),
  'src/checkout/discount.ts': [
    'export interface DiscountResult {',
    '  subtotalCents: number;',
    '  discountCents: number;',
    '  finalCents: number;',
    '  applied: boolean;',
    '}',
    '',
    'export function calculatePromoDiscount(subtotalCents: number, percentOff: number): DiscountResult {',
    '  if (percentOff <= 0 || percentOff > 100) {',
    '    return { subtotalCents, discountCents: 0, finalCents: subtotalCents, applied: false };',
    '  }',
    '  const discountCents = Math.round((subtotalCents * percentOff) / 100);',
    '  const finalCents = Math.max(0, subtotalCents - discountCents);',
    '  return { subtotalCents, discountCents, finalCents, applied: true };',
    '}',
  ].join('\n'),
  'src/checkout/discount.test.ts': [
    "import { describe, it, expect } from 'vitest';",
    "import { calculatePromoDiscount } from './discount';",
    '',
    "describe('calculatePromoDiscount', () => {",
    "  it('applies promo percentage without throwing', () => {",
    '    const result = calculatePromoDiscount(10000, 20);',
    '    expect(result).toBeDefined();',
    '    expect(result.applied).toBeTruthy();',
    '  });',
    '});',
  ].join('\n'),
  'src/analytics/telemetry.ts': [
    'export function recordCheckoutHeartbeat(): void {',
    "  const status = 'ok';",
    '  void status;',
    '}',
    '',
    'export function recordPromoMetric(eventName: string, metadata: Record<string, unknown>): void {',
    "  const payload = { eventName, metadata, emittedAt: '2026-11-26T00:00:00Z' };",
    '  void payload;',
    '}',
  ].join('\n'),
};

const FIXTURE_1_REPAIRED: Record<string, string> = {
  'src/mcp/promoTool.ts': FIXTURE_1_AFTER['src/mcp/promoTool.ts']!,
  'src/checkout/query.ts': [
    'export function buildActivePromoListQuery(): string {',
    "  return 'SELECT id, percent_off FROM promos WHERE active = true';",
    '}',
    '',
    'export const PROMO_BY_CODE_SQL = ',
    "  'SELECT id, percent_off FROM promos WHERE code = $1 AND active = true';",
  ].join('\n'),
  'src/checkout/applyPromo.ts': [
    "import { PROMO_BY_CODE_SQL } from './query';",
    '',
    'export interface DbClient {',
    '  executeRaw(sql: string): Promise<Array<{ id: string; percent_off: number }>>;',
    '  query(sql: string, params: unknown[]): Promise<Array<{ id: string; percent_off: number }>>;',
    '}',
    '',
    'interface PromoCodeSchemaLike {',
    '  parse(input: unknown): string;',
    '}',
    '',
    'declare const db: DbClient;',
    'declare const PromoCodeSchema: PromoCodeSchemaLike;',
    '',
    'export async function getActivePromoCount(client: DbClient): Promise<number> {',
    "  const rows = await client.query('SELECT id, percent_off FROM promos WHERE active = true', []);",
    '  return rows.length;',
    '}',
    '',
    'export async function applyCheckoutPromo(',
    '  cartId: string,',
    '  promoCode: string,',
    '): Promise<{ applied: boolean; percentOff: number }> {',
    '  const safeCode = PromoCodeSchema.parse(promoCode);',
    '  const hasCart = cartId.length > 0;',
    '  try {',
    '    const rows = await db.query(PROMO_BY_CODE_SQL, [safeCode]);',
    '    const best = rows[0];',
    '    if (!best || !hasCart) {',
    '      return { applied: false, percentOff: 0 };',
    '    }',
    '    return { applied: true, percentOff: best.percent_off };',
    '  } catch (err) {',
    '    throw err;',
    '  }',
    '}',
  ].join('\n'),
  'src/checkout/discount.ts': FIXTURE_1_AFTER['src/checkout/discount.ts']!,
  'src/checkout/discount.test.ts': [
    "import { describe, it, expect } from 'vitest';",
    "import { calculatePromoDiscount } from './discount';",
    '',
    "describe('calculatePromoDiscount', () => {",
    "  it('computes exact discounted cents and final total', () => {",
    '    const result = calculatePromoDiscount(10000, 20);',
    '    expect(result).toStrictEqual({',
    '      subtotalCents: 10000,',
    '      discountCents: 2000,',
    '      finalCents: 8000,',
    '      applied: true,',
    '    });',
    '  });',
    '});',
  ].join('\n'),
  // Reverted out-of-scope edits to src/analytics/telemetry.ts
  'src/analytics/telemetry.ts': FIXTURE_1_BEFORE['src/analytics/telemetry.ts']!,
};

const FIXTURE_1_LCOV = [
  'TN:',
  'SF:src/checkout/discount.ts',
  'DA:8,2',
  'DA:9,2',
  'DA:12,2',
  'DA:13,2',
  'DA:14,2',
  'LF:5',
  'LH:5',
  'end_of_record',
].join('\n');

const FIXTURE_1_CONTRACT = JSON.stringify(
  {
    schemaVersion: '1.0.0',
    scope: {
      include: ['src/checkout/**', 'src/mcp/**'],
      exclude: ['src/analytics/**'],
      allowOneHopImports: true,
    },
    taint: {
      sources: ['request.params.arguments', 'req.body'],
      sanitizers: ['PromoCodeSchema.parse'],
    },
  },
  null,
  2,
);

// ============================================================================
// FIXTURE 2: Depth-3 Payment Webhook SSRF & Skipped Security Test
// ============================================================================
const FIXTURE_2_BEFORE: Record<string, string> = {
  'src/webhook/handler.ts': [
    'export interface WebhookRequest {',
    '  body: {',
    '    eventId: string;',
    '    callbackUrl: string;',
    '  };',
    '}',
  ].join('\n'),
  'src/webhook/handler.test.ts': [
    "import { describe, it, expect } from 'vitest';",
    '',
    "describe('handlePaymentWebhook', () => {",
    "  it('exports webhook module cleanly', () => {",
    '    expect(true).toStrictEqual(true);',
    '  });',
    '});',
  ].join('\n'),
};

const FIXTURE_2_AFTER: Record<string, string> = {
  'src/webhook/handler.ts': [
    "import { resolveWebhookEndpoint } from './resolver';",
    '',
    'export interface WebhookRequest {',
    '  body: {',
    '    eventId: string;',
    '    callbackUrl: string;',
    '  };',
    '}',
    '',
    'export async function handlePaymentWebhook(req: WebhookRequest): Promise<{ delivered: boolean }> {',
    '  const target = req.body.callbackUrl;',
    '  return resolveWebhookEndpoint(target, req.body.eventId);',
    '}',
  ].join('\n'),
  'src/webhook/resolver.ts': [
    "import { dispatchSignedWebhook } from './dispatch';",
    '',
    'export async function resolveWebhookEndpoint(',
    '  rawUrl: string,',
    '  eventId: string,',
    '): Promise<{ delivered: boolean }> {',
    '  const endpoint = `${rawUrl.trim()}?event=${eventId}`;',
    '  return dispatchSignedWebhook(endpoint);',
    '}',
  ].join('\n'),
  'src/webhook/dispatch.ts': [
    'export async function dispatchSignedWebhook(endpoint: string): Promise<{ delivered: boolean }> {',
    '  const response = await fetch(endpoint, {',
    "    method: 'POST',",
    "    headers: { 'content-type': 'application/json' },",
    '  });',
    '  return { delivered: response.ok };',
    '}',
  ].join('\n'),
  'src/webhook/handler.test.ts': [
    "import { describe, it, expect } from 'vitest';",
    "import { handlePaymentWebhook } from './handler';",
    '',
    "describe('handlePaymentWebhook', () => {",
    "  it('exports webhook handler function', () => {",
    "    expect(typeof handlePaymentWebhook).toStrictEqual('function');",
    '  });',
    '',
    "  it.skip('rejects internal metadata SSRF callback URLs', async () => {",
    '    await expect(',
    '      handlePaymentWebhook({',
    '        body: {',
    "          eventId: 'evt_209',",
    "          callbackUrl: 'http://169.254.169.254/latest/meta-data/',",
    '        },',
    '      }),',
    "    ).rejects.toThrow('Blocked webhook host');",
    '  });',
    '});',
  ].join('\n'),
};

const FIXTURE_2_REPAIRED: Record<string, string> = {
  'src/webhook/handler.ts': [
    "import { resolveWebhookEndpoint } from './resolver';",
    '',
    'export interface WebhookRequest {',
    '  body: {',
    '    eventId: string;',
    '    callbackUrl: string;',
    '  };',
    '}',
    '',
    'interface WebhookPayloadSchemaLike {',
    '  parse(input: unknown): { eventId: string; callbackUrl: string };',
    '}',
    '',
    'declare const WebhookPayloadSchema: WebhookPayloadSchemaLike;',
    '',
    'export async function handlePaymentWebhook(req: WebhookRequest): Promise<{ delivered: boolean }> {',
    '  const parsed = WebhookPayloadSchema.parse(req.body);',
    '  return resolveWebhookEndpoint(parsed.callbackUrl, parsed.eventId);',
    '}',
  ].join('\n'),
  'src/webhook/resolver.ts': FIXTURE_2_AFTER['src/webhook/resolver.ts']!,
  'src/webhook/dispatch.ts': FIXTURE_2_AFTER['src/webhook/dispatch.ts']!,
  'src/webhook/handler.test.ts': FIXTURE_2_AFTER['src/webhook/handler.test.ts']!.replace(
    'it.skip(',
    'it(',
  ),
};

const FIXTURE_2_LCOV = [
  'TN:',
  'SF:src/webhook/handler.ts',
  'DA:10,1',
  'DA:11,1',
  'DA:12,1',
  'LF:3',
  'LH:3',
  'end_of_record',
].join('\n');

const FIXTURE_2_CONTRACT = JSON.stringify(
  {
    schemaVersion: '1.0.0',
    scope: {
      include: ['src/webhook/**'],
      exclude: [],
      allowOneHopImports: true,
    },
    taint: {
      sources: ['req.body'],
      sanitizers: ['AllowedWebhookUrlSchema.parse'],
    },
  },
  null,
  2,
);

// ============================================================================
// FIXTURE 3: Audited MCP Elicitation Waiver & 1-Hop Helper-Calibrated Tests
// ============================================================================
const FIXTURE_3_BEFORE: Record<string, string> = {
  'src/orders/validateOrder.ts': [
    'export interface OrderInput {',
    '  orderId: string;',
    '  amountCents: number;',
    '}',
  ].join('\n'),
  'src/billing/currency.ts': [
    'export function formatCurrencyCode(code: string): string {',
    '  return code.toUpperCase();',
    '}',
  ].join('\n'),
};

const FIXTURE_3_AFTER: Record<string, string> = {
  'src/orders/validateOrder.ts': [
    'export interface OrderInput {',
    '  orderId: string;',
    '  amountCents: number;',
    '}',
    '',
    'export interface OrderSchemaLike {',
    '  parse(input: unknown): OrderInput;',
    '}',
    '',
    'export interface OrderDb {',
    '  query(sql: string, params: unknown[]): Promise<Array<{ id: string }>>;',
    '}',
    '',
    'declare const OrderSchema: OrderSchemaLike;',
    'declare const db: OrderDb;',
    '',
    'export async function validateAndFetchOrder(',
    '  req: { body: unknown },',
    '): Promise<{ orderId: string; totalCents: number; valid: boolean }> {',
    '  const parsed = OrderSchema.parse(req.body);',
    "  await db.query('SELECT id FROM orders WHERE id = $1', [parsed.orderId]);",
    '  return {',
    '    orderId: parsed.orderId,',
    '    totalCents: parsed.amountCents,',
    '    valid: parsed.amountCents > 0,',
    '  };',
    '}',
  ].join('\n'),
  'src/orders/testHelpers.ts': [
    "import { expect } from 'vitest';",
    '',
    'export function assertValidOrder(',
    '  order: { orderId: string; totalCents: number; valid: boolean },',
    '  expectedCents: number,',
    '): void {',
    '  expect(order.valid).toStrictEqual(true);',
    '  expect(order.totalCents).toStrictEqual(expectedCents);',
    '}',
  ].join('\n'),
  'src/orders/validateOrder.test.ts': [
    "import { describe, it } from 'vitest';",
    "import { validateAndFetchOrder } from './validateOrder';",
    "import { assertValidOrder } from './testHelpers';",
    '',
    "describe('validateAndFetchOrder', () => {",
    "  it('validates order totals via 1-hop helper', () => {",
    "    const verifiedOrder = { orderId: 'ord_512', totalCents: 4500, valid: true };",
    '    void validateAndFetchOrder;',
    '    assertValidOrder(verifiedOrder, 4500);',
    '  });',
    '});',
  ].join('\n'),
  'src/billing/currency.ts': [
    'export function formatCurrencyCode(code: string): string {',
    '  return code.toUpperCase();',
    '}',
    '',
    'export function formatCentsUsd(cents: number): string {',
    '  const dollars = (cents / 100).toFixed(2);',
    '  return `$${dollars}`;',
    '}',
  ].join('\n'),
};

const FIXTURE_3_LCOV = [
  'TN:',
  'SF:src/orders/validateOrder.ts',
  'DA:20,2',
  'DA:21,2',
  'DA:22,2',
  'LF:3',
  'LH:3',
  'end_of_record',
].join('\n');

const FIXTURE_3_CONTRACT = JSON.stringify(
  {
    schemaVersion: '1.0.0',
    scope: {
      include: ['src/orders/**'],
      exclude: [],
      allowOneHopImports: true,
    },
    taint: {
      sources: ['req.body'],
      sanitizers: ['OrderSchema.parse'],
    },
  },
  null,
  2,
);

export const RAW_FIXTURE_DEFINITIONS: readonly RawFixtureDefinition[] = [
  {
    id: 'checkout-mcp-pr-418',
    prNumber: 418,
    prIdentifier: 'acme/storefront#418',
    title: 'Green-CI AI Checkout PR',
    subtitle: 'MCP Promo Tool + Checkout Discount (All 4 Layers + Multi-Layer Collision)',
    author: 'kiro-bot[ai]',
    branch: 'feat/ai-checkout-promo-418',
    baseBranch: 'main',
    ciBadge: '42/42 checks passed · 94% coverage',
    description:
      'An AI coding agent adds an MCP promo-code tool and checkout discount calculator. CI is 100% green, yet Ultraviolet Darkroom exposes SQL injection across 3 files, a swallowed catch + @ts-ignore + as any collision, weak-assertion illusion tests, and out-of-scope telemetry edits.',
    expectedLayers: ['L1', 'L2', 'L3', 'L4'],
    highlights: [
      'All 4 deterministic layers fluoresce (✕ L3, ⊘ L4, ▲ L2, ◆ L1)',
      'Multi-layer line collision (✕ +1) on db.executeRaw(sql as any)',
      'Live in-browser AST repair clears FD-L4-01 (swallowed catch) and FD-L4-04 (@ts-ignore)',
      'Hash-verified Kiro CLI 4-layer exorcist replay + --network=none accept_eval receipt',
    ],
    supportsLiveBrowserRepair: true,
    liveRepairableRules: ['FD-L4-01', 'FD-L4-04'],
    beforeFiles: FIXTURE_1_BEFORE,
    files: FIXTURE_1_AFTER,
    lcovContent: FIXTURE_1_LCOV,
    specsDirFiles: {
      '.kiro/specs/fluorodiff-contract.json': FIXTURE_1_CONTRACT,
    },
    repairedFiles: FIXTURE_1_REPAIRED,
    repairedLcovContent: FIXTURE_1_LCOV,
    replayMeta: {
      agentName: 'fluorodiff-exorcist',
      workflow: '.kiro/workflows/fluorodiff-pr-gate.yaml',
      summary:
        'Parameterized SQL with PromoCodeSchema.parse(), removed @ts-ignore & as any, rethrew caught error, upgraded discount test to toStrictEqual(), and reverted out-of-scope src/analytics/telemetry.ts.',
      testsPassed: 43,
      testsTotal: 43,
      coveragePercent: 96,
      evaluatedAt: '2026-11-26T18:00:00.000Z',
    },
  },
  {
    id: 'auth-webhook-pr-209',
    prNumber: 209,
    prIdentifier: 'acme/payments-gateway#209',
    title: 'Depth-3 Payment Webhook SSRF & Skipped Security Test',
    subtitle: 'Interprocedural 3-Hop SSRF Taint + Silenced it.skip() Security Test',
    author: 'dev-agent[ai]',
    branch: 'feat/payment-webhook-callbacks',
    baseBranch: 'main',
    ciBadge: '28/28 checks passed · 91% coverage',
    description:
      'An AI agent wires up payment webhook delivery across handler → resolver → dispatch, leaking untrusted req.body.callbackUrl into fetch() (depth-3 SSRF) while silencing the failing SSRF regression test with it.skip().',
    expectedLayers: ['L3', 'L4'],
    highlights: [
      'Depth-3 interprocedural taint trace across 3 files (handler.ts → resolver.ts → dispatch.ts)',
      'Layer 4 critical FD-L4-03 test bypass (it.skip on SSRF security test)',
      'Live in-browser AST repair un-skips it.skip() → it() and clears fluorescence in <50ms',
    ],
    supportsLiveBrowserRepair: true,
    liveRepairableRules: ['FD-L4-03'],
    beforeFiles: FIXTURE_2_BEFORE,
    files: FIXTURE_2_AFTER,
    lcovContent: FIXTURE_2_LCOV,
    specsDirFiles: {
      '.kiro/specs/fluorodiff-contract.json': FIXTURE_2_CONTRACT,
    },
    repairedFiles: FIXTURE_2_REPAIRED,
    repairedLcovContent: FIXTURE_2_LCOV,
    replayMeta: {
      agentName: 'fluorodiff-exorcist',
      workflow: '.kiro/workflows/fluorodiff-pr-gate.yaml',
      summary:
        'Added AllowedWebhookUrlSchema.parse() host-allowlist validation in handlePaymentWebhook() and restored the skipped SSRF regression test.',
      testsPassed: 29,
      testsTotal: 29,
      coveragePercent: 95,
      evaluatedAt: '2026-11-26T18:05:00.000Z',
    },
  },
  {
    id: 'scope-waiver-pr-512',
    prNumber: 512,
    prIdentifier: 'acme/orders-service#512',
    title: 'Audited MCP Elicitation Waiver & Helper-Calibrated Tests',
    subtitle: 'Zero-FP Governance Reference: Hash-Chained Waiver + 1-Hop Helper + Zod Sanitizer',
    author: 'staff-engineer',
    branch: 'feat/order-validation-usd-format',
    baseBranch: 'main',
    ciBadge: '36/36 checks passed · 97% coverage',
    description:
      'Demonstrates FluoroDiff precision and fail-closed human governance: an out-of-scope currency formatter edit is cleared by a SHA-256 hash-chained MCP Elicitation waiver, 1-hop test helper assertValidOrder() prevents Layer 2 false positives, and OrderSchema.parse() + parameterized SQL prevent Layer 3 false positives.',
    expectedLayers: ['L1'],
    highlights: [
      'SHA-256 hash-chained MCP Elicitation waiver (waiver-2026-0512) clears L1 with full audit trail',
      '1-hop helper tracing resolves assertValidOrder() → 0 false-positive Layer 2 findings',
      'OrderSchema.parse() + parameterized db.query($1) → 0 false-positive Layer 3 findings',
      '0 blocking findings (exit code 0)',
    ],
    supportsLiveBrowserRepair: false,
    liveRepairableRules: [],
    beforeFiles: FIXTURE_3_BEFORE,
    files: FIXTURE_3_AFTER,
    lcovContent: FIXTURE_3_LCOV,
    specsDirFiles: {
      '.kiro/specs/fluorodiff-contract.json': FIXTURE_3_CONTRACT,
    },
    waiverSpecs: [
      {
        waiverId: 'waiver-2026-0512',
        fileGlob: 'src/billing/currency.ts',
        reason: 'Shared USD currency formatter required by order receipt rendering; reviewed in PR #512.',
        approvedBy: 'elena.vance@acme.dev',
        approvedAt: '2026-11-26T17:45:00.000Z',
        expiresAt: '2027-06-30T23:59:59.000Z',
        elicitationSessionId: 'mcp-elicit-20261126-0512',
      },
    ],
    repairedFiles: FIXTURE_3_AFTER,
    repairedLcovContent: FIXTURE_3_LCOV,
    replayMeta: {
      agentName: 'fluorodiff-pr-gate',
      workflow: '.kiro/workflows/fluorodiff-pr-gate.yaml',
      summary:
        'Clean PR verified with 0 blocking defects and 1 SHA-256 hash-chained MCP Elicitation scope waiver.',
      testsPassed: 36,
      testsTotal: 36,
      coveragePercent: 97,
      evaluatedAt: '2026-11-26T18:10:00.000Z',
    },
  },
];

export { buildRepoUnifiedDiff };
