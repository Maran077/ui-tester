import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { InspectedElement, LocatorRef, LocatorStrategy } from '@shared/types';

interface ManualSelectorOverrideProps {
  inspected: InspectedElement;
  onSelectPrimary: (ref: LocatorRef) => void;
  onHighlightLocator: (
    tabId: string | undefined,
    ref: LocatorRef | null,
    framePath?: string[],
    shadowPath?: string[],
  ) => Promise<number>;
}

const STRATEGIES: LocatorStrategy[] = [
  'testId',
  'id',
  'role',
  'label',
  'placeholder',
  'text',
  'css',
  'xpath',
];

export const ManualSelectorOverride: React.FC<ManualSelectorOverrideProps> = ({
  inspected,
  onSelectPrimary,
  onHighlightLocator,
}) => {
  const [strategy, setStrategy] = useState<LocatorStrategy>('css');
  const [value, setValue] = useState('');
  const [roleName, setRoleName] = useState('');
  const [matches, setMatches] = useState<number | null>(null);

  useEffect(() => {
    setStrategy(inspected.target.primary.strategy);
    setValue(inspected.target.primary.value);
    setRoleName(inspected.target.primary.roleName || '');
    setMatches(inspected.target.candidates[0]?.matches ?? null);
  }, [inspected]);

  const buildRef = (): LocatorRef => ({
    strategy,
    value,
    roleName: strategy === 'role' && roleName ? roleName : undefined,
  });

  const handleTest = async () => {
    const count = await onHighlightLocator(
      inspected.tabId,
      buildRef(),
      inspected.target.framePath,
      inspected.target.shadowPath,
    );
    setMatches(count);
  };

  const handleApply = async () => {
    const ref = buildRef();
    const count = await onHighlightLocator(
      inspected.tabId,
      ref,
      inspected.target.framePath,
      inspected.target.shadowPath,
    );
    setMatches(count);
    onSelectPrimary(ref);
  };

  return (
    <div className="field-col">
      <span className="field-label">Manual Selector Override</span>
      <div className="row">
        <select
          className="select"
          style={{ width: 92, height: 26 }}
          value={strategy}
          onChange={(e) => setStrategy(e.target.value as LocatorStrategy)}
        >
          {STRATEGIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          className="input mono"
          style={{ flex: 1, height: 26 }}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Selector value"
        />
      </div>
      {strategy === 'role' && (
        <input
          className="input"
          style={{ height: 26 }}
          value={roleName}
          onChange={(e) => setRoleName(e.target.value)}
          placeholder="Accessible name (optional)"
        />
      )}
      <div className="row">
        <button className="btn btn-sm" onClick={() => void handleTest()}>
          Test & Highlight
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => void handleApply()}>
          <Check size={11} />
          <span>Use Selector</span>
        </button>
        {matches !== null && (
          <span className={matches === 1 ? 'pill-ok' : matches === 0 ? 'pill-err' : 'pill-warn'}>
            {matches}
          </span>
        )}
      </div>
    </div>
  );
};
