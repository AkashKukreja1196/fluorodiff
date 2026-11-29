import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Finding, TaintHop } from '@fluorodiff/core/schema';
import {
  TaintAutopsyStrip,
  getNextRovingIndex,
  getRemediationGuidance,
  getStageLabel,
} from '../../src/components/TaintAutopsyStrip';

const SAMPLE_HOPS: TaintHop[] = [
  {
    kind: 'source',
    file: 'src/api/handler.ts',
    line: 12,
    column: 5,
    symbol: 'req.body.query',
    snippet: 'const raw = req.body.query;',
    depth: 0,
  },
  {
    kind: 'transform',
    file: 'src/services/search.ts',
    line: 27,
    column: 10,
    symbol: 'buildSql',
    snippet: 'return `SELECT * FROM items WHERE name = ${input}`;',
    depth: 1,
  },
  {
    kind: 'sink',
    file: 'src/db/client.ts',
    line: 44,
    column: 3,
    symbol: 'db.query',
    snippet: 'await db.query(sql);',
    depth: 2,
  },
];

function makeTaintFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: 'l3-sql-1',
    layer: 'L3',
    glyph: '✕',
    ruleId: 'FD-L3-03',
    severity: 'critical',
    confidence: 'high',
    file: 'src/db/client.ts',
    line: 44,
    endLine: 44,
    column: 3,
    title: 'Unsanitized SQL sink',
    message: 'User-controlled request input reaches db.query without parameterization.',
    remediation: 'Use parameterized query bindings ($1) or validate with a strict allowlist.',
    waived: false,
    autoRepairableInBrowser: false,
    taintTrace: SAMPLE_HOPS,
    ...overrides,
  };
}

describe('TaintAutopsyStrip hop logic and accessibility', () => {
  it('labels source, intermediate hops, and sink deterministically', () => {
    expect(getStageLabel(SAMPLE_HOPS[0]!, 0)).toBe('SOURCE');
    expect(getStageLabel(SAMPLE_HOPS[1]!, 1)).toBe('HOP 1');
    expect(getStageLabel(SAMPLE_HOPS[2]!, 2)).toBe('SINK');
  });

  it('computes roving tabIndex transitions for ArrowRight, ArrowLeft, Home, End', () => {
    expect(getNextRovingIndex(0, 'ArrowRight', 3)).toBe(1);
    expect(getNextRovingIndex(2, 'ArrowRight', 3)).toBe(0);
    expect(getNextRovingIndex(0, 'ArrowLeft', 3)).toBe(2);
    expect(getNextRovingIndex(1, 'ArrowLeft', 3)).toBe(0);
    expect(getNextRovingIndex(2, 'Home', 3)).toBe(0);
    expect(getNextRovingIndex(0, 'End', 3)).toBe(2);
    expect(getNextRovingIndex(1, 'Enter', 3)).toBeNull();
    expect(getNextRovingIndex(0, 'ArrowRight', 0)).toBeNull();
  });

  it('returns finding-specific remediation guidance with fallback only when empty', () => {
    const finding = makeTaintFinding();
    expect(getRemediationGuidance(finding)).toBe(
      'Use parameterized query bindings ($1) or validate with a strict allowlist.',
    );

    const blankRemediation = makeTaintFinding({ remediation: '   ', ruleId: 'FD-L3-01' });
    expect(getRemediationGuidance(blankRemediation)).toContain('FD-L3-01');
  });

  it('renders roving tabIndex (0 on first hop, -1 on rest) and finding remediation in footer', () => {
    const finding = makeTaintFinding();
    const html = renderToStaticMarkup(
      React.createElement(TaintAutopsyStrip, {
        finding,
        analysisMode: 'syntactic_intra_pr',
        onJumpToLocation: vi.fn(),
      }),
    );

    const tabIndexMatches = html.match(/tabindex="(0|-1)"/gi) ?? [];
    expect(tabIndexMatches).toEqual(['tabindex="0"', 'tabindex="-1"', 'tabindex="-1"']);
    expect(html).toContain('Use parameterized query bindings ($1) or validate with a strict allowlist.');
    expect(html).not.toContain('DOMPurify.sanitize()');
    expect(html).toContain('Syntactic symbol');
  });

  it('renders nothing when taintTrace has fewer than 2 hops', () => {
    const singleHop = makeTaintFinding({ taintTrace: [SAMPLE_HOPS[0]!] });
    const html = renderToStaticMarkup(
      React.createElement(TaintAutopsyStrip, {
        finding: singleHop,
        analysisMode: 'full_typecheck',
        onJumpToLocation: vi.fn(),
      }),
    );
    expect(html).toBe('');
  });
});
