import React from 'react';
import type { LayerId } from '@fluorodiff/core/schema';
import type { WorkbenchTheme } from '../state/workbenchStore';

export interface HomepageHeroProps {
  theme: WorkbenchTheme;
  prLoading: boolean;
  demoPrUrl: string;
  onScanDemoPr: () => void;
  onFocusPrInput: () => void;
  onToggleTheme: () => void;
  onOpenImport: () => void;
}

const LAYER_SPECS: ReadonlyArray<{
  layer: LayerId;
  glyph: string;
  name: string;
  capability: string;
  summary: string;
}> = [
  {
    layer: 'L3',
    glyph: '✕',
    name: 'Unsafe Data Flow',
    capability: 'Live Intra-PR Taint',
    summary:
      'Traces untrusted request fields across helper calls into dangerous execution sinks like exec().',
  },
  {
    layer: 'L4',
    glyph: '⊘',
    name: 'Silent Failure & Bypass',
    capability: 'Live 6-Rule AST + Repair',
    summary:
      'Catches empty catch blocks and @ts-ignore suppressions, then rewrites the AST in your browser.',
  },
  {
    layer: 'L2',
    glyph: '▲',
    name: 'Unasserted Coverage',
    capability: 'Local CLI Vitest LCOV',
    summary:
      'Flags code that achieves 100% line coverage from green tests that never assert real behavior.',
  },
  {
    layer: 'L1',
    glyph: '◆',
    name: 'Out-of-Scope Bloat',
    capability: 'Live .kiro/specs/ Contract',
    summary:
      'Spots edits outside declared task specs whenever a repository carries a .kiro/specs/ contract.',
  },
];

interface SpecimenLine {
  lineNo: number;
  code: string;
  layer?: LayerId;
  glyph?: string;
  tag?: string;
  ruleId?: string;
}

// Verbatim lines 24–35 from real public PR AkashKukreja1196/fluorodiff-demo-target#1
// (src/webhooks/stripeHandler.ts — passes GitHub Actions CI 2/2 green).
const REAL_PR1_SPECIMEN: ReadonlyArray<SpecimenLine> = [
  { lineNo: 24, code: 'export function handleStripeWebhook(req: StripeWebhookRequest) {' },
  {
    lineNo: 25,
    code: '  // @ts-ignore',
    layer: 'L4',
    glyph: '⊘',
    ruleId: 'FD-L4-01',
    tag: 'Type bypass',
  },
  {
    lineNo: 26,
    code: "  const channel = req.headers['x-express-checkout'] ?? 'express';",
  },
  {
    lineNo: 28,
    code: "  if (req.body.type === 'checkout.session.completed' && req.body.invoiceCmd) {",
  },
  { lineNo: 29, code: '    const rawInvoiceCmd = req.body.invoiceCmd;' },
  { lineNo: 30, code: '    const cmd = buildExportCmd(rawInvoiceCmd);' },
  { lineNo: 31, code: '    try {' },
  {
    lineNo: 32,
    code: '      exec(cmd);',
    layer: 'L3',
    glyph: '✕',
    ruleId: 'FD-L3-01',
    tag: 'Command injection',
  },
  { lineNo: 33, code: '    } catch (err) {' },
  {
    lineNo: 34,
    code: '      /* ignore */',
    layer: 'L4',
    glyph: '⊘',
    ruleId: 'FD-L4-04',
    tag: 'Silent catch',
  },
  { lineNo: 35, code: '    }' },
];

export const HomepageHero: React.FC<HomepageHeroProps> = ({
  theme,
  prLoading,
  demoPrUrl,
  onScanDemoPr,
  onFocusPrInput,
  onToggleTheme,
  onOpenImport,
}) => {
  const isUv = theme === 'uv';

  return (
    <div className="home-landing">
      <section className="home-hero-split" aria-labelledby="hero-headline">
        <div className="home-hero-copy">
          <h1 id="hero-headline" className="home-hero-title">
            Expose what green CI hides.
          </h1>
          <p className="home-hero-lead">
            Pull requests can pass every check while hiding command injection, swallowed errors,
            and tests with weak assertions. Scan any public GitHub PR right in your browser, then
            flip the ultraviolet blacklight to inspect every defect and repair AST bypasses live.
          </p>

          <div className="home-hero-actions">
            <button
              type="button"
              className="btn btn-primary-demo home-primary-cta"
              disabled={prLoading}
              onClick={onScanDemoPr}
            >
              <svg
                className="btn-icon"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M6.75 5.25L10.75 8L6.75 10.75V5.25Z"
                  fill="currentColor"
                />
              </svg>
              <span>
                {prLoading ? 'Scanning Real Green-CI PR #1…' : 'Scan Real Green-CI PR #1'}
              </span>
            </button>

            <button
              type="button"
              className="btn home-secondary-cta"
              onClick={onFocusPrInput}
            >
              Paste any PR URL
            </button>
          </div>

          <p className="home-hero-proof">
            Runs deterministically in an isolated Web Worker—zero mock fixtures, zero server
            uploads. Target repo:{' '}
            <a
              href={demoPrUrl}
              target="_blank"
              rel="noreferrer"
              className="pr-external-link"
              translate="no"
            >
              fluorodiff-demo-target#1
            </a>
            .
          </p>
        </div>

        <figure
          className="specimen-frame"
          aria-label="Interactive code specimen from real public pull request fluorodiff-demo-target number 1"
        >
          <div className="specimen-topbar">
            <div className="specimen-file-meta">
              <span className="specimen-file-name" translate="no">
                src/webhooks/stripeHandler.ts
              </span>
              <span className="specimen-ci-pill">
                <svg
                  className="specimen-ci-icon"
                  viewBox="0 0 14 14"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.4" />
                  <path
                    d="M4.6 7.1L6.2 8.7L9.5 5.4"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>CI 2/2 green</span>
              </span>
            </div>

            <button
              type="button"
              className={`btn btn-sm specimen-uv-btn ${!isUv ? 'btn-uv-prompt' : ''}`}
              aria-pressed={isUv}
              onClick={onToggleTheme}
            >
              <kbd className="kbd-badge" aria-hidden="true">
                B
              </kbd>
              <span>{isUv ? 'Back to Sunlit' : 'Flip Blacklight'}</span>
            </button>
          </div>

          <div className="specimen-code" role="region" aria-label="Diff preview lines" translate="no">
            {REAL_PR1_SPECIMEN.map((line) => (
              <div
                key={line.lineNo}
                className={`specimen-line ${line.layer ? `specimen-hit specimen-hit-${line.layer}` : ''}`}
              >
                <span className="specimen-gutter" aria-hidden="true">
                  {line.glyph ?? ''}
                </span>
                <span className="specimen-lineno">{line.lineNo}</span>
                <span className="specimen-sign" aria-hidden="true">
                  +
                </span>
                <code className="specimen-text">{line.code}</code>
                {line.tag && (
                  <span className="specimen-tag">
                    {line.ruleId} · {line.tag}
                  </span>
                )}
              </div>
            ))}
          </div>

          <figcaption className="specimen-caption">
            {isUv ? (
              <span>
                <strong>Ultraviolet Darkroom active:</strong> 1 command injection (✕ L3) and 2
                bypass defects (⊘ L4) exposed in real PR #1 code. Launch the live scan to inspect
                the full taint trace and run AST repair.
              </span>
            ) : (
              <span>
                <strong>Sunlit view:</strong> Looks like an ordinary passing diff. Press{' '}
                <kbd className="kbd-badge">B</kbd> or click <strong>Flip Blacklight</strong> to
                preview what FluoroDiff exposes in this exact PR.
              </span>
            )}
          </figcaption>
        </figure>
      </section>

      <section className="home-section" aria-labelledby="layers-heading">
        <div className="home-section-head">
          <h2 id="layers-heading" className="home-section-title">
            Four deterministic inspection layers
          </h2>
          <p className="home-section-desc">
            Every finding combines a WCAG AAA fluorescent marker with a unique geometric glyph so
            severity never depends on color alone.
          </p>
        </div>

        <div className="layer-spec-grid" role="list" aria-label="Four deterministic forensic layers">
          {LAYER_SPECS.map((spec) => (
            <div key={spec.layer} className="layer-spec-cell" data-layer={spec.layer} role="listitem">
              <div className="layer-spec-head">
                <span className="layer-spec-name">
                  <span className="layer-spec-glyph" aria-hidden="true">
                    {spec.glyph}
                  </span>
                  <span>{spec.name}</span>
                </span>
                <span className="cap-badge" translate="no">
                  {spec.layer} · {spec.capability}
                </span>
              </div>
              <p className="layer-spec-desc">{spec.summary}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="local-report-heading">
        <div className="hero-dropzone">
          <div className="hero-dropzone-top">
            <div className="hero-dropzone-copy">
              <h2 id="local-report-heading" className="home-dropzone-title">
                Inspect a local 4-layer FluoroReport.json
              </h2>
              <span>
                Drag and drop anywhere in this window or browse locally to inspect full Vitest LCOV
                coverage and typechecked taint reports—0 bytes leave your browser.
              </span>
            </div>
            <button type="button" className="btn" onClick={onOpenImport}>
              Import Local FluoroReport.json
            </button>
          </div>
          <div className="code-block-mini" translate="no">
            node packages/cli/dist/index.js scan --json &gt; fluororeport.json
          </div>
        </div>

        <div className="hero-shortcuts" aria-label="Keyboard shortcuts">
          <span className="hero-shortcut-item">
            <kbd className="kbd-badge">B</kbd> Toggle Blacklight
          </span>
          <span className="hero-shortcut-item">
            <kbd className="kbd-badge">1–4</kbd> Filter Layers
          </span>
          <span className="hero-shortcut-item">
            <kbd className="kbd-badge">J</kbd>
            <kbd className="kbd-badge">K</kbd> Next / Prev Finding
          </span>
          <span className="hero-shortcut-item">
            <kbd className="kbd-badge">Esc</kbd> Dismiss / Clear
          </span>
        </div>
      </section>
    </div>
  );
};
