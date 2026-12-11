import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Play, Sparkles } from 'lucide-react';
import type {
  BrowserTabInfo,
  FixtureFile,
  InspectedElement,
  LocatorStrategy,
  StepType,
  TestStep,
} from '@shared/types';

interface StepPropertiesDrawerProps {
  selectedStep: TestStep | null;
  inspected: InspectedElement | null;
  tabs: BrowserTabInfo[];
  fixtures: FixtureFile[];
  variableKeys: string[];
  secretKeys: string[];
  onUpdateStep: (step: TestStep) => void;
  onRunSingleStep: (step: TestStep) => void;
}

const STRATEGIES: LocatorStrategy[] = [
  'testId',
  'id',
  'role',
  'label',
  'placeholder',
  'text',
  'css',
  'xpath',
];

const STEP_TYPES: { value: StepType; label: string }[] = [
  { value: 'goto', label: 'Go to URL' },
  { value: 'reload', label: 'Reload Page' },
  { value: 'goBack', label: 'Browser Back' },
  { value: 'click', label: 'Click' },
  { value: 'dblclick', label: 'Double Click' },
  { value: 'hover', label: 'Hover Element' },
  { value: 'fill', label: 'Fill Text' },
  { value: 'clear', label: 'Clear Input' },
  { value: 'select', label: 'Select Option' },
  { value: 'check', label: 'Toggle Checkbox' },
  { value: 'press', label: 'Key Press' },
  { value: 'upload', label: 'Upload File' },
  { value: 'screenshot', label: 'Capture Screenshot' },
  { value: 'wait', label: 'Wait (ms)' },
  { value: 'scrollTop', label: 'Jump to Top' },
  { value: 'scrollBottom', label: 'Jump to Bottom' },
  { value: 'scrollUp', label: 'Scroll Up (px)' },
  { value: 'scrollDown', label: 'Scroll Down (px)' },
  { value: 'scrollIntoView', label: 'Scroll Element into View' },
  { value: 'assertVisible', label: 'Assert Visible' },
  { value: 'assertText', label: 'Assert Text' },
  { value: 'assertValue', label: 'Assert Input Value' },
  { value: 'assertNotValue', label: 'Assert Value Is NOT' },
  { value: 'assertAttribute', label: 'Assert Attribute (min/max)' },
  { value: 'assertEnabled', label: 'Assert Enabled' },
  { value: 'assertDisabled', label: 'Assert Disabled' },
  { value: 'assertUrl', label: 'Assert URL' },
  { value: 'forEach', label: 'For Each Pattern (Loop)' },
];

function readStoredHeight(): number {
  try {
    const val = Number(localStorage.getItem('ui_studio_step_props_height'));
    if (!Number.isNaN(val) && val >= 140 && val <= 460) return val;
  } catch {
    // Ignore
  }
  return 230;
}

export const StepPropertiesDrawer: React.FC<StepPropertiesDrawerProps> = ({
  selectedStep,
  inspected,
  tabs,
  fixtures,
  variableKeys,
  secretKeys,
  onUpdateStep,
  onRunSingleStep,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [height, setHeight] = useState(readStoredHeight);
  const [resizing, setResizing] = useState(false);

  useEffect(() => {
    if (!resizing) return;
    const startYRef = { y: 0, h: height };
    let initialized = false;

    const onMouseMove = (e: MouseEvent) => {
      if (!initialized) {
        startYRef.y = e.clientY;
        startYRef.h = height;
        initialized = true;
      }
      const delta = startYRef.y - e.clientY;
      const next = Math.max(140, Math.min(460, startYRef.h + delta));
      setHeight(next);
      try {
        localStorage.setItem('ui_studio_step_props_height', String(next));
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
    <div className="step-props-drawer">
      {expanded && selectedStep && (
        <div
          className={`h-resizer ${resizing ? 'dragging' : ''}`}
          onMouseDown={() => setResizing(true)}
          title="Drag to adjust Step Properties height"
        />
      )}

      <div
        className="step-props-header"
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label="Toggle Step Properties"
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
      >
        <div className="row" style={{ minWidth: 0, gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 11 }}>Step Properties</span>
          {selectedStep ? (
            <span
              className="step-badge"
              style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {selectedStep.type}
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>None selected</span>
          )}
        </div>

        <div className="row" style={{ gap: 4 }}>
          {selectedStep && (
            <button
              className="btn btn-green btn-sm"
              style={{ height: 20, fontSize: 10, padding: '0 6px' }}
              onClick={(e) => {
                e.stopPropagation();
                onRunSingleStep(selectedStep);
              }}
              title="Run only this step"
            >
              <Play size={10} aria-hidden="true" />
              <span>Run Step</span>
            </button>
          )}
          {expanded ? (
            <ChevronDown size={14} aria-hidden="true" />
          ) : (
            <ChevronUp size={14} aria-hidden="true" />
          )}
        </div>
      </div>

      {expanded && (
        <div className="step-props-body" style={{ height: selectedStep ? height : 'auto' }}>
          {!selectedStep ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>
              Click any step above to edit its properties, selector, and timing.
            </div>
          ) : (
            <>
              <div className="field-col">
                <span className="field-label">Step Name</span>
                <input
                  className="input"
                  style={{ height: 25 }}
                  value={selectedStep.name || ''}
                  onChange={(e) => onUpdateStep({ ...selectedStep, name: e.target.value })}
                />
              </div>

              <div className="row">
                <div className="field-col" style={{ flex: 1 }}>
                  <span className="field-label">Action</span>
                  <select
                    className="select"
                    style={{ height: 25 }}
                    value={selectedStep.type}
                    onChange={(e) =>
                      onUpdateStep({ ...selectedStep, type: e.target.value as StepType })
                    }
                  >
                    {STEP_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-col" style={{ flex: 1 }}>
                  <span className="field-label">Target Tab / Popup</span>
                  <select
                    className="select"
                    style={{ height: 25 }}
                    value={selectedStep.targetPage || 'main'}
                    onChange={(e) =>
                      onUpdateStep({ ...selectedStep, targetPage: e.target.value })
                    }
                  >
                    <option value="main">main</option>
                    {tabs
                      .filter((t) => t.alias !== 'main')
                      .map((t) => (
                        <option key={t.id} value={t.alias}>
                          {t.alias}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {selectedStep.useLoopItem !== undefined && (
                <label className="row" style={{ cursor: 'pointer', fontSize: 11 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedStep.useLoopItem)}
                    onChange={(e) =>
                      onUpdateStep({ ...selectedStep, useLoopItem: e.target.checked })
                    }
                  />
                  <span>Target current loop item ($item)</span>
                </label>
              )}

              {selectedStep.target && !selectedStep.useLoopItem && (
                <div className="field-col">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="field-label">Primary Selector</span>
                    {inspected && (
                      <button
                        className="btn btn-sm"
                        style={{ height: 20, fontSize: 10 }}
                        onClick={() =>
                          onUpdateStep({ ...selectedStep, target: inspected.target })
                        }
                      >
                        <Sparkles size={10} />
                        <span>Use Picked</span>
                      </button>
                    )}
                  </div>
                  <div className="row">
                    <select
                      className="select"
                      style={{ width: 82, height: 25 }}
                      value={selectedStep.target.primary.strategy}
                      onChange={(e) =>
                        onUpdateStep({
                          ...selectedStep,
                          target: {
                            ...selectedStep.target!,
                            primary: {
                              ...selectedStep.target!.primary,
                              strategy: e.target.value as LocatorStrategy,
                            },
                          },
                        })
                      }
                    >
                      {STRATEGIES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input mono"
                      style={{ flex: 1, height: 25 }}
                      value={selectedStep.target.primary.value}
                      onChange={(e) =>
                        onUpdateStep({
                          ...selectedStep,
                          target: {
                            ...selectedStep.target!,
                            primary: {
                              ...selectedStep.target!.primary,
                              value: e.target.value,
                            },
                          },
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {selectedStep.type === 'upload' ? (
                <div className="field-col">
                  <span className="field-label">Fixture File or Data Template to Upload</span>
                  <select
                    className="select"
                    style={{ height: 25 }}
                    aria-label="Fixture file to upload"
                    value={selectedStep.fileRef || ''}
                    onChange={(e) =>
                      onUpdateStep({ ...selectedStep, fileRef: e.target.value })
                    }
                  >
                    <option value="">-- Choose fixture --</option>
                    {selectedStep.fileRef &&
                      !fixtures.some((f) => f.relativePath === selectedStep.fileRef) && (
                        <option value={selectedStep.fileRef}>{selectedStep.fileRef}</option>
                      )}
                    {fixtures.map((f) => (
                      <option key={f.relativePath} value={f.relativePath}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input mono"
                    style={{ height: 24, marginTop: 4 }}
                    aria-label="Custom file path or data template"
                    placeholder="fixture.pdf or {{data.upload_file}}"
                    value={selectedStep.fileRef || ''}
                    onChange={(e) =>
                      onUpdateStep({ ...selectedStep, fileRef: e.target.value })
                    }
                  />
                </div>
              ) : selectedStep.type === 'component' ? (
                <div className="field-col">
                  <span className="field-label">Component Inputs</span>
                  {Object.entries(selectedStep.inputs ?? {}).map(([param, val]) => (
                    <div key={param} className="row">
                      <span className="mono" style={{ width: 75 }}>
                        {param}
                      </span>
                      <input
                        className="input"
                        style={{ flex: 1, height: 24 }}
                        value={val}
                        onChange={(e) =>
                          onUpdateStep({
                            ...selectedStep,
                            inputs: { ...(selectedStep.inputs ?? {}), [param]: e.target.value },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              ) : selectedStep.type !== 'scrollTop' &&
                selectedStep.type !== 'scrollBottom' &&
                selectedStep.type !== 'scrollIntoView' &&
                selectedStep.type !== 'reload' &&
                selectedStep.type !== 'goBack' &&
                selectedStep.type !== 'clear' &&
                selectedStep.type !== 'hover' &&
                selectedStep.type !== 'forEach' &&
                selectedStep.type !== 'assertVisible' &&
                selectedStep.type !== 'assertEnabled' &&
                selectedStep.type !== 'assertDisabled' ? (
                <div className="field-col">
                  <span className="field-label">
                    {selectedStep.type === 'wait'
                      ? 'Duration (ms)'
                      : selectedStep.type === 'scrollUp' || selectedStep.type === 'scrollDown'
                        ? 'Scroll Distance (px)'
                        : selectedStep.type === 'screenshot'
                          ? 'Screenshot Name'
                          : selectedStep.type === 'assertAttribute'
                            ? 'Attribute (e.g. min=0 or required)'
                            : 'Value / Expected Text / Key'}
                  </span>
                  <input
                    className="input"
                    style={{ height: 25 }}
                    value={selectedStep.value ?? ''}
                    onChange={(e) => onUpdateStep({ ...selectedStep, value: e.target.value })}
                  />
                  {(variableKeys.length > 0 || secretKeys.length > 0) && (
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      {variableKeys.map((k) => (
                        <button
                          key={k}
                          className="btn btn-sm"
                          style={{ height: 20, fontSize: 10 }}
                          onClick={() =>
                            onUpdateStep({ ...selectedStep, value: `{{${k}}}` })
                          }
                        >
                          {`{{${k}}}`}
                        </button>
                      ))}
                      {secretKeys.map((k) => (
                        <button
                          key={`sec_${k}`}
                          className="btn btn-sm"
                          style={{ height: 20, fontSize: 10 }}
                          onClick={() =>
                            onUpdateStep({ ...selectedStep, value: `{{secret.${k}}}` })
                          }
                        >
                          {`{{secret.${k}}}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              <div className="row" style={{ justifyContent: 'space-between' }}>
                <label className="row" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedStep.options?.disabled)}
                    onChange={(e) =>
                      onUpdateStep({
                        ...selectedStep,
                        options: { ...selectedStep.options, disabled: e.target.checked },
                      })
                    }
                  />
                  <span>Skip step</span>
                </label>
                <div className="row">
                  <span className="field-label">Timeout(ms)</span>
                  <input
                    className="input"
                    style={{ width: 68, height: 24 }}
                    type="number"
                    value={selectedStep.options?.timeoutMs ?? 10000}
                    onChange={(e) =>
                      onUpdateStep({
                        ...selectedStep,
                        options: {
                          ...selectedStep.options,
                          timeoutMs: Number(e.target.value) || 10000,
                        },
                      })
                    }
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
