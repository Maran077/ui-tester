import type { BrowserManager } from './browser.service';
import type { RunnerEngine } from './runner.service';
import type { WorkspaceManager } from './workspace.service';

export interface StudioServices {
  workspace: WorkspaceManager;
  browser: BrowserManager;
  runner: RunnerEngine;
}

export { WorkspaceManager } from './workspace.service';
export { BrowserManager } from './browser.service';
export { RunnerEngine } from './runner.service';
