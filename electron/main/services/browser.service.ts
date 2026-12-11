import { BrowserWindow, dialog, session, WebContentsView } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  BrowserTabInfo,
  InspectedElement,
  InteractionMode,
  LocatorRef,
  TestStep,
  ViewportBounds,
} from "../../../src/shared/types";
import type { WorkspaceManager } from "./workspace.service";

export interface ManagedTab {
  id: string;
  alias: string;
  view: WebContentsView;
  isPopup: boolean;
  openerTabId?: string;
  debuggerAttached: boolean;
  pendingUploadFilePath?: string;
  lastFileTarget?: InspectedElement["target"];
}

export interface BrowserEventHandlers {
  onTabsChanged: (tabs: BrowserTabInfo[], activeTabId: string) => void;
  onElementInspected: (el: InspectedElement) => void;
  onStepRecorded: (step: TestStep) => void;
  onFileChooserHandled: (info: { tabId: string; fileRef: string }) => void;
}

export class BrowserManager {
  private mainWindow: BrowserWindow;
  private workspace: WorkspaceManager;
  private handlers: BrowserEventHandlers;

  private tabs = new Map<string, ManagedTab>();
  private activeTabId: string | null = null;
  private bounds: ViewportBounds = { x: 280, y: 80, width: 800, height: 600 };
  private viewportVisible = true;
  private mode: InteractionMode = "browse";
  private activePartition = "persist:profile-default";
  private popupCounter = 0;
  private inspectorScriptCache: string | null = null;

  constructor(
    mainWindow: BrowserWindow,
    workspace: WorkspaceManager,
    handlers: BrowserEventHandlers,
  ) {
    this.mainWindow = mainWindow;
    this.workspace = workspace;
    this.handlers = handlers;
  }

  private async getInspectorScript(): Promise<string> {
    if (this.inspectorScriptCache) return this.inspectorScriptCache;
    const scriptPath = path.resolve(__dirname, "../../injected/inspector.js");
    try {
      this.inspectorScriptCache = await fs.readFile(scriptPath, "utf-8");
      return this.inspectorScriptCache;
    } catch {
      return "";
    }
  }

  initDefaultTab(initialUrl: string, partition: string): void {
    this.activePartition = partition;
    this.closeAllTabs();
    const tab = this.createTab({
      id: "main",
      alias: "main",
      url: initialUrl,
      isPopup: false,
      partition,
    });
    this.activeTabId = tab.id;
    this.syncViews();
    this.emitTabs();
  }

  private closeAllTabs(): void {
    for (const tab of this.tabs.values()) {
      try {
        this.mainWindow.contentView.removeChildView(tab.view);
        if (tab.debuggerAttached && !tab.view.webContents.isDestroyed()) {
          tab.view.webContents.debugger.detach();
        }
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.close();
        }
      } catch {
        // Ignore cleanup errors
      }
    }
    this.tabs.clear();
    this.activeTabId = null;
    this.popupCounter = 0;
  }

  private createTab(opts: {
    id: string;
    alias: string;
    url?: string;
    isPopup: boolean;
    openerTabId?: string;
    partition: string;
  }): ManagedTab {
    const sess = session.fromPartition(opts.partition);
    const view = new WebContentsView({
      webPreferences: {
        session: sess,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    const tab: ManagedTab = {
      id: opts.id,
      alias: opts.alias,
      view,
      isPopup: opts.isPopup,
      openerTabId: opts.openerTabId,
      debuggerAttached: false,
    };

    this.tabs.set(tab.id, tab);
    this.mainWindow.contentView.addChildView(view);

    const wc = view.webContents;

    // Intercept window.open / target="_blank" popups cleanly as tabs inside center viewport
    wc.setWindowOpenHandler((details) => {
      this.popupCounter += 1;
      const popupAlias = `popup_${this.popupCounter}`;
      const popupTab = this.createTab({
        id: popupAlias,
        alias: popupAlias,
        url: details.url,
        isPopup: true,
        openerTabId: tab.id,
        partition: opts.partition,
      });
      this.activeTabId = popupTab.id;
      this.syncViews();
      this.emitTabs();
      return { action: "deny" };
    });

    wc.on("did-start-loading", () => this.emitTabs());
    wc.on("did-stop-loading", () => {
      this.injectInspectorIntoCurrentPage(tab);
      this.emitTabs();
    });
    wc.on("page-title-updated", () => this.emitTabs());
    wc.on("did-navigate", () => this.emitTabs());
    wc.on("did-navigate-in-page", () => this.emitTabs());

    this.attachDebugger(tab);

    if (opts.url) {
      void wc.loadURL(this.normalizeUrl(opts.url));
    }

    return tab;
  }

  private async attachDebugger(tab: ManagedTab): Promise<void> {
    const wc = tab.view.webContents;
    try {
      wc.debugger.attach("1.3");
      tab.debuggerAttached = true;
    } catch {
      return;
    }

    wc.debugger.on("message", (_event, method, params) => {
      if (
        method === "Runtime.bindingCalled" &&
        params.name === "__uiStudioSend"
      ) {
        this.handlePageMessage(tab, params.payload as string);
      } else if (method === "Page.fileChooserOpened") {
        void this.handleFileChooserOpened(
          tab,
          params as { backendNodeId?: number; mode?: string },
        );
      }
    });

    wc.debugger.on("detach", () => {
      tab.debuggerAttached = false;
    });

    try {
      await wc.debugger.sendCommand("Page.enable");
      await wc.debugger.sendCommand("DOM.enable");
      await wc.debugger.sendCommand("Runtime.enable");
      await wc.debugger.sendCommand("Runtime.addBinding", {
        name: "__uiStudioSend",
      });
      await wc.debugger.sendCommand("Page.setInterceptFileChooserDialog", {
        enabled: true,
      });

      const script = await this.getInspectorScript();
      if (script) {
        await wc.debugger.sendCommand("Page.addScriptToEvaluateOnNewDocument", {
          source: script,
        });
      }
    } catch {
      // Ignore if target closed mid-setup
    }
  }

  private async injectInspectorIntoCurrentPage(tab: ManagedTab): Promise<void> {
    if (!tab.debuggerAttached || tab.view.webContents.isDestroyed()) return;
    const script = await this.getInspectorScript();
    if (!script) return;
    try {
      await tab.view.webContents.debugger.sendCommand("Runtime.evaluate", {
        expression: `${script}\nwindow.__uiStudioSetMode && window.__uiStudioSetMode(${JSON.stringify(this.mode)}, ${JSON.stringify(tab.alias)});`,
      });
    } catch {
      // Ignore evaluation errors during rapid navigations
    }
  }

  private handlePageMessage(tab: ManagedTab, payloadJson: string): void {
    try {
      const msg = JSON.parse(payloadJson) as
        | { type: "inspected"; element: InspectedElement }
        | { type: "recorded"; step: TestStep }
        | { type: "fileTrigger"; target: InspectedElement["target"] };

      if (msg.type === "inspected") {
        this.handlers.onElementInspected({
          ...msg.element,
          tabId: tab.id,
          pageUrl: tab.view.webContents.getURL(),
        });
      } else if (msg.type === "recorded") {
        this.handlers.onStepRecorded({
          ...msg.step,
          targetPage: tab.alias,
        });
      } else if (msg.type === "fileTrigger") {
        tab.lastFileTarget = msg.target;
      }
    } catch {
      // Ignore malformed payloads
    }
  }

  private async handleFileChooserOpened(
    tab: ManagedTab,
    params: { backendNodeId?: number; mode?: string },
  ): Promise<void> {
    if (!tab.debuggerAttached || !params.backendNodeId) return;

    // 1. If the test runner queued a file for this upload step, use it immediately
    if (tab.pendingUploadFilePath) {
      const filePath = tab.pendingUploadFilePath;
      tab.pendingUploadFilePath = undefined;
      try {
        await tab.view.webContents.debugger.sendCommand(
          "DOM.setFileInputFiles",
          {
            backendNodeId: params.backendNodeId,
            files: [filePath],
          },
        );
      } catch {
        // Ignore
      }
      return;
    }

    // 2. Interactive mode: open native file picker and copy chosen file into workspace/fixtures/
    const result = await dialog.showOpenDialog(this.mainWindow, {
      title: "Select File for Upload Step",
      properties: ["openFile"],
    });
    if (result.canceled || result.filePaths.length === 0) return;

    const pickedPath = result.filePaths[0];
    const fileRef = await this.workspace.importFixtureFile(pickedPath);
    const savedAbsPath = this.workspace.resolveFixtureAbsolutePath(fileRef);

    try {
      await tab.view.webContents.debugger.sendCommand("DOM.setFileInputFiles", {
        backendNodeId: params.backendNodeId,
        files: [savedAbsPath],
      });
      this.handlers.onFileChooserHandled({ tabId: tab.id, fileRef });

      if (this.mode === "record" && tab.lastFileTarget) {
        this.handlers.onStepRecorded({
          id: `step_${Date.now()}`,
          type: "upload",
          name: `Upload ${fileRef}`,
          targetPage: tab.alias,
          target: tab.lastFileTarget,
          fileRef,
        });
      }
    } catch {
      // Ignore
    }
  }

  setBounds(bounds: ViewportBounds): void {
    this.bounds = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.max(100, Math.round(bounds.width)),
      height: Math.max(100, Math.round(bounds.height)),
    };
    this.syncViews();
  }

  setVisible(visible: boolean): void {
    this.viewportVisible = visible;
    this.syncViews();
  }

  private syncViews(): void {
    for (const tab of this.tabs.values()) {
      const shouldShow = this.viewportVisible && tab.id === this.activeTabId;
      tab.view.setVisible(shouldShow);
      if (shouldShow) {
        tab.view.setBounds(this.bounds);
      }
    }
  }

  async setMode(mode: InteractionMode): Promise<void> {
    const wasRecording = this.mode === "record" && mode !== "record";
    this.mode = mode;
    for (const tab of this.tabs.values()) {
      if (!tab.debuggerAttached || tab.view.webContents.isDestroyed()) continue;
      try {
        await tab.view.webContents.debugger.sendCommand("Runtime.evaluate", {
          expression: `window.__uiStudioSetMode && window.__uiStudioSetMode(${JSON.stringify(mode)}, ${JSON.stringify(tab.alias)});`,
        });
      } catch {
        // Ignore
      }
    }
    if (wasRecording) {
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  async highlightLocator(
    tabId: string | undefined,
    ref: LocatorRef | null,
    framePath: string[] = [],
    shadowPath: string[] = [],
  ): Promise<number> {
    const tab = this.getTab(tabId);
    if (!tab || !tab.debuggerAttached || tab.view.webContents.isDestroyed())
      return 0;

    try {
      const res = (await tab.view.webContents.debugger.sendCommand(
        "Runtime.evaluate",
        {
          expression: `window.__uiStudioHighlight ? window.__uiStudioHighlight(${JSON.stringify(ref)}, ${JSON.stringify(framePath)}, ${JSON.stringify(shadowPath)}) : 0`,
          returnByValue: true,
        },
      )) as { result?: { value?: number } };
      return Number(res?.result?.value ?? 0);
    } catch {
      return 0;
    }
  }

  getTab(tabId?: string): ManagedTab | undefined {
    if (tabId && this.tabs.has(tabId)) return this.tabs.get(tabId);
    if (tabId) {
      for (const t of this.tabs.values()) {
        if (t.alias === tabId) return t;
      }
    }
    if (this.activeTabId) return this.tabs.get(this.activeTabId);
    return this.tabs.get("main");
  }

  getActiveTabId(): string {
    return this.activeTabId ?? "main";
  }

  getTabsInfo(): BrowserTabInfo[] {
    return Array.from(this.tabs.values()).map((t) => {
      const wc = t.view.webContents;
      return {
        id: t.id,
        alias: t.alias,
        url: wc.getURL() || "about:blank",
        title: wc.getTitle() || t.alias,
        isPopup: t.isPopup,
        openerTabId: t.openerTabId,
        isLoading: wc.isLoading(),
        canGoBack: wc.canGoBack(),
        canGoForward: wc.canGoForward(),
      };
    });
  }

  async navigate(
    url: string,
    tabId?: string,
    fromUserUrlBar = false,
  ): Promise<void> {
    const tab = this.getTab(tabId);
    if (!tab) return;
    const normalized = this.normalizeUrl(url);
    if (fromUserUrlBar && this.mode === "record") {
      this.handlers.onStepRecorded({
        id: `step_${Date.now()}`,
        type: "goto",
        name: `Go to ${normalized}`,
        targetPage: tab.alias,
        value: normalized,
      });
    }
    await tab.view.webContents.loadURL(normalized);
    this.emitTabs();
  }

  goBack(tabId?: string): void {
    const tab = this.getTab(tabId);
    if (tab && tab.view.webContents.canGoBack()) {
      tab.view.webContents.goBack();
    }
  }

  goForward(tabId?: string): void {
    const tab = this.getTab(tabId);
    if (tab && tab.view.webContents.canGoForward()) {
      tab.view.webContents.goForward();
    }
  }

  reload(tabId?: string): void {
    const tab = this.getTab(tabId);
    if (tab) tab.view.webContents.reload();
  }

  switchTab(tabId: string): void {
    if (!this.tabs.has(tabId)) return;
    this.activeTabId = tabId;
    this.syncViews();
    this.emitTabs();
  }

  closeTab(tabId: string): void {
    if (tabId === "main") return;
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    try {
      this.mainWindow.contentView.removeChildView(tab.view);
      if (tab.debuggerAttached && !tab.view.webContents.isDestroyed()) {
        tab.view.webContents.debugger.detach();
      }
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    } catch {
      // Ignore
    }
    this.tabs.delete(tabId);
    if (this.activeTabId === tabId) {
      this.activeTabId = "main";
    }
    this.syncViews();
    this.emitTabs();
  }

  switchAuthProfile(partition: string, fallbackUrl: string): void {
    const currentUrl =
      this.getTab("main")?.view.webContents.getURL() || fallbackUrl;
    this.initDefaultTab(currentUrl, partition);
  }

  async clearProfileSession(partition: string): Promise<void> {
    const sess = session.fromPartition(partition);
    await sess.clearStorageData();
    await sess.clearCache();
    this.reload("main");
  }

  async exportStorageState(): Promise<{
    cookies: unknown[];
    origins: unknown[];
  } | null> {
    try {
      const sess = session.fromPartition(this.activePartition);
      const rawCookies = await sess.cookies.get({});
      const cookies = rawCookies.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain ?? "",
        path: c.path ?? "/",
        expires: c.expirationDate ?? -1,
        httpOnly: Boolean(c.httpOnly),
        secure: Boolean(c.secure),
        sameSite:
          c.sameSite === "strict"
            ? "Strict"
            : c.sameSite === "no_restriction"
              ? "None"
              : "Lax",
      }));

      const origins: unknown[] = [];
      const mainTab = this.getTab("main");
      if (mainTab && mainTab.debuggerAttached) {
        const res = (await mainTab.view.webContents.debugger.sendCommand(
          "Runtime.evaluate",
          {
            expression: `(() => {
            try {
              const items = [];
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k !== null) items.push({ name: k, value: localStorage.getItem(k) ?? '' });
              }
              return { origin: location.origin, localStorage: items };
            } catch { return null; }
          })()`,
            returnByValue: true,
          },
        )) as { result?: { value?: unknown } };
        if (res?.result?.value) {
          origins.push(res.result.value);
        }
      }

      return { cookies, origins };
    } catch {
      return null;
    }
  }

  private normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return "about:blank";
    if (
      /^https?:\/\//i.test(trimmed) ||
      trimmed.startsWith("about:") ||
      trimmed.startsWith("file:")
    ) {
      return trimmed;
    }
    return `https://${trimmed}`;
  }

  private emitTabs(): void {
    this.handlers.onTabsChanged(this.getTabsInfo(), this.getActiveTabId());
  }
}
