import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BrowserTabInfo,
  DatasetFile,
  ExportResult,
  FlowComponent,
  InspectedElement,
  InteractionMode,
  LocatorRef,
  RunSummary,
  TestFlow,
  TestStep,
  WorkspaceSnapshot,
} from "../shared/types";
import { slugify } from "../shared/playwrightExporter";
import { CenterViewport } from "./sections/center-viewport/features/browser-view/components/CenterViewport";
import { RunnerDrawer } from "./sections/execution-console/features/runner-logs/components/RunnerDrawer";
import { LeftPanel } from "./sections/left-panel/LeftPanel";
import { ExportModal } from "./sections/modals/features/export-playwright/components/ExportModal";
import { VariationsModal } from "./sections/modals/features/variations/components/VariationsModal";
import { RightPanel } from "./sections/right-panel/RightPanel";
import { TopBar } from "./sections/topbar/features/navigation/components/TopBar";

function readStoredWidth(
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  try {
    const raw = Number(localStorage.getItem(key));
    if (!Number.isNaN(raw) && raw >= min && raw <= max) return raw;
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

export const App: React.FC = () => {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  const [tabs, setTabs] = useState<BrowserTabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>("main");
  const [mode, setMode] = useState<InteractionMode>("browse");
  const [recordedCount, setRecordedCount] = useState(0);
  const [inspected, setInspected] = useState<InspectedElement | null>(null);

  const [leftWidth, setLeftWidth] = useState(() =>
    readStoredWidth("ui_studio_left_width", 300, 220, 540),
  );
  const [rightWidth, setRightWidth] = useState(() =>
    readStoredWidth("ui_studio_right_width", 330, 260, 560),
  );
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [resizingSide, setResizingSide] = useState<"left" | "right" | null>(
    null,
  );

  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [drawerExpanded, setDrawerExpanded] = useState(false);

  const [variationsModalOpen, setVariationsModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [includeAuthOnExport, setIncludeAuthOnExport] = useState(true);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  useEffect(() => {
    void window.studioApi.workspace.getSnapshot().then((snap) => {
      setWorkspace(snap);
      if (snap.flows.length > 0) {
        setActiveFlowId(snap.flows[0].id);
        setSelectedStepId(snap.flows[0].steps[0]?.id ?? null);
      }
    });
    void window.studioApi.browser.getTabs().then((initialTabs) => {
      if (initialTabs.length > 0) {
        setTabs(initialTabs);
        setActiveTabId(initialTabs[0].id);
      }
    });

    const unsubTabs = window.studioApi.events.onTabsChanged(
      (nextTabs, activeId) => {
        setTabs(nextTabs);
        setActiveTabId(activeId);
      },
    );
    const unsubInspect = window.studioApi.events.onElementInspected((el) => {
      setInspected(el);
    });
    const unsubRun = window.studioApi.events.onRunProgress((summary) => {
      setRunSummary(summary);
      setDrawerExpanded(true);
    });

    return () => {
      unsubTabs();
      unsubInspect();
      unsubRun();
    };
  }, []);

  // Keyboard shortcuts for collapsing side panels (Cmd/Ctrl+B, Cmd/Ctrl+Shift+B)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (e.shiftKey) {
          setRightCollapsed((v) => !v);
        } else {
          setLeftCollapsed((v) => !v);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Handle draggable left/right panel resizing
  useEffect(() => {
    if (!resizingSide) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (resizingSide === "left") {
        const next = Math.max(220, Math.min(540, e.clientX));
        setLeftWidth(next);
        try {
          localStorage.setItem("ui_studio_left_width", String(next));
        } catch {
          // Ignore
        }
      } else {
        const next = Math.max(
          260,
          Math.min(560, window.innerWidth - e.clientX),
        );
        setRightWidth(next);
        try {
          localStorage.setItem("ui_studio_right_width", String(next));
        } catch {
          // Ignore
        }
      }
    };

    const handleMouseUp = () => {
      setResizingSide(null);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [resizingSide]);

  const activeFlow = useMemo(
    () => workspace?.flows.find((f) => f.id === activeFlowId) ?? null,
    [workspace, activeFlowId],
  );

  // Keep latest activeFlow in a ref so rapid recorded steps never overwrite each other
  const activeFlowRef = useRef<TestFlow | null>(activeFlow);
  useEffect(() => {
    activeFlowRef.current = activeFlow;
  }, [activeFlow]);

  const selectedStep = useMemo(() => {
    const findInList = (list: TestStep[]): TestStep | null => {
      for (const s of list) {
        if (s.id === selectedStepId) return s;
        if (s.children) {
          const nested = findInList(s.children);
          if (nested) return nested;
        }
      }
      return null;
    };
    return activeFlow ? findInList(activeFlow.steps) : null;
  }, [activeFlow, selectedStepId]);

  const pendingFlowSaveRef = useRef<{ flow: TestFlow; timer: number } | null>(
    null,
  );

  const flushPendingFlowSave = useCallback(async () => {
    const pending = pendingFlowSaveRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pendingFlowSaveRef.current = null;
    const snap = await window.studioApi.workspace.saveFlow(pending.flow);
    setWorkspace(snap);
  }, []);

  const saveFlow = useCallback(async (flow: TestFlow) => {
    if (pendingFlowSaveRef.current) {
      window.clearTimeout(pendingFlowSaveRef.current.timer);
      pendingFlowSaveRef.current = null;
    }
    activeFlowRef.current = flow;
    const snap = await window.studioApi.workspace.saveFlow(flow);
    setWorkspace(snap);
  }, []);

  const saveFlowDebounced = useCallback((flow: TestFlow) => {
    activeFlowRef.current = flow;
    // Optimistically update UI state at 60fps without blocking on IPC/disk
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            flows: prev.flows.map((f) => (f.id === flow.id ? flow : f)),
          }
        : prev,
    );
    if (pendingFlowSaveRef.current) {
      window.clearTimeout(pendingFlowSaveRef.current.timer);
    }
    const timer = window.setTimeout(() => {
      pendingFlowSaveRef.current = null;
      void window.studioApi.workspace
        .saveFlow(flow)
        .then((snap) => setWorkspace(snap));
    }, 180);
    pendingFlowSaveRef.current = { flow, timer };
  }, []);

  // Subscribe once to recorded steps using activeFlowRef so rapid flushes append sequentially
  useEffect(() => {
    const unsubRecord = window.studioApi.events.onStepRecorded((step) => {
      const current = activeFlowRef.current;
      if (!current) return;
      const updated: TestFlow = {
        ...current,
        steps: [...current.steps, step],
      };
      void saveFlow(updated);
      setSelectedStepId(step.id);
      setRecordedCount((c) => c + 1);
    });
    return () => unsubRecord();
  }, [saveFlow]);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const handleModeChange = async (nextMode: InteractionMode) => {
    if (nextMode === "record") {
      setRecordedCount(0);
      // Ensure the recorded flow starts from the current URL so replay works reliably
      if (
        activeFlow &&
        activeFlow.steps.length === 0 &&
        activeTab?.url &&
        activeTab.url !== "about:blank"
      ) {
        const startStep: TestStep = {
          id: `step_${Date.now()}`,
          type: "goto",
          name: `Start at ${activeTab.url}`,
          targetPage: activeTab.alias || "main",
          value: activeTab.url,
        };
        await saveFlow({ ...activeFlow, steps: [startStep] });
      }
    }
    setMode(nextMode);
    await window.studioApi.browser.setMode(nextMode);
  };

  const handleAddStep = async (partial: Omit<TestStep, "id">) => {
    if (!activeFlow) return;
    const step: TestStep = {
      ...partial,
      id: `step_${Date.now()}`,
    };
    await saveFlow({
      ...activeFlow,
      steps: [...activeFlow.steps, step],
    });
    setSelectedStepId(step.id);
  };

  const handleUpdateInspectedPrimary = (ref: LocatorRef) => {
    if (!inspected) return;
    setInspected({
      ...inspected,
      target: {
        ...inspected.target,
        primary: ref,
      },
    });
  };

  const handleUpdateStep = (step: TestStep) => {
    if (!activeFlow) return;
    const replaceInList = (list: TestStep[]): TestStep[] =>
      list.map((s) => {
        if (s.id === step.id) return step;
        if (s.children) {
          return { ...s, children: replaceInList(s.children) };
        }
        return s;
      });
    saveFlowDebounced({
      ...activeFlow,
      steps: replaceInList(activeFlow.steps),
    });
  };

  const handleRunSingleStep = async (step: TestStep) => {
    await flushPendingFlowSave();
    setDrawerExpanded(true);
    const log = await window.studioApi.runner.runSingleStep(step);
    setRunSummary({
      runId: `single_${Date.now()}`,
      flowId: activeFlow?.id || "single",
      status: log.status === "passed" ? "passed" : "failed",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      totalSteps: 1,
      passedSteps: log.status === "passed" ? 1 : 0,
      failedSteps: log.status === "failed" ? 1 : 0,
      logs: [log],
    });
  };

  const handleRunFlow = async () => {
    if (!activeFlow) return;
    await flushPendingFlowSave();
    setDrawerExpanded(true);
    if (mode !== "browse") {
      await handleModeChange("browse");
    }
    await window.studioApi.runner.runFlow(activeFlow.id);
  };

  const handleExport = async () => {
    await flushPendingFlowSave();
    const res =
      await window.studioApi.workspace.exportPlaywright(includeAuthOnExport);
    if (res) {
      setExportResult(res);
    }
  };

  if (!workspace) {
    return (
      <div
        className="app-shell"
        style={{
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-secondary)",
        }}
      >
        Loading UI-testing Studio...
      </div>
    );
  }

  const anyModalOpen = exportModalOpen || variationsModalOpen;

  return (
    <div className="app-shell">
      <TopBar
        config={workspace.config}
        activeTab={activeTab}
        mode={mode}
        isRunning={runSummary?.status === "running"}
        canRun={Boolean(activeFlow && activeFlow.steps.length > 0)}
        onOpenFolder={async () => {
          const snap = await window.studioApi.workspace.openFolder();
          if (snap) {
            setWorkspace(snap);
            setActiveFlowId(snap.flows[0]?.id ?? null);
            setSelectedStepId(snap.flows[0]?.steps[0]?.id ?? null);
          }
        }}
        onNavigate={(url) =>
          void window.studioApi.browser.navigate(url, activeTabId)
        }
        onBack={() => void window.studioApi.browser.goBack(activeTabId)}
        onForward={() => void window.studioApi.browser.goForward(activeTabId)}
        onReload={() => void window.studioApi.browser.reload(activeTabId)}
        onModeChange={(m) => void handleModeChange(m)}
        onSelectProfile={async (profileId) => {
          await window.studioApi.browser.setAuthProfile(profileId);
          setWorkspace(await window.studioApi.workspace.getSnapshot());
        }}
        onClearSession={async (profileId) => {
          await window.studioApi.browser.clearProfileSession(profileId);
        }}
        onCreateProfile={async (name) => {
          const id = slugify(name);
          const nextConfig = {
            ...workspace.config,
            activeAuthProfileId: id,
            authProfiles: [
              ...workspace.config.authProfiles,
              { id, name, partition: `persist:profile-${id}` },
            ],
          };
          const snap = await window.studioApi.workspace.saveConfig(nextConfig);
          setWorkspace(snap);
          await window.studioApi.browser.setAuthProfile(id);
        }}
        onRunFlow={() => void handleRunFlow()}
        onAbortRun={() => void window.studioApi.runner.abort()}
        onOpenExport={() => {
          setExportResult(null);
          setExportModalOpen(true);
        }}
      />

      <div className="workspace-body">
        {!leftCollapsed && (
          <>
            <LeftPanel
              width={leftWidth}
              workspace={workspace}
              activeFlow={activeFlow}
              selectedStep={selectedStep}
              selectedStepId={selectedStepId}
              inspected={inspected}
              tabs={tabs}
              activeTabId={activeTabId}
              lastRun={runSummary}
              onCollapse={() => setLeftCollapsed(true)}
              onSelectFlow={(id) => {
                setActiveFlowId(id);
                const flow = workspace.flows.find((f) => f.id === id);
                setSelectedStepId(flow?.steps[0]?.id ?? null);
              }}
              onSaveFlow={(f) => void saveFlow(f)}
              onDeleteFlow={async (id) => {
                const snap = await window.studioApi.workspace.deleteFlow(id);
                setWorkspace(snap);
                if (activeFlowId === id) {
                  setActiveFlowId(snap.flows[0]?.id ?? null);
                }
              }}
              onSelectStep={(stepId) => setSelectedStepId(stepId)}
              onAddStep={(partial) => void handleAddStep(partial)}
              onUpdateStep={(step) => void handleUpdateStep(step)}
              onRunSingleStep={(step) => void handleRunSingleStep(step)}
              onOpenVariations={() => setVariationsModalOpen(true)}
              onSaveComponent={async (comp: FlowComponent) => {
                setWorkspace(
                  await window.studioApi.workspace.saveComponent(comp),
                );
              }}
              onDeleteComponent={async (id) => {
                setWorkspace(
                  await window.studioApi.workspace.deleteComponent(id),
                );
              }}
              onSaveDataset={async (ds: DatasetFile) => {
                setWorkspace(await window.studioApi.workspace.saveDataset(ds));
              }}
              onDeleteDataset={async (name) => {
                setWorkspace(
                  await window.studioApi.workspace.deleteDataset(name),
                );
              }}
              onImportDataset={async () => {
                const res =
                  await window.studioApi.workspace.importDatasetFromDialog();
                if (!res) return null;
                setWorkspace(res.snapshot);
                return res.dataset;
              }}
              onExportDataset={async (ds, format) =>
                window.studioApi.workspace.exportDatasetToDialog(ds, format)
              }
              onUploadFixture={async () => {
                setWorkspace(
                  await window.studioApi.workspace.uploadFixtureFromDialog(),
                );
              }}
              onDeleteFixture={async (rel) => {
                setWorkspace(
                  await window.studioApi.workspace.deleteFixture(rel),
                );
              }}
              onSaveVariables={async (vars) => {
                setWorkspace(
                  await window.studioApi.workspace.saveConfig({
                    ...workspace.config,
                    variables: vars,
                  }),
                );
              }}
              onSetSecret={async (k, v) => {
                setWorkspace(await window.studioApi.workspace.setSecret(k, v));
              }}
              onDeleteSecret={async (k) => {
                setWorkspace(await window.studioApi.workspace.deleteSecret(k));
              }}
            />
            <div
              className={`panel-resizer ${resizingSide === "left" ? "dragging" : ""}`}
              onMouseDown={() => setResizingSide("left")}
              title="Drag to resize left panel"
            />
          </>
        )}

        <CenterViewport
          tabs={tabs}
          activeTabId={activeTabId}
          mode={mode}
          activeFlowName={activeFlow?.name}
          recordedCount={recordedCount}
          modalOpen={anyModalOpen}
          isResizing={resizingSide !== null}
          leftCollapsed={leftCollapsed}
          rightCollapsed={rightCollapsed}
          onExpandLeft={() => setLeftCollapsed(false)}
          onExpandRight={() => setRightCollapsed(false)}
          onSwitchTab={(id) => void window.studioApi.browser.switchTab(id)}
          onCloseTab={(id) => void window.studioApi.browser.closeTab(id)}
          onModeChange={(m) => void handleModeChange(m)}
        />

        {!rightCollapsed && (
          <>
            <div
              className={`panel-resizer ${resizingSide === "right" ? "dragging" : ""}`}
              onMouseDown={() => setResizingSide("right")}
              title="Drag to resize right panel"
            />
            <RightPanel
              width={rightWidth}
              hasActiveFlow={Boolean(activeFlow)}
              inspected={inspected}
              fixtures={workspace.fixtures}
              mode={mode}
              onCollapse={() => setRightCollapsed(true)}
              onSwitchMode={(m) => void handleModeChange(m)}
              onAddStep={(partial) => void handleAddStep(partial)}
              onUpdateInspectedPrimary={handleUpdateInspectedPrimary}
              onHighlightLocator={(tabId, ref, framePath, shadowPath) =>
                window.studioApi.browser.highlightLocator(
                  tabId,
                  ref,
                  framePath,
                  shadowPath,
                )
              }
            />
          </>
        )}
      </div>

      <RunnerDrawer
        summary={runSummary}
        expanded={drawerExpanded}
        onToggle={() => setDrawerExpanded((v) => !v)}
      />

      {variationsModalOpen && activeFlow && (
        <VariationsModal
          flow={activeFlow}
          datasets={workspace.datasets}
          fixtures={workspace.fixtures}
          onSaveFlow={(f) => void saveFlow(f)}
          onSaveDataset={async (ds) => {
            setWorkspace(await window.studioApi.workspace.saveDataset(ds));
          }}
          onWorkspaceSnapshot={setWorkspace}
          onRunAllVariations={() => void handleRunFlow()}
          onClose={() => setVariationsModalOpen(false)}
        />
      )}

      {exportModalOpen && (
        <ExportModal
          includeAuth={includeAuthOnExport}
          exportResult={exportResult}
          onToggleIncludeAuth={setIncludeAuthOnExport}
          onExport={() => void handleExport()}
          onClose={() => setExportModalOpen(false)}
        />
      )}
    </div>
  );
};
