import { ipcMain } from 'electron';
import type { InteractionMode, ViewportBounds } from '../../src/shared/types';
import type { StudioServices } from '../main/services';
import { IPC_CHANNELS } from './channels';

export function registerBrowserViewIpc(getServices: () => StudioServices): void {
  ipcMain.handle(IPC_CHANNELS.BROWSER.SET_BOUNDS, (_e, bounds: ViewportBounds) => {
    getServices().browser.setBounds(bounds);
  });
  ipcMain.handle(IPC_CHANNELS.BROWSER.SET_VISIBLE, (_e, visible: boolean) => {
    getServices().browser.setVisible(visible);
  });
  ipcMain.handle(IPC_CHANNELS.BROWSER.NAVIGATE, (_e, url: string, tabId?: string) =>
    getServices().browser.navigate(url, tabId, true),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.GO_BACK, (_e, tabId?: string) =>
    getServices().browser.goBack(tabId),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.GO_FORWARD, (_e, tabId?: string) =>
    getServices().browser.goForward(tabId),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.RELOAD, (_e, tabId?: string) =>
    getServices().browser.reload(tabId),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.SWITCH_TAB, (_e, tabId: string) =>
    getServices().browser.switchTab(tabId),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.CLOSE_TAB, (_e, tabId: string) =>
    getServices().browser.closeTab(tabId),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.SET_MODE, (_e, mode: InteractionMode) =>
    getServices().browser.setMode(mode),
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER.SET_AUTH_PROFILE, async (_e, profileId: string) => {
    const { workspace, browser } = getServices();
    const config = await workspace.readConfig();
    const profile = config.authProfiles.find((p) => p.id === profileId);
    if (!profile) return;
    config.activeAuthProfileId = profile.id;
    await workspace.saveConfig(config);
    browser.switchAuthProfile(profile.partition, profile.baseUrl || config.baseUrl);
  });
  ipcMain.handle(IPC_CHANNELS.BROWSER.CLEAR_PROFILE_SESSION, async (_e, profileId: string) => {
    const { workspace, browser } = getServices();
    const config = await workspace.readConfig();
    const profile = config.authProfiles.find((p) => p.id === profileId);
    if (!profile) return;
    await browser.clearProfileSession(profile.partition);
  });
  ipcMain.handle(IPC_CHANNELS.BROWSER.GET_TABS, () => getServices().browser.getTabsInfo());
}
