import React from 'react';
import type { InspectedElement, LocatorRef } from '@shared/types';
import { formatLocatorDisplay } from '@shared/selectorEngine';

interface SelectorCandidatesProps {
  inspected: InspectedElement;
  onSelectPrimary: (ref: LocatorRef) => void;
  onHighlightLocator: (
    tabId: string | undefined,
    ref: LocatorRef | null,
    framePath?: string[],
    shadowPath?: string[],
  ) => Promise<number>;
}

export const SelectorCandidates: React.FC<SelectorCandidatesProps> = ({
  inspected,
  onSelectPrimary,
  onHighlightLocator,
}) => {
  return (
    <div
      className="field-col"
      style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}
    >
      <span className="field-label">
        Ranked Selectors (Click to choose, hover to highlight)
      </span>
      {inspected.target.candidates.map((cand, i) => {
        const isPrimary =
          cand.strategy === inspected.target.primary.strategy &&
          cand.value === inspected.target.primary.value &&
          cand.roleName === inspected.target.primary.roleName;
        return (
          <div
            key={`${cand.strategy}-${cand.value}-${i}`}
            className={`candidate-row ${isPrimary ? 'selected' : ''}`}
            onMouseEnter={() =>
              void onHighlightLocator(
                inspected.tabId,
                cand,
                inspected.target.framePath,
                inspected.target.shadowPath,
              )
            }
            onMouseLeave={() => void onHighlightLocator(inspected.tabId, null)}
            onClick={() => onSelectPrimary(cand)}
          >
            <div className="candidate-meta">
              <div className="row" style={{ gap: 4 }}>
                <span className="step-badge">{cand.strategy}</span>
                {cand.isPattern && (
                  <span className="step-badge" style={{ color: '#fcd34d' }}>
                    PATTERN
                  </span>
                )}
              </div>
              <span className={cand.matches === 1 ? 'pill-ok' : 'pill-warn'}>
                {cand.matches} {cand.matches === 1 ? 'match' : 'matches'}
              </span>
            </div>
            <div className="mono">{formatLocatorDisplay(cand)}</div>
          </div>
        );
      })}
    </div>
  );
};
