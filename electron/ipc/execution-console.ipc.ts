import { ipcMain } from 'electron';
import type { TestStep } from '../../src/shared/types';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerExecutionConsoleIpc(getServices: () => StudioServices): void {
  ipcMain.handle(IPC_CHANNELS.RUNNER.RUN_FLOW, (_e, flowId: string) =>
    getServices().runner.runFlow(flowId),
  );
  ipcMain.handle(IPC_CHANNELS.RUNNER.RUN_SINGLE_STEP, (_e, step: TestStep) =>
    getServices().runner.runSingleStep(step),
  );
  ipcMain.handle(IPC_CHANNELS.RUNNER.ABORT, () => {
    getServices().runner.abort();
  });
}
