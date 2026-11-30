import { describe, it, expect, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import { initI18n } from '../../src/i18n';
import { ChordDiagram } from '../../src/ui/fretboard/ChordDiagram';
import { OPEN_CHORDS } from '../../src/theory';

beforeAll(async () => {
  await initI18n('en');
});

describe('ChordDiagram', () => {
  it('C shows one muted x and two open o', () => {
    render(<ChordDiagram voicing={OPEN_CHORDS.C} />);
    expect(screen.getAllByText('x')).toHaveLength(1);
    expect(screen.getAllByText('o')).toHaveLength(2);
  });

  it('shows finger numbers when given', () => {
    render(<ChordDiagram voicing={{ frets: [null, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null] }} />);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });
});
