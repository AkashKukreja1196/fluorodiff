import picomatch from 'picomatch';
import type { DiffIndex } from './diff.js';
import { normalizeRepoPath } from './path.js';

export const DEFAULT_PROTECTED_POLICY_GLOBS: readonly string[] = [
  '.kiro/**',
  'tsconfig*.json',
  '**/tsconfig*.json',
  'vitest.config.*',
  'eslint.config.*',
  '.eslintrc*',
  'biome.json',
  'stryker.config.*',
  'package.json',
];

export interface PolicyDetectionResult {
  policyFilesModified: string[];
  tampered: boolean;
  blockedByDefault: boolean;
}

/**
 * Fail-closed policy file detector.
 * Computes policy files from diffIndex and unions with any explicit
 * policyFilesModified provided by Kiro CLI V3 PreToolUse / SubagentStop hooks.
 * A caller cannot hide a policy modification that appears in diffText.
 */
export function detectPolicyFilesModified(
  diffIndex: DiffIndex,
  explicitPolicyFiles?: readonly string[],
  extraProtectedGlobs: readonly string[] = [],
): PolicyDetectionResult {
  const globs = [...DEFAULT_PROTECTED_POLICY_GLOBS, ...extraProtectedGlobs];
  const isProtected = picomatch(globs, { dot: true });

  const detected = new Set<string>();

  for (const file of diffIndex.orderedFiles) {
    const norm = normalizeRepoPath(file);
    if (isProtected(norm)) {
      detected.add(norm);
    }
  }

  if (explicitPolicyFiles) {
    for (const raw of explicitPolicyFiles) {
      const norm = normalizeRepoPath(raw);
      if (norm) {
        detected.add(norm);
      }
    }
  }

  const sorted = Array.from(detected).sort();
  return {
    policyFilesModified: sorted,
    tampered: sorted.length > 0,
    blockedByDefault: sorted.length > 0,
  };
}
