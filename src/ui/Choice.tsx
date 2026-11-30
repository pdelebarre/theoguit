import type { ReactNode } from 'react';
import './choice.css';

/** A radio-style option button; wrap a group in role="radiogroup". */
export function Choice({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className={`choice${checked ? ' choice--on' : ''}`} onClick={onSelect}>
      <span aria-hidden="true" className="choice__mark">{checked ? '●' : '○'}</span>
      <span className="choice__body">{children}</span>
    </button>
  );
}
