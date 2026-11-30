import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from '../../src/ui/Button';
import { ProgressBar } from '../../src/ui/ProgressBar';

describe('Button', () => {
  it('is a focusable native button that fires onClick (Enter/Space activate natively)', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    const b = screen.getByRole('button', { name: 'Go' });
    expect(b.tagName).toBe('BUTTON');
    expect(b).toHaveAttribute('type', 'button');
    b.focus();
    expect(b).toHaveFocus();
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('carries variant, size and the min-height class', () => {
    render(<Button variant="secondary" size="lg">X</Button>);
    const b = screen.getByRole('button');
    expect(b).toHaveClass('btn', 'btn--secondary', 'btn--lg');
  });
});

describe('ProgressBar', () => {
  it('exposes aria values', () => {
    render(<ProgressBar value={0.4} label="Lesson" />);
    const p = screen.getByRole('progressbar');
    expect(p).toHaveAttribute('aria-valuemin', '0');
    expect(p).toHaveAttribute('aria-valuemax', '100');
    expect(p).toHaveAttribute('aria-valuenow', '40');
  });
});
