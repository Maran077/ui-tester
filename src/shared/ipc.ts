import type {
  BrowserTabInfo,
  DatasetFile,
  ExportResult,
  FlowComponent,
  InspectedElement,
  InteractionMode,
  LocatorRef,
  ProjectConfig,
  RunSummary,
  StepRunLog,
  TestFlow,
  TestStep,
  ViewportBounds,
  WorkspaceSnapshot,
} from "./types";

export interface StudioApi {
  workspace: {
    getSnapshot: () => Promise<WorkspaceSnapshot>;
    openFolder: () => Promise<WorkspaceSnapshot | null>;
    saveConfig: (config: ProjectConfig) => Promise<WorkspaceSnapshot>;
    saveFlow: (flow: TestFlow) => Promise<WorkspaceSnapshot>;
    deleteFlow: (flowId: string) => Promise<WorkspaceSnapshot>;
    saveComponent: (component: FlowComponent) => Promise<WorkspaceSnapshot>;
    deleteComponent: (componentId: string) => Promise<WorkspaceSnapshot>;
    saveDataset: (dataset: DatasetFile) => Promise<WorkspaceSnapshot>;
    deleteDataset: (name: string) => Promise<WorkspaceSnapshot>;
    importDatasetFromDialog: (
      targetDatasetName?: string,
    ) => Promise<{ snapshot: WorkspaceSnapshot; dataset: DatasetFile } | null>;
    exportDatasetToDialog: (
      dataset: DatasetFile,
      format?: 'json' | 'csv',
    ) => Promise<{ filePath: string; rowCount: number } | null>;
    uploadFixtureFromDialog: () => Promise<WorkspaceSnapshot>;
    pickFixtureFromDialog: () => Promise<{
      snapshot: WorkspaceSnapshot;
      fileRef: string;
    } | null>;
    deleteFixture: (relativePath: string) => Promise<WorkspaceSnapshot>;
    setSecret: (key: string, value: string) => Promise<WorkspaceSnapshot>;
    deleteSecret: (key: string) => Promise<WorkspaceSnapshot>;
    exportPlaywright: (
      includeAuthState: boolean,
    ) => Promise<ExportResult | null>;
  };
  browser: {
    setBounds: (bounds: ViewportBounds) => Promise<void>;
    setVisible: (visible: boolean) => Promise<void>;
    navigate: (url: string, tabId?: string) => Promise<void>;
    goBack: (tabId?: string) => Promise<void>;
    goForward: (tabId?: string) => Promise<void>;
    reload: (tabId?: string) => Promise<void>;
    switchTab: (tabId: string) => Promise<void>;
    closeTab: (tabId: string) => Promise<void>;
    setMode: (mode: InteractionMode) => Promise<void>;
    setAuthProfile: (profileId: string) => Promise<void>;
    clearProfileSession: (profileId: string) => Promise<void>;
    highlightLocator: (
      tabId: string | undefined,
      ref: LocatorRef | null,
      framePath?: string[],
      shadowPath?: string[],
    ) => Promise<number>;
    getTabs: () => Promise<BrowserTabInfo[]>;
  };
  runner: {
    runFlow: (flowId: string) => Promise<RunSummary>;
    runSingleStep: (step: TestStep) => Promise<StepRunLog>;
    abort: () => Promise<void>;
  };
  events: {
    onTabsChanged: (
      cb: (tabs: BrowserTabInfo[], activeTabId: string) => void,
    ) => () => void;
    onElementInspected: (cb: (el: InspectedElement) => void) => () => void;
    onStepRecorded: (cb: (step: TestStep) => void) => () => void;
    onRunProgress: (cb: (summary: RunSummary) => void) => () => void;
    onFileChooserHandled: (
      cb: (info: { tabId: string; fileRef: string }) => void,
    ) => () => void;
  };
}
