import { useEffect, useId, type ReactNode } from 'react';
import { Button } from './Button';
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="dialog-backdrop">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {body && <p>{body}</p>}
        <Button size="lg" onClick={onCancel} autoFocus>{cancelLabel}</Button>
        <Button size="lg" variant="secondary" onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </div>
  );
}
