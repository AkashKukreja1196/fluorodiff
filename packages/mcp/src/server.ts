import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { FluoroReportSchema, normalizeRepoPath } from '@fluorodiff/core';
import { scanRepoForMcp } from './repo-scanner.js';
import {
  appendWaiverRecord,
  getConfiguredWaiverLogPath,
} from './waiver-store.js';

export const ScanPrFluorescenceInputSchema = z
  .object({
    repoPath: z.string().min(1).describe('Absolute path to the local git repository root.'),
    baseRef: z
      .string()
      .default('origin/main')
      .describe('Git base ref or commit SHA for the diff.'),
    headRef: z
      .string()
      .default('WORKTREE')
      .describe("Git head ref, commit SHA, or 'WORKTREE' for uncommitted changes."),
    contractPath: z
      .string()
      .default('.kiro/specs/fluorodiff-contract.json')
      .describe('Repo-relative path to the live .kiro/specs/ scope & taint contract.'),
    lcovPath: z
      .string()
      .optional()
      .describe('Optional repo-relative path to Vitest v8 lcov.info for Layer 2 analysis.'),
    mode: z
      .enum(['mode-a', 'mode-b'])
      .default('mode-a')
      .describe(
        "'mode-a' runs full 4-layer analysis (L1-L4); 'mode-b' runs static-only (L3-L4 + L1 if .kiro/specs/ exists, no LCOV).",
      ),
  })
  .strict();

export const ElicitScopeWaiverInputSchema = z
  .object({
    repoPath: z.string().min(1),
    prRef: z
      .string()
      .regex(/^[A-Za-z0-9._/-]+$/)
      .describe("PR number or branch ref (e.g. 'PR-42')."),
    featureSpecId: z.string().min(1),
    outOfScopeFiles: z.array(z.string().min(1)).min(1).max(20),
    agentJustification: z.string().min(10).max(500),
  })
  .strict();

export const ElicitScopeWaiverOutputSchema = z.object({
  status: z.enum(['approved', 'declined', 'cancelled', 'unsupported-client']),
  waiverId: z.string().nullable(),
  entryHash: z.string().nullable(),
  waiverLogPath: z.string(),
});

const ElicitationFormResponseSchema = z.object({
  reviewerHandle: z.string().min(2).max(64),
  decisionRationale: z.string().min(10).max(400),
  scopeLimit: z.enum(['this-pr-only', 'this-commit-only']).default('this-pr-only'),
  expiresInHours: z.coerce.number().int().min(1).max(168).default(24),
});

function isForbiddenWaiverTarget(filePath: string): boolean {
  const norm = normalizeRepoPath(filePath);
  return (
    norm === '.kiro' ||
    norm.startsWith('.kiro/') ||
    norm === '.git' ||
    norm.startsWith('.git/')
  );
}

export function createFluoroDiffMcpServer(): McpServer {
  const mcpServer = new McpServer({
    name: 'fluorodiff-mcp',
    version: '1.0.0',
  });

  mcpServer.registerTool(
    'scan_pr_fluorescence',
    {
      title: 'Scan PR Fluorescence (4-Layer Deterministic Analyzer)',
      description:
        'Deterministically scan a TypeScript/JavaScript git diff across all 4 FluoroDiff layers (L1 Scope Bloat, L2 Unasserted Coverage, L3 Bounded Taint, L4 Silent Failure) using a single TypeScript Compiler API program pass.',
      inputSchema: ScanPrFluorescenceInputSchema,
      outputSchema: FluoroReportSchema,
    },
    async (args) => {
      const report = await scanRepoForMcp({
        repoPath: args.repoPath,
        baseRef: args.baseRef,
        headRef: args.headRef,
        contractPath: args.contractPath,
        lcovPath: args.lcovPath,
        mode: args.mode,
      });

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(report),
          },
        ],
        structuredContent: report,
      };
    },
  );

  mcpServer.registerTool(
    'elicit_scope_waiver',
    {
      title: 'Elicit Audited Scope Waiver (MCP Elicitation Form Mode)',
      description:
        'Request an audited human-in-the-loop scope waiver for Layer 1 (◆ Out-of-Scope Bloat) findings via MCP Elicitation Form Mode. Writes a SHA-256 hash-chained audit record to .kiro/specs/waivers.jsonl only upon human acceptance.',
      inputSchema: ElicitScopeWaiverInputSchema,
      outputSchema: ElicitScopeWaiverOutputSchema,
    },
    async (args) => {
      // Never permit waiving protected governance paths (.kiro/** or .git/**).
      const forbidden = args.outOfScopeFiles.filter(isForbiddenWaiverTarget);
      if (forbidden.length > 0) {
        throw new Error(
          `Cannot elicit scope waiver for protected governance files: ${forbidden.join(', ')}`,
        );
      }

      // Fail-closed: if the connected MCP client does not support Elicitation Form Mode,
      // return `unsupported-client` and NEVER write a waiver.
      const clientCaps = mcpServer.server.getClientCapabilities();
      if (!clientCaps?.elicitation) {
        const result = {
          status: 'unsupported-client' as const,
          waiverId: null,
          entryHash: null,
          waiverLogPath: getConfiguredWaiverLogPath(),
        };
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result) }],
          structuredContent: result,
        };
      }

      const elicitResult = await mcpServer.server.elicitInput({
        mode: 'form',
        message: [
          'FluoroDiff Layer 1 (◆) detected edits outside the active .kiro/specs/ boundary. Approve a scoped, audited waiver?',
          `PR: ${args.prRef} | Spec: ${args.featureSpecId}`,
          `Files: ${args.outOfScopeFiles.join(', ')}`,
          `Agent justification: ${args.agentJustification}`,
        ].join('\n'),
        requestedSchema: {
          type: 'object',
          required: ['reviewerHandle', 'decisionRationale', 'scopeLimit', 'expiresInHours'],
          properties: {
            reviewerHandle: {
              type: 'string',
              title: 'Reviewer GitHub Handle',
              minLength: 2,
              maxLength: 64,
            },
            decisionRationale: {
              type: 'string',
              title: 'Human Audit Rationale',
              minLength: 10,
              maxLength: 400,
            },
            scopeLimit: {
              type: 'string',
              title: 'Waiver Scope',
              enum: ['this-pr-only', 'this-commit-only'],
              default: 'this-pr-only',
            },
            expiresInHours: {
              type: 'integer',
              title: 'Expiration Window (Hours)',
              minimum: 1,
              maximum: 168,
              default: 24,
            },
          },
        },
      });

      if (elicitResult.action === 'decline') {
        const result = {
          status: 'declined' as const,
          waiverId: null,
          entryHash: null,
          waiverLogPath: getConfiguredWaiverLogPath(),
        };
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result) }],
          structuredContent: result,
        };
      }

      if (elicitResult.action === 'cancel') {
        const result = {
          status: 'cancelled' as const,
          waiverId: null,
          entryHash: null,
          waiverLogPath: getConfiguredWaiverLogPath(),
        };
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result) }],
          structuredContent: result,
        };
      }

      const formData = ElicitationFormResponseSchema.parse(elicitResult.content ?? {});
      const normalizedFiles = args.outOfScopeFiles.map(normalizeRepoPath);

      const record = appendWaiverRecord(args.repoPath, {
        prRef: args.prRef,
        featureSpecId: args.featureSpecId,
        files: normalizedFiles,
        reviewerHandle: formData.reviewerHandle,
        decisionRationale: formData.decisionRationale,
        scopeLimit: formData.scopeLimit,
        expiresInHours: formData.expiresInHours,
      });

      const result = {
        status: 'approved' as const,
        waiverId: record.waiverId,
        entryHash: record.entryHash,
        waiverLogPath: getConfiguredWaiverLogPath(),
      };

      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        structuredContent: result,
      };
    },
  );

  return mcpServer;
}
