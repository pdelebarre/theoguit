import { describe, it, expect, vi, beforeAll } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initI18n, NoteContextProvider, renderText } from '../../../src/i18n';
import { AudioProvider, createSilentEngine } from '../../../src/audio/engine';
import { ExerciseView } from '../../../src/ui/exercises/ExerciseView';
import type { Answer, Exercise, Option, Text } from '../../../src/content/types';
import { getTemplate } from '../../../src/content/templates';
import { createRng } from '../../../src/content/rng';

beforeAll(async () => {
  await initI18n('en');
});

const textOf = (o: Option): Text => {
  if (!('text' in o)) throw new Error('expected a text option');
  return o.text;
};

const base = { templateId: 't', itemId: 'i', skillId: 's' };
const T = (key: string) => ({ key });

const choice: Exercise = {
  ...base, id: 'c1', type: 'choice', prompt: { text: { key: 'ex.findNote', params: { note: { note: { letter: 'G', acc: 0 } }, string: 6 } } },
  options: [{ text: { key: 'interval.P1' } }, { text: { key: 'interval.M2' } }, { text: { key: 'interval.P5' } }], correct: 2,
};
const tap: Exercise = {
  ...base, id: 't1', type: 'fret-tap', prompt: { text: T('ex.findNote') }, fretRange: [0, 5], strings: [6],
  accept: [{ string: 6, fret: 3 }],
};
const build: Exercise = {
  ...base, id: 'b1', type: 'fret-build', prompt: { text: T('ex.findNote') }, fretRange: [0, 5], strings: [6, 5],
  target: { pitchClasses: [0, 4, 7] },
};
const order: Exercise = {
  ...base, id: 'o1', type: 'order', prompt: { text: T('ex.findNote') },
  items: [{ text: { key: 'interval.P1' } }, { text: { key: 'interval.M2' } }, { text: { key: 'interval.P5' } }],
  correctOrder: [1, 0, 2],
};

const cell = (s: number, f: number) => screen.getByRole('button', { name: `String ${s}, fret ${f}` });
const check = () => screen.getByRole('button', { name: 'Check' });

describe('ExerciseView', () => {
  it('choice: Check is disabled until an option is picked, then submits the index', () => {
    const onSubmit = vi.fn();
    render(<ExerciseView exercise={choice} onSubmit={onSubmit} onContinue={vi.fn()} />);
    expect(check()).toBeDisabled();
    fireEvent.click(screen.getByText('perfect 5th'));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenCalledWith({ type: 'choice', index: 2 });
  });

  it('choice: wrong feedback highlights the correct option and shows Continue', () => {
    const onContinue = vi.fn();
    render(<ExerciseView exercise={choice} onSubmit={vi.fn()} onContinue={onContinue} feedback={{ correct: false }} />);
    expect(screen.getByText('perfect 5th').closest('button')).toHaveAttribute('data-correct', 'true');
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalled();
  });

  it('fret-tap: a tap selects (replacing the previous one) and Check submits it', () => {
    const onSubmit = vi.fn();
    render(<ExerciseView exercise={tap} onSubmit={onSubmit} onContinue={vi.fn()} />);
    fireEvent.click(cell(6, 1));
    fireEvent.click(cell(6, 3));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenCalledWith({ type: 'fret-tap', pos: { string: 6, fret: 3 } });
  });

  it('fret-tap: wrong feedback marks every accepted position', () => {
    const { container } = render(<ExerciseView exercise={tap} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false }} />);
    expect(container.querySelectorAll('[data-mark="correct"]')).toHaveLength(1);
  });

  it('fret-build: taps toggle, one per string (last wins)', () => {
    const onSubmit = vi.fn();
    render(<ExerciseView exercise={build} onSubmit={onSubmit} onContinue={vi.fn()} />);
    fireEvent.click(cell(6, 3));
    fireEvent.click(cell(6, 5));
    fireEvent.click(cell(5, 2));
    fireEvent.click(cell(5, 2)); // toggles off
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenCalledWith({ type: 'fret-build', positions: [{ string: 6, fret: 5 }] });
  });

  it('fret-build: wrong feedback lists missing notes with the current naming', () => {
    render(
      <NoteContextProvider value={{ naming: 'solfege', locale: 'fr' }}>
        <ExerciseView exercise={build} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false, detail: { missing: [7] } }} />
      </NoteContextProvider>,
    );
    expect(screen.getByText('Missing: Sol')).toBeInTheDocument();
  });

  it('wrong feedback shows the missing notes once: the Why lines carry them when present', () => {
    const ex = getTemplate('scale-position').generate(createRng(2));
    render(
      <NoteContextProvider value={{ naming: 'letter', locale: 'en' }}>
        <ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false, detail: { missing: [10] } }} answered={{ type: 'fret-build', positions: [] }} />
      </NoteContextProvider>,
    );
    expect(screen.queryByText(/^Missing:/)).toBeNull();
    expect(document.querySelectorAll('.feedback__why p').length).toBeGreaterThan(1);
  });

  it('order: tap appends, tapping an answer item removes it, Check submits the order', () => {
    const onSubmit = vi.fn();
    render(<ExerciseView exercise={order} onSubmit={onSubmit} onContinue={vi.fn()} />);
    expect(check()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'major 2nd' }));
    fireEvent.click(screen.getByRole('button', { name: 'unison' }));
    fireEvent.click(screen.getByRole('button', { name: 'perfect 5th' }));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenCalledWith({ type: 'order', order: [1, 0, 2] });
  });

  it('order: removing an item from the answer row puts it back', () => {
    render(<ExerciseView exercise={order} onSubmit={vi.fn()} onContinue={vi.fn()} />);
    const pool = () => screen.getByTestId('order-pool');
    fireEvent.click(screen.getByRole('button', { name: 'unison' }));
    expect(pool()).not.toHaveTextContent('unison');
    fireEvent.click(screen.getByTestId('order-answer').querySelector('button') as HTMLElement);
    expect(pool()).toHaveTextContent('unison');
  });

  it('order: wrong feedback shows the correct order', () => {
    render(<ExerciseView exercise={order} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false }} />);
    expect(screen.getByTestId('order-correct')).toHaveTextContent(/major 2nd.*unison.*perfect 5th/);
  });

  it('resets the answer when the exercise changes', () => {
    const { rerender } = render(<ExerciseView exercise={choice} onSubmit={vi.fn()} onContinue={vi.fn()} />);
    fireEvent.click(screen.getByText('perfect 5th'));
    expect(check()).toBeEnabled();
    rerender(<ExerciseView exercise={{ ...choice, id: 'c2' }} onSubmit={vi.fn()} onContinue={vi.fn()} />);
    expect(check()).toBeDisabled();
  });

  it('audio prompt: Play button starts the engine then plays the cue', async () => {
    const engine = { ...createSilentEngine(), ensureStarted: vi.fn().mockResolvedValue(true), play: vi.fn().mockResolvedValue(true) };
    const cue = { type: 'note' as const, note: { letter: 'A' as const, acc: 0 as const, octave: 4 } };
    const ex: Exercise = { ...choice, id: 'a1', prompt: { text: T('ex.findNote'), media: { kind: 'audio', cue } } };
    render(
      <AudioProvider engine={engine}>
        <ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} />
      </AudioProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await vi.waitFor(() => expect(engine.play).toHaveBeenCalledWith(cue));
    expect(engine.ensureStarted).toHaveBeenCalled();
    expect(screen.queryByText("Couldn't play audio")).toBeNull();
  });

  it('audio prompt: shows a hint when audio could not start', async () => {
    const engine = { ...createSilentEngine(), ensureStarted: vi.fn().mockResolvedValue(false), play: vi.fn().mockResolvedValue(false) };
    const cue = { type: 'note' as const, note: { letter: 'A' as const, acc: 0 as const, octave: 4 } };
    const ex: Exercise = { ...choice, id: 'a2', prompt: { text: T('ex.findNote'), media: { kind: 'audio', cue } } };
    render(
      <AudioProvider engine={engine}>
        <ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} />
      </AudioProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(await screen.findByText("Couldn't play audio")).toBeInTheDocument();
  });
});

describe('feedback panel', () => {
  it('correct: success status with a deterministic praise line', () => {
    const { unmount } = render(<ExerciseView exercise={choice} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: true }} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('data-correct', 'true');
    expect(status).toHaveTextContent('✓');
    const first = status.textContent;
    unmount();
    render(<ExerciseView exercise={choice} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: true }} />);
    expect(screen.getByRole('status').textContent).toBe(first);
  });

  it('wrong: shows the Why lines, including the correct answer', () => {
    const ex = getTemplate('interval-name').generate(createRng(3));
    render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false }} answered={{ type: 'choice', index: ex.type === 'choice' && ex.correct === 0 ? 1 : 0 }} />);
    const fb = document.querySelector('.feedback') as HTMLElement;
    expect(fb).toHaveAttribute('data-correct', 'false');
    expect(fb).toHaveTextContent('Why:');
    expect(fb.querySelectorAll('.feedback__why p').length).toBeGreaterThan(1);
    const right = ex.type === 'choice' ? renderText(i18n.t.bind(i18n), textOf(ex.options[ex.correct]!), { naming: 'letter', locale: 'en' }) : '';
    expect(right).not.toBe('');
    expect(fb.querySelector('.feedback__why')).toHaveTextContent(right);
    expect(screen.queryByRole('button', { name: 'Review the lesson card' })).toBeNull();
  });

  it('play exercise: Why uses the play explanation for a mic answer and the fallback explanation otherwise', () => {
    const ex = getTemplate('play-chord').generate(createRng(2));
    if (ex.type !== 'play') throw new Error('expected play');
    const lines = (answered: Answer) => {
      const { unmount } = render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false }} answered={answered} />);
      const n = document.querySelectorAll('.feedback__why p').length - 1;
      const txt = document.querySelector('.feedback__why')!.textContent;
      unmount();
      return { n, txt };
    };
    const mic = lines({ type: 'play', result: 'correct' });
    expect(mic.n).toBeGreaterThan(0);
    expect(mic.txt).toBe(lines({ type: 'play', result: 'override' }).txt);
    const wrongIdx = ex.fallback.type === 'choice' ? (ex.fallback.correct === 0 ? 1 : 0) : 0;
    const tap = lines({ type: 'choice', index: wrongIdx });
    expect(tap.n).toBeGreaterThan(0);
    // The tap answer is wrong, so its Why comments on it (a "yours" line) beyond the mic one.
    expect(tap.n).toBeGreaterThanOrEqual(mic.n);
  });

  it('correct: no Why lines', () => {
    const ex = getTemplate('interval-name').generate(createRng(3));
    render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: true }} />);
    expect(screen.queryByText('Why:')).toBeNull();
  });

  it('wrong with onReviewCard: shows the review button', () => {
    const ex = getTemplate('interval-name').generate(createRng(3));
    const onReviewCard = vi.fn();
    render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} feedback={{ correct: false }} onReviewCard={onReviewCard} />);
    fireEvent.click(screen.getByRole('button', { name: 'Review the lesson card' }));
    expect(onReviewCard).toHaveBeenCalled();
  });
});

describe('fretboard prompts on fret answers (I1, I4)', () => {
  const gen = (templateId: string, pred: (e: Exercise) => boolean = () => true): Exercise => {
    for (let seed = 0; seed < 500; seed++) {
      const e = getTemplate(templateId).generate(createRng(seed));
      if (pred(e)) return e;
    }
    throw new Error(`no exercise for ${templateId}`);
  };

  it.each(['interval-shape', 'root-find', 'scale-position-missing', 'scale-position'])(
    '%s renders a single fretboard that shows the prompt marks',
    (templateId) => {
      const ex = gen(templateId);
      const media = ex.prompt.media;
      if (media?.kind !== 'fretboard') throw new Error('expected fretboard media');
      const { container } = render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} />);
      expect(container.querySelectorAll('.fretboard')).toHaveLength(1);
      expect(container.querySelectorAll('.fretboard__mark')).toHaveLength(media.marks.length);
      // The single board is the answer board: its cells are tappable.
      const p = media.marks[0]!.pos;
      expect(cell(p.string, p.fret)).toBeInTheDocument();
    },
  );

  it('Bb major scale-position root mark is spelled B♭, not A#', () => {
    const ex = gen('scale-position', (e) => e.itemId === 'scale-position:Bb');
    const { container } = render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} />);
    const root = container.querySelector('.fretboard__mark--root');
    expect(root?.textContent).toBe('B♭');
  });

  it('Bb major scale-position-missing root marks are spelled B♭', () => {
    const ex = gen('scale-position-missing', (e) => e.itemId.startsWith('scale-position-missing:Bb:'));
    const { container } = render(<ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} />);
    const roots = [...container.querySelectorAll('.fretboard__mark--root')];
    expect(roots.length).toBeGreaterThan(0);
    for (const r of roots) expect(r.textContent).toBe('B♭');
  });
});
