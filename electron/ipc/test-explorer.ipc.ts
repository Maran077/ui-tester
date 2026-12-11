import { ipcMain } from 'electron';
import type { ProjectConfig, TestFlow } from '../../src/shared/types';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerTestExplorerIpc(getServices: () => StudioServices): void {
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.GET_SNAPSHOT, () =>
    getServices().workspace.getSnapshot(),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.OPEN_FOLDER, () =>
    getServices().workspace.openWorkspaceDialog(),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.SAVE_CONFIG, (_e, config: ProjectConfig) =>
    getServices().workspace.saveConfig(config),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.SAVE_FLOW, (_e, flow: TestFlow) =>
    getServices().workspace.saveFlow(flow),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.DELETE_FLOW, (_e, flowId: string) =>
    getServices().workspace.deleteFlow(flowId),
  );
}
