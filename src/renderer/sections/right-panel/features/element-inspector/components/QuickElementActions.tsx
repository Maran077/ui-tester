import React, { useEffect, useState } from 'react';
import { Plus, Repeat } from 'lucide-react';
import type { FixtureFile, InspectedElement, StepType, TestStep } from '@shared/types';
import { formatLocatorDisplay } from '@shared/selectorEngine';

interface QuickElementActionsProps {
  hasActiveFlow: boolean;
  inspected: InspectedElement;
  fixtures: FixtureFile[];
  onAddStep: (step: Omit<TestStep, 'id'>) => void;
}

export const QuickElementActions: React.FC<QuickElementActionsProps> = ({
  hasActiveFlow,
  inspected,
  fixtures,
  onAddStep,
}) => {
  const [quickValue, setQuickValue] = useState('');
  const [quickFileRef, setQuickFileRef] = useState(fixtures[0]?.relativePath || '');

  useEffect(() => {
    if (!quickFileRef && fixtures[0]) {
      setQuickFileRef(fixtures[0].relativePath);
    }
  }, [fixtures, quickFileRef]);

  const addElementStep = (type: StepType, value?: string, fileRef?: string) => {
    onAddStep({
      type,
      name: `${type} ${formatLocatorDisplay(inspected.target.primary)}`,
      targetPage: inspected.tabId || 'main',
      target: inspected.target,
      value,
      fileRef,
      options: type === 'fill' ? { clearFirst: true } : undefined,
    });
  };

  const addForEachPatternStep = () => {
    const patternCandidate = inspected.target.candidates.find((c) => c.matches > 1);
    const chosenTarget = patternCandidate
      ? {
          ...inspected.target,
          primary: {
            strategy: patternCandidate.strategy,
            value: patternCandidate.value,
            roleName: patternCandidate.roleName,
          },
        }
      : inspected.target;

    const now = Date.now();
    const isNumInput = inspected.tagName === 'input' && inspected.inputType === 'number';
    const starterChildren: TestStep[] = isNumInput
      ? [
          {
            id: `step_${now}_1`,
            type: 'fill',
            name: 'Try invalid string "abc"',
            useLoopItem: true,
            value: quickValue || 'abc',
            options: { clearFirst: true },
          },
          {
            id: `step_${now}_2`,
            type: 'assertNotValue',
            name: 'Ensure string rejected',
            useLoopItem: true,
            value: quickValue || 'abc',
          },
        ]
      : [
          {
            id: `step_${now}_1`,
            type: inspected.isInput ? 'fill' : 'assertVisible',
            name: inspected.isInput ? 'Fill each matched input' : 'Verify each match visible',
            useLoopItem: true,
            value: inspected.isInput ? quickValue : undefined,
          },
        ];

    onAddStep({
      type: 'forEach',
      name: `For each ${formatLocatorDisplay(chosenTarget.primary)}`,
      targetPage: inspected.tabId || 'main',
      target: chosenTarget,
      children: starterChildren,
    });
  };

  return (
    <div
      className="field-col"
      style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}
    >
      <span className="field-label">Add Action on This Element</span>
      <input
        className="input"
        style={{ height: 26 }}
        placeholder="Value / text / attr=val ({{var}}, {{data.col}})"
        value={quickValue}
        onChange={(e) => setQuickValue(e.target.value)}
      />
      <div className="action-grid">
        <button
          className="btn btn-primary btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('click')}
        >
          <Plus size={11} /> Click
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('dblclick')}
        >
          + Double Click
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('hover')}
        >
          + Hover
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('fill', quickValue)}
        >
          + Fill Text
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('clear')}
        >
          + Clear Input
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('select', quickValue)}
        >
          + Select Option
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('assertVisible')}
        >
          + Assert Visible
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('assertText', quickValue || inspected.text)}
        >
          + Assert Text
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() =>
            addElementStep('assertValue', quickValue || inspected.attributes.value || '')
          }
        >
          + Assert Value
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('assertNotValue', quickValue || 'abc')}
        >
          + Not Value
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('assertAttribute', quickValue || 'min=0')}
        >
          + Assert Attr
        </button>
        <button
          className="btn btn-sm"
          disabled={!hasActiveFlow}
          onClick={() => addElementStep('assertEnabled')}
        >
          + Assert Enabled
        </button>
      </div>

      <button
        className="btn btn-sm"
        style={{ borderColor: 'var(--accent)', color: '#93c5fd', marginTop: 2 }}
        disabled={!hasActiveFlow}
        onClick={addForEachPatternStep}
        title="Run a check/test on EVERY element matching this pattern in the DOM"
      >
        <Repeat size={11} />
        <span>+ For Each Matching Pattern (Loop)</span>
      </button>

      {fixtures.length > 0 && (
        <div className="row">
          <select
            className="select"
            style={{ flex: 1, height: 24 }}
            value={quickFileRef}
            onChange={(e) => setQuickFileRef(e.target.value)}
          >
            {fixtures.map((f) => (
              <option key={f.relativePath} value={f.relativePath}>
                {f.name}
              </option>
            ))}
          </select>
          <button
            className="btn btn-sm"
            disabled={!hasActiveFlow}
            onClick={() => addElementStep('upload', undefined, quickFileRef)}
          >
            + Upload
          </button>
        </div>
      )}
    </div>
  );
};
