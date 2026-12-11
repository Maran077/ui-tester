import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileUp, Paperclip, Play, Plus, Sparkles, Table2, Trash2, Upload } from 'lucide-react';
import type { DatasetFile, FixtureFile, TestFlow, WorkspaceSnapshot } from '@shared/types';
import {
  buildVariationsTemplateFromFlow,
  countVariationInputs,
  getUploadColumnNames,
} from '@shared/datasetTemplate';

interface VariationsModalProps {
  flow: TestFlow;
  datasets: DatasetFile[];
  fixtures: FixtureFile[];
  onSaveFlow: (flow: TestFlow) => void;
  onSaveDataset: (dataset: DatasetFile) => void;
  onWorkspaceSnapshot: (snapshot: WorkspaceSnapshot) => void;
  onRunAllVariations: () => void;
  onClose: () => void;
}

export const VariationsModal: React.FC<VariationsModalProps> = ({
  flow,
  datasets,
  fixtures,
  onSaveFlow,
  onSaveDataset,
  onWorkspaceSnapshot,
  onRunAllVariations,
  onClose,
}) => {
  const boundDataset = datasets.find((d) => d.name === flow.datasetRef) ?? null;
  const [newColName, setNewColName] = useState('');
  const [fileColOverrides, setFileColOverrides] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const editableInputCount = useMemo(() => countVariationInputs(flow.steps), [flow.steps]);
  const uploadColumns = useMemo(() => getUploadColumnNames(flow.steps), [flow.steps]);

  const handlePickFileForCell = async (rowIndex: number, col: string) => {
    if (!boundDataset) return;
    try {
      const picked = await window.studioApi.workspace.pickFixtureFromDialog();
      if (!picked) return;
      const nextRows = boundDataset.rows.map((r, i) =>
        i === rowIndex ? { ...r, [col]: picked.fileRef } : r,
      );
      const updatedDataset: DatasetFile = { ...boundDataset, rows: nextRows };
      onWorkspaceSnapshot(picked.snapshot);
      onSaveDataset(updatedDataset);
      setStatusMessage({
        tone: 'ok',
        text: `Assigned "${picked.fileRef}" to Run #${rowIndex + 1} (${col}).`,
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to pick file.',
      });
    }
  };

  const handleBulkImportFiles = async () => {
    try {
      const beforeCount = fixtures.length;
      const snapshot = await window.studioApi.workspace.uploadFixtureFromDialog();
      onWorkspaceSnapshot(snapshot);
      const addedCount = Math.max(0, snapshot.fixtures.length - beforeCount);
      setStatusMessage({
        tone: 'ok',
        text:
          addedCount > 0
            ? `Imported ${addedCount} new file(s) into workspace fixtures/ (${snapshot.fixtures.length} total available).`
            : `Updated workspace fixtures/ (${snapshot.fixtures.length} file(s) available for upload columns).`,
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to import files.',
      });
    }
  };

  const handleGenerateFromSteps = () => {
    const { dataset, boundSteps } = buildVariationsTemplateFromFlow(flow);
    onSaveDataset(dataset);
    onSaveFlow({
      ...flow,
      datasetRef: dataset.name,
      steps: boundSteps,
    });
    setStatusMessage({
      tone: 'ok',
      text: `Created ${dataset.name} with ${dataset.columns.length} column(s).`,
    });
  };

  const handleExportFormat = async (format: 'csv' | 'json') => {
    try {
      const targetDataset = boundDataset ?? buildVariationsTemplateFromFlow(flow).dataset;
      const result = await window.studioApi.workspace.exportDatasetToDialog(targetDataset, format);
      if (!result) return;
      setStatusMessage({
        tone: 'ok',
        text: `Exported ${result.rowCount} row(s) (${format.toUpperCase()}) to ${result.filePath}.`,
      });
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to export input file.',
      });
    }
  };

  const handleImportFile = async () => {
    try {
      const result = await window.studioApi.workspace.importDatasetFromDialog(boundDataset?.name);
      if (!result) return;
      onWorkspaceSnapshot(result.snapshot);
      if (!boundDataset) {
        const template = buildVariationsTemplateFromFlow(flow);
        const importedCols = new Set(result.dataset.columns);
        const allTemplateColsPresent = template.dataset.columns.every((c) => importedCols.has(c));
        onSaveFlow({
          ...flow,
          datasetRef: result.dataset.name,
          ...(allTemplateColsPresent ? { steps: template.boundSteps } : {}),
        });
        setStatusMessage({
          tone: 'ok',
          text: allTemplateColsPresent
            ? `Imported ${result.dataset.name} (${result.dataset.rows.length} rows) and bound matching step inputs.`
            : `Imported ${result.dataset.name} (${result.dataset.rows.length} rows) and linked to this test.`,
        });
      } else {
        setStatusMessage({
          tone: 'ok',
          text: `Imported ${result.dataset.rows.length} row(s) into ${result.dataset.name}.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to import input file.',
      });
    }
  };

  const handleAddRow = () => {
    if (!boundDataset) return;
    const templateRow =
      boundDataset.rows[boundDataset.rows.length - 1] ??
      Object.fromEntries(boundDataset.columns.map((c) => [c, '']));
    onSaveDataset({
      ...boundDataset,
      rows: [...boundDataset.rows, { ...templateRow }],
    });
  };

  const handleAddColumn = (asFileColumn = false) => {
    if (!boundDataset) return;
    const fallbackName = asFileColumn ? 'upload_file' : '';
    let col = (newColName.trim() || fallbackName).replace(/\s+/g, '_');
    if (!col) return;
    if (boundDataset.columns.includes(col)) {
      if (asFileColumn) {
        let suffix = 2;
        while (boundDataset.columns.includes(`${col}_${suffix}`)) suffix++;
        col = `${col}_${suffix}`;
      } else {
        return;
      }
    }
    onSaveDataset({
      ...boundDataset,
      columns: [...boundDataset.columns, col],
      rows: boundDataset.rows.map((r) => ({ ...r, [col]: '' })),
    });
    if (asFileColumn) {
      setFileColOverrides((prev) => ({ ...prev, [col]: true }));
    }
    setNewColName('');
  };

  const isFileColumn = (col: string): boolean => {
    if (col in fileColOverrides) return Boolean(fileColOverrides[col]);
    return uploadColumns.has(col);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="variations-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <Table2 size={16} color="var(--accent)" aria-hidden="true" />
            <h3 id="variations-modal-title" style={{ fontSize: 15 }}>
              Run Single Test with Multiple Inputs — "{flow.name}"
            </h3>
          </div>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Turn your recorded values (like <code>"Hello"</code>) into reusable columns so this exact
          test runs automatically across every row of inputs, or export/import lightweight{' '}
          <code>.csv</code> / <code>.json</code> files.
        </p>

        {statusMessage && (
          <div
            role="status"
            className="section-card"
            style={{
              padding: '6px 10px',
              fontSize: 11,
              borderColor: statusMessage.tone === 'err' ? 'var(--red)' : 'var(--green)',
              color: statusMessage.tone === 'err' ? 'var(--red)' : 'var(--green)',
              background: 'var(--bg-input)',
            }}
          >
            {statusMessage.text}
          </div>
        )}

        {!boundDataset ? (
          <div className="section-card" style={{ background: 'var(--bg-input)' }}>
            <div style={{ fontWeight: 600 }}>No input variations table attached yet</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
              Found {editableInputCount} step(s) with input values or file uploads in this test.
              Generate Row #1, export a format template, or import an existing <code>.csv</code> /{' '}
              <code>.json</code> file.
            </div>
            <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 6 }}>
              <button className="btn btn-primary" onClick={handleGenerateFromSteps}>
                <Sparkles size={13} aria-hidden="true" />
                <span>Create Input Variations from Test</span>
              </button>
              <button
                className="btn btn-sm"
                title="Download CSV template matching this test's input columns"
                onClick={() => void handleExportFormat('csv')}
              >
                <Download size={12} aria-hidden="true" />
                <span>Export .csv Template</span>
              </button>
              <button
                className="btn btn-sm"
                title="Download JSON template matching this test's input columns"
                onClick={() => void handleExportFormat('json')}
              >
                <Download size={12} aria-hidden="true" />
                <span>Export .json Template</span>
              </button>
              <button
                className="btn btn-sm"
                title="Import multi-input rows from a CSV or JSON file"
                onClick={() => void handleImportFile()}
              >
                <Upload size={12} aria-hidden="true" />
                <span>Import (.csv / .json)</span>
              </button>
              <button
                className="btn btn-sm"
                title="Import one or more files into project fixtures/ for upload scenarios"
                onClick={() => void handleBulkImportFiles()}
              >
                <FileUp size={12} aria-hidden="true" />
                <span>Import Files</span>
              </button>
              {datasets.length > 0 && (
                <select
                  className="select"
                  aria-label="Link existing dataset"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      onSaveFlow({ ...flow, datasetRef: e.target.value });
                    }
                  }}
                >
                  <option value="">Or link existing dataset...</option>
                  {datasets.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.rows.length} rows)
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                <span className="pill-ok">
                  Linked: {boundDataset.name} ({boundDataset.rows.length} runs)
                </span>
                <button
                  className="btn btn-sm"
                  title="Replace or update rows from a CSV or JSON file"
                  onClick={() => void handleImportFile()}
                >
                  <Upload size={11} aria-hidden="true" />
                  <span>Import CSV/JSON</span>
                </button>
                <button
                  className="btn btn-sm"
                  title="Import one or more files into project fixtures/ for upload scenarios"
                  onClick={() => void handleBulkImportFiles()}
                >
                  <FileUp size={11} aria-hidden="true" />
                  <span>Import Files</span>
                </button>
                <button
                  className="btn btn-sm"
                  title="Export current variations table as CSV"
                  onClick={() => void handleExportFormat('csv')}
                >
                  <Download size={11} aria-hidden="true" />
                  <span>Export .csv</span>
                </button>
                <button
                  className="btn btn-sm"
                  title="Export current variations table as JSON"
                  onClick={() => void handleExportFormat('json')}
                >
                  <Download size={11} aria-hidden="true" />
                  <span>Export .json</span>
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => onSaveFlow({ ...flow, datasetRef: undefined })}
                >
                  Unlink
                </button>
              </div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                <input
                  className="input"
                  style={{ width: 110, height: 24 }}
                  placeholder="New column"
                  aria-label="New column name"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                />
                <button className="btn btn-sm" onClick={() => handleAddColumn(false)}>
                  + Column
                </button>
                <button
                  className="btn btn-sm"
                  title="Add a file upload column with per-row file picker"
                  onClick={() => handleAddColumn(true)}
                >
                  <Paperclip size={11} aria-hidden="true" />
                  <span>+ File Col</span>
                </button>
                <button className="btn btn-primary btn-sm" onClick={handleAddRow}>
                  <Plus size={12} aria-hidden="true" />
                  <span>Add Input Row</span>
                </button>
              </div>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: 300 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 42 }}>Run</th>
                    {boundDataset.columns.map((col) => {
                      const colIsFile = isFileColumn(col);
                      return (
                        <th key={col}>
                          <div className="row" style={{ gap: 4, justifyContent: 'space-between' }}>
                            <span className="mono">{`{{data.${col}}}`}</span>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{
                                padding: '1px 5px',
                                fontSize: 10,
                                height: 18,
                                borderColor: colIsFile ? 'var(--accent)' : undefined,
                                color: colIsFile ? 'var(--accent)' : 'var(--text-muted)',
                              }}
                              title={
                                colIsFile
                                  ? 'File Picker mode active — click to switch to text input'
                                  : 'Click to switch this column to File Upload Picker mode'
                              }
                              aria-label={`Toggle file picker mode for ${col}`}
                              aria-pressed={colIsFile}
                              onClick={() =>
                                setFileColOverrides((prev) => ({ ...prev, [col]: !colIsFile }))
                              }
                            >
                              <Paperclip size={10} aria-hidden="true" />
                              <span>{colIsFile ? 'File' : 'Text'}</span>
                            </button>
                          </div>
                        </th>
                      );
                    })}
                    <th style={{ width: 32 }} />
                  </tr>
                </thead>
                <tbody>
                  {boundDataset.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td style={{ color: 'var(--text-muted)' }}>#{rIdx + 1}</td>
                      {boundDataset.columns.map((col) => {
                        const cellVal = row[col] ?? '';
                        const isUploadCol = isFileColumn(col);
                        const isExternalPath =
                          cellVal.startsWith('/') ||
                          cellVal.startsWith('~/') ||
                          /^[a-zA-Z]:[\\/]/.test(cellVal);
                        const hasCustomVal =
                          isUploadCol &&
                          cellVal !== '' &&
                          !fixtures.some((f) => f.relativePath === cellVal);
                        return (
                          <td key={col}>
                            {isUploadCol ? (
                              <div className="row" style={{ gap: 4, minWidth: 195 }}>
                                <select
                                  className="select"
                                  style={{ flex: 1, height: 22, fontSize: 11 }}
                                  aria-label={`Row ${rIdx + 1} ${col} file`}
                                  value={cellVal}
                                  onChange={(e) => {
                                    const nextRows = boundDataset.rows.map((r, i) =>
                                      i === rIdx ? { ...r, [col]: e.target.value } : r,
                                    );
                                    onSaveDataset({ ...boundDataset, rows: nextRows });
                                  }}
                                >
                                  <option value="">-- Choose file --</option>
                                  {hasCustomVal && (
                                    <option value={cellVal}>
                                      {isExternalPath ? cellVal : `${cellVal} (not in fixtures)`}
                                    </option>
                                  )}
                                  {fixtures.map((f) => (
                                    <option key={f.relativePath} value={f.relativePath}>
                                      {f.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="btn btn-icon btn-sm"
                                  style={{ width: 24, height: 22 }}
                                  title="Browse a file from computer for this scenario"
                                  aria-label={`Browse file for row ${rIdx + 1} ${col}`}
                                  onClick={() => void handlePickFileForCell(rIdx, col)}
                                >
                                  <FileUp size={11} aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <input
                                aria-label={`Row ${rIdx + 1} ${col}`}
                                value={cellVal}
                                onChange={(e) => {
                                  const nextRows = boundDataset.rows.map((r, i) =>
                                    i === rIdx ? { ...r, [col]: e.target.value } : r,
                                  );
                                  onSaveDataset({ ...boundDataset, rows: nextRows });
                                }}
                              />
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <button
                          className="btn btn-icon btn-sm"
                          aria-label={`Delete row ${rIdx + 1}`}
                          style={{ width: 22, height: 22, border: 'none' }}
                          onClick={() => {
                            onSaveDataset({
                              ...boundDataset,
                              rows: boundDataset.rows.filter((_, i) => i !== rIdx),
                            });
                          }}
                          title="Delete row"
                        >
                          <Trash2 size={11} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={onClose}>
                Done
              </button>
              <button
                className="btn btn-green"
                onClick={() => {
                  onClose();
                  onRunAllVariations();
                }}
              >
                <Play size={12} fill="currentColor" />
                <span>Run All {boundDataset.rows.length} Variations</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
