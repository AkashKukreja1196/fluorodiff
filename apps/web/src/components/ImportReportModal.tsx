import React, { useEffect, useRef, useState } from 'react';
import { FluoroReportSchema, type FluoroReport } from '@fluorodiff/core/schema';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dropzoneRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const [dragActive, setDragActive] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setErrors([]);
    dropzoneRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !panelRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open]);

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

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={onClose}
    >
      <div ref={panelRef} className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="meta-row">
          <h2 id="import-modal-title" className="modal-title">
            Import Local FluoroReport JSON
          </h2>
          <span className="cap-badge">Local Only · 0 Bytes Uploaded</span>
        </div>

        <p className="drawer-card-muted">
          Validated strictly client-side against <code>FluoroReportSchema</code> v1.0.0 (10 MB cap).
          Generate a full 4-layer report locally (including Layer 2 Vitest LCOV) with:
        </p>

        <div
          className="code-block-mini"
          translate="no"
          aria-label="CLI command to generate FluoroReport JSON"
        >
          node packages/cli/dist/index.js scan --json &gt; fluororeport.json
        </div>

        <button
          ref={dropzoneRef}
          type="button"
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
        >
          <strong>Drop FluoroReport.json here</strong>
          <span className="dropzone-subtext">or press Enter / click to browse local files</span>
        </button>

        <input
          ref={inputRef}
          type="file"
          name="fluoroReportFile"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) processFile(file);
          }}
        />

        {errors.length > 0 && (
          <div role="alert" className="code-block-mini modal-error-box">
            {errors.map((err, i) => (
              <div key={i}>• {err}</div>
            ))}
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
