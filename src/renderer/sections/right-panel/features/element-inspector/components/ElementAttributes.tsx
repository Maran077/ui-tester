import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface ElementAttributesProps {
  attributes: Record<string, string>;
}

export const ElementAttributes: React.FC<ElementAttributesProps> = ({ attributes }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="field-col"
      style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}
    >
      <div
        className="row"
        style={{ cursor: 'pointer', justifyContent: 'space-between' }}
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="field-label">
          All Element Attributes ({Object.keys(attributes).length})
        </span>
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </div>
      {expanded && (
        <div className="attr-grid">
          {Object.entries(attributes).map(([k, v]) => (
            <React.Fragment key={k}>
              <span className="attr-key" title={k}>
                {k}
              </span>
              <span className="attr-val">{v || '""'}</span>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
