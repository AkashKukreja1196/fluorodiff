#!/usr/bin/env node
/**
 * Zero-dependency validator for FluoroDiff's committed root /.kiro/ surfaces:
 * - .kiro/specs/fluorodiff-contract.json (structure & required sections)
 * - .kiro/specs/waivers.jsonl (append-only SHA-256 hash-chain integrity)
 * - .kiro/agents/fluorodiff-exorcist.json (file-only, zero-shell enforcement)
 * - .kiro/hooks/{on-save-schema-validate.kiro.hook,cli-hooks.json}
 * - .kiro/powers/fluorodiff/{plugin.json,mcp.json} & .kiro/settings/mcp.json (no hardcoded secrets)
 * - .kiro/workflows/fluorodiff-pr-gate.yaml (no forbidden kiro-cli flags)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = process.cwd();
const GENESIS_PREV_HASH = '0'.repeat(64);
const FORBIDDEN_AGENT_TOOLS = new Set(['execute_bash', 'shell', 'use_aws', 'bash', 'terminal']);
const FORBIDDEN_CLI_FLAGS = [
  '--headless',
  '--auto-approve',
  '--no-shell',
  '--max-turns',
  '--json-output',
  '--yolo',
];
const SECRET_PATTERNS = [
  /(?:A3T[A-Z0-9]|AKIA|ASIA)[A-Z0-9]{16}/,
  /(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82})/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /(?:sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk_live_[A-Za-z0-9]{24,})/,
];

const errors = [];

function fail(msg) {
  errors.push(msg);
}

function readJson(relPath) {
  const fullPath = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing required file: ${relPath}`);
    return null;
  }
  const raw = fs.readFileSync(fullPath, 'utf8');
  for (const re of SECRET_PATTERNS) {
    if (re.test(raw)) {
      fail(`Hardcoded secret pattern detected in ${relPath}`);
    }
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    fail(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

function canonicalWaiverHash(record) {
  const { entryHash: _ignored, ...rest } = record;
  const sortedKeys = Object.keys(rest).sort();
  const canonical = {};
  for (const k of sortedKeys) {
    canonical[k] = rest[k];
  }
  const digest = crypto
    .createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex');
  return `sha256:${digest}`;
}

function validateContract() {
  const contract = readJson('.kiro/specs/fluorodiff-contract.json');
  if (!contract) return;
  if (contract.version !== '1.0.0') fail('fluorodiff-contract.json: version must be "1.0.0"');
  if (!contract.scopeRules || !Array.isArray(contract.scopeRules.features)) {
    fail('fluorodiff-contract.json: scopeRules.features must be an array');
  }
  if (!Array.isArray(contract.scopeRules?.protectedGlobs) || !contract.scopeRules.protectedGlobs.includes('.kiro/**')) {
    fail('fluorodiff-contract.json: scopeRules.protectedGlobs must include ".kiro/**"');
  }
  if (!contract.taintContract || contract.taintContract.maxCallDepth > 3) {
    fail('fluorodiff-contract.json: taintContract.maxCallDepth must be <= 3');
  }
  if (!Array.isArray(contract.taintContract?.sources) || !Array.isArray(contract.taintContract?.sinks)) {
    fail('fluorodiff-contract.json: taintContract.sources and sinks must be arrays');
  }
}

function validateWaivers() {
  const relPath = '.kiro/specs/waivers.jsonl';
  const fullPath = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing required file: ${relPath}`);
    return;
  }
  const lines = fs
    .readFileSync(fullPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let expectedPrevHash = GENESIS_PREV_HASH;
  lines.forEach((line, idx) => {
    let record;
    try {
      record = JSON.parse(line);
    } catch (err) {
      fail(`${relPath}:${idx + 1}: invalid JSON (${err.message})`);
      return;
    }
    const required = [
      'waiverId',
      'timestamp',
      'prRef',
      'featureSpecId',
      'files',
      'reviewerHandle',
      'decisionRationale',
      'scopeLimit',
      'expiresAt',
      'prevHash',
      'entryHash',
    ];
    for (const field of required) {
      if (record[field] === undefined || record[field] === null) {
        fail(`${relPath}:${idx + 1}: missing required field "${field}"`);
      }
    }
    if (record.prevHash !== expectedPrevHash) {
      fail(
        `${relPath}:${idx + 1}: broken hash chain (expected prevHash=${expectedPrevHash}, got ${record.prevHash})`,
      );
    }
    const computed = canonicalWaiverHash(record);
    if (record.entryHash !== computed) {
      fail(
        `${relPath}:${idx + 1}: invalid entryHash (expected ${computed}, got ${record.entryHash})`,
      );
    }
    expectedPrevHash = record.entryHash.replace(/^sha256:/, '');
  });
}

function validateAgent() {
  const agent = readJson('.kiro/agents/fluorodiff-exorcist.json');
  if (!agent) return;
  const tools = [...(agent.tools || []), ...(agent.allowedTools || [])];
  for (const t of tools) {
    if (FORBIDDEN_AGENT_TOOLS.has(t)) {
      fail(`fluorodiff-exorcist.json: forbidden shell/network tool "${t}" detected`);
    }
  }
  const denied = agent.toolsSettings?.fs_write?.deniedPaths || [];
  if (!denied.includes('.kiro/**') || !denied.includes('.git/**')) {
    fail('fluorodiff-exorcist.json: fs_write.deniedPaths must include ".kiro/**" and ".git/**"');
  }
}

function validateHooksAndPowers() {
  readJson('.kiro/hooks/on-save-schema-validate.kiro.hook');
  const cliHooks = readJson('.kiro/hooks/cli-hooks.json');
  if (cliHooks && cliHooks.version !== '3.0') {
    fail('.kiro/hooks/cli-hooks.json: version must be "3.0"');
  }
  const plugin = readJson('.kiro/powers/fluorodiff/plugin.json');
  if (plugin && plugin.schemaVersion !== '1.0.0') {
    fail('.kiro/powers/fluorodiff/plugin.json: schemaVersion must be "1.0.0"');
  }
  readJson('.kiro/powers/fluorodiff/mcp.json');
  readJson('.kiro/settings/mcp.json');
}

function validateWorkflow() {
  const relPath = '.kiro/workflows/fluorodiff-pr-gate.yaml';
  const fullPath = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing required file: ${relPath}`);
    return;
  }
  const raw = fs.readFileSync(fullPath, 'utf8');
  for (const flag of FORBIDDEN_CLI_FLAGS) {
    if (raw.includes(flag)) {
      fail(`${relPath}: contains forbidden kiro-cli flag "${flag}"`);
    }
  }
  for (const re of SECRET_PATTERNS) {
    if (re.test(raw)) {
      fail(`Hardcoded secret pattern detected in ${relPath}`);
    }
  }
  if (!raw.includes('fresh_context: true')) {
    fail(`${relPath}: workflow steps must declare fresh_context: true`);
  }
}

validateContract();
validateWaivers();
validateAgent();
validateHooksAndPowers();
validateWorkflow();

if (errors.length > 0) {
  process.stderr.write('Kiro schema validation FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n') + '\n');
  process.exit(1);
}

process.stdout.write('Kiro schema validation PASSED (contract, waivers hash-chain, agent, hooks, power, workflow).\n');
process.exit(0);
