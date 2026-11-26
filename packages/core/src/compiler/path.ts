/**
 * Pure POSIX path helpers (ZERO node:path imports) for browser + Node parity.
 */

export function normalizeRepoPath(rawPath: string): string {
  const unified = rawPath.replace(/\\/g, '/').trim();
  const stripped = unified.replace(/^(\.\/)+/, '').replace(/^\/+/, '');
  const parts = stripped.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') {
        stack.pop();
      }
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

export function dirnamePosix(filePath: string): string {
  const norm = normalizeRepoPath(filePath);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

export function joinPosix(...segments: string[]): string {
  const joined = segments.filter((s) => s.length > 0).join('/');
  return normalizeRepoPath(joined);
}

export function resolveRelativePosix(fromFile: string, specifier: string): string {
  const dir = dirnamePosix(fromFile);
  return dir ? joinPosix(dir, specifier) : normalizeRepoPath(specifier);
}

const TS_JS_EXT_RE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i;
const TEST_FILE_RE = /(?:^|\/)(?:__tests__\/.*|[^/]+\.(?:test|spec)\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs))$/i;

export function isTypeScriptOrJsFile(filePath: string): boolean {
  return TS_JS_EXT_RE.test(filePath);
}

export function isTestFile(filePath: string): boolean {
  return TEST_FILE_RE.test(normalizeRepoPath(filePath));
}
