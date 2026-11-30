import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from '../../src/ui/ConfirmDialog';

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      {open && <ConfirmDialog title="Sure?" confirmLabel="Yes" cancelLabel="No" onCancel={() => setOpen(false)} onConfirm={() => setOpen(false)} />}
    </>
  );
}

describe('ConfirmDialog focus', () => {
  it('moves focus in, closes on Escape and returns focus to the opener', () => {
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('button', { name: 'No' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });
});
