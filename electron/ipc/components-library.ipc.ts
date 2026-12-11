import { ipcMain } from 'electron';
import type { FlowComponent } from '../../src/shared/types';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerComponentsLibraryIpc(getServices: () => StudioServices): void {
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.SAVE_COMPONENT, (_e, comp: FlowComponent) =>
    getServices().workspace.saveComponent(comp),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.DELETE_COMPONENT, (_e, compId: string) =>
    getServices().workspace.deleteComponent(compId),
  );
}
