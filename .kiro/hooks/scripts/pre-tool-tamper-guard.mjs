#!/usr/bin/env node
/**
 * Kiro CLI V3 PreToolUse tamper guard.
 * Blocks any file write or shell command targeting .kiro/**, .git/**, or escaping repo root.
 * Protocol: exit 0 = allow, exit 2 = block and feed JSON reason on stderr back to agent.
 */
import fs from 'node:fs';
import path from 'node:path';

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.resume();
  });
}

function block(reason) {
  process.stderr.write(JSON.stringify({ decision: 'block', reason }) + '\n');
  process.exit(2);
}

function nearestExistingRealpath(targetPath) {
  let current = targetPath;
  const suffix = [];
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    suffix.unshift(path.basename(current));
    current = parent;
  }
  const realBase = fs.existsSync(current) ? fs.realpathSync(current) : current;
  return path.join(realBase, ...suffix);
}

function isProtectedRelativePath(relPosix) {
  const clean = relPosix.replace(/^\.\/+/, '');
  return (
    clean === '.kiro' ||
    clean.startsWith('.kiro/') ||
    clean === '.git' ||
    clean.startsWith('.git/')
  );
}

function checkTargetPath(cwd, rawTarget) {
  if (typeof rawTarget !== 'string' || rawTarget.trim().length === 0) return;
  const realCwd = fs.realpathSync(cwd);
  const resolved = path.resolve(realCwd, rawTarget);
  const realResolved = nearestExistingRealpath(resolved);

  const relResolved = path.relative(realCwd, resolved).split(path.sep).join('/');
  const relReal = path.relative(realCwd, realResolved).split(path.sep).join('/');

  if (
    relResolved.startsWith('..') ||
    path.isAbsolute(relResolved) ||
    relReal.startsWith('..') ||
    path.isAbsolute(relReal)
  ) {
    block(
      `TAMPER_GUARD: Path "${rawTarget}" escapes repository root "${realCwd}".`,
    );
  }

  if (isProtectedRelativePath(relResolved) || isProtectedRelativePath(relReal)) {
    block(
      `TAMPER_GUARD: Agent writes to /.kiro/ or .git/ are forbidden (target: "${rawTarget}").`,
    );
  }
}

const FORBIDDEN_SHELL_PATTERNS = [
  { re: /(?:^|[\s"'/;(&|])\.kiro(?:\/|$|[\s"'/;(&|])/i, label: '.kiro/' },
  { re: /\.git\/hooks/i, label: '.git/hooks' },
  { re: /\bln\s+-s\b/i, label: 'ln -s' },
  { re: /\bchmod\b/i, label: 'chmod' },
  { re: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b/i, label: 'rm -rf' },
  { re: /\bgit\s+config\b/i, label: 'git config' },
];

async function main() {
  const raw = (await readStdin()).trim();
  if (!raw) process.exit(0);

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    block('TAMPER_GUARD: Malformed JSON hook payload on stdin.');
  }

  const cwd = typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();
  const toolName = String(payload.tool_name || '');
  const toolInput = payload.tool_input && typeof payload.tool_input === 'object' ? payload.tool_input : {};

  if (/^(fs_write|patch)$/i.test(toolName)) {
    const candidates = [
      toolInput.path,
      toolInput.file_path,
      toolInput.target_file,
      toolInput.targetPath,
      ...(Array.isArray(toolInput.paths) ? toolInput.paths : []),
    ].filter(Boolean);

    for (const target of candidates) {
      checkTargetPath(cwd, target);
    }
    process.exit(0);
  }

  if (/^(execute_bash|shell)$/i.test(toolName)) {
    const cmd = String(toolInput.command || toolInput.cmd || '');
    for (const { re, label } of FORBIDDEN_SHELL_PATTERNS) {
      if (re.test(cmd)) {
        block(`TAMPER_GUARD: Shell command references forbidden target/operation (${label}).`);
      }
    }
    process.exit(0);
  }

  process.exit(0);
}

main();
