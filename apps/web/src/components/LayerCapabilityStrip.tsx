import React from 'react';
import { LAYER_META, type FluoroReport, type LayerId } from '@fluorodiff/core/schema';
import type { WorkbenchMode } from '../state/workbenchStore';

export interface LayerCapabilityStripProps {
  mode: WorkbenchMode;
  activeLayers: Record<LayerId, boolean>;
  countsByLayer: Record<LayerId, number>;
  layerAvailability: FluoroReport['layerAvailability'];
  onToggleLayer: (layer: LayerId) => void;
  onOpenImport?: () => void;
}

const ORDERED_PILLS: Array<{ layer: LayerId; shortcut: string }> = [
  { layer: 'L1', shortcut: '1' },
  { layer: 'L2', shortcut: '2' },
  { layer: 'L3', shortcut: '3' },
  { layer: 'L4', shortcut: '4' },
];

export const LayerCapabilityStrip: React.FC<LayerCapabilityStripProps> = ({
  mode,
  activeLayers,
  countsByLayer,
  layerAvailability,
  onToggleLayer,
  onOpenImport,
}) => {
  return (
    <div className="layer-strip" role="region" aria-label="Forensic Layer Filters and Capabilities">
      <div className="layer-pills">
        {ORDERED_PILLS.map(({ layer, shortcut }) => {
          const meta = LAYER_META[layer];
          const pressed = activeLayers[layer];
          const count = countsByLayer[layer];
          return (
            <button
              key={layer}
              type="button"
              className="layer-pill"
              data-layer={layer}
              aria-pressed={pressed}
              aria-keyshortcuts={shortcut}
              onClick={() => onToggleLayer(layer)}
              title={`${meta.name} (Shortcut: ${shortcut})`}
            >
              <span aria-hidden="true">[{shortcut}]</span>
              <span aria-hidden="true">{meta.glyph}</span>
              <span>{meta.name}</span>
              <strong>{count}</strong>
            </button>
          );
        })}
      </div>

      <div className="capability-badges" aria-label="Layer Availability Status">
        {mode === 'live-pr' ? (
          <>
            <span className="cap-badge" title={layerAvailability.L3.reason}>
              ✕ L3: LIVE · Intra-PR Syntactic + Sanitizer Allowlist
            </span>
            <span className="cap-badge" title={layerAvailability.L4.reason}>
              ⊘ L4: LIVE · 6-Rule TS AST
            </span>
            <span
              className={`cap-badge ${layerAvailability.L1.status === 'unavailable' ? 'cap-unavailable' : ''}`}
              title={layerAvailability.L1.reason}
            >
              ◆ L1:{' '}
              {layerAvailability.L1.status === 'active'
                ? 'ACTIVE (.kiro/specs/ found)'
                : 'UNAVAILABLE (No .kiro/specs/)'}
            </span>
            {onOpenImport ? (
              <button
                type="button"
                className="cap-badge cap-unavailable cap-badge-btn"
                onClick={onOpenImport}
                title={`${layerAvailability.L2.reason} Run: node packages/cli/dist/index.js scan --json > fluororeport.json`}
              >
                ▲ L2: LOCAL ONLY · Run <code>fluorodiff scan --json</code>
              </button>
            ) : (
              <span
                className="cap-badge cap-unavailable"
                title={`${layerAvailability.L2.reason} Run: node packages/cli/dist/index.js scan --json > fluororeport.json`}
              >
                ▲ L2: LOCAL ONLY · Run <code>fluorodiff scan --json</code>
              </span>
            )}
          </>
        ) : (
          <>
            <span className="cap-badge">Local CLI · Full 4-Layer Forensic</span>
            <span className="cap-badge">L3 Typecheck Taint (depth ≤ 3)</span>
            <span className="cap-badge">L2 Vitest v8 LCOV + 1-Hop Helper</span>
          </>
        )}
      </div>
    </div>
  );
};
