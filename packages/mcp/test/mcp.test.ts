import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { FluoroReportSchema } from '@fluorodiff/core';
import {
  createFluoroDiffMcpServer,
  readAndVerifyWaiverLog,
  WAIVER_LOG_REL_PATH,
} from '../src/index.js';

const tempDirs: string[] = [];

function createTempGitRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluorodiff-mcp-test-'));
  tempDirs.push(dir);
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@fluorodiff.dev'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'FluoroDiff Test'], { cwd: dir, stdio: 'ignore' });

  fs.mkdirSync(path.join(dir, '.kiro', 'specs'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, '.kiro', 'specs', 'fluorodiff-contract.json'),
    JSON.stringify(
      {
        version: '1.0.0',
        scopeRules: {
          maxImportHops: 1,
          protectedGlobs: ['.kiro/**', '.git/**'],
          features: [
            {
              id: 'checkout-feature',
              allowedGlobs: ['src/checkout/**/*.ts'],
            },
          ],
        },
      },
      null,
      2,
    ),
    'utf8',
  );

  fs.mkdirSync(path.join(dir, 'src', 'checkout'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'src', 'billing'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'src', 'checkout', 'cart.ts'),
    'export function total(prices: number[]): number {\n  return prices.reduce((a, b) => a + b, 0);\n}\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(dir, 'src', 'billing', 'invoice.ts'),
    'export function formatInvoice(id: string): string {\n  return `INV-${id}`;\n}\n',
    'utf8',
  );

  execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('@fluorodiff/mcp server integration', () => {
  it('exposes scan_pr_fluorescence returning a valid FluoroReport v1.0.0', async () => {
    const repo = createTempGitRepo();
    // Introduce an L1 out-of-scope edit in src/billing/invoice.ts and an L4 swallowed catch in src/checkout/cart.ts
    fs.writeFileSync(
      path.join(repo, 'src', 'checkout', 'cart.ts'),
      'export function total(prices: number[]): number {\n  try {\n    return prices.reduce((a, b) => a + b, 0);\n  } catch {}\n  return 0;\n}\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(repo, 'src', 'billing', 'invoice.ts'),
      'export function formatInvoice(id: string): string {\n  return `INVOICE-${id}`;\n}\n',
      'utf8',
    );

    const mcpServer = createFluoroDiffMcpServer();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([mcpServer.connect(serverTransport), client.connect(clientTransport)]);

    const toolsList = await client.listTools();
    const names = toolsList.tools.map((t) => t.name).sort();
    expect(names).toEqual(['elicit_scope_waiver', 'scan_pr_fluorescence']);

    const callResult = await client.callTool({
      name: 'scan_pr_fluorescence',
      arguments: {
        repoPath: repo,
        baseRef: 'HEAD',
        headRef: 'WORKTREE',
        mode: 'mode-a',
      },
    });

    expect(callResult.isError).toBeFalsy();
    const report = FluoroReportSchema.parse(callResult.structuredContent);
    expect(report.schemaVersion).toBe('1.0.0');
    expect(report.findings.some((f) => f.layer === 'L1' && f.file === 'src/billing/invoice.ts')).toBe(true);
    expect(report.findings.some((f) => f.layer === 'L4' && f.ruleId === 'FD-L4-01')).toBe(true);

    await client.close();
    await mcpServer.close();
  });

  it('elicit_scope_waiver fails closed on unsupported clients (never writes waivers.jsonl)', async () => {
    const repo = createTempGitRepo();
    const mcpServer = createFluoroDiffMcpServer();
    // Client WITHOUT elicitation capability
    const client = new Client({ name: 'headless-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([mcpServer.connect(serverTransport), client.connect(clientTransport)]);

    const callResult = await client.callTool({
      name: 'elicit_scope_waiver',
      arguments: {
        repoPath: repo,
        prRef: 'PR-42',
        featureSpecId: 'checkout-feature',
        outOfScopeFiles: ['src/billing/invoice.ts'],
        agentJustification: 'Shared billing type needed for checkout cart total formatting.',
      },
    });

    expect(callResult.isError).toBeFalsy();
    expect(callResult.structuredContent).toEqual({
      status: 'unsupported-client',
      waiverId: null,
      entryHash: null,
      waiverLogPath: WAIVER_LOG_REL_PATH,
    });
    expect(fs.existsSync(path.join(repo, WAIVER_LOG_REL_PATH))).toBe(false);

    await client.close();
    await mcpServer.close();
  });

  it('elicit_scope_waiver writes SHA-256 hash-chained records on human accept and handles decline/cancel', async () => {
    const repo = createTempGitRepo();
    const mcpServer = createFluoroDiffMcpServer();
    const client = new Client(
      { name: 'kiro-ide-client', version: '1.0.0' },
      { capabilities: { elicitation: {} } },
    );
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    let nextAction: 'accept' | 'decline' | 'cancel' = 'accept';
    client.setRequestHandler(ElicitRequestSchema, async () => {
      if (nextAction === 'decline') {
        return { action: 'decline' as const };
      }
      if (nextAction === 'cancel') {
        return { action: 'cancel' as const };
      }
      return {
        action: 'accept' as const,
        content: {
          reviewerHandle: '@akash',
          decisionRationale: 'Approved shared billing invoice helper for checkout PR.',
          scopeLimit: 'this-pr-only',
          expiresInHours: 24,
        },
      };
    });

    await Promise.all([mcpServer.connect(serverTransport), client.connect(clientTransport)]);

    // 1. Accept #1 -> writes genesis-chained record
    const first = await client.callTool({
      name: 'elicit_scope_waiver',
      arguments: {
        repoPath: repo,
        prRef: 'PR-42',
        featureSpecId: 'checkout-feature',
        outOfScopeFiles: ['src/billing/invoice.ts'],
        agentJustification: 'Shared billing helper required by checkout cart.',
      },
    });
    const firstOut = first.structuredContent as {
      status: string;
      waiverId: string;
      entryHash: string;
    };
    expect(firstOut.status).toBe('approved');
    expect(firstOut.waiverId).toMatch(/^wvr_[A-F0-9]{12}$/);
    expect(firstOut.entryHash).toMatch(/^sha256:[a-f0-9]{64}$/);

    // 2. Accept #2 -> chains prevHash to entry #1's hash
    const second = await client.callTool({
      name: 'elicit_scope_waiver',
      arguments: {
        repoPath: repo,
        prRef: 'PR-43',
        featureSpecId: 'checkout-feature',
        outOfScopeFiles: ['src/billing/invoice.ts'],
        agentJustification: 'Follow-up formatting adjustment in billing invoice helper.',
      },
    });
    const secondOut = second.structuredContent as { status: string; entryHash: string };
    expect(secondOut.status).toBe('approved');

    const verification = readAndVerifyWaiverLog(repo);
    expect(verification.valid).toBe(true);
    expect(verification.entries).toHaveLength(2);
    expect(verification.entries[1]!.prevHash).toBe(firstOut.entryHash.replace(/^sha256:/, ''));

    // 3. Decline -> no new entry written
    nextAction = 'decline';
    const declined = await client.callTool({
      name: 'elicit_scope_waiver',
      arguments: {
        repoPath: repo,
        prRef: 'PR-44',
        featureSpecId: 'checkout-feature',
        outOfScopeFiles: ['src/billing/invoice.ts'],
        agentJustification: 'Testing human decline flow for waiver.',
      },
    });
    expect((declined.structuredContent as { status: string }).status).toBe('declined');
    expect(readAndVerifyWaiverLog(repo).entries).toHaveLength(2);

    // 4. Cancel -> no new entry written
    nextAction = 'cancel';
    const cancelled = await client.callTool({
      name: 'elicit_scope_waiver',
      arguments: {
        repoPath: repo,
        prRef: 'PR-45',
        featureSpecId: 'checkout-feature',
        outOfScopeFiles: ['src/billing/invoice.ts'],
        agentJustification: 'Testing human cancel flow for waiver.',
      },
    });
    expect((cancelled.structuredContent as { status: string }).status).toBe('cancelled');
    expect(readAndVerifyWaiverLog(repo).entries).toHaveLength(2);

    // 5. End-to-end regression: commit the elicited waiver, edit out-of-scope `src/billing/invoice.ts`,
    // and verify `scan_pr_fluorescence` waives L1 (`totalBlocking=0, totalWaived=1`).
    execFileSync('git', ['add', WAIVER_LOG_REL_PATH], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'commit elicited waiver'], { cwd: repo, stdio: 'ignore' });
    fs.writeFileSync(
      path.join(repo, 'src', 'billing', 'invoice.ts'),
      'export function formatInvoice(id: string): string {\n  return `WAIVED-INV-${id}`;\n}\n',
      'utf8',
    );
    const scanned = await client.callTool({
      name: 'scan_pr_fluorescence',
      arguments: {
        repoPath: repo,
        baseRef: 'HEAD',
        headRef: 'WORKTREE',
        mode: 'mode-a',
      },
    });
    const report = FluoroReportSchema.parse(scanned.structuredContent);
    expect(report.summary.totalBlocking).toBe(0);
    expect(report.summary.totalWaived).toBe(1);
    expect(report.waivedAuditLog.some((w) => w.file === 'src/billing/invoice.ts')).toBe(true);

    await client.close();
    await mcpServer.close();
  });

  it('honors FLUORODIFF_WAIVER_LOG_PATH for both elicit_scope_waiver writing and scan_pr_fluorescence reading', async () => {
    const repo = createTempGitRepo();
    const customRelPath = 'custom-audit/waivers.jsonl';
    const prevEnv = process.env['FLUORODIFF_WAIVER_LOG_PATH'];
    process.env['FLUORODIFF_WAIVER_LOG_PATH'] = customRelPath;

    const mcpServer = createFluoroDiffMcpServer();
    const client = new Client(
      { name: 'kiro-ide-client', version: '1.0.0' },
      { capabilities: { elicitation: {} } },
    );
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    client.setRequestHandler(ElicitRequestSchema, async () => ({
      action: 'accept' as const,
      content: {
        reviewerHandle: '@akash',
        decisionRationale: 'Approved via FLUORODIFF_WAIVER_LOG_PATH env override.',
        scopeLimit: 'this-pr-only',
        expiresInHours: 24,
      },
    }));

    try {
      await Promise.all([mcpServer.connect(serverTransport), client.connect(clientTransport)]);

      const elicitRes = await client.callTool({
        name: 'elicit_scope_waiver',
        arguments: {
          repoPath: repo,
          prRef: 'PR-77',
          featureSpecId: 'checkout-feature',
          outOfScopeFiles: ['src/billing/invoice.ts'],
          agentJustification: 'Shared billing invoice helper needed for checkout.',
        },
      });
      const out = elicitRes.structuredContent as {
        status: string;
        waiverLogPath: string;
      };
      expect(out.status).toBe('approved');
      expect(out.waiverLogPath).toBe(customRelPath);
      expect(fs.existsSync(path.join(repo, customRelPath))).toBe(true);
      expect(fs.existsSync(path.join(repo, WAIVER_LOG_REL_PATH))).toBe(false);

      const verifyRes = readAndVerifyWaiverLog(repo);
      expect(verifyRes.valid).toBe(true);
      expect(verifyRes.entries).toHaveLength(1);

      fs.writeFileSync(
        path.join(repo, 'src', 'billing', 'invoice.ts'),
        'export function formatInvoice(id: string): string {\n  return `ENV-WAIVED-${id}`;\n}\n',
        'utf8',
      );
      const scanned = await client.callTool({
        name: 'scan_pr_fluorescence',
        arguments: {
          repoPath: repo,
          baseRef: 'HEAD',
          headRef: 'WORKTREE',
          mode: 'mode-a',
        },
      });
      const report = FluoroReportSchema.parse(scanned.structuredContent);
      expect(report.summary.totalBlocking).toBe(0);
      expect(report.summary.totalWaived).toBe(1);
    } finally {
      await client.close();
      await mcpServer.close();
      if (prevEnv === undefined) {
        delete process.env['FLUORODIFF_WAIVER_LOG_PATH'];
      } else {
        process.env['FLUORODIFF_WAIVER_LOG_PATH'] = prevEnv;
      }
    }
  });
});
