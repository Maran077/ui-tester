import React, { useState } from 'react';
import { Box, ChevronLeft, Database, Layers } from 'lucide-react';
import type {
  BrowserTabInfo,
  DatasetFile,
  FlowComponent,
  InspectedElement,
  RunSummary,
  TestFlow,
  TestStep,
  WorkspaceSnapshot,
} from '@shared/types';
import { ComponentsLibrary } from './features/components-library/components/ComponentsLibrary';
import { DataManager } from './features/data-manager/components/DataManager';
import { StepPropertiesDrawer } from './features/step-properties/components/StepPropertiesDrawer';
import { StepSequence } from './features/step-sequence/components/StepSequence';
import { TestExplorer } from './features/test-explorer/components/TestExplorer';

interface LeftPanelProps {
  width: number;
  workspace: WorkspaceSnapshot;
  activeFlow: TestFlow | null;
  selectedStep: TestStep | null;
  selectedStepId: string | null;
  inspected: InspectedElement | null;
  tabs: BrowserTabInfo[];
  activeTabId: string;
  lastRun: RunSummary | null;
  onCollapse: () => void;
  onSelectFlow: (flowId: string) => void;
  onSaveFlow: (flow: TestFlow) => void;
  onDeleteFlow: (flowId: string) => void;
  onSelectStep: (stepId: string) => void;
  onAddStep: (step: Omit<TestStep, 'id'>) => void;
  onUpdateStep: (step: TestStep) => void;
  onRunSingleStep: (step: TestStep) => void;
  onOpenVariations: () => void;
  onSaveComponent: (comp: FlowComponent) => void;
  onDeleteComponent: (compId: string) => void;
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

export const LeftPanel: React.FC<LeftPanelProps> = ({
  width,
  workspace,
  activeFlow,
  selectedStep,
  selectedStepId,
  inspected,
  tabs,
  activeTabId,
  lastRun,
  onCollapse,
  onSelectFlow,
  onSaveFlow,
  onDeleteFlow,
  onSelectStep,
  onAddStep,
  onUpdateStep,
  onRunSingleStep,
  onOpenVariations,
  onSaveComponent,
  onDeleteComponent,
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
  const [tab, setTab] = useState<'tests' | 'components' | 'data'>('tests');

  const boundDataset = activeFlow?.datasetRef
    ? workspace.datasets.find((d) => d.name === activeFlow.datasetRef)
    : undefined;

  return (
    <aside className="side-panel left-panel" style={{ width }}>
      <div className="panel-tabs" role="tablist" aria-label="Workspace sections">
        <button
          role="tab"
          aria-selected={tab === 'tests'}
          className={`panel-tab ${tab === 'tests' ? 'active' : ''}`}
          onClick={() => setTab('tests')}
        >
          <Layers size={13} aria-hidden="true" />
          <span>Tests</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'components'}
          className={`panel-tab ${tab === 'components' ? 'active' : ''}`}
          onClick={() => setTab('components')}
        >
          <Box size={13} aria-hidden="true" />
          <span>Components</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'data'}
          className={`panel-tab ${tab === 'data' ? 'active' : ''}`}
          onClick={() => setTab('data')}
        >
          <Database size={13} aria-hidden="true" />
          <span>Data</span>
        </button>
        <button
          className="btn btn-icon btn-sm"
          aria-label="Collapse left panel"
          style={{ border: 'none', background: 'transparent', alignSelf: 'center' }}
          onClick={onCollapse}
          title="Collapse Left Panel (Cmd/Ctrl+B)"
        >
          <ChevronLeft size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="panel-scroll">
        {tab === 'tests' && (
          <>
            <TestExplorer
              flows={workspace.flows}
              activeFlow={activeFlow}
              onSelectFlow={onSelectFlow}
              onSaveFlow={onSaveFlow}
              onDeleteFlow={onDeleteFlow}
            />
            {activeFlow && (
              <StepSequence
                activeFlow={activeFlow}
                selectedStepId={selectedStepId}
                boundDataset={boundDataset}
                inspected={inspected}
                tabs={tabs}
                activeTabId={activeTabId}
                fixtures={workspace.fixtures}
                lastRun={lastRun}
                onSaveFlow={onSaveFlow}
                onSelectStep={onSelectStep}
                onAddStep={onAddStep}
                onUpdateStep={onUpdateStep}
                onSaveComponent={onSaveComponent}
                onOpenVariations={onOpenVariations}
              />
            )}
          </>
        )}

        {tab === 'components' && (
          <ComponentsLibrary
            components={workspace.components}
            activeFlow={activeFlow}
            onSaveFlow={onSaveFlow}
            onSelectStep={onSelectStep}
            onDeleteComponent={onDeleteComponent}
          />
        )}

        {tab === 'data' && (
          <DataManager
            workspace={workspace}
            onSaveDataset={onSaveDataset}
            onDeleteDataset={onDeleteDataset}
            onImportDataset={onImportDataset}
            onExportDataset={onExportDataset}
            onUploadFixture={onUploadFixture}
            onDeleteFixture={onDeleteFixture}
            onSaveVariables={onSaveVariables}
            onSetSecret={onSetSecret}
            onDeleteSecret={onDeleteSecret}
          />
        )}
      </div>

      {tab === 'tests' && activeFlow && (
        <StepPropertiesDrawer
          selectedStep={selectedStep}
          inspected={inspected}
          tabs={tabs}
          fixtures={workspace.fixtures}
          variableKeys={Object.keys(workspace.config.variables)}
          secretKeys={workspace.config.secretKeys}
          onUpdateStep={onUpdateStep}
          onRunSingleStep={onRunSingleStep}
        />
      )}
    </aside>
  );
};
