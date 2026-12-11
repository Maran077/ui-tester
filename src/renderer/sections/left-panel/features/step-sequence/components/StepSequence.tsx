import React, { useState } from 'react';
import { GripVertical, Table2, Trash2 } from 'lucide-react';
import type {
  BrowserTabInfo,
  DatasetFile,
  FixtureFile,
  FlowComponent,
  InspectedElement,
  RunSummary,
  StepType,
  TestFlow,
  TestStep,
} from '@shared/types';
import { formatLocatorDisplay } from '@shared/selectorEngine';
import { slugify } from '@shared/playwrightExporter';
import { AddActionMenu } from './AddActionMenu';

interface StepSequenceProps {
  activeFlow: TestFlow;
  selectedStepId: string | null;
  boundDataset?: DatasetFile;
  inspected: InspectedElement | null;
  tabs: BrowserTabInfo[];
  activeTabId: string;
  fixtures: FixtureFile[];
  lastRun: RunSummary | null;
  onSaveFlow: (flow: TestFlow) => void;
  onSelectStep: (stepId: string) => void;
  onAddStep: (step: Omit<TestStep, 'id'>) => void;
  onUpdateStep: (step: TestStep) => void;
  onSaveComponent: (comp: FlowComponent) => void;
  onOpenVariations: () => void;
}

const INLINE_VALUE_TYPES = new Set<StepType>([
  'goto',
  'fill',
  'select',
  'press',
  'wait',
  'scrollUp',
  'scrollDown',
  'assertText',
  'assertValue',
  'assertNotValue',
  'assertAttribute',
  'assertUrl',
  'screenshot',
]);

export const StepSequence: React.FC<StepSequenceProps> = ({
  activeFlow,
  selectedStepId,
  boundDataset,
  inspected,
  tabs,
  activeTabId,
  fixtures,
  lastRun,
  onSaveFlow,
  onSelectStep,
  onAddStep,
  onUpdateStep,
  onSaveComponent,
  onOpenVariations,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [checkedStepIds, setCheckedStepIds] = useState<string[]>([]);
  const [extractingComp, setExtractingComp] = useState(false);
  const [compName, setCompName] = useState('');

  const handleDropStep = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      setDropIndex(null);
      return;
    }
    const nextSteps = [...activeFlow.steps];
    const [moved] = nextSteps.splice(dragIndex, 1);
    nextSteps.splice(targetIdx, 0, moved);
    onSaveFlow({ ...activeFlow, steps: nextSteps });
    setDragIndex(null);
    setDropIndex(null);
  };

  const deleteStep = (stepId: string) => {
    onSaveFlow({
      ...activeFlow,
      steps: activeFlow.steps.filter((s) => s.id !== stepId),
    });
  };

  const handleExtractComponent = () => {
    if (!compName.trim() || checkedStepIds.length === 0) return;
    const selected = activeFlow.steps.filter((s) => checkedStepIds.includes(s.id));
    const paramSet = new Set<string>();
    const compSteps = selected.map((s) => {
      const cloned = { ...s };
      if (cloned.value) {
        const matches = cloned.value.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g);
        for (const m of matches) {
          paramSet.add(m[1]);
        }
      }
      return cloned;
    });

    const comp: FlowComponent = {
      id: `${slugify(compName)}-${Date.now().toString().slice(-4)}`,
      name: compName.trim(),
      parameters: Array.from(paramSet),
      steps: compSteps,
      updatedAt: new Date().toISOString(),
    };
    onSaveComponent(comp);

    const firstIdx = activeFlow.steps.findIndex((s) => checkedStepIds.includes(s.id));
    const remaining = activeFlow.steps.filter((s) => !checkedStepIds.includes(s.id));
    const inputs: Record<string, string> = {};
    comp.parameters.forEach((p) => {
      inputs[p] = `{{${p}}}`;
    });
    const compStep: TestStep = {
      id: `step_${Date.now()}`,
      type: 'component',
      name: `Run ${comp.name}`,
      componentId: comp.id,
      inputs,
    };
    remaining.splice(firstIdx, 0, compStep);
    onSaveFlow({ ...activeFlow, steps: remaining });

    setCheckedStepIds([]);
    setCompName('');
    setExtractingComp(false);
  };

  return (
    <div className="section-card">
      <div className="section-header">
        <span>Steps ({activeFlow.steps.length})</span>
        <div className="row" style={{ gap: 4 }}>
          <AddActionMenu
            inspected={inspected}
            tabs={tabs}
            activeTabId={activeTabId}
            fixtures={fixtures}
            onAddStep={onAddStep}
          />
          <button
            className={`btn btn-sm ${boundDataset ? 'btn-primary' : ''}`}
            onClick={onOpenVariations}
            title="Run this single test across multiple input variations"
          >
            <Table2 size={11} />
            <span>{boundDataset ? `Inputs (${boundDataset.rows.length})` : 'Multi-Input'}</span>
          </button>
          {checkedStepIds.length > 0 && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setExtractingComp(true)}
            >
              Save Comp ({checkedStepIds.length})
            </button>
          )}
        </div>
      </div>

      {extractingComp && (
        <div className="row">
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="Component name (e.g. Login)"
            value={compName}
            onChange={(e) => setCompName(e.target.value)}
          />
          <button className="btn btn-primary btn-sm" onClick={handleExtractComponent}>
            Save
          </button>
        </div>
      )}

      {activeFlow.steps.map((step, index) => {
        const runStatus = lastRun?.logs.find((l) => l.stepId === step.id)?.status;
        const checked = checkedStepIds.includes(step.id);
        const hasInlineValue = INLINE_VALUE_TYPES.has(step.type);

        return (
          <div
            key={step.id}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(e) => {
              e.preventDefault();
              if (dropIndex !== index) setDropIndex(index);
            }}
            onDragLeave={() => {
              if (dropIndex === index) setDropIndex(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              handleDropStep(index);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setDropIndex(null);
            }}
            className={`step-card ${selectedStepId === step.id ? 'active' : ''} ${
              dropIndex === index && dragIndex !== index ? 'drag-over' : ''
            }`}
            onClick={() => onSelectStep(step.id)}
          >
            <span className="drag-handle" title="Drag to reorder step">
              <GripVertical size={13} />
            </span>
            <input
              type="checkbox"
              checked={checked}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                setCheckedStepIds((prev) =>
                  e.target.checked
                    ? [...prev, step.id]
                    : prev.filter((id) => id !== step.id),
                );
              }}
              title="Select step to save as reusable Component"
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row" style={{ gap: 5 }}>
                <span className="step-badge">{step.type}</span>
                {runStatus === 'passed' && (
                  <span style={{ color: 'var(--green)', fontSize: 10 }}>●</span>
                )}
                {runStatus === 'failed' && (
                  <span style={{ color: 'var(--red)', fontSize: 10 }}>●</span>
                )}
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontWeight: 500,
                  }}
                >
                  {step.name || step.type}
                </span>
              </div>
              {step.target && (
                <div
                  className="mono"
                  style={{
                    fontSize: 10,
                    color: 'var(--text-muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginTop: 2,
                  }}
                >
                  {formatLocatorDisplay(step.target.primary)}
                </div>
              )}
              {hasInlineValue && (
                <input
                  className="step-inline-input"
                  value={step.value ?? ''}
                  placeholder="Enter value..."
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateStep({ ...step, value: e.target.value })}
                  title="Edit step input value directly"
                />
              )}
              {step.type === 'forEach' && (
                <div className="loop-children" onClick={(e) => e.stopPropagation()}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 10, color: '#93c5fd', fontWeight: 600 }}>
                      RUN ON EVERY MATCH ({step.children?.length ?? 0} checks)
                    </span>
                    <AddActionMenu
                      inspected={inspected}
                      tabs={tabs}
                      activeTabId={activeTabId}
                      fixtures={fixtures}
                      isLoopChild
                      buttonLabel="Add Check ▾"
                      onAddStep={(partial) => {
                        const childStep: TestStep = {
                          ...partial,
                          id: `step_${Date.now()}`,
                        };
                        onUpdateStep({
                          ...step,
                          children: [...(step.children ?? []), childStep],
                        });
                        onSelectStep(childStep.id);
                      }}
                    />
                  </div>
                  {(step.children ?? []).map((child) => {
                    const childInline = INLINE_VALUE_TYPES.has(child.type);
                    return (
                      <div
                        key={child.id}
                        className={`step-card ${selectedStepId === child.id ? 'active' : ''}`}
                        style={{ padding: '5px 6px' }}
                        onClick={() => onSelectStep(child.id)}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="row" style={{ gap: 4 }}>
                            <span className="step-badge">{child.type}</span>
                            {child.useLoopItem && (
                              <span className="step-badge" style={{ color: '#93c5fd' }}>
                                $item
                              </span>
                            )}
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                fontSize: 11,
                              }}
                            >
                              {child.name || child.type}
                            </span>
                          </div>
                          {childInline && (
                            <input
                              className="step-inline-input"
                              value={child.value ?? ''}
                              placeholder="Enter value..."
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                onUpdateStep({
                                  ...step,
                                  children: (step.children ?? []).map((c) =>
                                    c.id === child.id ? { ...c, value: e.target.value } : c,
                                  ),
                                })
                              }
                            />
                          )}
                        </div>
                        <button
                          className="btn btn-icon btn-sm"
                          aria-label={`Delete check ${child.name || child.type}`}
                          style={{ width: 22, height: 22 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateStep({
                              ...step,
                              children: (step.children ?? []).filter((c) => c.id !== child.id),
                            });
                          }}
                          title="Delete sub-step"
                        >
                          <Trash2 size={10} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <button
              className="btn btn-icon btn-sm"
              aria-label={`Delete step ${step.name || step.type}`}
              style={{ width: 22, height: 22 }}
              onClick={(e) => {
                e.stopPropagation();
                deleteStep(step.id);
              }}
              title="Delete step"
            >
              <Trash2 size={11} aria-hidden="true" />
            </button>
          </div>
        );
      })}

      {activeFlow.steps.length === 0 && (
        <div style={{ color: 'var(--text-muted)', fontSize: 11, padding: '6px 2px' }}>
          No steps yet. Click <strong>+ Add ▾</strong> above, <strong>Pick</strong> an element,
          or click <strong>Record</strong>.
        </div>
      )}
    </div>
  );
};
