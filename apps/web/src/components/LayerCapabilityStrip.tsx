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

const ORDERED_PILLS: Array<{ layer: LayerId; shortcut: string; shortName: string }> = [
  { layer: 'L1', shortcut: '1', shortName: 'Scope' },
  { layer: 'L2', shortcut: '2', shortName: 'Coverage' },
  { layer: 'L3', shortcut: '3', shortName: 'Taint' },
  { layer: 'L4', shortcut: '4', shortName: 'Bypass' },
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
        {ORDERED_PILLS.map(({ layer, shortcut, shortName }) => {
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
              aria-label={`${meta.name} (${layer}): ${count} finding${count === 1 ? '' : 's'}, ${pressed ? 'shown' : 'hidden'}. Shortcut ${shortcut}.`}
              onClick={() => onToggleLayer(layer)}
              title={`${meta.name} (${layer}) · Shortcut [${shortcut}]`}
            >
              <span className="layer-pill-key" aria-hidden="true">
                {shortcut}
              </span>
              <span className="layer-pill-glyph" aria-hidden="true">
                {meta.glyph}
              </span>
              <span>{shortName}</span>
              <span className="layer-pill-count">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="capability-badges" aria-label="Layer Availability Status">
        {mode === 'live-pr' ? (
          <>
            <span
              className="cap-badge"
              title={`Layer 3 Unsafe Data Flow: ${layerAvailability.L3.reason}`}
              aria-label={`Layer 3 live: ${layerAvailability.L3.reason}`}
            >
              <span className="cap-badge-live-dot" aria-hidden="true" />
              <span aria-hidden="true">✕</span> L3 Syntactic
            </span>
            <span
              className="cap-badge"
              title={`Layer 4 Silent Failure & Bypass: ${layerAvailability.L4.reason}`}
              aria-label={`Layer 4 live: ${layerAvailability.L4.reason}`}
            >
              <span className="cap-badge-live-dot" aria-hidden="true" />
              <span aria-hidden="true">⊘</span> L4 AST
            </span>
            <span
              className={`cap-badge ${layerAvailability.L1.status === 'unavailable' ? 'cap-unavailable' : ''}`}
              title={`Layer 1 Out-of-Scope Bloat: ${layerAvailability.L1.reason}`}
              aria-label={`Layer 1 ${layerAvailability.L1.status}: ${layerAvailability.L1.reason}`}
            >
              {layerAvailability.L1.status === 'active' && (
                <span className="cap-badge-live-dot" aria-hidden="true" />
              )}
              <span aria-hidden="true">◆</span>{' '}
              {layerAvailability.L1.status === 'active' ? 'L1 Specs · Active' : 'L1 No Specs'}
            </span>
            {onOpenImport ? (
              <button
                type="button"
                className="cap-badge cap-unavailable cap-badge-btn"
                onClick={onOpenImport}
                title={`${layerAvailability.L2.reason} Run: node packages/cli/dist/index.js scan --json > fluororeport.json`}
                aria-label="Layer 2 Unasserted Coverage requires local CLI JSON report. Click to import FluoroReport.json."
              >
                <span aria-hidden="true">▲</span> L2 CLI Only ↗
              </button>
            ) : (
              <span
                className="cap-badge cap-unavailable"
                title={`${layerAvailability.L2.reason} Run: node packages/cli/dist/index.js scan --json > fluororeport.json`}
              >
                <span aria-hidden="true">▲</span> L2 CLI Only
              </span>
            )}
          </>
        ) : (
          <>
            <span className="cap-badge">
              <span className="cap-badge-live-dot" aria-hidden="true" />
              CLI 4-Layer Report
            </span>
            <span className="cap-badge">L3 Typecheck ≤ 3</span>
            <span className="cap-badge">L2 Vitest LCOV</span>
          </>
        )}
      </div>
    </div>
  );
};
