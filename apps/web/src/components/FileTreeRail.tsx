import React from 'react';
import { LAYER_META, type Finding, type LayerId } from '@fluorodiff/core/schema';
import { getPrimaryFileFinding } from '../state/priorityStacking';

export interface FileTreeRailProps {
  files: string[];
  selectedFile: string;
  findings: readonly Finding[];
  activeLayers: ReadonlySet<LayerId>;
  collapsed: boolean;
  onSelectFile: (file: string) => void;
  onToggleCollapse: () => void;
}

function splitFilePath(filePath: string): { dir: string; base: string } {
  const lastSlash = filePath.lastIndexOf('/');
  if (lastSlash === -1) {
    return { dir: '', base: filePath };
  }
  return {
    dir: filePath.slice(0, lastSlash + 1),
    base: filePath.slice(lastSlash + 1),
  };
}

export const FileTreeRail: React.FC<FileTreeRailProps> = ({
  files,
  selectedFile,
  findings,
  activeLayers,
  collapsed,
  onSelectFile,
  onToggleCollapse,
}) => {
  return (
    <aside
      className={`file-tree-rail ${collapsed ? 'collapsed' : ''}`}
      aria-label="Changed Files"
    >
      <div className="rail-header">
        {!collapsed && <span>Files ({files.length})</span>}
        <button
          type="button"
          className="rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand file tree' : 'Collapse file tree'}
          title={collapsed ? 'Expand file tree' : 'Collapse file tree'}
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>

      {!collapsed && (
        <ul className="file-tree-list">
          {files.length === 0 ? (
            <li className="file-tree-empty">No files scanned yet.</li>
          ) : (
            files.map((filePath) => {
              const primary = getPrimaryFileFinding(findings, filePath, activeLayers);
              const count = findings.filter(
                (f) => f.file === filePath && activeLayers.has(f.layer) && !f.waived,
              ).length;
              const isSelected = filePath === selectedFile;
              const { dir, base } = splitFilePath(filePath);

              return (
                <li key={filePath}>
                  <button
                    type="button"
                    className="file-tree-item"
                    data-primary-layer={primary?.layer}
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelectFile(filePath)}
                    title={filePath}
                  >
                    <span className="file-tree-path" translate="no">
                      <span className="file-tree-base">{base}</span>
                      {dir && <span className="file-tree-dir">{dir}</span>}
                    </span>
                    {primary && (
                      <span
                        className={`file-tree-glyph fg-${primary.layer}`}
                        title={`${LAYER_META[primary.layer].name} (${count} blocking)`}
                      >
                        <span aria-hidden="true">{primary.glyph}</span>
                        <span>{count}</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </aside>
  );
};
