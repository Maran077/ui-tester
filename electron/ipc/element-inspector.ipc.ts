import { ipcMain } from 'electron';
import type { LocatorRef } from '../../src/shared/types';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerElementInspectorIpc(getServices: () => StudioServices): void {
  ipcMain.handle(
    IPC_CHANNELS.BROWSER.HIGHLIGHT_LOCATOR,
    (
      _e,
      tabId: string | undefined,
      ref: LocatorRef | null,
      framePath?: string[],
      shadowPath?: string[],
    ) => getServices().browser.highlightLocator(tabId, ref, framePath, shadowPath),
  );
}
