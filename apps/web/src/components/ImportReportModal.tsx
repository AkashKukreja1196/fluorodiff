import React, { useRef, useState } from 'react';
import { FluoroReportSchema, type FluoroReport } from '@fluorodiff/core/schema';
import { CURATED_FIXTURE_MAP, DEFAULT_FIXTURE_ID } from '@fluorodiff/fixtures';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export interface ImportReportModalProps {
  open: boolean;
  onClose: () => void;
  onImportSuccess: (report: FluoroReport, fileName: string) => void;
}

export function validateFluoroReportText(
  rawText: string,
): { ok: true; report: FluoroReport } | { ok: false; errors: string[] } {
  if (new TextEncoder().encode(rawText).byteLength > MAX_IMPORT_BYTES) {
    return { ok: false, errors: ['File exceeds 10 MB maximum size limit.'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.'],
    };
  }

  const result = FluoroReportSchema.safeParse(parsed);
  if (!result.success) {
    const errors = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`);
    return { ok: false, errors };
  }

  return { ok: true, report: result.data };
}

export const ImportReportModal: React.FC<ImportReportModalProps> = ({
  open,
  onClose,
  onImportSuccess,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  if (!open) return null;

  const processFile = (file: File): void => {
    setErrors([]);
    if (file.size > MAX_IMPORT_BYTES) {
      setErrors(['File exceeds 10 MB maximum size limit.']);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const validation = validateFluoroReportText(text);
      if (!validation.ok) {
        setErrors(validation.errors);
        return;
      }
      onImportSuccess(validation.report, file.name);
    };
    reader.onerror = () => {
      setErrors(['Unable to read file locally.']);
    };
    reader.readAsText(file);
  };

  const handleDownloadSample = (): void => {
    const sample = CURATED_FIXTURE_MAP[DEFAULT_FIXTURE_ID].report;
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fluororeport-sample-v1.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="meta-row">
          <h2 id="import-modal-title" style={{ margin: 0, fontSize: 15 }}>
            Import Local FluoroReport JSON
          </h2>
          <span className="cap-badge">Local Only — Never Uploaded</span>
        </div>

        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
          Validated strictly client-side against <code>FluoroReportSchema</code> v1.0.0 (10 MB cap).
          Zero bytes leave your browser.
        </p>

        <div
          className={`dropzone-box ${dragActive ? 'drag-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) processFile(file);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
        >
          <strong>Drop FluoroReport.json here</strong>
          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--text-muted)' }}>
            or click to browse local files
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) processFile(file);
            }}
          />
        </div>

        {errors.length > 0 && (
          <div
            role="alert"
            className="code-block-mini"
            style={{ borderColor: 'var(--layer-3-fg)', color: 'var(--layer-3-fg)' }}
          >
            {errors.map((err, i) => (
              <div key={i}>• {err}</div>
            ))}
          </div>
        )}

        <div className="meta-row">
          <button type="button" className="btn" onClick={handleDownloadSample}>
            Download Sample Report JSON
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
