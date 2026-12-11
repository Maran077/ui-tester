import {
  buildAnchoredCssPath,
  buildElementTarget,
  computeAccessibleName,
  computeAccessibleRole,
  escapeAttrValue,
  formatLocatorDisplay,
  normalizeWhitespace,
  resolveElementsByLocator,
} from '../../src/shared/selectorEngine';
import type { InspectedElement, InteractionMode, LocatorRef, TestStep } from '../../src/shared/types';

declare global {
  interface Window {
    __uiStudioSend?: (payload: string) => void;
    __uiStudioInitialized?: boolean;
    __uiStudioSetMode?: (mode: InteractionMode, tabAlias: string) => void;
    __uiStudioHighlight?: (
      ref: LocatorRef | null,
      framePath?: string[],
      shadowPath?: string[],
    ) => number;
    __uiStudioCountMatches?: (
      ref: LocatorRef,
      framePath?: string[],
      shadowPath?: string[],
    ) => number;
    __uiStudioGetAttribute?: (
      ref: LocatorRef,
      attrName: string,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => string | null;
    __uiStudioResolveForRun?: (
      ref: LocatorRef,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => {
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
    } | null;
    __uiStudioClearInput?: (
      ref: LocatorRef,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => void;
    __uiStudioNotifyInput?: (
      ref: LocatorRef,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => void;
    __uiStudioSelectOption?: (
      ref: LocatorRef,
      value: string,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => boolean;
    __uiStudioGetElementNode?: (
      ref: LocatorRef,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => Element | null;
    __uiStudioScroll?: (
      direction: 'top' | 'bottom' | 'up' | 'down' | 'intoView',
      pixels: number,
      ref: LocatorRef | null,
      framePath?: string[],
      shadowPath?: string[],
      matchIndex?: number,
    ) => void;
  }
}

if (!window.__uiStudioInitialized) {
  window.__uiStudioInitialized = true;

  let currentMode: InteractionMode = 'browse';
  let currentTabAlias = 'main';
  let overlayHost: HTMLDivElement | null = null;
  let overlayBox: HTMLDivElement | null = null;
  let overlayLabel: HTMLDivElement | null = null;
  let recBadge: HTMLDivElement | null = null;
  let highlightBoxes: HTMLDivElement[] = [];
  let pendingInputTarget: { el: Element; value: string } | null = null;
  let lastFlushedEl: Element | null = null;
  let lastFlushedVal = '';

  function sendToStudio(msg: unknown): void {
    try {
      window.__uiStudioSend?.(JSON.stringify(msg));
    } catch {
      // Ignore if binding detached
    }
  }

  function ensureOverlay(): void {
    if (overlayHost && overlayHost.isConnected) return;
    const host = document.createElement('div');
    host.id = '__ui_studio_overlay_host';
    host.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .box {
        position: fixed;
        border: 2px solid #0d99ff;
        background: rgba(13, 153, 255, 0.14);
        border-radius: 3px;
        pointer-events: none;
        box-sizing: border-box;
        transition: all 40ms ease-out;
        display: none;
      }
      .label {
        position: fixed;
        background: #0d99ff;
        color: #ffffff;
        font: 600 11px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        padding: 3px 7px;
        border-radius: 4px;
        white-space: nowrap;
        max-width: 360px;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        pointer-events: none;
        display: none;
      }
      .match-box {
        position: fixed;
        border: 2px dashed #22c55e;
        background: rgba(34, 197, 94, 0.14);
        border-radius: 3px;
        pointer-events: none;
        box-sizing: border-box;
      }
      .rec-badge {
        position: fixed;
        top: 10px;
        right: 12px;
        background: rgba(239, 68, 68, 0.92);
        color: #ffffff;
        font: 700 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        padding: 5px 9px;
        border-radius: 99px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.35);
        pointer-events: none;
        display: none;
        letter-spacing: 0.04em;
      }
    `;

    const box = document.createElement('div');
    box.className = 'box';
    const label = document.createElement('div');
    label.className = 'label';
    const rec = document.createElement('div');
    rec.className = 'rec-badge';
    rec.textContent = '● REC';

    shadow.append(style, box, label, rec);
    (document.documentElement || document.body)?.appendChild(host);

    overlayHost = host;
    overlayBox = box;
    overlayLabel = label;
    recBadge = rec;
  }

  function hideHoverBox(): void {
    if (overlayBox) overlayBox.style.display = 'none';
    if (overlayLabel) overlayLabel.style.display = 'none';
  }

  function clearHighlightBoxes(): void {
    for (const b of highlightBoxes) b.remove();
    highlightBoxes = [];
  }

  function buildFrameSelector(iframe: HTMLIFrameElement, doc: Document): string {
    if (iframe.id) return `#${iframe.id}`;
    const name = iframe.getAttribute('name');
    if (name) return `iframe[name="${escapeAttrValue(name)}"]`;
    const title = iframe.getAttribute('title');
    if (title) return `iframe[title="${escapeAttrValue(title)}"]`;
    return buildAnchoredCssPath(iframe, doc);
  }

  interface DeepHit {
    element: Element;
    root: Document | ShadowRoot;
    framePath: string[];
    shadowPath: string[];
    offsetX: number;
    offsetY: number;
  }

  function deepElementFromPoint(clientX: number, clientY: number): DeepHit | null {
    let doc: Document = document;
    let x = clientX;
    let y = clientY;
    let offsetX = 0;
    let offsetY = 0;
    const framePath: string[] = [];
    const shadowPath: string[] = [];

    // 1. Traverse same-origin iframes if hit
    let currentEl = doc.elementFromPoint(x, y);
    while (currentEl && currentEl.tagName.toLowerCase() === 'iframe') {
      const iframe = currentEl as HTMLIFrameElement;
      try {
        const innerDoc = iframe.contentDocument;
        if (!innerDoc) break;
        const rect = iframe.getBoundingClientRect();
        framePath.push(buildFrameSelector(iframe, doc));
        x -= rect.left;
        y -= rect.top;
        offsetX += rect.left;
        offsetY += rect.top;
        doc = innerDoc;
        currentEl = doc.elementFromPoint(x, y);
      } catch {
        break;
      }
    }

    if (!currentEl) return null;

    // 2. Recursively pierce open Shadow DOM
    let root: Document | ShadowRoot = doc;
    while (currentEl.shadowRoot) {
      const hostSelector = buildAnchoredCssPath(currentEl, root);
      const inner = currentEl.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === currentEl) break;
      shadowPath.push(hostSelector);
      root = currentEl.shadowRoot;
      currentEl = inner;
    }

    return {
      element: currentEl,
      root,
      framePath,
      shadowPath,
      offsetX,
      offsetY,
    };
  }

  function showHoverBox(hit: DeepHit): void {
    ensureOverlay();
    if (!overlayBox || !overlayLabel) return;
    const rect = hit.element.getBoundingClientRect();
    const top = rect.top + hit.offsetY;
    const left = rect.left + hit.offsetX;

    overlayBox.style.display = 'block';
    overlayBox.style.top = `${top}px`;
    overlayBox.style.left = `${left}px`;
    overlayBox.style.width = `${rect.width}px`;
    overlayBox.style.height = `${rect.height}px`;

    const tag = hit.element.tagName.toLowerCase();
    const target = buildElementTarget(hit.element, hit.framePath, hit.shadowPath, hit.root);
    const primaryDesc = formatLocatorDisplay(target.primary);
    const matchCount = target.candidates[0]?.matches ?? 1;

    overlayLabel.textContent = `<${tag}> ${primaryDesc} (${matchCount})`;
    overlayLabel.style.display = 'block';
    overlayLabel.style.left = `${Math.max(4, Math.min(window.innerWidth - 260, left))}px`;
    overlayLabel.style.top = `${top > 26 ? top - 24 : top + rect.height + 4}px`;
  }

  function extractInspectedElement(hit: DeepHit): InspectedElement {
    const el = hit.element;
    const rect = el.getBoundingClientRect();
    const attributes: Record<string, string> = {};
    for (const attr of Array.from(el.attributes)) {
      attributes[attr.name] = attr.value;
    }
    const tagName = el.tagName.toLowerCase();
    const inputType = tagName === 'input' ? (el.getAttribute('type') ?? 'text').toLowerCase() : undefined;
    const target = buildElementTarget(el, hit.framePath, hit.shadowPath, hit.root);

    return {
      tagName,
      text: normalizeWhitespace(el.textContent).slice(0, 200),
      attributes,
      boundingBox: {
        x: Math.round(rect.left + hit.offsetX),
        y: Math.round(rect.top + hit.offsetY),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      accessibleRole: computeAccessibleRole(el),
      accessibleName: computeAccessibleName(el, hit.root instanceof Document ? hit.root : document),
      isInput: tagName === 'input' || tagName === 'textarea' || tagName === 'select' || (el as HTMLElement).isContentEditable,
      inputType,
      isFileInput: tagName === 'input' && inputType === 'file',
      target,
      tabId: currentTabAlias,
      pageUrl: window.location.href,
    };
  }

  function resolveScope(
    framePath: string[] = [],
    shadowPath: string[] = [],
  ): { root: Document | ShadowRoot; offsetX: number; offsetY: number } | null {
    let doc: Document = document;
    let offsetX = 0;
    let offsetY = 0;

    for (const fSel of framePath) {
      const iframe = doc.querySelector(fSel);
      if (!(iframe instanceof HTMLIFrameElement)) return null;
      try {
        if (!iframe.contentDocument) return null;
        const r = iframe.getBoundingClientRect();
        offsetX += r.left;
        offsetY += r.top;
        doc = iframe.contentDocument;
      } catch {
        return null;
      }
    }

    let root: Document | ShadowRoot = doc;
    for (const sSel of shadowPath) {
      const host = root.querySelector(sSel);
      if (!host || !host.shadowRoot) return null;
      root = host.shadowRoot;
    }

    return { root, offsetX, offsetY };
  }

  function resolveElementAtIndex(
    ref: LocatorRef,
    framePath: string[] = [],
    shadowPath: string[] = [],
    matchIndex = 0,
  ): { el: Element; offsetX: number; offsetY: number } | null {
    const scope = resolveScope(framePath, shadowPath);
    if (!scope) return null;
    const matches = resolveElementsByLocator(ref, scope.root);
    if (matchIndex < 0 || matchIndex >= matches.length) return null;
    return { el: matches[matchIndex], offsetX: scope.offsetX, offsetY: scope.offsetY };
  }

  // Hover + Pick Mode Handlers
  document.addEventListener(
    'mousemove',
    (e) => {
      if (currentMode !== 'pick') return;
      const hit = deepElementFromPoint(e.clientX, e.clientY);
      if (hit && hit.element.id !== '__ui_studio_overlay_host') {
        showHoverBox(hit);
      } else {
        hideHoverBox();
      }
    },
    true,
  );

  const blockInPickMode = (e: Event) => {
    if (currentMode !== 'pick') return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  document.addEventListener('mousedown', blockInPickMode, true);
  document.addEventListener('mouseup', blockInPickMode, true);
  document.addEventListener('pointerdown', blockInPickMode, true);

  function promoteInteractiveElement(el: Element): Element {
    const ancestor = el.closest(
      'button, a[href], [role="button"], [role="link"], [role="menuitem"], [role="tab"], summary',
    );
    return ancestor ?? el;
  }

  let stepSeq = 0;
  function nextStepId(): string {
    stepSeq += 1;
    return `step_${Date.now()}_${stepSeq}`;
  }

  let lastScrollY = window.scrollY;
  let scrollDebounceTimer: number | null = null;

  document.addEventListener(
    'click',
    (e) => {
      const hit = deepElementFromPoint(e.clientX, e.clientY);
      if (!hit || hit.element.id === '__ui_studio_overlay_host') return;

      if (currentMode === 'pick') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const inspected = extractInspectedElement(hit);
        sendToStudio({ type: 'inspected', element: inspected });
        return;
      }

      const targetEl = promoteInteractiveElement(hit.element);
      const target = buildElementTarget(targetEl, hit.framePath, hit.shadowPath, hit.root);
      sendToStudio({ type: 'fileTrigger', target });

      if (currentMode === 'record') {
        const el = targetEl;
        const tag = el.tagName.toLowerCase();
        const inputType = tag === 'input' ? (el.getAttribute('type') ?? 'text').toLowerCase() : '';

        if (pendingInputTarget && pendingInputTarget.el !== el) {
          flushPendingInput();
        }

        if (tag === 'input' && inputType === 'file') {
          return; // Handled by fileChooserOpened
        }
        if (tag === 'input' && (inputType === 'checkbox' || inputType === 'radio')) {
          const step: TestStep = {
            id: nextStepId(),
            type: 'check',
            name: `Toggle ${formatLocatorDisplay(target.primary)}`,
            target,
            options: { checked: (el as HTMLInputElement).checked },
          };
          sendToStudio({ type: 'recorded', step });
          return;
        }
        if (
          tag === 'select' ||
          tag === 'textarea' ||
          (tag === 'input' && inputType !== 'submit' && inputType !== 'button') ||
          (el as HTMLElement).isContentEditable
        ) {
          return; // Recorded cleanly on input/change/blur flush
        }

        const step: TestStep = {
          id: nextStepId(),
          type: 'click',
          name: `Click ${computeAccessibleName(el) || tag}`,
          target,
        };
        sendToStudio({ type: 'recorded', step });
      }
    },
    true,
  );

  function flushPendingInput(): void {
    if (!pendingInputTarget) return;
    const { el, value } = pendingInputTarget;
    pendingInputTarget = null;
    if (lastFlushedEl === el && lastFlushedVal === value) return;
    lastFlushedEl = el;
    lastFlushedVal = value;

    const target = buildElementTarget(el, [], [], el.getRootNode() as Document | ShadowRoot);
    const step: TestStep = {
      id: nextStepId(),
      type: 'fill',
      name: `Fill ${computeAccessibleName(el) || formatLocatorDisplay(target.primary)}`,
      target,
      value,
      options: { clearFirst: true },
    };
    sendToStudio({ type: 'recorded', step });
  }

  document.addEventListener(
    'input',
    (e) => {
      if (currentMode !== 'record') return;
      const el = e.target;
      if (!(el instanceof Element)) return;
      const tag = el.tagName.toLowerCase();
      const inputType = tag === 'input' ? (el.getAttribute('type') ?? 'text').toLowerCase() : '';
      if (inputType === 'file' || inputType === 'checkbox' || inputType === 'radio') return;
      if (tag === 'input' || tag === 'textarea') {
        pendingInputTarget = { el, value: (el as HTMLInputElement).value };
      } else if ((el as HTMLElement).isContentEditable) {
        pendingInputTarget = { el, value: normalizeWhitespace(el.textContent) };
      }
    },
    true,
  );

  document.addEventListener(
    'blur',
    () => {
      if (currentMode !== 'record') return;
      flushPendingInput();
    },
    true,
  );

  document.addEventListener(
    'change',
    (e) => {
      if (currentMode !== 'record') return;
      const el = e.target;
      if (!(el instanceof Element)) return;
      const tag = el.tagName.toLowerCase();
      const inputType = tag === 'input' ? (el.getAttribute('type') ?? 'text').toLowerCase() : '';
      if (inputType === 'file' || inputType === 'checkbox' || inputType === 'radio') return;

      const target = buildElementTarget(el, [], [], el.getRootNode() as Document | ShadowRoot);
      if (tag === 'select') {
        const step: TestStep = {
          id: nextStepId(),
          type: 'select',
          name: `Select "${(el as HTMLSelectElement).value}"`,
          target,
          value: (el as HTMLSelectElement).value,
        };
        sendToStudio({ type: 'recorded', step });
      } else if (tag === 'input' || tag === 'textarea') {
        pendingInputTarget = { el, value: (el as HTMLInputElement).value };
        flushPendingInput();
      }
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (currentMode !== 'record') return;
      if (e.key !== 'Enter' && e.key !== 'Escape' && e.key !== 'Tab') return;
      flushPendingInput();
      const el = e.target instanceof Element ? e.target : null;
      const target = el
        ? buildElementTarget(el, [], [], el.getRootNode() as Document | ShadowRoot)
        : undefined;
      const step: TestStep = {
        id: nextStepId(),
        type: 'press',
        name: `Press ${e.key}`,
        target,
        value: e.key,
      };
      sendToStudio({ type: 'recorded', step });
    },
    true,
  );

  window.addEventListener(
    'scroll',
    () => {
      if (currentMode !== 'record') return;
      if (scrollDebounceTimer !== null) window.clearTimeout(scrollDebounceTimer);
      scrollDebounceTimer = window.setTimeout(() => {
        const delta = Math.round(window.scrollY - lastScrollY);
        lastScrollY = window.scrollY;
        if (Math.abs(delta) < 140) return;
        const step: TestStep = {
          id: nextStepId(),
          type: delta > 0 ? 'scrollDown' : 'scrollUp',
          name: delta > 0 ? `Scroll Down ${delta}px` : `Scroll Up ${Math.abs(delta)}px`,
          value: String(Math.abs(delta)),
        };
        sendToStudio({ type: 'recorded', step });
      }, 450);
    },
    { passive: true },
  );

  // Exposed Bridge Functions for Main Process / Runner
  window.__uiStudioSetMode = (mode, tabAlias) => {
    if (currentMode === 'record' && mode !== 'record') {
      flushPendingInput();
    }
    if (mode === 'record') {
      lastScrollY = window.scrollY;
      lastFlushedEl = null;
      lastFlushedVal = '';
    }
    currentMode = mode;
    currentTabAlias = tabAlias || 'main';
    if (mode !== 'pick') hideHoverBox();
    ensureOverlay();
    if (recBadge) {
      recBadge.style.display = mode === 'record' ? 'block' : 'none';
    }
  };

  window.__uiStudioHighlight = (ref, framePath = [], shadowPath = []) => {
    clearHighlightBoxes();
    if (!ref) return 0;
    const scope = resolveScope(framePath, shadowPath);
    if (!scope) return 0;
    const matches = resolveElementsByLocator(ref, scope.root);
    ensureOverlay();
    const shadow = overlayHost?.shadowRoot;
    if (!shadow) return matches.length;

    matches.slice(0, 20).forEach((el) => {
      const rect = el.getBoundingClientRect();
      const box = document.createElement('div');
      box.className = 'match-box';
      box.style.top = `${rect.top + scope.offsetY}px`;
      box.style.left = `${rect.left + scope.offsetX}px`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      shadow.appendChild(box);
      highlightBoxes.push(box);
    });
    return matches.length;
  };

  window.__uiStudioCountMatches = (ref, framePath = [], shadowPath = []) => {
    const scope = resolveScope(framePath, shadowPath);
    if (!scope) return 0;
    return resolveElementsByLocator(ref, scope.root).length;
  };

  window.__uiStudioGetAttribute = (
    ref,
    attrName,
    framePath = [],
    shadowPath = [],
    matchIndex = 0,
  ) => {
    const resolved = resolveElementAtIndex(ref, framePath, shadowPath, matchIndex);
    if (!resolved) return null;
    return resolved.el.getAttribute(attrName);
  };

  window.__uiStudioResolveForRun = (
    ref,
    framePath = [],
    shadowPath = [],
    matchIndex = 0,
  ) => {
    const resolved = resolveElementAtIndex(ref, framePath, shadowPath, matchIndex);
    if (!resolved) return null;
    const { el, offsetX, offsetY } = resolved;

    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    }

    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    const visible =
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      parseFloat(style.opacity || '1') > 0 &&
      rect.width > 0 &&
      rect.height > 0;
    const disabled =
      (el as HTMLButtonElement).disabled === true ||
      el.getAttribute('aria-disabled') === 'true';

    return {
      x: Math.round(rect.left + offsetX + rect.width / 2),
      y: Math.round(rect.top + offsetY + rect.height / 2),
      width: rect.width,
      height: rect.height,
      text: normalizeWhitespace(el.textContent),
      value:
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
          ? el.value
          : normalizeWhitespace(el.textContent),
      visible,
      enabled: !disabled,
      checked: Boolean((el as HTMLInputElement).checked),
      tagName: el.tagName.toLowerCase(),
    };
  };

  window.__uiStudioClearInput = (ref, framePath = [], shadowPath = [], matchIndex = 0) => {
    const resolved = resolveElementAtIndex(ref, framePath, shadowPath, matchIndex);
    if (!resolved) return;
    const el = resolved.el;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      nativeSetter?.call(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (el instanceof HTMLElement && el.isContentEditable) {
      el.textContent = '';
    }
  };

  window.__uiStudioNotifyInput = (ref, framePath = [], shadowPath = [], matchIndex = 0) => {
    const resolved = resolveElementAtIndex(ref, framePath, shadowPath, matchIndex);
    if (!resolved) return;
    resolved.el.dispatchEvent(new Event('input', { bubbles: true }));
    resolved.el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  window.__uiStudioSelectOption = (
    ref,
    value,
    framePath = [],
    shadowPath = [],
    matchIndex = 0,
  ) => {
    const resolved = resolveElementAtIndex(ref, framePath, shadowPath, matchIndex);
    if (!resolved || !(resolved.el instanceof HTMLSelectElement)) return false;
    const sel = resolved.el;
    const matchOpt = Array.from(sel.options).find(
      (opt) => opt.value === value || normalizeWhitespace(opt.text) === value,
    );
    if (!matchOpt) return false;
    sel.value = matchOpt.value;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };

  window.__uiStudioGetElementNode = (
    ref,
    framePath = [],
    shadowPath = [],
    matchIndex = 0,
  ) => {
    const resolved = resolveElementAtIndex(ref, framePath, shadowPath, matchIndex);
    return resolved?.el ?? null;
  };

  window.__uiStudioScroll = (
    direction,
    pixels,
    ref,
    framePath = [],
    shadowPath = [],
    matchIndex = 0,
  ) => {
    const targetEl = ref
      ? resolveElementAtIndex(ref, framePath, shadowPath, matchIndex)?.el
      : null;
    if (direction === 'intoView') {
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      }
      return;
    }

    if (targetEl instanceof HTMLElement) {
      if (direction === 'top') targetEl.scrollTop = 0;
      else if (direction === 'bottom') targetEl.scrollTop = targetEl.scrollHeight;
      else if (direction === 'up') targetEl.scrollBy({ top: -Math.abs(pixels), behavior: 'instant' });
      else if (direction === 'down') targetEl.scrollBy({ top: Math.abs(pixels), behavior: 'instant' });
      return;
    }

    if (direction === 'top') window.scrollTo({ top: 0, behavior: 'instant' });
    else if (direction === 'bottom')
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    else if (direction === 'up') window.scrollBy({ top: -Math.abs(pixels), behavior: 'instant' });
    else if (direction === 'down') window.scrollBy({ top: Math.abs(pixels), behavior: 'instant' });
  };
}
