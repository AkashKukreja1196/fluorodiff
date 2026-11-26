import { z } from 'zod';
import { GlyphSchema, LayerIdSchema } from './tokens.js';

export const TaintHopSchema = z.object({
  kind: z.enum(['source', 'transform', 'sink']),
  file: z.string(),
  line: z.number().int().min(1),
  column: z.number().int().min(1),
  symbol: z.string(),
  snippet: z.string().max(240),
  depth: z.number().int().min(0).max(3),
});
export type TaintHop = z.infer<typeof TaintHopSchema>;

export const CoverageMetaSchema = z.object({
  lcovHits: z.number().int().min(0),
  strongAssertions: z.number().int().min(0),
  weakAssertions: z.number().int().min(0),
  helperAssertionsResolved: z.number().int().min(0),
  mockDensityRatio: z.number().min(0),
  testFiles: z.array(z.string()),
});
export type CoverageMeta = z.infer<typeof CoverageMetaSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  layer: LayerIdSchema,
  glyph: GlyphSchema,
  ruleId: z.string(),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  confidence: z.enum(['high', 'medium']),
  file: z.string(),
  line: z.number().int().min(1),
  endLine: z.number().int().min(1),
  column: z.number().int().min(1),
  title: z.string(),
  message: z.string(),
  remediation: z.string(),
  waived: z.boolean().default(false),
  waiverId: z.string().optional(),
  autoRepairableInBrowser: z.boolean().default(false),
  taintTrace: z.array(TaintHopSchema).min(2).max(5).optional(),
  coverageMeta: CoverageMetaSchema.optional(),
});
export type Finding = z.infer<typeof FindingSchema>;

export const LayerAvailabilitySchema = z.object({
  status: z.enum(['active', 'degraded', 'unavailable']),
  reason: z.string(),
});
export type LayerAvailability = z.infer<typeof LayerAvailabilitySchema>;

export const LineStackEntrySchema = z.object({
  file: z.string(),
  line: z.number().int().min(1),
  primaryFindingId: z.string(),
  primaryLayer: LayerIdSchema,
  primaryGlyph: GlyphSchema,
  allFindingIds: z.array(z.string()).min(1),
});
export type LineStackEntry = z.infer<typeof LineStackEntrySchema>;

export const WaivedAuditEntrySchema = z.object({
  waiverId: z.string(),
  file: z.string(),
  approvedBy: z.string(),
  reason: z.string(),
  elicitationSessionId: z.string(),
});
export type WaivedAuditEntry = z.infer<typeof WaivedAuditEntrySchema>;

export const FluoroReportSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  mode: z.enum(['mode-a', 'mode-b']),
  prIdentifier: z.string(),
  diffSha256: z.string().regex(/^[a-f0-9]{64}$/),
  reportHash: z.string().regex(/^[a-f0-9]{64}$/),
  durationMs: z.number().min(0),
  truncated: z.boolean().default(false),
  truncatedReason: z.string().optional(),
  policyAlert: z.object({
    tampered: z.boolean(),
    files: z.array(z.string()),
    blockedByDefault: z.boolean(),
  }),
  layerAvailability: z.object({
    L1: LayerAvailabilitySchema,
    L2: LayerAvailabilitySchema,
    L3: LayerAvailabilitySchema,
    L4: LayerAvailabilitySchema,
  }),
  summary: z.object({
    totalBlocking: z.number().int().min(0),
    totalWaived: z.number().int().min(0),
    byLayer: z.object({
      L1: z.number().int().min(0),
      L2: z.number().int().min(0),
      L3: z.number().int().min(0),
      L4: z.number().int().min(0),
    }),
    filesAnalyzed: z.number().int().min(0),
  }),
  findings: z.array(FindingSchema),
  lineStacks: z.array(LineStackEntrySchema),
  waivedAuditLog: z.array(WaivedAuditEntrySchema),
});
export type FluoroReport = z.infer<typeof FluoroReportSchema>;
