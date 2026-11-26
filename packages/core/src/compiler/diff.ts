import parseDiff from 'parse-diff';
import { sha256Hex } from '../hash.js';
import { normalizeRepoPath } from './path.js';

export interface DiffHunkRange {
  start: number;
  end: number;
}

export interface DiffFileInfo {
  file: string;
  addedLines: Set<number>;
  hunks: DiffHunkRange[];
  firstChangedLine: number;
  isNew: boolean;
  isDeleted: boolean;
}

export interface DiffIndex {
  files: Map<string, DiffFileInfo>;
  orderedFiles: string[];
  isEmpty: boolean;
}

/**
 * Parses a unified diff via parse-diff@0.14.0 into a deterministic,
 * sorted DiffIndex keyed by normalized POSIX repo-relative file path.
 */
export function parseUnifiedDiff(diffText: string): DiffIndex {
  const files = new Map<string, DiffFileInfo>();
  if (!diffText || diffText.trim().length === 0) {
    return { files, orderedFiles: [], isEmpty: true };
  }

  const parsed = parseDiff(diffText);
  for (const entry of parsed) {
    const rawTarget = entry.to && entry.to !== '/dev/null' ? entry.to : entry.from;
    if (!rawTarget || rawTarget === '/dev/null') continue;

    // Strip leading a/ or b/ if parse-diff left them
    const cleaned = rawTarget.replace(/^[ab]\//, '');
    const file = normalizeRepoPath(cleaned);
    if (!file) continue;

    let info = files.get(file);
    if (!info) {
      info = {
        file,
        addedLines: new Set<number>(),
        hunks: [],
        firstChangedLine: 1,
        isNew: Boolean(entry.new),
        isDeleted: Boolean(entry.deleted),
      };
      files.set(file, info);
    }

    for (const chunk of entry.chunks ?? []) {
      const start = Math.max(1, chunk.newStart || 1);
      const end = Math.max(start, start + Math.max(1, chunk.newLines || 1) - 1);
      info.hunks.push({ start, end });

      for (const change of chunk.changes ?? []) {
        if (change.type === 'add' && typeof change.ln === 'number' && change.ln >= 1) {
          info.addedLines.add(change.ln);
        }
      }
    }

    if (info.addedLines.size > 0) {
      info.firstChangedLine = Math.min(...info.addedLines);
    } else if (info.hunks.length > 0) {
      info.firstChangedLine = Math.min(...info.hunks.map((h) => h.start));
    }
  }

  const orderedFiles = Array.from(files.keys()).sort();
  return {
    files,
    orderedFiles,
    isEmpty: orderedFiles.length === 0,
  };
}

/**
 * Returns true if the inclusive range [startLine, endLine] overlaps any
 * diff-added line (or diff hunk if the hunk only deleted lines).
 */
export function rangeOverlapsDiff(
  diffInfo: DiffFileInfo | undefined,
  startLine: number,
  endLine: number,
): boolean {
  if (!diffInfo) return false;
  for (let ln = startLine; ln <= endLine; ln++) {
    if (diffInfo.addedLines.has(ln)) return true;
  }
  return false;
}

/**
 * Returns a deterministic canonical diff representation invariant to file ordering
 * in the diff text (for permutation-invariant diffSha256).
 */
export function canonicalizeDiffForHash(diffText: string, diffIndex: DiffIndex): string {
  if (diffIndex.isEmpty) return '';
  const parts: string[] = [];
  for (const file of diffIndex.orderedFiles) {
    const info = diffIndex.files.get(file)!;
    const lines = Array.from(info.addedLines).sort((a, b) => a - b);
    const hunks = [...info.hunks]
      .sort((a, b) => a.start - b.start || a.end - b.end)
      .map((h) => `${h.start}-${h.end}`);
    parts.push(`${file}|${info.isNew ? 'N' : 'M'}|${lines.join(',')}|${hunks.join(',')}`);
  }
  return parts.join('\n') || diffText.trim();
}

/**
 * Computes the canonical, permutation-invariant SHA-256 digest of a unified diff.
 * Use this everywhere `diffSha256` is needed (CLI, MCP waivers, fixtures) so waiver
 * records match `FluoroReport.diffSha256` verbatim.
 */
export async function computeDiffSha256(diffText: string): Promise<string> {
  const diffIndex = parseUnifiedDiff(diffText);
  return sha256Hex(canonicalizeDiffForHash(diffText, diffIndex));
}
