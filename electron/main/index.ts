import { app, BrowserWindow, Menu } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { IPC_CHANNELS } from '../ipc/channels';
import { registerAllIpc } from '../ipc';
import {
  BrowserManager,
  RunnerEngine,
  WorkspaceManager,
  type StudioServices,
} from './services';

let mainWindow: BrowserWindow | null = null;
let services: StudioServices;

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function createWindow(): Promise<void> {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1520,
    height: 940,
    minWidth: 1120,
    minHeight: 700,
    show: false,
    backgroundColor: '#18181b',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 12 },
    webPreferences: {
      preload: path.resolve(__dirname, '../preload/studioPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  const workspace = new WorkspaceManager();
  const browser = new BrowserManager(mainWindow, workspace, {
    onTabsChanged: (tabs, activeTabId) => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENTS.TABS_CHANGED, tabs, activeTabId);
    },
    onElementInspected: (el) => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENTS.ELEMENT_INSPECTED, el);
    },
    onStepRecorded: (step) => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENTS.STEP_RECORDED, step);
    },
    onFileChooserHandled: (info) => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENTS.FILE_CHOOSER_HANDLED, info);
    },
  });
  const runner = new RunnerEngine(browser, workspace, (summary) => {
    mainWindow?.webContents.send(IPC_CHANNELS.EVENTS.RUN_PROGRESS, summary);
  });

  services = { workspace, browser, runner };

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const prodHtml = path.resolve(__dirname, '../../../dist/index.html');

  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else if (!app.isPackaged && !(await fileExists(prodHtml))) {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(prodHtml);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void workspace.readConfig().then((config) => {
    if (!mainWindow) return;
    const activeProfile =
      config.authProfiles.find((p) => p.id === config.activeAuthProfileId) ??
      config.authProfiles[0];
    browser.initDefaultTab(
      config.baseUrl || 'https://demo.playwright.dev/todomvc',
      activeProfile?.partition || 'persist:profile-default',
    );
  });
}

app.whenReady().then(() => {
  registerAllIpc(() => services);
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
