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
        {!collapsed && <span>Changed Files ({files.length})</span>}
        <button
          type="button"
          className="rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand file tree' : 'Collapse file tree'}
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>

      {!collapsed && (
        <ul className="file-tree-list">
          {files.map((filePath) => {
            const primary = getPrimaryFileFinding(findings, filePath, activeLayers);
            const count = findings.filter(
              (f) => f.file === filePath && activeLayers.has(f.layer) && !f.waived,
            ).length;
            const isSelected = filePath === selectedFile;

            return (
              <li key={filePath}>
                <button
                  type="button"
                  className="file-tree-item"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => onSelectFile(filePath)}
                  title={filePath}
                >
                  <span className="file-tree-name">{filePath}</span>
                  {primary && (
                    <span
                      className={`file-tree-glyph fg-${primary.layer}`}
                      title={`${LAYER_META[primary.layer].name} (${count} blocking)`}
                    >
                      {primary.glyph}
                      {count > 1 ? ` ${count}` : ''}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
};
