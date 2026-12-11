import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  ArrowUpToLine,
  Camera,
  CheckCircle2,
  Clock,
  FileUp,
  Globe,
  Keyboard,
  MousePointerClick,
  Plus,
  Repeat,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type {
  BrowserTabInfo,
  FixtureFile,
  InspectedElement,
  TestStep,
} from '@shared/types';

interface AddActionMenuProps {
  inspected: InspectedElement | null;
  tabs: BrowserTabInfo[];
  activeTabId: string;
  fixtures: FixtureFile[];
  isLoopChild?: boolean;
  buttonLabel?: string;
  onAddStep: (step: Omit<TestStep, 'id'>) => void;
}

export const AddActionMenu: React.FC<AddActionMenuProps> = ({
  inspected,
  tabs,
  activeTabId,
  fixtures,
  isLoopChild = false,
  buttonLabel = 'Add ▾',
  onAddStep,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const currentTabAlias = tabs.find((t) => t.id === activeTabId)?.alias || 'main';
  const pickTarget = inspected?.target ?? {
    primary: { strategy: 'css' as const, value: 'body' },
    candidates: [],
    framePath: [],
    shadowPath: [],
  };

  const triggerAdd = (partial: Omit<TestStep, 'id'>) => {
    onAddStep(isLoopChild ? { ...partial, useLoopItem: true } : partial);
    setOpen(false);
  };

  return (
    <div className="action-menu-wrap" ref={menuRef}>
      <button
        className={`btn btn-sm ${isLoopChild ? '' : 'btn-primary'}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="Add any action step"
      >
        <Plus size={11} aria-hidden="true" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div className="action-dropdown" role="menu">
          <div className="action-dropdown-cat">Navigation & Timing</div>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'goto',
                name: 'Go to URL',
                targetPage: currentTabAlias,
                value: '{{baseUrl}}',
              })
            }
          >
            <Globe size={12} /> Go to URL
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'wait',
                name: 'Wait 1000ms',
                targetPage: currentTabAlias,
                value: '1000',
              })
            }
          >
            <Clock size={12} /> Wait (ms)
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'press',
                name: 'Press Enter',
                targetPage: currentTabAlias,
                value: 'Enter',
              })
            }
          >
            <Keyboard size={12} /> Key Press (Enter / Key)
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'screenshot',
                name: 'Capture Screenshot',
                targetPage: currentTabAlias,
                value: `shot_${Date.now().toString().slice(-4)}`,
              })
            }
          >
            <Camera size={12} /> Capture Screenshot
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'reload',
                name: 'Reload Page',
                targetPage: currentTabAlias,
              })
            }
          >
            <RotateCw size={12} /> Reload Page
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'goBack',
                name: 'Browser Back',
                targetPage: currentTabAlias,
              })
            }
          >
            <ArrowLeft size={12} /> Browser Back
          </button>

          <div className="action-dropdown-cat">Scrolling</div>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'scrollTop',
                name: 'Jump to Top',
                targetPage: currentTabAlias,
              })
            }
          >
            <ArrowUpToLine size={12} /> Jump to Top
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'scrollBottom',
                name: 'Jump to Bottom',
                targetPage: currentTabAlias,
              })
            }
          >
            <ArrowDownToLine size={12} /> Jump to Bottom
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'scrollUp',
                name: 'Scroll Up 300px',
                targetPage: currentTabAlias,
                value: '300',
              })
            }
          >
            <ArrowUp size={12} /> Scroll Up (px)
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'scrollDown',
                name: 'Scroll Down 300px',
                targetPage: currentTabAlias,
                value: '300',
              })
            }
          >
            <ArrowDown size={12} /> Scroll Down (px)
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'scrollIntoView',
                name: 'Scroll Element into View',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <ArrowDown size={12} /> Scroll Element into View
          </button>

          <div className="action-dropdown-cat">
            Element Actions {inspected ? `(<${inspected.tagName}>)` : ''}
          </div>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'click',
                name: 'Click Element',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <MousePointerClick size={12} /> Click
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'dblclick',
                name: 'Double Click Element',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <MousePointerClick size={12} /> Double Click
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'hover',
                name: 'Hover Element',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <MousePointerClick size={12} /> Hover Element
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'fill',
                name: 'Fill Text',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                value: '',
                options: { clearFirst: true },
              })
            }
          >
            <Keyboard size={12} /> Fill Text
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'clear',
                name: 'Clear Input',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <Trash2 size={12} /> Clear Input
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'select',
                name: 'Select Option',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                value: '',
              })
            }
          >
            <CheckCircle2 size={12} /> Select Option
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'upload',
                name: 'Upload File',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                fileRef: fixtures[0]?.relativePath,
              })
            }
          >
            <FileUp size={12} /> Upload File
          </button>

          <div className="action-dropdown-cat">Assertions</div>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertUrl',
                name: 'Assert URL',
                targetPage: currentTabAlias,
                value: '.*',
              })
            }
          >
            <CheckCircle2 size={12} /> Assert URL
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertVisible',
                name: 'Assert Visible',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Visible
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertText',
                name: 'Assert Text',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                value: inspected?.text || '',
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Text
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertValue',
                name: 'Assert Input Value',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                value: inspected?.attributes.value || '',
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Input Value
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertEnabled',
                name: 'Assert Enabled',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Enabled
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertDisabled',
                name: 'Assert Disabled',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Disabled
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertNotValue',
                name: 'Assert Value Is NOT',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                value: 'abc',
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Value Is NOT
          </button>
          <button
            className="action-dropdown-item"
            onClick={() =>
              triggerAdd({
                type: 'assertAttribute',
                name: 'Assert Attribute (min/max)',
                targetPage: inspected?.tabId || currentTabAlias,
                target: pickTarget,
                value: 'min=0',
              })
            }
          >
            <CheckCircle2 size={12} /> Assert Attribute (min/max)
          </button>

          {!isLoopChild && (
            <>
              <div className="action-dropdown-cat">Pattern Loops</div>
              <button
                className="action-dropdown-item"
                onClick={() => {
                  const patternCand = inspected?.target.candidates.find((c) => c.matches > 1);
                  const patternTarget = patternCand
                    ? {
                        ...pickTarget,
                        primary: {
                          strategy: patternCand.strategy,
                          value: patternCand.value,
                          roleName: patternCand.roleName,
                        },
                      }
                    : {
                        ...pickTarget,
                        primary: { strategy: 'css' as const, value: 'input[type="number"]' },
                      };
                  triggerAdd({
                    type: 'forEach',
                    name: 'For Each Matching Pattern',
                    targetPage: inspected?.tabId || currentTabAlias,
                    target: patternTarget,
                    children: [
                      {
                        id: `step_${Date.now()}_1`,
                        type: 'fill',
                        name: 'Try input "abc"',
                        useLoopItem: true,
                        value: 'abc',
                        options: { clearFirst: true },
                      },
                      {
                        id: `step_${Date.now()}_2`,
                        type: 'assertNotValue',
                        name: 'Verify rejected',
                        useLoopItem: true,
                        value: 'abc',
                      },
                    ],
                  });
                }}
              >
                <Repeat size={12} /> For Each Pattern (Loop)
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
