import { contextBridge, ipcRenderer } from 'electron';
import type { StudioApi } from '../../src/shared/ipc';
import type {
  BrowserTabInfo,
  DatasetFile,
  FlowComponent,
  InspectedElement,
  InteractionMode,
  LocatorRef,
  ProjectConfig,
  RunSummary,
  TestFlow,
  TestStep,
  ViewportBounds,
} from '../../src/shared/types';
import { IPC_CHANNELS } from '../ipc/channels';

function subscribe<T extends unknown[]>(
  channel: string,
  cb: (...args: T) => void,
): () => void {
  const listener = (_event: Electron.IpcRendererEvent, ...args: unknown[]) => {
    cb(...(args as T));
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const studioApi: StudioApi = {
  workspace: {
    getSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.GET_SNAPSHOT),
    openFolder: () => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.OPEN_FOLDER),
    saveConfig: (config: ProjectConfig) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.SAVE_CONFIG, config),
    saveFlow: (flow: TestFlow) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.SAVE_FLOW, flow),
    deleteFlow: (flowId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.DELETE_FLOW, flowId),
    saveComponent: (component: FlowComponent) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.SAVE_COMPONENT, component),
    deleteComponent: (componentId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.DELETE_COMPONENT, componentId),
    saveDataset: (dataset: DatasetFile) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.SAVE_DATASET, dataset),
    deleteDataset: (name: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.DELETE_DATASET, name),
    importDatasetFromDialog: (targetDatasetName?: string) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.WORKSPACE.IMPORT_DATASET_FROM_DIALOG,
        targetDatasetName,
      ),
    exportDatasetToDialog: (dataset: DatasetFile, format?: 'json' | 'csv') =>
      ipcRenderer.invoke(
        IPC_CHANNELS.WORKSPACE.EXPORT_DATASET_TO_DIALOG,
        dataset,
        format,
      ),
    uploadFixtureFromDialog: () =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.UPLOAD_FIXTURE_FROM_DIALOG),
    pickFixtureFromDialog: () =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.PICK_FIXTURE_FROM_DIALOG),
    deleteFixture: (relativePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.DELETE_FIXTURE, relativePath),
    setSecret: (key: string, value: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.SET_SECRET, key, value),
    deleteSecret: (key: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.DELETE_SECRET, key),
    exportPlaywright: (includeAuthState: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE.EXPORT_PLAYWRIGHT, includeAuthState),
  },
  browser: {
    setBounds: (bounds: ViewportBounds) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.SET_BOUNDS, bounds),
    setVisible: (visible: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.SET_VISIBLE, visible),
    navigate: (url: string, tabId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.NAVIGATE, url, tabId),
    goBack: (tabId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.GO_BACK, tabId),
    goForward: (tabId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.GO_FORWARD, tabId),
    reload: (tabId?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.RELOAD, tabId),
    switchTab: (tabId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.SWITCH_TAB, tabId),
    closeTab: (tabId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.CLOSE_TAB, tabId),
    setMode: (mode: InteractionMode) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.SET_MODE, mode),
    setAuthProfile: (profileId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.SET_AUTH_PROFILE, profileId),
    clearProfileSession: (profileId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER.CLEAR_PROFILE_SESSION, profileId),
    highlightLocator: (
      tabId: string | undefined,
      ref: LocatorRef | null,
      framePath?: string[],
      shadowPath?: string[],
    ) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.BROWSER.HIGHLIGHT_LOCATOR,
        tabId,
        ref,
        framePath,
        shadowPath,
      ),
    getTabs: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER.GET_TABS),
  },
  runner: {
    runFlow: (flowId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.RUNNER.RUN_FLOW, flowId),
    runSingleStep: (step: TestStep) =>
      ipcRenderer.invoke(IPC_CHANNELS.RUNNER.RUN_SINGLE_STEP, step),
    abort: () => ipcRenderer.invoke(IPC_CHANNELS.RUNNER.ABORT),
  },
  events: {
    onTabsChanged: (cb) =>
      subscribe<[BrowserTabInfo[], string]>(IPC_CHANNELS.EVENTS.TABS_CHANGED, cb),
    onElementInspected: (cb) =>
      subscribe<[InspectedElement]>(IPC_CHANNELS.EVENTS.ELEMENT_INSPECTED, cb),
    onStepRecorded: (cb) =>
      subscribe<[TestStep]>(IPC_CHANNELS.EVENTS.STEP_RECORDED, cb),
    onRunProgress: (cb) =>
      subscribe<[RunSummary]>(IPC_CHANNELS.EVENTS.RUN_PROGRESS, cb),
    onFileChooserHandled: (cb) =>
      subscribe<[{ tabId: string; fileRef: string }]>(
        IPC_CHANNELS.EVENTS.FILE_CHOOSER_HANDLED,
        cb,
      ),
  },
};

contextBridge.exposeInMainWorld('studioApi', studioApi);
