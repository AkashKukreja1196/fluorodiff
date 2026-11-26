#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createFluoroDiffMcpServer } from './server.js';

export * from './server.js';
export * from './repo-scanner.js';
export * from './waiver-store.js';

export async function startStdioMcpServer(): Promise<void> {
  const server = createFluoroDiffMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  startStdioMcpServer().catch((err) => {
    process.stderr.write(`fluorodiff-mcp fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
