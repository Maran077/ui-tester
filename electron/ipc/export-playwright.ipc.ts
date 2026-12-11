import { ipcMain } from 'electron';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerExportPlaywrightIpc(getServices: () => StudioServices): void {
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.EXPORT_PLAYWRIGHT,
    async (_e, includeAuthState: boolean) => {
      const { browser, workspace } = getServices();
      const authState = includeAuthState ? await browser.exportStorageState() : null;
      return workspace.exportPlaywrightProject(authState);
    },
  );
}
