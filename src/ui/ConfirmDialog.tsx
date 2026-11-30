import { useEffect, useId, useRef, type ReactNode } from 'react';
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
  const ref = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  // Captured during the first render, before autoFocus moves focus into the dialog.
  const openerRef = useRef<HTMLElement | null | undefined>(undefined);
  if (openerRef.current === undefined) openerRef.current = document.activeElement as HTMLElement | null;
  useEffect(() => {
    const opener = openerRef.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancel.current();
        return;
      }
      if (e.key !== 'Tab') return;
      // Focus trap: keep Tab / Shift+Tab inside the dialog.
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!ref.current?.contains(active) || (e.shiftKey && active === first)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);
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
