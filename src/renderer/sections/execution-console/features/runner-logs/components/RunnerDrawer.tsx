import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Clock, Loader2, XCircle } from 'lucide-react';
import type { RunSummary } from '@shared/types';

interface RunnerDrawerProps {
  summary: RunSummary | null;
  expanded: boolean;
  onToggle: () => void;
}

function readStoredConsoleHeight(): number {
  try {
    const val = Number(localStorage.getItem('ui_studio_console_height'));
    if (!Number.isNaN(val) && val >= 90 && val <= 440) return val;
  } catch {
    // Ignore
  }
  return 160;
}

export const RunnerDrawer: React.FC<RunnerDrawerProps> = ({ summary, expanded, onToggle }) => {
  const [zoomShot, setZoomShot] = useState<string | null>(null);
  const [height, setHeight] = useState(readStoredConsoleHeight);
  const [resizing, setResizing] = useState(false);

  useEffect(() => {
    if (!resizing) return;
    const startRef = { y: 0, h: height };
    let initialized = false;

    const onMouseMove = (e: MouseEvent) => {
      if (!initialized) {
        startRef.y = e.clientY;
        startRef.h = height;
        initialized = true;
      }
      const delta = startRef.y - e.clientY;
      const next = Math.max(90, Math.min(440, startRef.h + delta));
      setHeight(next);
      try {
        localStorage.setItem('ui_studio_console_height', String(next));
      } catch {
        // Ignore
      }
    };
    const onMouseUp = () => setResizing(false);

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [resizing, height]);

  return (
    <section className="runner-drawer">
      {expanded && (
        <div
          className={`h-resizer ${resizing ? 'dragging' : ''}`}
          onMouseDown={() => setResizing(true)}
          title="Drag to resize Execution Console height"
        />
      )}

      <div
        className="runner-header"
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label="Toggle Execution Console"
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        <div className="row" style={{ gap: 8 }} aria-live="polite">
          <span style={{ fontWeight: 600, fontSize: 11 }}>Execution Console</span>
          {summary ? (
            <span
              className={
                summary.status === 'passed'
                  ? 'pill-ok'
                  : summary.status === 'failed'
                    ? 'pill-err'
                    : 'pill-warn'
              }
            >
              {summary.status.toUpperCase()} · {summary.passedSteps}/{summary.totalSteps} steps
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
              Ready — click Run to execute active test flow
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronDown size={14} aria-hidden="true" />
        ) : (
          <ChevronUp size={14} aria-hidden="true" />
        )}
      </div>

      {expanded && (
        <div className="runner-body" style={{ height }}>
          {!summary || summary.logs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: '12px 0' }}>
              No run logs yet.
            </div>
          ) : (
            summary.logs.map((log, idx) => (
              <div key={`${log.stepId}_${idx}`} className="log-row">
                <div className="row" style={{ minWidth: 0, flex: 1 }}>
                  {log.status === 'passed' && <CheckCircle2 size={13} color="#22c55e" />}
                  {log.status === 'failed' && <XCircle size={13} color="#ef4444" />}
                  {log.status === 'running' && <Loader2 size={13} color="#0d99ff" />}
                  {(log.status === 'pending' || log.status === 'skipped') && (
                    <Clock size={13} color="#71717a" />
                  )}
                  <span style={{ fontWeight: 500 }}>{log.label}</span>
                  {log.resolvedValue && (
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>
                      → {log.resolvedValue}
                    </span>
                  )}
                  {log.error && (
                    <span style={{ color: '#fca5a5', marginLeft: 6 }}>{log.error}</span>
                  )}
                </div>
                <div className="row">
                  {log.screenshotDataUrl && (
                    <img
                      src={log.screenshotDataUrl}
                      alt="Step screenshot"
                      className="shot-thumb"
                      onClick={() => setZoomShot(log.screenshotDataUrl!)}
                      title="Click to preview screenshot"
                    />
                  )}
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>
                    {log.durationMs !== undefined ? `${log.durationMs}ms` : log.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {zoomShot && (
        <div className="modal-backdrop" onClick={() => setZoomShot(null)}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>Captured Screenshot</strong>
              <button className="btn btn-sm" onClick={() => setZoomShot(null)}>
                Close
              </button>
            </div>
            <img
              src={zoomShot}
              alt="Full screenshot"
              style={{ width: '100%', borderRadius: 6, border: '1px solid var(--border)' }}
            />
          </div>
        </div>
      )}
    </section>
  );
};
