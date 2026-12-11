import React, { useState } from 'react';
import { Download, FileUp, KeyRound, Trash2, Upload } from 'lucide-react';
import type { DatasetFile, WorkspaceSnapshot } from '@shared/types';
import { slugify } from '@shared/playwrightExporter';

interface DataManagerProps {
  workspace: WorkspaceSnapshot;
  onSaveDataset: (ds: DatasetFile) => void;
  onDeleteDataset: (name: string) => void;
  onImportDataset: () => Promise<DatasetFile | null>;
  onExportDataset: (
    ds: DatasetFile,
    format: 'json' | 'csv',
  ) => Promise<{ filePath: string; rowCount: number } | null>;
  onUploadFixture: () => void;
  onDeleteFixture: (relPath: string) => void;
  onSaveVariables: (vars: Record<string, string>) => void;
  onSetSecret: (key: string, val: string) => void;
  onDeleteSecret: (key: string) => void;
}

export const DataManager: React.FC<DataManagerProps> = ({
  workspace,
  onSaveDataset,
  onDeleteDataset,
  onImportDataset,
  onExportDataset,
  onUploadFixture,
  onDeleteFixture,
  onSaveVariables,
  onSetSecret,
  onDeleteSecret,
}) => {
  const [varKey, setVarKey] = useState('');
  const [varVal, setVarVal] = useState('');
  const [secKey, setSecKey] = useState('');
  const [secVal, setSecVal] = useState('');

  const [activeDatasetName, setActiveDatasetName] = useState<string>(
    workspace.datasets[0]?.name || '',
  );
  const [newDatasetName, setNewDatasetName] = useState('');
  const [newDatasetFormat, setNewDatasetFormat] = useState<'json' | 'csv'>('json');
  const [newColumnName, setNewColumnName] = useState('');
  const [datasetFeedback, setDatasetFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  const activeDataset =
    workspace.datasets.find((d) => d.name === activeDatasetName) ?? workspace.datasets[0];

  const handleImportDataset = async () => {
    try {
      const imported = await onImportDataset();
      if (!imported) return;
      setActiveDatasetName(imported.name);
      setDatasetFeedback({
        tone: 'ok',
        text: `Imported ${imported.name} (${imported.rows.length} rows).`,
      });
    } catch (err) {
      setDatasetFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to import dataset.',
      });
    }
  };

  const handleExportDataset = async (format: 'csv' | 'json') => {
    if (!activeDataset) return;
    try {
      const res = await onExportDataset(activeDataset, format);
      if (!res) return;
      setDatasetFeedback({
        tone: 'ok',
        text: `Exported ${res.rowCount} row(s) as .${format}.`,
      });
    } catch (err) {
      setDatasetFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to export dataset.',
      });
    }
  };

  return (
    <>
      <div className="section-card">
        <div className="section-header">
          <span>Variables ({'{{name}}'})</span>
        </div>
        {Object.entries(workspace.config.variables).map(([k, v]) => (
          <div key={k} className="row">
            <span className="mono" style={{ width: 90, color: 'var(--accent)' }}>
              {k}
            </span>
            <input
              className="input"
              style={{ flex: 1, height: 24 }}
              value={v}
              onChange={(e) =>
                onSaveVariables({ ...workspace.config.variables, [k]: e.target.value })
              }
            />
            <button
              className="btn btn-icon btn-sm"
              onClick={() => {
                const next = { ...workspace.config.variables };
                delete next[k];
                onSaveVariables(next);
              }}
            >
              <Trash2 size={11} />
            </button>
          </div>
        ))}
        <div className="row">
          <input
            className="input"
            style={{ width: 90, height: 24 }}
            placeholder="key"
            value={varKey}
            onChange={(e) => setVarKey(e.target.value)}
          />
          <input
            className="input"
            style={{ flex: 1, height: 24 }}
            placeholder="value"
            value={varVal}
            onChange={(e) => setVarVal(e.target.value)}
          />
          <button
            className="btn btn-sm"
            onClick={() => {
              if (!varKey.trim()) return;
              onSaveVariables({ ...workspace.config.variables, [varKey.trim()]: varVal });
              setVarKey('');
              setVarVal('');
            }}
          >
            Add
          </button>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header">
          <span>Encrypted Secrets ({'{{secret.key}}'})</span>
          <KeyRound size={12} />
        </div>
        {workspace.config.secretKeys.map((k) => (
          <div key={k} className="row" style={{ justifyContent: 'space-between' }}>
            <span className="mono">secret.{k} = ••••••••</span>
            <button className="btn btn-icon btn-sm" onClick={() => onDeleteSecret(k)}>
              <Trash2 size={11} />
            </button>
          </div>
        ))}
        <div className="row">
          <input
            className="input"
            style={{ width: 90, height: 24 }}
            placeholder="PASS"
            value={secKey}
            onChange={(e) => setSecKey(e.target.value)}
          />
          <input
            className="input"
            type="password"
            style={{ flex: 1, height: 24 }}
            placeholder="secret value"
            value={secVal}
            onChange={(e) => setSecVal(e.target.value)}
          />
          <button
            className="btn btn-sm"
            onClick={() => {
              if (!secKey.trim() || !secVal) return;
              onSetSecret(secKey.trim(), secVal);
              setSecKey('');
              setSecVal('');
            }}
          >
            Save
          </button>
        </div>
      </div>

      <div className="section-card">
        <div className="section-header">
          <span>Datasets (JSON / CSV)</span>
          <button
            className="btn btn-sm"
            title="Import multi-input dataset from a .csv or .json file"
            onClick={() => void handleImportDataset()}
          >
            <Upload size={11} aria-hidden="true" />
            <span>Import</span>
          </button>
        </div>
        {datasetFeedback && (
          <div
            role="status"
            style={{
              fontSize: 11,
              color: datasetFeedback.tone === 'err' ? 'var(--red)' : 'var(--green)',
            }}
          >
            {datasetFeedback.text}
          </div>
        )}
        <div className="row">
          <input
            className="input"
            style={{ flex: 1, height: 24 }}
            placeholder="dataset name"
            value={newDatasetName}
            onChange={(e) => setNewDatasetName(e.target.value)}
          />
          <select
            className="select"
            style={{ height: 24 }}
            value={newDatasetFormat}
            onChange={(e) => setNewDatasetFormat(e.target.value as 'json' | 'csv')}
          >
            <option value="json">.json</option>
            <option value="csv">.csv</option>
          </select>
          <button
            className="btn btn-sm"
            onClick={() => {
              const base = slugify(newDatasetName || 'dataset');
              const name = `${base}.${newDatasetFormat}`;
              onSaveDataset({
                name,
                format: newDatasetFormat,
                columns: ['email', 'value'],
                rows: [{ email: 'user@example.com', value: 'test' }],
              });
              setActiveDatasetName(name);
              setNewDatasetName('');
            }}
          >
            Create
          </button>
        </div>

        {workspace.datasets.length > 0 && (
          <>
            <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
              <select
                className="select"
                style={{ flex: 1, minWidth: 110, height: 24 }}
                aria-label="Select dataset"
                value={activeDataset?.name || ''}
                onChange={(e) => setActiveDatasetName(e.target.value)}
              >
                {workspace.datasets.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              {activeDataset && (
                <>
                  <button
                    className="btn btn-sm"
                    title="Export selected dataset as CSV"
                    aria-label="Export selected dataset as CSV"
                    onClick={() => void handleExportDataset('csv')}
                  >
                    <Download size={11} aria-hidden="true" />
                    <span>.csv</span>
                  </button>
                  <button
                    className="btn btn-sm"
                    title="Export selected dataset as JSON"
                    aria-label="Export selected dataset as JSON"
                    onClick={() => void handleExportDataset('json')}
                  >
                    <Download size={11} aria-hidden="true" />
                    <span>.json</span>
                  </button>
                  <button
                    className="btn btn-icon btn-sm"
                    aria-label={`Delete dataset ${activeDataset.name}`}
                    onClick={() => onDeleteDataset(activeDataset.name)}
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {activeDataset && (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      {activeDataset.columns.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                      <th style={{ width: 24 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {activeDataset.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {activeDataset.columns.map((col) => (
                          <td key={col}>
                            <input
                              value={row[col] ?? ''}
                              onChange={(e) => {
                                const nextRows = activeDataset.rows.map((r, i) =>
                                  i === rIdx ? { ...r, [col]: e.target.value } : r,
                                );
                                onSaveDataset({ ...activeDataset, rows: nextRows });
                              }}
                            />
                          </td>
                        ))}
                        <td>
                          <button
                            className="btn btn-icon btn-sm"
                            style={{ width: 18, height: 18, border: 'none' }}
                            onClick={() => {
                              const nextRows = activeDataset.rows.filter((_, i) => i !== rIdx);
                              onSaveDataset({ ...activeDataset, rows: nextRows });
                            }}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="row" style={{ marginTop: 6 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      const empty: Record<string, string> = {};
                      activeDataset.columns.forEach((c) => {
                        empty[c] = '';
                      });
                      onSaveDataset({
                        ...activeDataset,
                        rows: [...activeDataset.rows, empty],
                      });
                    }}
                  >
                    + Row
                  </button>
                  <input
                    className="input"
                    style={{ width: 80, height: 24 }}
                    placeholder="new col"
                    value={newColumnName}
                    onChange={(e) => setNewColumnName(e.target.value)}
                  />
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      const col = newColumnName.trim();
                      if (!col || activeDataset.columns.includes(col)) return;
                      onSaveDataset({
                        ...activeDataset,
                        columns: [...activeDataset.columns, col],
                        rows: activeDataset.rows.map((r) => ({ ...r, [col]: '' })),
                      });
                      setNewColumnName('');
                    }}
                  >
                    + Col
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="section-card">
        <div className="section-header">
          <span>Upload Fixtures</span>
          <button className="btn btn-sm" onClick={onUploadFixture}>
            <FileUp size={12} />
            <span>Add File</span>
          </button>
        </div>
        {workspace.fixtures.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No fixture files yet.</div>
        ) : (
          workspace.fixtures.map((fix) => (
            <div
              key={fix.relativePath}
              className="row"
              style={{ justifyContent: 'space-between' }}
            >
              <span className="mono">{fix.name}</span>
              <button
                className="btn btn-icon btn-sm"
                onClick={() => onDeleteFixture(fix.relativePath)}
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
};
