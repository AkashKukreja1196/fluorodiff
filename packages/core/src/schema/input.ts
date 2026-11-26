import { z } from 'zod';

export const ScopeWaiverRecordSchema = z.object({
  waiverId: z.string().min(1),
  fileGlob: z.string().min(1),
  reason: z.string().min(5).max(500),
  approvedBy: z.string().min(1),
  approvedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime().optional(),
  diffSha256: z.string().regex(/^[a-f0-9]{64}$/),
  elicitationSessionId: z.string().min(1),
  prevHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  entryHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type ScopeWaiverRecord = z.infer<typeof ScopeWaiverRecordSchema>;

export const AnalysisLimitsSchema = z.object({
  maxFiles: z.number().int().min(1).max(500).default(25),
  maxFileBytes: z.number().int().min(1024).max(2_000_000).default(524_288),
  maxTaintDepth: z.number().int().min(1).max(3).default(3),
  timeoutMs: z.number().int().min(500).max(60_000).default(15_000),
});
export type AnalysisLimits = z.infer<typeof AnalysisLimitsSchema>;

export const FullRepoAnalyzeInputSchema = z.object({
  mode: z.enum(['mode-a', 'mode-b']),
  repoRoot: z.string().optional(),
  prIdentifier: z.string().default('local-working-tree'),
  diffText: z.string(),
  /** Virtual file map (POSIX repo-relative path -> UTF-8 source). Required for all changed TS/JS files. */
  files: z.record(z.string(), z.string()),
  /** Contents of .kiro/specs/** files (POSIX repo-relative path -> UTF-8 markdown/yaml/json). */
  specsDirFiles: z.record(z.string(), z.string()).default({}),
  /** Raw Vitest v8 LCOV text (Mode A). Omit in Mode B. */
  lcovContent: z.string().optional(),
  /** Audited human waivers produced via MCP Elicitation Form Mode. */
  waivers: z.array(ScopeWaiverRecordSchema).default([]),
  /**
   * Explicitly tracks policy/governance files touched in the PR (.kiro/**, tsconfig*.json,
   * vitest.config.*, eslint*, package.json). Auto-populated from diffText if omitted, or
   * passed directly by Kiro CLI V3 PreToolUse / SubagentStop hooks.
   */
  policyFilesModified: z.array(z.string()).optional(),
  /** Optional tsconfig compilerOptions subset (JSON-serializable). */
  compilerOptions: z.record(z.string(), z.unknown()).optional(),
  limits: AnalysisLimitsSchema.optional(),
});
export type FullRepoAnalyzeInput = z.input<typeof FullRepoAnalyzeInputSchema>;
export type ParsedFullRepoAnalyzeInput = z.infer<typeof FullRepoAnalyzeInputSchema>;
