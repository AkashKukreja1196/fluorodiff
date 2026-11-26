import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCuratedFixtures } from '../src/build-fixtures.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(__dirname, '../src/generated/curated-fixtures.json');

const fixtures = await buildCuratedFixtures();

await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixtures, null, 2)}\n`, 'utf8');

for (const f of fixtures) {
  console.log(
    `[fixtures] ${f.id}: blocking=${f.report.summary.totalBlocking} waived=${f.report.summary.totalWaived} layers=${JSON.stringify(f.report.summary.byLayer)} stacks=${f.report.lineStacks.length} repairedBlocking=${f.repairReplay.payload.repairedReport.summary.totalBlocking} hash=${f.report.reportHash.slice(0, 12)}`,
  );
}
