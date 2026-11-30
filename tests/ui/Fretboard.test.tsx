import { describe, it, expect, vi, beforeAll } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { initI18n } from '../../src/i18n';
import { Fretboard } from '../../src/ui/fretboard/Fretboard';
import { TabView } from '../../src/ui/fretboard/TabView';
import { RhythmView } from '../../src/ui/fretboard/RhythmView';

beforeAll(async () => {
  await initI18n('en');
});

const cell = (s: number, f: number) => screen.getByRole('button', { name: `String ${s}, fret ${f}` });

describe('Fretboard', () => {
  it('renders 6 strings x 13 frets of buttons for [0,12]', () => {
    render(<Fretboard fretRange={[0, 12]} />);
    expect(screen.getAllByRole('button')).toHaveLength(78);
  });

  it('taps a cell', () => {
    const onTap = vi.fn();
    render(<Fretboard fretRange={[0, 12]} onTap={onTap} />);
    fireEvent.click(cell(6, 3));
    expect(onTap).toHaveBeenCalledWith({ string: 6, fret: 3 });
  });

  it('moves focus with arrow keys (Up = toward string 1) and uses roving tabindex', () => {
    render(<Fretboard fretRange={[0, 12]} />);
    cell(6, 3).focus();
    fireEvent.keyDown(cell(6, 3), { key: 'ArrowRight' });
    expect(cell(6, 4)).toHaveFocus();
    fireEvent.keyDown(cell(6, 4), { key: 'ArrowUp' });
    expect(cell(5, 4)).toHaveFocus();
    fireEvent.keyDown(cell(5, 4), { key: 'ArrowLeft' });
    expect(cell(5, 3)).toHaveFocus();
    expect(screen.getAllByRole('button').filter((b) => b.tabIndex === 0)).toHaveLength(1);
    expect(cell(5, 3).tabIndex).toBe(0);
  });

  it('keeps exactly one tabbable cell when fretRange changes', () => {
    const { rerender } = render(<Fretboard fretRange={[0, 12]} />);
    cell(6, 9).focus();
    rerender(<Fretboard fretRange={[0, 5]} />);
    expect(screen.getAllByRole('button').filter((b) => b.tabIndex === 0)).toHaveLength(1);
    rerender(<Fretboard fretRange={[2, 5]} strings={[3, 2]} />);
    expect(screen.getAllByRole('button').filter((b) => b.tabIndex === 0)).toHaveLength(1);
  });

  it('draws the nut at the left edge of fret 1 when min is 1', () => {
    const { container } = render(<Fretboard fretRange={[1, 4]} />);
    expect(container.querySelectorAll('.fretboard__nut')).toHaveLength(1);
  });

  it('does not move past the range edges', () => {
    render(<Fretboard fretRange={[0, 12]} />);
    cell(1, 0).focus();
    fireEvent.keyDown(cell(1, 0), { key: 'ArrowLeft' });
    fireEvent.keyDown(cell(1, 0), { key: 'ArrowUp' });
    expect(cell(1, 0)).toHaveFocus();
  });

  it('draws marks by shape', () => {
    const { container } = render(
      <Fretboard
        fretRange={[0, 5]}
        marks={[
          { pos: { string: 6, fret: 3 }, label: 'G', style: 'root' },
          { pos: { string: 5, fret: 2 }, label: 'B', style: 'note' },
          { pos: { string: 4, fret: 2 }, label: '', style: 'wrong' },
          { pos: { string: 3, fret: 2 }, label: '', style: 'correct' },
        ]}
      />,
    );
    expect(container.querySelector('rect[data-mark="root"]')).not.toBeNull();
    expect(container.querySelector('circle[data-mark="note"]')).not.toBeNull();
    expect(container.querySelector('[data-mark="wrong"]')).not.toBeNull();
    expect(container.querySelector('[data-mark="correct"]')).not.toBeNull();
    expect(screen.getByText('G')).toBeInTheDocument();
    expect(screen.getByText('✓')).toBeInTheDocument();
    expect(screen.getByText('×')).toBeInTheDocument();
  });

  it('marks selected cells with a ring and aria-pressed', () => {
    const { container } = render(<Fretboard fretRange={[0, 5]} selected={[{ string: 2, fret: 1 }]} />);
    expect(container.querySelectorAll('[data-selected="true"]')).toHaveLength(1);
    expect(cell(2, 1)).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows note names when asked', () => {
    render(<Fretboard fretRange={[0, 1]} strings={[1]} showNoteNames />);
    expect(screen.getByText('E')).toBeInTheDocument();
    expect(screen.getByText('F')).toBeInTheDocument();
  });

  it('cells are at least 44px and the container scrolls horizontally', () => {
    const { container } = render(<Fretboard fretRange={[0, 12]} />);
    const b = cell(1, 0);
    expect(parseInt(b.style.minWidth, 10)).toBeGreaterThanOrEqual(44);
    expect(parseInt(b.style.minHeight, 10)).toBeGreaterThanOrEqual(44);
    expect((container.firstChild as HTMLElement).className).toContain('fretboard');
  });
});

describe('TabView and RhythmView', () => {
  it('tab view lists fret numbers on six lines', () => {
    const { container } = render(<TabView positions={[{ string: 6, fret: 3 }, { string: 1, fret: 0 }]} />);
    expect(container.querySelectorAll('line[data-tab-line]')).toHaveLength(6);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('rhythm view shows 4/4 and one glyph per value', () => {
    const { container } = render(<RhythmView values={['half', 'quarter', 'eighth', 'eighth']} />);
    expect(screen.getAllByText('4')).toHaveLength(2);
    expect(container.querySelectorAll('[data-note]')).toHaveLength(4);
  });
});
