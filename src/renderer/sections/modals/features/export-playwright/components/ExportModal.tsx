import React, { useEffect } from 'react';
import type { ExportResult } from '@shared/types';

interface ExportModalProps {
  includeAuth: boolean;
  exportResult: ExportResult | null;
  onToggleIncludeAuth: (val: boolean) => void;
  onExport: () => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  includeAuth,
  exportResult,
  onToggleIncludeAuth,
  onExport,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="export-modal-title" style={{ fontSize: 15 }}>
          Export Playwright TypeScript Project
        </h3>
        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Exports a complete, standalone Playwright repository mirroring your exact test groups,
          reusable helpers, JSON/CSV datasets, and upload fixtures.
        </p>

        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeAuth}
            onChange={(e) => onToggleIncludeAuth(e.target.checked)}
          />
          <span>
            Include current browser session cookies & localStorage (.auth/storageState.json)
          </span>
        </label>

        {exportResult && (
          <div className="section-card" style={{ background: 'var(--bg-input)' }} role="status">
            <div style={{ color: 'var(--green)', fontWeight: 600 }}>
              Exported {exportResult.filesCreated.length} files!
            </div>
            <div className="mono" style={{ color: 'var(--text-secondary)' }}>
              {exportResult.outputDir}
            </div>
            <div
              className="mono"
              style={{ maxHeight: 140, overflowY: 'auto', color: 'var(--text-muted)' }}
            >
              {exportResult.filesCreated.map((f) => (
                <div key={f}>{f}</div>
              ))}
            </div>
          </div>
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>
            Close
          </button>
          <button className="btn btn-primary" onClick={onExport}>
            Choose Folder & Export
          </button>
        </div>
      </div>
    </div>
  );
};
