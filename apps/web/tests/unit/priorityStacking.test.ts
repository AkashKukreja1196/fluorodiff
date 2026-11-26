import { describe, expect, it } from 'vitest';
import { FluoroReportSchema, type Finding, type LayerId } from '@fluorodiff/core/schema';
import { CURATED_FIXTURES, CURATED_FIXTURE_MAP } from '@fluorodiff/fixtures';
import {
  compareFindingsByPriority,
  parseDiffByFile,
  resolveLineStack,
} from '../../src/state/priorityStacking';

function makeFinding(overrides: Partial<Finding> & Pick<Finding, 'id' | 'layer' | 'glyph' | 'ruleId'>): Finding {
  return {
    id: overrides.id,
    layer: overrides.layer,
    glyph: overrides.glyph,
    ruleId: overrides.ruleId,
    severity: overrides.severity ?? 'high',
    confidence: overrides.confidence ?? 'high',
    file: overrides.file ?? 'src/checkout/apply.ts',
    line: overrides.line ?? 42,
    endLine: overrides.endLine ?? 42,
    column: overrides.column ?? 1,
    title: overrides.title ?? 'Test finding',
    message: overrides.message ?? 'Test finding message',
    remediation: overrides.remediation ?? 'Fix it',
    waived: overrides.waived ?? false,
    autoRepairableInBrowser: overrides.autoRepairableInBrowser ?? false,
  };
}

describe('Deterministic Multi-Layer Priority Stacking (L3 > L4 > L2 > L1)', () => {
  const fL1 = makeFinding({ id: 'id-1', layer: 'L1', glyph: '◆', ruleId: 'FD-L1-01' });
  const fL2 = makeFinding({ id: 'id-2', layer: 'L2', glyph: '▲', ruleId: 'FD-L2-01' });
  const fL3 = makeFinding({ id: 'id-3', layer: 'L3', glyph: '✕', ruleId: 'FD-L3-03' });
  const fL4 = makeFinding({ id: 'id-4', layer: 'L4', glyph: '⊘', ruleId: 'FD-L4-01' });

  it('orders L3 > L4 > L2 > L1 regardless of input permutation', () => {
    const sorted = [fL1, fL2, fL4, fL3].sort(compareFindingsByPriority);
    expect(sorted.map((f) => f.layer)).toEqual(['L3', 'L4', 'L2', 'L1']);
  });

  it('resolves collision line to L3 primary with +1 secondary, and falls back to L4 when L3 is toggled off', () => {
    const findings = [fL4, fL3];
    const allEnabled = new Set<LayerId>(['L1', 'L2', 'L3', 'L4']);

    const fullStack = resolveLineStack(findings, 'src/checkout/apply.ts', 42, allEnabled);
    expect(fullStack).not.toBeNull();
    expect(fullStack!.primary.layer).toBe('L3');
    expect(fullStack!.primary.glyph).toBe('✕');
    expect(fullStack!.secondary).toHaveLength(1);
    expect(fullStack!.secondary[0]!.layer).toBe('L4');

    const withoutL3 = new Set<LayerId>(['L1', 'L2', 'L4']);
    const fallbackStack = resolveLineStack(findings, 'src/checkout/apply.ts', 42, withoutL3);
    expect(fallbackStack).not.toBeNull();
    expect(fallbackStack!.primary.layer).toBe('L4');
    expect(fallbackStack!.primary.glyph).toBe('⊘');
    expect(fallbackStack!.secondary).toHaveLength(0);
  });

  it('validates all 3 curated fixtures against FluoroReportSchema and parses their diffs', () => {
    expect(CURATED_FIXTURES).toHaveLength(3);
    for (const fixture of CURATED_FIXTURES) {
      const parsed = FluoroReportSchema.safeParse(fixture.report);
      expect(parsed.success).toBe(true);
      const diffFiles = parseDiffByFile(fixture.diffText);
      expect(diffFiles.length).toBeGreaterThan(0);
    }

    const hero = CURATED_FIXTURE_MAP['checkout-mcp-pr-418'];
    expect(hero.report.summary.byLayer.L3).toBeGreaterThanOrEqual(1);
    expect(hero.report.summary.byLayer.L4).toBeGreaterThanOrEqual(1);
  });
});
