import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  Plus,
  Trash2,
} from 'lucide-react';
import type { TestFlow } from '@shared/types';
import { slugify } from '@shared/playwrightExporter';

interface TestExplorerProps {
  flows: TestFlow[];
  activeFlow: TestFlow | null;
  onSelectFlow: (flowId: string) => void;
  onSaveFlow: (flow: TestFlow) => void;
  onDeleteFlow: (flowId: string) => void;
}

export const TestExplorer: React.FC<TestExplorerProps> = ({
  flows,
  activeFlow,
  onSelectFlow,
  onSaveFlow,
  onDeleteFlow,
}) => {
  const [treeExpanded, setTreeExpanded] = useState(true);
  const [creatingTest, setCreatingTest] = useState(false);
  const [newGroup, setNewGroup] = useState('smoke');
  const [newTestName, setNewTestName] = useState('');

  const groupedFlows = flows.reduce<Record<string, TestFlow[]>>((acc, flow) => {
    const g = flow.group || 'ungrouped';
    acc[g] = acc[g] ?? [];
    acc[g].push(flow);
    return acc;
  }, {});

  const handleCreateTest = () => {
    if (!newTestName.trim()) return;
    const id = `${slugify(newGroup)}-${slugify(newTestName)}-${Date.now().toString().slice(-4)}`;
    const flow: TestFlow = {
      id,
      name: newTestName.trim(),
      group: newGroup.trim(),
      steps: [
        {
          id: `step_${Date.now()}`,
          type: 'goto',
          name: 'Open Base URL',
          targetPage: 'main',
          value: '{{baseUrl}}',
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    onSaveFlow(flow);
    onSelectFlow(flow.id);
    setNewTestName('');
    setCreatingTest(false);
  };

  return (
    <div className="section-card">
      <div
        className="section-header"
        style={{ cursor: 'pointer' }}
        onClick={() => setTreeExpanded((v) => !v)}
      >
        <div className="row" style={{ gap: 4 }}>
          {treeExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span>Test Groups ({flows.length})</span>
        </div>
        <button
          className="btn btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            setTreeExpanded(true);
            setCreatingTest((v) => !v);
          }}
          title="Create New Test in Group"
        >
          <Plus size={12} />
          <span>New</span>
        </button>
      </div>

      {treeExpanded && (
        <>
          {creatingTest && (
            <div className="field-col" style={{ paddingTop: 4 }}>
              <input
                className="input"
                placeholder="Group (e.g. auth, checkout)"
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
              />
              <input
                className="input"
                placeholder="Test name (e.g. Login Success)"
                value={newTestName}
                onChange={(e) => setNewTestName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateTest();
                }}
              />
              <div className="row">
                <button className="btn btn-primary btn-sm" onClick={handleCreateTest}>
                  Create Test
                </button>
                <button className="btn btn-sm" onClick={() => setCreatingTest(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {Object.entries(groupedFlows).map(([group, groupFlows]) => (
            <div key={group} className="group-block">
              <div className="group-title">
                <Folder size={12} />
                <span>{group}</span>
              </div>
              {groupFlows.map((flow) => (
                <div
                  key={flow.id}
                  className={`flow-item ${activeFlow?.id === flow.id ? 'active' : ''}`}
                  onClick={() => onSelectFlow(flow.id)}
                >
                  <div className="row" style={{ minWidth: 0 }}>
                    <FileCode2 size={12} />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {flow.name}
                    </span>
                  </div>
                  <button
                    className="btn btn-icon btn-sm"
                    aria-label={`Delete test ${flow.name}`}
                    style={{
                      width: 22,
                      height: 22,
                      border: 'none',
                      background: 'transparent',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFlow(flow.id);
                    }}
                    title="Delete test"
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
};
