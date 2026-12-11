import React from 'react';
import { ChevronRight, Crosshair } from 'lucide-react';
import type {
  FixtureFile,
  InspectedElement,
  InteractionMode,
  LocatorRef,
  TestStep,
} from '@shared/types';
import { ElementAttributes } from './features/element-inspector/components/ElementAttributes';
import { ManualSelectorOverride } from './features/element-inspector/components/ManualSelectorOverride';
import { QuickElementActions } from './features/element-inspector/components/QuickElementActions';
import { SelectorCandidates } from './features/element-inspector/components/SelectorCandidates';

interface RightPanelProps {
  width: number;
  hasActiveFlow: boolean;
  inspected: InspectedElement | null;
  fixtures: FixtureFile[];
  mode: InteractionMode;
  onCollapse: () => void;
  onSwitchMode: (mode: InteractionMode) => void;
  onAddStep: (step: Omit<TestStep, 'id'>) => void;
  onUpdateInspectedPrimary: (ref: LocatorRef) => void;
  onHighlightLocator: (
    tabId: string | undefined,
    ref: LocatorRef | null,
    framePath?: string[],
    shadowPath?: string[],
  ) => Promise<number>;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  width,
  hasActiveFlow,
  inspected,
  fixtures,
  mode,
  onCollapse,
  onSwitchMode,
  onAddStep,
  onUpdateInspectedPrimary,
  onHighlightLocator,
}) => {
  return (
    <aside className="side-panel right-panel" style={{ width }}>
      <div className="panel-tabs">
        <div
          className="panel-tab active"
          style={{ cursor: 'default', justifyContent: 'flex-start', paddingLeft: 8 }}
        >
          <Crosshair size={13} />
          <span>Element Inspector</span>
        </div>
        <button
          className="btn btn-icon btn-sm"
          aria-label="Collapse right panel"
          style={{ border: 'none', background: 'transparent', alignSelf: 'center' }}
          onClick={onCollapse}
          title="Collapse Right Panel (Cmd/Ctrl+Shift+B)"
        >
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="panel-scroll">
        <div className="section-card">
          <div className="section-header">
            <span>Picked Element</span>
            {inspected ? (
              <span className="mono" style={{ color: 'var(--accent)', textTransform: 'none' }}>
                &lt;{inspected.tagName}&gt;
              </span>
            ) : (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => onSwitchMode(mode === 'pick' ? 'browse' : 'pick')}
              >
                <Crosshair size={11} />
                <span>{mode === 'pick' ? 'Picking...' : 'Pick Element'}</span>
              </button>
            )}
          </div>

          {!inspected ? (
            <div style={{ color: 'var(--text-muted)', lineHeight: 1.45 }}>
              Click <strong>Pick Element</strong> and select any item on the page to inspect its
              deterministic selectors (no AI) and add element actions.
            </div>
          ) : (
            <>
              <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                <span className="pill-ok">
                  {inspected.boundingBox.width}×{inspected.boundingBox.height}px
                </span>
                {inspected.accessibleRole && (
                  <span className="step-badge">role: {inspected.accessibleRole}</span>
                )}
                {inspected.target.framePath.length > 0 && (
                  <span className="pill-warn">iframe ×{inspected.target.framePath.length}</span>
                )}
                {inspected.target.shadowPath.length > 0 && (
                  <span className="pill-warn">shadow ×{inspected.target.shadowPath.length}</span>
                )}
                <button
                  className="btn btn-sm"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => onSwitchMode(mode === 'pick' ? 'browse' : 'pick')}
                >
                  <Crosshair size={11} />
                  <span>{mode === 'pick' ? 'Done' : 'Pick Another'}</span>
                </button>
              </div>

              {inspected.text && (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  Text: <span style={{ color: 'var(--text-primary)' }}>"{inspected.text}"</span>
                </div>
              )}

              <QuickElementActions
                hasActiveFlow={hasActiveFlow}
                inspected={inspected}
                fixtures={fixtures}
                onAddStep={onAddStep}
              />

              <SelectorCandidates
                inspected={inspected}
                onSelectPrimary={onUpdateInspectedPrimary}
                onHighlightLocator={onHighlightLocator}
              />

              <ManualSelectorOverride
                inspected={inspected}
                onSelectPrimary={onUpdateInspectedPrimary}
                onHighlightLocator={onHighlightLocator}
              />

              <ElementAttributes attributes={inspected.attributes} />
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
