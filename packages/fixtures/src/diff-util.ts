/**
 * Pure TypeScript unified diff builder (zero node:* imports).
 * Guarantees exact @@ hunk line numbers matching beforeFiles -> afterFiles.
 */
export function buildFileUnifiedDiff(
  filePath: string,
  before: string | undefined,
  after: string,
): string {
  const afterLines = after.split('\n');

  if (before === undefined) {
    const header = [
      `diff --git a/${filePath} b/${filePath}`,
      'new file mode 100644',
      '--- /dev/null',
      `+++ b/${filePath}`,
      `@@ -0,0 +1,${afterLines.length} @@`,
    ];
    return [...header, ...afterLines.map((l) => `+${l}`)].join('\n');
  }

  if (before === after) {
    return '';
  }

  const beforeLines = before.split('\n');

  let start = 0;
  while (
    start < beforeLines.length &&
    start < afterLines.length &&
    beforeLines[start] === afterLines[start]
  ) {
    start++;
  }

  let endBefore = beforeLines.length - 1;
  let endAfter = afterLines.length - 1;
  while (
    endBefore >= start &&
    endAfter >= start &&
    beforeLines[endBefore] === afterLines[endAfter]
  ) {
    endBefore--;
    endAfter--;
  }

  const contextLines = 3;
  const hunkStartBefore = Math.max(0, start - contextLines);
  const hunkStartAfter = Math.max(0, start - contextLines);
  const hunkEndBefore = Math.min(beforeLines.length - 1, endBefore + contextLines);
  const hunkEndAfter = Math.min(afterLines.length - 1, endAfter + contextLines);

  const oldCount = hunkEndBefore - hunkStartBefore + 1;
  const newCount = hunkEndAfter - hunkStartAfter + 1;

  const body: string[] = [];
  for (let i = hunkStartBefore; i < start; i++) {
    body.push(` ${beforeLines[i]}`);
  }
  for (let i = start; i <= endBefore; i++) {
    body.push(`-${beforeLines[i]}`);
  }
  for (let i = start; i <= endAfter; i++) {
    body.push(`+${afterLines[i]}`);
  }
  for (let i = endBefore + 1; i <= hunkEndBefore; i++) {
    body.push(` ${beforeLines[i]}`);
  }

  return [
    `diff --git a/${filePath} b/${filePath}`,
    `--- a/${filePath}`,
    `+++ b/${filePath}`,
    `@@ -${hunkStartBefore + 1},${oldCount} +${hunkStartAfter + 1},${newCount} @@`,
    ...body,
  ].join('\n');
}

export function buildRepoUnifiedDiff(
  beforeFiles: Record<string, string>,
  afterFiles: Record<string, string>,
): string {
  const paths = Array.from(new Set([...Object.keys(beforeFiles), ...Object.keys(afterFiles)])).sort();
  const chunks: string[] = [];
  for (const p of paths) {
    const after = afterFiles[p];
    if (after === undefined) continue;
    const before = beforeFiles[p];
    const diff = buildFileUnifiedDiff(p, before, after);
    if (diff) {
      chunks.push(diff);
    }
  }
  return chunks.join('\n');
}
