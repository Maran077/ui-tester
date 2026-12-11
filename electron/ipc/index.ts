import type { StudioServices } from '../main/services';
import { registerBrowserViewIpc } from './browser-view.ipc';
import { registerComponentsLibraryIpc } from './components-library.ipc';
import { registerDataManagerIpc } from './data-manager.ipc';
import { registerElementInspectorIpc } from './element-inspector.ipc';
import { registerExecutionConsoleIpc } from './execution-console.ipc';
import { registerExportPlaywrightIpc } from './export-playwright.ipc';
import { registerTestExplorerIpc } from './test-explorer.ipc';

export function registerAllIpc(getServices: () => StudioServices): void {
  registerTestExplorerIpc(getServices);
  registerComponentsLibraryIpc(getServices);
  registerDataManagerIpc(getServices);
  registerExportPlaywrightIpc(getServices);
  registerBrowserViewIpc(getServices);
  registerElementInspectorIpc(getServices);
  registerExecutionConsoleIpc(getServices);
}
