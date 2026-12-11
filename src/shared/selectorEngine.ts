import type { ElementTarget, LocatorCandidate, LocatorRef, LocatorStrategy } from './types';

const TEST_ID_ATTRS = ['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa'] as const;

const DYNAMIC_ID_PATTERNS = [
  /^:r[0-9a-z]+:$/i, // React 18 useId
  /^radix-[0-9a-z:-]+$/i, // Radix UI
  /^headlessui-[a-z-]+-\d+$/i,
  /^react-select-\d+/i,
  /^mui-\d+$/i,
  /^ember\d+$/i,
  /^ng-tns-/i,
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, // UUID
  /[0-9a-f]{6,}/i, // Long hex hashes
  /\d{4,}$/, // 4+ trailing digits (timestamp/counter IDs)
];

const DYNAMIC_CLASS_PATTERNS = [
  /^css-[0-9a-z]+$/i, // Emotion
  /^sc-[0-9a-z]+$/i, // Styled-components
  /^_[a-z0-9]+_[a-z0-9]{4,}$/i, // CSS Modules hashed
  /^jss\d+$/i,
  /\[.*\]/, // Tailwind arbitrary brackets like bg-[#fff]
  /\//, // Tailwind fractions like w-1/2
  /:/, // Tailwind modifiers like hover:bg-blue-500
];

export function isDynamicId(id: string): boolean {
  if (!id || id.length > 64) return true;
  return DYNAMIC_ID_PATTERNS.some((re) => re.test(id));
}

export function isDynamicClass(className: string): boolean {
  if (!className || className.length > 48) return true;
  return DYNAMIC_CLASS_PATTERNS.some((re) => re.test(className));
}

export function escapeCssIdent(ident: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(ident);
  }
  return ident.replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~\s])/g, '\\$1');
}

export function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function normalizeWhitespace(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

export function computeAccessibleRole(el: Element): string | null {
  const explicit = el.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit) return explicit;

  const tag = el.tagName.toLowerCase();
  if (tag === 'button') return 'button';
  if (tag === 'a' && el.hasAttribute('href')) return 'link';
  if (tag === 'select') return el.hasAttribute('multiple') ? 'listbox' : 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (tag === 'img' && el.getAttribute('alt') !== '') return 'img';
  if (tag === 'table') return 'table';
  if (tag === 'tr') return 'row';
  if (tag === 'th') return 'columnheader';
  if (tag === 'td') return 'cell';
  if (tag === 'nav') return 'navigation';
  if (tag === 'main') return 'main';
  if (tag === 'form') return 'form';
  if (/^h[1-6]$/.test(tag)) return 'heading';

  if (tag === 'input') {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'submit' || type === 'button' || type === 'reset') return 'button';
    if (type === 'search') return 'searchbox';
    if (type === 'number') return 'spinbutton';
    if (type === 'range') return 'slider';
    if (type === 'hidden' || type === 'file') return null;
    return 'textbox';
  }
  return null;
}

export function computeAccessibleName(el: Element, doc?: Document): string | null {
  const ariaLabel = normalizeWhitespace(el.getAttribute('aria-label'));
  if (ariaLabel) return ariaLabel;

  const ownerDoc = doc ?? el.ownerDocument;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy && ownerDoc) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => normalizeWhitespace(ownerDoc.getElementById(id)?.textContent))
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
  }

  const tag = el.tagName.toLowerCase();
  if (
    (tag === 'input' || tag === 'textarea' || tag === 'select') &&
    el.id &&
    ownerDoc
  ) {
    const labelEl = ownerDoc.querySelector(`label[for="${escapeAttrValue(el.id)}"]`);
    const labelText = normalizeWhitespace(labelEl?.textContent);
    if (labelText) return labelText;
  }

  const wrappedLabel = el.closest('label');
  if (wrappedLabel && (tag === 'input' || tag === 'textarea' || tag === 'select')) {
    const clone = wrappedLabel.cloneNode(true) as Element;
    clone.querySelectorAll('input,textarea,select').forEach((n) => n.remove());
    const txt = normalizeWhitespace(clone.textContent);
    if (txt) return txt;
  }

  if (tag === 'input') {
    const type = (el.getAttribute('type') ?? '').toLowerCase();
    if (type === 'submit' || type === 'button' || type === 'reset') {
      const val = normalizeWhitespace((el as HTMLInputElement).value);
      if (val) return val;
    }
    const placeholder = normalizeWhitespace(el.getAttribute('placeholder'));
    if (placeholder) return placeholder;
  }

  if (tag === 'img') {
    const alt = normalizeWhitespace(el.getAttribute('alt'));
    if (alt) return alt;
  }

  if (tag === 'button' || tag === 'a' || /^h[1-6]$/.test(tag) || el.getAttribute('role') === 'button') {
    const txt = normalizeWhitespace(el.textContent);
    if (txt && txt.length <= 80) return txt;
  }

  const title = normalizeWhitespace(el.getAttribute('title'));
  if (title) return title;

  return null;
}

export function resolveElementsByLocator(
  ref: LocatorRef,
  root: Document | ShadowRoot,
): Element[] {
  try {
    switch (ref.strategy) {
      case 'testId': {
        const selectors = TEST_ID_ATTRS.map((attr) => `[${attr}="${escapeAttrValue(ref.value)}"]`).join(',');
        return Array.from(root.querySelectorAll(selectors));
      }
      case 'id':
        return Array.from(root.querySelectorAll(`#${escapeCssIdent(ref.value)}`));
      case 'css':
        return Array.from(root.querySelectorAll(ref.value));
      case 'placeholder':
        return Array.from(root.querySelectorAll(`[placeholder="${escapeAttrValue(ref.value)}"]`));
      case 'label': {
        const ownerDoc = root instanceof Document ? root : root.ownerDocument;
        const results: Element[] = [];
        const controls = root.querySelectorAll('input, textarea, select, [role="textbox"], [role="combobox"]');
        controls.forEach((ctrl) => {
          const name = computeAccessibleName(ctrl, ownerDoc ?? undefined);
          if (name === ref.value) results.push(ctrl);
        });
        return results;
      }
      case 'role': {
        const ownerDoc = root instanceof Document ? root : root.ownerDocument;
        const all = root.querySelectorAll('*');
        const results: Element[] = [];
        all.forEach((node) => {
          const r = computeAccessibleRole(node);
          if (r !== ref.value) return;
          if (ref.roleName) {
            const name = computeAccessibleName(node, ownerDoc ?? undefined);
            if (name === ref.roleName) results.push(node);
          } else {
            results.push(node);
          }
        });
        return results;
      }
      case 'text': {
        const all = root.querySelectorAll('button, a, label, span, div, p, li, h1, h2, h3, h4, h5, h6, td, th');
        const matches: Element[] = [];
        all.forEach((node) => {
          const ownText = normalizeWhitespace(node.textContent);
          if (ownText === ref.value) {
            const hasChildWithSameText = Array.from(node.children).some(
              (child) => normalizeWhitespace(child.textContent) === ref.value,
            );
            if (!hasChildWithSameText) matches.push(node);
          }
        });
        return matches;
      }
      case 'xpath': {
        const ownerDoc = root instanceof Document ? root : root.ownerDocument;
        if (!ownerDoc) return [];
        const contextNode = root instanceof Document ? root : root.host;
        const snap = ownerDoc.evaluate(
          ref.value,
          contextNode,
          null,
          XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
          null,
        );
        const out: Element[] = [];
        for (let i = 0; i < snap.snapshotLength; i++) {
          const item = snap.snapshotItem(i);
          if (item instanceof Element) out.push(item);
        }
        return out;
      }
    }
  } catch {
    return [];
  }
}

export function buildAnchoredCssPath(el: Element, root: Document | ShadowRoot): string {
  const segments: string[] = [];
  let current: Element | null = el;

  while (current && current.nodeType === 1) {
    const tag = current.tagName.toLowerCase();
    if (tag === 'html' || tag === 'body') {
      segments.unshift(tag);
      break;
    }

    if (current.id && !isDynamicId(current.id)) {
      const idSelector = `#${escapeCssIdent(current.id)}`;
      segments.unshift(idSelector);
      const test = segments.join(' > ');
      try {
        if (root.querySelectorAll(test).length === 1) {
          return test;
        }
      } catch {
        // Ignore invalid selector and keep climbing
      }
      break;
    }

    const testIdAttr = TEST_ID_ATTRS.find((a) => current?.getAttribute(a));
    if (testIdAttr) {
      const attrVal = current.getAttribute(testIdAttr)!;
      segments.unshift(`[${testIdAttr}="${escapeAttrValue(attrVal)}"]`);
      const test = segments.join(' > ');
      try {
        if (root.querySelectorAll(test).length === 1) {
          return test;
        }
      } catch {
        // Keep climbing
      }
    }

    let segment = tag;
    const stableClasses = Array.from(current.classList)
      .filter((c) => !isDynamicClass(c))
      .slice(0, 2);

    if (stableClasses.length > 0) {
      segment += stableClasses.map((c) => `.${escapeCssIdent(c)}`).join('');
    } else {
      const nameAttr = current.getAttribute('name');
      if (nameAttr) {
        segment += `[name="${escapeAttrValue(nameAttr)}"]`;
      }
    }

    const parent: Element | null = current.parentElement;
    if (parent) {
      const sameTagSiblings = Array.from(parent.children).filter(
        (child) => child.tagName === current!.tagName,
      );
      if (sameTagSiblings.length > 1) {
        const index = sameTagSiblings.indexOf(current) + 1;
        segment += `:nth-of-type(${index})`;
      }
    }

    segments.unshift(segment);
    const candidate = segments.join(' > ');
    try {
      if (root.querySelectorAll(candidate).length === 1) {
        return candidate;
      }
    } catch {
      // Continue
    }

    current = parent;
  }

  return segments.join(' > ');
}

export function buildXPath(el: Element): string {
  if (el.id && !isDynamicId(el.id)) {
    return `//*[@id="${escapeAttrValue(el.id)}"]`;
  }
  const parts: string[] = [];
  let current: Element | null = el;
  while (current && current.nodeType === 1) {
    const tag = current.tagName.toLowerCase();
    const parent: Element | null = current.parentElement;
    if (!parent) {
      parts.unshift(`/${tag}`);
      break;
    }
    const siblings = Array.from(parent.children).filter((c) => c.tagName === current!.tagName);
    if (siblings.length > 1) {
      const idx = siblings.indexOf(current) + 1;
      parts.unshift(`${tag}[${idx}]`);
    } else {
      parts.unshift(tag);
    }
    current = parent;
  }
  return '/' + parts.join('/');
}

/**
 * Deterministic (zero-AI) selector candidate generator & ranker.
 * Generates multiple strategies, tests live uniqueness against `root`,
 * and sorts by stability + uniqueness.
 */
export function generateSelectorCandidates(
  el: Element,
  root: Document | ShadowRoot = el.ownerDocument,
): LocatorCandidate[] {
  const candidates: LocatorCandidate[] = [];
  const seen = new Set<string>();
  const ownerDoc = root instanceof Document ? root : root.ownerDocument ?? undefined;

  const pushCandidate = (strategy: LocatorStrategy, value: string, baseScore: number, roleName?: string) => {
    if (!value) return;
    const key = `${strategy}::${value}::${roleName ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);

    const matches = resolveElementsByLocator({ strategy, value, roleName }, root).length;
    if (matches === 0) return;

    // Strongly reward unique (1 match) selectors, penalize multi-match selectors
    const uniquenessBonus = matches === 1 ? 50 : Math.max(0, 20 - matches * 4);
    candidates.push({
      strategy,
      value,
      roleName,
      matches,
      isPattern: matches > 1,
      score: baseScore + uniquenessBonus,
    });
  };

  // 1. Explicit Test IDs (highest stability)
  for (const attr of TEST_ID_ATTRS) {
    const val = el.getAttribute(attr);
    if (val) {
      pushCandidate('testId', val, 100);
    }
  }

  // 2. Stable ID
  if (el.id) {
    const dynamic = isDynamicId(el.id);
    pushCandidate('id', el.id, dynamic ? 35 : 92);
  }

  // 3. Semantic ARIA Role + Accessible Name
  const role = computeAccessibleRole(el);
  const accName = computeAccessibleName(el, ownerDoc);
  if (role && accName && accName.length <= 80) {
    pushCandidate('role', role, 88, accName);
  }

  // 4. Label / Placeholder for form controls
  const tag = el.tagName.toLowerCase();
  if ((tag === 'input' || tag === 'textarea' || tag === 'select') && accName) {
    pushCandidate('label', accName, 84);
  }
  const placeholder = normalizeWhitespace(el.getAttribute('placeholder'));
  if (placeholder) {
    pushCandidate('placeholder', placeholder, 78);
  }

  // 5. Semantic attribute CSS selectors (name, aria-label, href)
  const nameAttr = el.getAttribute('name');
  if (nameAttr) {
    pushCandidate('css', `${tag}[name="${escapeAttrValue(nameAttr)}"]`, 80);
  }
  const ariaLabel = normalizeWhitespace(el.getAttribute('aria-label'));
  if (ariaLabel) {
    pushCandidate('css', `${tag}[aria-label="${escapeAttrValue(ariaLabel)}"]`, 76);
  }

  // 6. Pattern Selectors (for matching multiple similar elements, e.g. input[type="number"])
  if (tag === 'input' || tag === 'button') {
    const typeAttr = el.getAttribute('type');
    if (typeAttr) {
      pushCandidate('css', `${tag}[type="${escapeAttrValue(typeAttr)}"]`, 55);
    }
  }
  const stableClasses = Array.from(el.classList).filter((c) => !isDynamicClass(c));
  if (stableClasses.length > 0) {
    pushCandidate('css', `${tag}.${escapeCssIdent(stableClasses[0])}`, 52);
  }
  if (role) {
    pushCandidate('role', role, 50);
  }

  // 7. Unique visible text (buttons, links, headings, tabs)
  const text = normalizeWhitespace(el.textContent);
  if (text && text.length >= 1 && text.length <= 60 && tag !== 'input' && tag !== 'select' && tag !== 'textarea') {
    pushCandidate('text', text, 70);
  }

  // 8. Anchored relative CSS path
  const cssPath = buildAnchoredCssPath(el, root);
  if (cssPath) {
    pushCandidate('css', cssPath, 60);
  }

  // 9. XPath fallback
  const xpath = buildXPath(el);
  if (xpath) {
    pushCandidate('xpath', xpath, 40);
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

export function buildElementTarget(
  el: Element,
  framePath: string[] = [],
  shadowPath: string[] = [],
  root: Document | ShadowRoot = el.ownerDocument,
): ElementTarget {
  const candidates = generateSelectorCandidates(el, root);
  const primary: LocatorRef =
    candidates.length > 0
      ? {
          strategy: candidates[0].strategy,
          value: candidates[0].value,
          roleName: candidates[0].roleName,
        }
      : {
          strategy: 'css',
          value: buildAnchoredCssPath(el, root),
        };

  return {
    primary,
    candidates,
    framePath,
    shadowPath,
  };
}

export function formatLocatorDisplay(ref: LocatorRef): string {
  switch (ref.strategy) {
    case 'testId':
      return `[data-testid="${ref.value}"]`;
    case 'id':
      return `#${ref.value}`;
    case 'role':
      return ref.roleName ? `role=${ref.value}[name="${ref.roleName}"]` : `role=${ref.value}`;
    case 'label':
      return `label="${ref.value}"`;
    case 'placeholder':
      return `placeholder="${ref.value}"`;
    case 'text':
      return `text="${ref.value}"`;
    case 'css':
      return ref.value;
    case 'xpath':
      return `xpath=${ref.value}`;
  }
}
