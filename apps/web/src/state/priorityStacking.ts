import { LAYER_PRIORITY, type Finding, type LayerId } from '@fluorodiff/core/schema';

export interface DiffLineRow {
  kind: 'hunk' | 'add' | 'del' | 'ctx';
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

export interface ParsedDiffFile {
  path: string;
  rows: DiffLineRow[];
}

export interface ResolvedLineStack {
  primary: Finding;
  secondary: Finding[];
  all: Finding[];
}

export const ALL_LAYERS: readonly LayerId[] = ['L3', 'L4', 'L2', 'L1'] as const;

export function compareFindingsByPriority(a: Finding, b: Finding): number {
  const layerDelta = LAYER_PRIORITY[a.layer] - LAYER_PRIORITY[b.layer];
  if (layerDelta !== 0) return layerDelta;
  const ruleDelta = a.ruleId.localeCompare(b.ruleId);
  if (ruleDelta !== 0) return ruleDelta;
  return a.id.localeCompare(b.id);
}

/**
 * Deterministic multi-layer line collision resolver (L3 > L4 > L2 > L1).
 * Filters to activeLayers and excludes waived findings unless includeWaived is true.
 */
export function resolveLineStack(
  findings: readonly Finding[],
  filePath: string,
  lineNumber: number,
  activeLayers: ReadonlySet<LayerId>,
  includeWaived = false,
): ResolvedLineStack | null {
  const matching = findings
    .filter(
      (f) =>
        f.file === filePath &&
        f.line === lineNumber &&
        activeLayers.has(f.layer) &&
        (includeWaived || !f.waived),
    )
    .sort(compareFindingsByPriority);

  if (matching.length === 0) return null;
  return {
    primary: matching[0]!,
    secondary: matching.slice(1),
    all: matching,
  };
}

export function getPrimaryFileFinding(
  findings: readonly Finding[],
  filePath: string,
  activeLayers: ReadonlySet<LayerId>,
): Finding | null {
  const matching = findings
    .filter((f) => f.file === filePath && activeLayers.has(f.layer) && !f.waived)
    .sort(compareFindingsByPriority);
  return matching[0] ?? null;
}

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * Lightweight browser-safe unified diff parser for rendering per-file diff tables.
 */
export function parseDiffByFile(diffText: string): ParsedDiffFile[] {
  const files: ParsedDiffFile[] = [];
  const lines = diffText.split('\n');

  let current: ParsedDiffFile | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const rawLine of lines) {
    if (rawLine.startsWith('diff --git ')) {
      if (current) files.push(current);
      const parts = rawLine.split(' ');
      const bPath = (parts[3] ?? '').replace(/^b\//, '');
      current = { path: bPath, rows: [] };
      oldLine = 0;
      newLine = 0;
      continue;
    }

    if (rawLine.startsWith('+++ ')) {
      const candidate = rawLine.slice(4).trim().replace(/^b\//, '');
      if (!current) {
        current = { path: candidate === '/dev/null' ? 'unknown' : candidate, rows: [] };
      } else if (candidate !== '/dev/null') {
        current.path = candidate;
      }
      continue;
    }

    if (rawLine.startsWith('--- ') || rawLine.startsWith('index ') || rawLine.startsWith('new file mode') || rawLine.startsWith('deleted file mode')) {
      continue;
    }

    if (!current) continue;

    const hunkMatch = rawLine.match(HUNK_HEADER_RE);
    if (hunkMatch) {
      oldLine = Number.parseInt(hunkMatch[1]!, 10);
      newLine = Number.parseInt(hunkMatch[2]!, 10);
      current.rows.push({
        kind: 'hunk',
        oldLine: null,
        newLine: null,
        text: rawLine,
      });
      continue;
    }

    if (rawLine.startsWith('+')) {
      current.rows.push({
        kind: 'add',
        oldLine: null,
        newLine,
        text: rawLine.slice(1),
      });
      newLine += 1;
    } else if (rawLine.startsWith('-')) {
      current.rows.push({
        kind: 'del',
        oldLine,
        newLine: null,
        text: rawLine.slice(1),
      });
      oldLine += 1;
    } else if (rawLine.startsWith(' ')) {
      current.rows.push({
        kind: 'ctx',
        oldLine,
        newLine,
        text: rawLine.slice(1),
      });
      oldLine += 1;
      newLine += 1;
    }
  }

  if (current) files.push(current);
  return files;
}
