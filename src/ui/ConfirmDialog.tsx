import { useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { useModal } from './useModal';
import './dialog.css';

export interface ConfirmDialogProps {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onCancel: () => void;
  onConfirm: () => void;

}

/** Modal confirm dialog. The cancel action is the primary (safe) button; Escape cancels. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, onCancel, onConfirm }: ConfirmDialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, onCancel);
  return (
    <div className="dialog-backdrop">
      <div className="dialog" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {body && <p>{body}</p>}
        <Button size="lg" onClick={onCancel} autoFocus>{cancelLabel}</Button>
        <Button size="lg" variant="secondary" onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </div>
  );
}
