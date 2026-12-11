import React, { useEffect, useRef } from 'react';
import { Circle, Crosshair, ExternalLink, Globe, MousePointer, X } from 'lucide-react';
import type { BrowserTabInfo, InteractionMode } from '@shared/types';

interface CenterViewportProps {
  tabs: BrowserTabInfo[];
  activeTabId: string;
  mode: InteractionMode;
  activeFlowName?: string;
  recordedCount: number;
  modalOpen: boolean;
  isResizing: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onExpandLeft: () => void;
  onExpandRight: () => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onModeChange: (mode: InteractionMode) => void;
}

export const CenterViewport: React.FC<CenterViewportProps> = ({
  tabs,
  activeTabId,
  mode,
  activeFlowName,
  recordedCount,
  modalOpen,
  isResizing,
  leftCollapsed,
  rightCollapsed,
  onExpandLeft,
  onExpandRight,
  onSwitchTab,
  onCloseTab,
  onModeChange,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void window.studioApi.browser.setVisible(!modalOpen && !isResizing);
  }, [modalOpen, isResizing]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let rafId: number | null = null;
    const sendBounds = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const rect = el.getBoundingClientRect();
        void window.studioApi.browser.setBounds({
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        });
      });
    };

    sendBounds();
    const observer = new ResizeObserver(sendBounds);
    observer.observe(el);
    window.addEventListener('resize', sendBounds);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', sendBounds);
    };
  }, []);

  return (
    <main className="center-column">
      {/* Browser Tabs & Panel Restore Controls */}
      <div className="browser-tabbar">
        {leftCollapsed && (
          <button className="btn btn-sm" onClick={onExpandLeft} title="Show Left Panel">
            Show Tests »
          </button>
        )}

        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              className={`browser-tab ${active ? 'active' : ''}`}
              onClick={() => onSwitchTab(tab.id)}
              title={`${tab.alias}: ${tab.url}`}
            >
              {tab.isPopup ? <ExternalLink size={11} /> : <Globe size={11} />}
              <span className="browser-tab-title">
                {tab.isPopup ? `[${tab.alias}] ` : ''}
                {tab.title || tab.alias}
              </span>
              {tab.isPopup && (
                <X
                  size={11}
                  style={{ opacity: 0.7 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                />
              )}
            </div>
          );
        })}

        {rightCollapsed && (
          <button
            className="btn btn-sm"
            style={{ marginLeft: 'auto' }}
            onClick={onExpandRight}
            title="Show Right Inspector"
          >
            « Show Inspector
          </button>
        )}
      </div>

      {/* Mode Banner */}
      <div className={`mode-banner ${mode}`}>
        <div className="row" style={{ minWidth: 0 }}>
          {mode === 'browse' && (
            <>
              <MousePointer size={12} />
              <span>
                <strong>Browse Mode:</strong> Log in or navigate normally (sessions stay saved).
              </span>
            </>
          )}
          {mode === 'pick' && (
            <>
              <Crosshair size={12} />
              <span>
                <strong>Pick Mode:</strong> Click any element on the page to inspect selectors on
                the right without triggering navigation.
              </span>
            </>
          )}
          {mode === 'record' && (
            <>
              <Circle size={11} fill="currentColor" />
              <span>
                <strong>Recording</strong>
                {activeFlowName ? ` into "${activeFlowName}"` : ''}: every click, typed value,
                dropdown, upload, scroll & key press is captured to repeat on Run
                {recordedCount > 0 ? ` (${recordedCount} steps captured)` : ''}.
              </span>
            </>
          )}
        </div>
        {mode !== 'browse' && (
          <button className="btn btn-sm" onClick={() => onModeChange('browse')}>
            {mode === 'record' ? 'Stop Recording' : 'Done Picking'}
          </button>
        )}
      </div>

      {/* Native Electron WebContentsView sits directly over this measured rectangle */}
      <div ref={hostRef} className="viewport-host">
        {isResizing && (
          <div className="viewport-resizing-hint">Resizing workspace panels...</div>
        )}
      </div>
    </main>
  );
};
