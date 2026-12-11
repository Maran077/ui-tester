import { ipcMain } from 'electron';
import type { DatasetFile } from '../../src/shared/types';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerDataManagerIpc(getServices: () => StudioServices): void {
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.SAVE_DATASET, (_e, ds: DatasetFile) =>
    getServices().workspace.saveDataset(ds),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.DELETE_DATASET, (_e, name: string) =>
    getServices().workspace.deleteDataset(name),
  );
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.IMPORT_DATASET_FROM_DIALOG,
    (_e, targetDatasetName?: string) =>
      getServices().workspace.importDatasetFromDialog(targetDatasetName),
  );
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACE.EXPORT_DATASET_TO_DIALOG,
    (_e, dataset: DatasetFile, format?: 'json' | 'csv') =>
      getServices().workspace.exportDatasetToDialog(dataset, format),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.UPLOAD_FIXTURE_FROM_DIALOG, () =>
    getServices().workspace.uploadFixtureFromDialog(),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.PICK_FIXTURE_FROM_DIALOG, () =>
    getServices().workspace.pickFixtureFromDialog(),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.DELETE_FIXTURE, (_e, relPath: string) =>
    getServices().workspace.deleteFixture(relPath),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.SET_SECRET, (_e, key: string, value: string) =>
    getServices().workspace.setSecret(key, value),
  );
  ipcMain.handle(IPC_CHANNELS.WORKSPACE.DELETE_SECRET, (_e, key: string) =>
    getServices().workspace.deleteSecret(key),
  );
}
