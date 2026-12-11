import fs from "node:fs/promises";
import type {
  ElementTarget,
  FlowComponent,
  LocatorRef,
  RunSummary,
  StepRunLog,
  TestFlow,
  TestStep,
} from "../../../src/shared/types";
import {
  maskSecretTemplates,
  resolveTemplateString,
  type VariableResolutionContext,
} from "../../../src/shared/variables";
import { formatLocatorDisplay } from "../../../src/shared/selectorEngine";
import type { BrowserManager, ManagedTab } from "./browser.service";
import type { WorkspaceManager } from "./workspace.service";

interface ResolvedPoint {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  value: string;
  visible: boolean;
  enabled: boolean;
  checked: boolean;
  tagName: string;
}

export class RunnerEngine {
  private browser: BrowserManager;
  private workspace: WorkspaceManager;
  private onProgress: (summary: RunSummary) => void;
  private aborted = false;
  private running = false;

  constructor(
    browser: BrowserManager,
    workspace: WorkspaceManager,
    onProgress: (summary: RunSummary) => void,
  ) {
    this.browser = browser;
    this.workspace = workspace;
    this.onProgress = onProgress;
  }

  abort(): void {
    this.aborted = true;
  }

  isRunning(): boolean {
    return this.running;
  }

  async runSingleStep(step: TestStep): Promise<StepRunLog> {
    const [config, secrets] = await Promise.all([
      this.workspace.readConfig(),
      this.workspace.readSecrets(),
    ]);
    const ctx: VariableResolutionContext = {
      variables: { baseUrl: config.baseUrl, ...config.variables },
      secrets,
    };
    this.aborted = false;
    return this.executeStep(step, ctx, config.defaultTimeoutMs || 10000);
  }

  async runFlow(flowId: string): Promise<RunSummary> {
    const [flows, config, secrets, components, datasets] = await Promise.all([
      this.workspace.readFlows(),
      this.workspace.readConfig(),
      this.workspace.readSecrets(),
      this.workspace.readComponents(),
      this.workspace.readDatasets(),
    ]);
    const flow = flows.find((f) => f.id === flowId);
    if (!flow) {
      throw new Error(`Flow "${flowId}" not found.`);
    }

    const componentsById = new Map<string, FlowComponent>(
      components.map((c) => [c.id, c]),
    );
    const dataset = flow.datasetRef
      ? datasets.find((d) => d.name === flow.datasetRef)
      : undefined;

    const dataRows: Array<Record<string, string> | undefined> =
      dataset && dataset.rows.length > 0 ? dataset.rows : [undefined];

    const flattenedPerRow = dataRows.map((row, rowIndex) => ({
      row,
      rowIndex: dataset ? rowIndex : undefined,
      steps: this.expandSteps(flow.steps, componentsById, {}),
    }));

    const totalSteps = flattenedPerRow.reduce(
      (acc, r) => acc + r.steps.length,
      0,
    );
    const summary: RunSummary = {
      runId: `run_${Date.now()}`,
      flowId: flow.id,
      status: "running",
      startedAt: new Date().toISOString(),
      totalSteps,
      passedSteps: 0,
      failedSteps: 0,
      logs: flattenedPerRow.flatMap((entry) =>
        entry.steps.map((item) => ({
          stepId: item.step.id,
          stepType: item.step.type,
          label: this.stepLabel(item.step, entry.rowIndex),
          status: "pending" as const,
          rowIndex: entry.rowIndex,
        })),
      ),
    };

    this.aborted = false;
    this.running = true;
    this.onProgress({ ...summary, logs: [...summary.logs] });

    let logCursor = 0;
    try {
      for (const entry of flattenedPerRow) {
        for (const item of entry.steps) {
          if (this.aborted) {
            summary.status = "aborted";
            break;
          }

          if (item.step.options?.disabled) {
            summary.logs[logCursor] = {
              ...summary.logs[logCursor],
              status: "skipped",
            };
            logCursor++;
            this.onProgress({ ...summary, logs: [...summary.logs] });
            continue;
          }

          summary.logs[logCursor] = {
            ...summary.logs[logCursor],
            status: "running",
          };
          this.onProgress({ ...summary, logs: [...summary.logs] });

          const ctx: VariableResolutionContext = {
            variables: { baseUrl: config.baseUrl, ...config.variables },
            secrets,
            dataRow: entry.row,
            inputs: item.inputs,
          };

          const result = await this.executeStep(
            item.step,
            ctx,
            item.step.options?.timeoutMs || config.defaultTimeoutMs || 10000,
            entry.rowIndex,
          );

          summary.logs[logCursor] = result;
          if (result.status === "passed") {
            summary.passedSteps += 1;
          } else if (result.status === "failed") {
            summary.failedSteps += 1;
            summary.status = "failed";
            this.onProgress({ ...summary, logs: [...summary.logs] });
            break;
          }
          logCursor++;
          this.onProgress({ ...summary, logs: [...summary.logs] });
        }

        if (summary.status === "failed" || summary.status === "aborted") {
          break;
        }
      }

      if (summary.status === "running") {
        summary.status = "passed";
      }
    } finally {
      summary.finishedAt = new Date().toISOString();
      this.running = false;
      this.onProgress({ ...summary, logs: [...summary.logs] });
    }

    return summary;
  }

  private expandSteps(
    steps: TestStep[],
    componentsById: Map<string, FlowComponent>,
    parentInputs: Record<string, string>,
  ): Array<{ step: TestStep; inputs: Record<string, string> }> {
    const out: Array<{ step: TestStep; inputs: Record<string, string> }> = [];
    for (const step of steps) {
      if (step.type === "component" && step.componentId) {
        const comp = componentsById.get(step.componentId);
        if (comp) {
          const mergedInputs = { ...parentInputs, ...(step.inputs ?? {}) };
          out.push(
            ...this.expandSteps(comp.steps, componentsById, mergedInputs),
          );
          continue;
        }
      }
      out.push({ step, inputs: parentInputs });
    }
    return out;
  }

  private stepLabel(step: TestStep, rowIndex?: number): string {
    const prefix = rowIndex !== undefined ? `[#${rowIndex + 1}] ` : "";
    if (step.name) return `${prefix}${step.name}`;
    const targetDesc = step.target
      ? ` (${formatLocatorDisplay(step.target.primary)})`
      : "";
    return `${prefix}${step.type}${targetDesc}`;
  }

  private async executeStep(
    step: TestStep,
    ctx: VariableResolutionContext,
    timeoutMs: number,
    rowIndex?: number,
    loopContext?: { target: ElementTarget; index: number; total: number },
  ): Promise<StepRunLog> {
    const start = Date.now();
    const resolvedVal = resolveTemplateString(step.value, ctx);
    const maskedVal = maskSecretTemplates(step.value, resolvedVal);
    const effectiveTarget =
      step.useLoopItem && loopContext ? loopContext.target : step.target;
    const matchIndex = step.useLoopItem && loopContext ? loopContext.index : 0;
    let screenshotDataUrl: string | undefined;

    try {
      const tab = await this.waitForTab(step.targetPage || "main", timeoutMs);

      switch (step.type) {
        case "goto": {
          await this.browser.navigate(resolvedVal, tab.id);
          await this.waitForLoad(tab, timeoutMs);
          break;
        }
        case "reload": {
          this.browser.reload(tab.id);
          await sleep(150);
          await this.waitForLoad(tab, timeoutMs);
          break;
        }
        case "goBack": {
          this.browser.goBack(tab.id);
          await sleep(150);
          await this.waitForLoad(tab, timeoutMs);
          break;
        }
        case "wait": {
          const ms = Number(resolvedVal) || 500;
          await sleep(ms);
          break;
        }
        case "hover": {
          const pt = await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            true,
            matchIndex,
          );
          await tab.view.webContents.debugger.sendCommand("Input.dispatchMouseEvent", {
            type: "mouseMoved",
            x: pt.x,
            y: pt.y,
          });
          await sleep(120);
          break;
        }
        case "clear": {
          await this.waitForActionableElement(tab, effectiveTarget, timeoutMs, true, matchIndex);
          await this.clearElementValue(tab, effectiveTarget!, matchIndex);
          await this.dispatchChangeEvents(tab, effectiveTarget!, matchIndex);
          break;
        }
        case "assertUrl": {
          await this.pollUntil(timeoutMs, async () => {
            const url = tab.view.webContents.getURL();
            const re = new RegExp(resolvedVal);
            return re.test(url)
              ? true
              : `URL "${url}" did not match /${resolvedVal}/`;
          });
          break;
        }
        case "click": {
          const pt = await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            true,
            matchIndex,
          );
          await this.dispatchClick(tab, pt.x, pt.y, 1);
          break;
        }
        case "dblclick": {
          const pt = await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            true,
            matchIndex,
          );
          await this.dispatchClick(tab, pt.x, pt.y, 2);
          break;
        }
        case "fill": {
          const pt = await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            true,
            matchIndex,
          );
          await this.dispatchClick(tab, pt.x, pt.y, 1);
          if (step.options?.clearFirst !== false) {
            await this.clearElementValue(tab, effectiveTarget!, matchIndex);
          }
          if (resolvedVal.length > 0) {
            await tab.view.webContents.debugger.sendCommand(
              "Input.insertText",
              {
                text: resolvedVal,
              },
            );
          }
          await this.dispatchChangeEvents(tab, effectiveTarget!, matchIndex);
          break;
        }
        case "select": {
          await this.waitForActionableElement(tab, effectiveTarget, timeoutMs, true, matchIndex);
          const ok = await this.selectOptionOnElement(
            tab,
            effectiveTarget!,
            resolvedVal,
            matchIndex,
          );
          if (!ok) {
            throw new Error(`Could not select option "${resolvedVal}"`);
          }
          break;
        }
        case "check": {
          const pt = await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            true,
            matchIndex,
          );
          const wantChecked = step.options?.checked !== false;
          if (pt.checked !== wantChecked) {
            await this.dispatchClick(tab, pt.x, pt.y, 1);
          }
          break;
        }
        case "press": {
          if (effectiveTarget) {
            const pt = await this.waitForActionableElement(
              tab,
              effectiveTarget,
              timeoutMs,
              true,
              matchIndex,
            );
            await this.dispatchClick(tab, pt.x, pt.y, 1);
          }
          await this.dispatchKeyPress(tab, resolvedVal || "Enter");
          break;
        }
        case "upload": {
          const resolvedFileRef = resolveTemplateString(step.fileRef, ctx).trim();
          if (!resolvedFileRef) {
            throw new Error("Upload step has no fixture file selected.");
          }
          const absFilePath = this.workspace.resolveFixtureAbsolutePath(
            resolvedFileRef,
          );
          try {
            await fs.access(absFilePath);
          } catch {
            throw new Error(
              `Upload file "${resolvedFileRef}" not found at "${absFilePath}". Import it into Fixtures or specify a valid file path.`,
            );
          }
          const pt = await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            false,
            matchIndex,
          );
          tab.pendingUploadFilePath = absFilePath;
          if (pt.tagName === "input" && pt.visible === false) {
            await this.directSetFileInput(tab, effectiveTarget!, absFilePath, matchIndex);
            tab.pendingUploadFilePath = undefined;
          } else {
            await this.dispatchClick(tab, pt.x, pt.y, 1);
            await sleep(250);
          }
          break;
        }
        case "assertVisible": {
          await this.waitForActionableElement(
            tab,
            effectiveTarget,
            timeoutMs,
            true,
            matchIndex,
          );
          break;
        }
        case 'assertText': {
          await this.pollUntil(timeoutMs, async () => {
            const pt = await this.resolveElementInPage(tab, effectiveTarget, matchIndex);
            if (!pt) return 'Element not found';
            const matches = step.options?.exact
              ? pt.text.trim() === resolvedVal
              : pt.text.includes(resolvedVal);
            return matches ? true : `Expected text "${resolvedVal}", got "${pt.text.slice(0, 120)}"`;
          });
          break;
        }
        case 'assertValue': {
          await this.pollUntil(timeoutMs, async () => {
            const pt = await this.resolveElementInPage(tab, effectiveTarget, matchIndex);
            if (!pt) return 'Element not found';
            return pt.value === resolvedVal
              ? true
              : `Expected value "${resolvedVal}", got "${pt.value}"`;
          });
          break;
        }
        case 'assertNotValue': {
          await this.pollUntil(timeoutMs, async () => {
            const pt = await this.resolveElementInPage(tab, effectiveTarget, matchIndex);
            if (!pt) return 'Element not found';
            return pt.value !== resolvedVal
              ? true
              : `Expected value NOT to be "${resolvedVal}", but it was`;
          });
          break;
        }
        case 'assertAttribute': {
          await this.pollUntil(timeoutMs, async () => {
            if (!effectiveTarget) return 'Missing target selector';
            const eqIdx = resolvedVal.indexOf('=');
            const attrName = (eqIdx > 0 ? resolvedVal.slice(0, eqIdx) : resolvedVal).trim();
            const expectedAttrVal = eqIdx > 0 ? resolvedVal.slice(eqIdx + 1).trim() : null;
            const actual = await this.getAttributeInPage(tab, effectiveTarget, attrName, matchIndex);
            if (actual === null) return `Attribute "${attrName}" not present`;
            if (expectedAttrVal !== null && actual !== expectedAttrVal) {
              return `Expected ${attrName}="${expectedAttrVal}", got "${actual}"`;
            }
            return true;
          });
          break;
        }
        case 'assertEnabled': {
          await this.pollUntil(timeoutMs, async () => {
            const pt = await this.resolveElementInPage(tab, effectiveTarget, matchIndex);
            if (!pt) return 'Element not found';
            return pt.enabled ? true : 'Element is disabled';
          });
          break;
        }
        case 'assertDisabled': {
          await this.pollUntil(timeoutMs, async () => {
            const pt = await this.resolveElementInPage(tab, effectiveTarget, matchIndex);
            if (!pt) return 'Element not found';
            return !pt.enabled ? true : 'Element is enabled';
          });
          break;
        }
        case 'screenshot': {
          if (tab.debuggerAttached) {
            const shot = (await tab.view.webContents.debugger.sendCommand(
              'Page.captureScreenshot',
              { format: 'png' },
            )) as { data?: string };
            if (shot?.data) {
              screenshotDataUrl = `data:image/png;base64,${shot.data}`;
            }
          }
          break;
        }
        case 'scrollTop': {
          await this.performScroll(tab, 'top', 0, effectiveTarget, matchIndex);
          break;
        }
        case 'scrollBottom': {
          await this.performScroll(tab, 'bottom', 0, effectiveTarget, matchIndex);
          break;
        }
        case 'scrollUp': {
          await this.performScroll(tab, 'up', Math.abs(Number(resolvedVal) || 300), effectiveTarget, matchIndex);
          break;
        }
        case 'scrollDown': {
          await this.performScroll(tab, 'down', Math.abs(Number(resolvedVal) || 300), effectiveTarget, matchIndex);
          break;
        }
        case 'scrollIntoView': {
          await this.waitForActionableElement(tab, effectiveTarget, timeoutMs, false, matchIndex);
          await this.performScroll(tab, 'intoView', 0, effectiveTarget, matchIndex);
          break;
        }
        case 'forEach': {
          if (!step.target) {
            throw new Error('For-Each loop has no pattern selector.');
          }
          let count = 0;
          await this.pollUntil(timeoutMs, async () => {
            count = await this.countMatchesInPage(tab, step.target!);
            return count > 0
              ? true
              : `Pattern matched 0 elements: ${formatLocatorDisplay(step.target!.primary)}`;
          });
          const children = step.children ?? [];
          for (let idx = 0; idx < count; idx++) {
            for (const child of children) {
              if (this.aborted) throw new Error('Run aborted');
              if (child.options?.disabled) continue;
              const childRes = await this.executeStep(
                child,
                ctx,
                child.options?.timeoutMs || timeoutMs,
                rowIndex,
                { target: step.target, index: idx, total: count },
              );
              if (childRes.status === 'failed') {
                throw new Error(`[Match #${idx + 1}/${count}] ${childRes.label}: ${childRes.error}`);
              }
            }
          }
          break;
        }
        case 'component':
          break;
      }

      return {
        stepId: step.id,
        stepType: step.type,
        label: this.stepLabel(step, rowIndex),
        status: "passed",
        durationMs: Date.now() - start,
        rowIndex,
        resolvedValue: maskedVal || undefined,
        screenshotDataUrl,
      };
    } catch (err) {
      return {
        stepId: step.id,
        stepType: step.type,
        label: this.stepLabel(step, rowIndex),
        status: "failed",
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
        rowIndex,
        resolvedValue: maskedVal || undefined,
      };
    }
  }

  private async waitForTab(
    aliasOrId: string,
    timeoutMs: number,
  ): Promise<ManagedTab> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.aborted) throw new Error("Run aborted");
      const tab = this.browser.getTab(aliasOrId);
      if (tab) {
        this.browser.switchTab(tab.id);
        return tab;
      }
      await sleep(100);
    }
    throw new Error(
      `Browser tab "${aliasOrId}" did not open within ${timeoutMs}ms`,
    );
  }

  private async waitForLoad(tab: ManagedTab, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.aborted) throw new Error("Run aborted");
      if (!tab.view.webContents.isLoading()) {
        await sleep(120);
        return;
      }
      await sleep(100);
    }
  }

  private async pollUntil(
    timeoutMs: number,
    check: () => Promise<true | string>,
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let lastReason = "Timed out";
    while (Date.now() < deadline) {
      if (this.aborted) throw new Error("Run aborted");
      const res = await check();
      if (res === true) return;
      lastReason = res;
      await sleep(120);
    }
    throw new Error(lastReason);
  }

  private async waitForActionableElement(
    tab: ManagedTab,
    target: ElementTarget | undefined,
    timeoutMs: number,
    requireVisible = true,
    matchIndex = 0,
  ): Promise<ResolvedPoint> {
    if (!target) {
      throw new Error("Step has no target element selector.");
    }
    let resolved: ResolvedPoint | null = null;
    await this.pollUntil(timeoutMs, async () => {
      const pt = await this.resolveElementInPage(tab, target, matchIndex);
      if (!pt) {
        return `Element not found: ${formatLocatorDisplay(target.primary)}`;
      }
      if (requireVisible && !pt.visible) {
        return `Element is hidden: ${formatLocatorDisplay(target.primary)}`;
      }
      if (!pt.enabled) {
        return `Element is disabled: ${formatLocatorDisplay(target.primary)}`;
      }
      resolved = pt;
      return true;
    });
    return resolved!;
  }

  private async countMatchesInPage(
    tab: ManagedTab,
    target: ElementTarget,
  ): Promise<number> {
    if (!tab.debuggerAttached) return 0;
    const res = (await tab.view.webContents.debugger.sendCommand(
      "Runtime.evaluate",
      {
        expression: `window.__uiStudioCountMatches ? window.__uiStudioCountMatches(${JSON.stringify(target.primary)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}) : 0`,
        returnByValue: true,
      },
    )) as { result?: { value?: number } };
    return Number(res?.result?.value ?? 0);
  }

  private async getAttributeInPage(
    tab: ManagedTab,
    target: ElementTarget,
    attrName: string,
    matchIndex = 0,
  ): Promise<string | null> {
    if (!tab.debuggerAttached) return null;
    const res = (await tab.view.webContents.debugger.sendCommand(
      "Runtime.evaluate",
      {
        expression: `window.__uiStudioGetAttribute ? window.__uiStudioGetAttribute(${JSON.stringify(target.primary)}, ${JSON.stringify(attrName)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}, ${matchIndex}) : null`,
        returnByValue: true,
      },
    )) as { result?: { value?: string | null } };
    return res?.result?.value ?? null;
  }

  private async resolveElementInPage(
    tab: ManagedTab,
    target: ElementTarget | undefined,
    matchIndex = 0,
  ): Promise<ResolvedPoint | null> {
    if (!target || !tab.debuggerAttached) return null;
    const ref: LocatorRef = target.primary;
    const expr = `window.__uiStudioResolveForRun ? window.__uiStudioResolveForRun(${JSON.stringify(ref)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}, ${matchIndex}) : null`;
    const res = (await tab.view.webContents.debugger.sendCommand(
      "Runtime.evaluate",
      {
        expression: expr,
        returnByValue: true,
      },
    )) as { result?: { value?: ResolvedPoint | null } };
    return res?.result?.value ?? null;
  }

  private async clearElementValue(
    tab: ManagedTab,
    target: ElementTarget,
    matchIndex = 0,
  ): Promise<void> {
    await tab.view.webContents.debugger.sendCommand("Runtime.evaluate", {
      expression: `window.__uiStudioClearInput && window.__uiStudioClearInput(${JSON.stringify(target.primary)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}, ${matchIndex})`,
    });
  }

  private async dispatchChangeEvents(
    tab: ManagedTab,
    target: ElementTarget,
    matchIndex = 0,
  ): Promise<void> {
    await tab.view.webContents.debugger.sendCommand("Runtime.evaluate", {
      expression: `window.__uiStudioNotifyInput && window.__uiStudioNotifyInput(${JSON.stringify(target.primary)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}, ${matchIndex})`,
    });
  }

  private async selectOptionOnElement(
    tab: ManagedTab,
    target: ElementTarget,
    value: string,
    matchIndex = 0,
  ): Promise<boolean> {
    const res = (await tab.view.webContents.debugger.sendCommand(
      "Runtime.evaluate",
      {
        expression: `window.__uiStudioSelectOption ? window.__uiStudioSelectOption(${JSON.stringify(target.primary)}, ${JSON.stringify(value)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}, ${matchIndex}) : false`,
        returnByValue: true,
      },
    )) as { result?: { value?: boolean } };
    return Boolean(res?.result?.value);
  }

  private async directSetFileInput(
    tab: ManagedTab,
    target: ElementTarget,
    absFilePath: string,
    matchIndex = 0,
  ): Promise<void> {
    const res = (await tab.view.webContents.debugger.sendCommand(
      "Runtime.evaluate",
      {
        expression: `window.__uiStudioGetElementNode ? window.__uiStudioGetElementNode(${JSON.stringify(target.primary)}, ${JSON.stringify(target.framePath ?? [])}, ${JSON.stringify(target.shadowPath ?? [])}, ${matchIndex}) : null`,
        returnByValue: false,
      },
    )) as { result?: { objectId?: string } };

    const objectId = res?.result?.objectId;
    if (!objectId) throw new Error("Could not resolve file input element");

    const desc = (await tab.view.webContents.debugger.sendCommand(
      "DOM.describeNode",
      {
        objectId,
      },
    )) as { node?: { backendNodeId?: number } };
    const backendNodeId = desc?.node?.backendNodeId;
    if (!backendNodeId) throw new Error("Could not describe file input node");

    await tab.view.webContents.debugger.sendCommand("DOM.setFileInputFiles", {
      backendNodeId,
      files: [absFilePath],
    });
  }

  private async performScroll(
    tab: ManagedTab,
    direction: 'top' | 'bottom' | 'up' | 'down' | 'intoView',
    pixels: number,
    target?: ElementTarget,
    matchIndex = 0,
  ): Promise<void> {
    if (!tab.debuggerAttached) return;
    await tab.view.webContents.debugger.sendCommand('Runtime.evaluate', {
      expression: `window.__uiStudioScroll && window.__uiStudioScroll(${JSON.stringify(direction)}, ${JSON.stringify(pixels)}, ${JSON.stringify(target?.primary ?? null)}, ${JSON.stringify(target?.framePath ?? [])}, ${JSON.stringify(target?.shadowPath ?? [])}, ${matchIndex})`,
    });
    await sleep(100);
  }

  private async dispatchClick(
    tab: ManagedTab,
    x: number,
    y: number,
    clickCount: number,
  ): Promise<void> {
    const dbg = tab.view.webContents.debugger;
    await dbg.sendCommand("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x,
      y,
    });
    for (let i = 1; i <= clickCount; i++) {
      await dbg.sendCommand("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x,
        y,
        button: "left",
        clickCount: i,
      });
      await dbg.sendCommand("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x,
        y,
        button: "left",
        clickCount: i,
      });
    }
  }

  private async dispatchKeyPress(tab: ManagedTab, key: string): Promise<void> {
    const dbg = tab.view.webContents.debugger;
    const keyMap: Record<
      string,
      { code: string; keyCode: number; text?: string }
    > = {
      Enter: { code: "Enter", keyCode: 13, text: "\r" },
      Tab: { code: "Tab", keyCode: 9 },
      Escape: { code: "Escape", keyCode: 27 },
      Backspace: { code: "Backspace", keyCode: 8 },
      ArrowDown: { code: "ArrowDown", keyCode: 40 },
      ArrowUp: { code: "ArrowUp", keyCode: 38 },
      Space: { code: "Space", keyCode: 32, text: " " },
    };
    const info = keyMap[key] ?? {
      code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
      keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0,
      text: key.length === 1 ? key : undefined,
    };

    await dbg.sendCommand("Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key,
      code: info.code,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
      text: info.text,
    });
    await dbg.sendCommand("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code: info.code,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
    });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
