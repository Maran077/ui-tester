import React from 'react';
import { Trash2 } from 'lucide-react';
import type { FlowComponent, TestFlow, TestStep } from '@shared/types';

interface ComponentsLibraryProps {
  components: FlowComponent[];
  activeFlow: TestFlow | null;
  onSaveFlow: (flow: TestFlow) => void;
  onSelectStep: (stepId: string) => void;
  onDeleteComponent: (compId: string) => void;
}

export const ComponentsLibrary: React.FC<ComponentsLibraryProps> = ({
  components,
  activeFlow,
  onSaveFlow,
  onSelectStep,
  onDeleteComponent,
}) => {
  const insertComponentIntoFlow = (comp: FlowComponent) => {
    if (!activeFlow) return;
    const inputs: Record<string, string> = {};
    comp.parameters.forEach((p) => {
      inputs[p] = '';
    });
    const step: TestStep = {
      id: `step_${Date.now()}`,
      type: 'component',
      name: comp.name,
      componentId: comp.id,
      inputs,
    };
    onSaveFlow({ ...activeFlow, steps: [...activeFlow.steps, step] });
    onSelectStep(step.id);
  };

  return (
    <div className="section-card">
      <div className="section-header">
        <span>Reusable Components</span>
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: 11, lineHeight: 1.4 }}>
        Check steps in the Tests tab and click "Save Comp" to extract reusable flows. They export
        as typed TypeScript helpers.
      </p>
      {components.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', padding: '8px 0' }}>No components yet.</div>
      ) : (
        components.map((comp) => (
          <div key={comp.id} className="section-card" style={{ background: 'var(--bg-input)' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{comp.name}</strong>
              <div className="row">
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!activeFlow}
                  onClick={() => insertComponentIntoFlow(comp)}
                >
                  + Insert
                </button>
                <button
                  className="btn btn-icon btn-sm"
                  onClick={() => onDeleteComponent(comp.id)}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>
              {comp.steps.length} steps
              {comp.parameters.length > 0 && ` · Inputs: ${comp.parameters.join(', ')}`}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
