import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Circle,
  Crosshair,
  Download,
  FolderOpen,
  MousePointer,
  Play,
  RotateCw,
  Shield,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  AuthProfile,
  BrowserTabInfo,
  InteractionMode,
  ProjectConfig,
} from '@shared/types';

interface TopBarProps {
  config: ProjectConfig;
  activeTab?: BrowserTabInfo;
  mode: InteractionMode;
  isRunning: boolean;
  canRun: boolean;
  onOpenFolder: () => void;
  onNavigate: (url: string) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onModeChange: (mode: InteractionMode) => void;
  onSelectProfile: (profileId: string) => void;
  onClearSession: (profileId: string) => void;
  onCreateProfile: (name: string) => void;
  onRunFlow: () => void;
  onAbortRun: () => void;
  onOpenExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  config,
  activeTab,
  mode,
  isRunning,
  canRun,
  onOpenFolder,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onModeChange,
  onSelectProfile,
  onClearSession,
  onCreateProfile,
  onRunFlow,
  onAbortRun,
  onOpenExport,
}) => {
  const [urlInput, setUrlInput] = useState(activeTab?.url || config.baseUrl);
  const [addingProfile, setAddingProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');

  useEffect(() => {
    if (activeTab?.url) {
      setUrlInput(activeTab.url);
    }
  }, [activeTab?.url]);

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate(urlInput);
  };

  return (
    <header className="topbar">
      <div className="brand-pill">
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 99,
            background: 'var(--accent)',
            display: 'inline-block',
          }}
        />
        <span>{config.name}</span>
      </div>

      <button className="btn btn-sm" onClick={onOpenFolder} title="Open or Create Project Folder">
        <FolderOpen size={13} />
        <span>Workspace</span>
      </button>

      {/* Persistent Auth Profile Selector */}
      <div className="row" title="Browser cookie/localStorage profile (stays logged in)">
        <Shield size={13} color="#a1a1aa" />
        <select
          className="select"
          aria-label="Active auth profile"
          style={{ height: 26, fontSize: 11 }}
          value={config.activeAuthProfileId}
          onChange={(e) => {
            if (e.target.value === '__new__') {
              setAddingProfile(true);
            } else {
              onSelectProfile(e.target.value);
            }
          }}
        >
          {config.authProfiles.map((p: AuthProfile) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value="__new__">+ New Auth Profile...</option>
        </select>

        {addingProfile ? (
          <div className="row">
            <input
              className="input"
              style={{ width: 110, height: 26 }}
              placeholder="Profile name"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newProfileName.trim()) {
                  onCreateProfile(newProfileName.trim());
                  setNewProfileName('');
                  setAddingProfile(false);
                } else if (e.key === 'Escape') {
                  setAddingProfile(false);
                }
              }}
              autoFocus
            />
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-icon btn-sm"
            aria-label="Clear cookies and storage for current auth profile"
            title="Clear cookies & storage for current auth profile"
            onClick={() => onClearSession(config.activeAuthProfileId)}
          >
            <Trash2 size={12} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Browser Controls & URL Bar */}
      <form className="url-bar" onSubmit={handleSubmitUrl}>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          aria-label="Go back"
          disabled={!activeTab?.canGoBack}
          onClick={onBack}
          title="Back"
        >
          <ArrowLeft size={13} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          aria-label="Go forward"
          disabled={!activeTab?.canGoForward}
          onClick={onForward}
          title="Forward"
        >
          <ArrowRight size={13} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          aria-label="Reload page"
          onClick={onReload}
          title="Reload"
        >
          <RotateCw size={12} aria-hidden="true" />
        </button>
        <input
          className="input"
          aria-label="Browser URL"
          style={{ height: 26 }}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://your-app.com"
        />
      </form>

      {/* Interaction Mode Pill */}
      <div className="mode-group" role="group" aria-label="Browser interaction mode">
        <button
          type="button"
          aria-pressed={mode === 'browse'}
          className={`mode-btn ${mode === 'browse' ? 'active' : ''}`}
          onClick={() => onModeChange('browse')}
          title="Interact normally with the website (login, navigate)"
        >
          <MousePointer size={12} aria-hidden="true" />
          <span>Browse</span>
        </button>
        <button
          type="button"
          aria-pressed={mode === 'pick'}
          className={`mode-btn ${mode === 'pick' ? 'active' : ''}`}
          onClick={() => onModeChange('pick')}
          title="Inspect & pick an element without triggering navigation"
        >
          <Crosshair size={12} aria-hidden="true" />
          <span>Pick</span>
        </button>
        <button
          type="button"
          aria-pressed={mode === 'record'}
          className={`mode-btn ${mode === 'record' ? 'record-active' : ''}`}
          onClick={() => onModeChange('record')}
          title="Record clicks, typing, uploads, and Enter/Esc into the active test"
        >
          <Circle size={11} fill="currentColor" aria-hidden="true" />
          <span>Record</span>
        </button>
      </div>

      {/* Run / Abort */}
      {isRunning ? (
        <button className="btn btn-danger btn-sm" onClick={onAbortRun}>
          <Square size={12} fill="currentColor" />
          <span>Stop</span>
        </button>
      ) : (
        <button
          className="btn btn-green btn-sm"
          disabled={!canRun}
          onClick={onRunFlow}
          title="Run active test flow"
        >
          <Play size={12} fill="currentColor" />
          <span>Run</span>
        </button>
      )}

      {/* Export Playwright Project */}
      <button
        className="btn btn-primary btn-sm"
        onClick={onOpenExport}
        title="Export clean TypeScript Playwright project matching your Groups"
      >
        <Download size={12} />
        <span>Export Playwright</span>
      </button>
    </header>
  );
};
