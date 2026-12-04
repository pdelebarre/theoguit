import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Answer, Exercise } from '../../../src/content/types';
import { initI18n, NoteContextProvider } from '../../../src/i18n';
import { AudioProvider, createSilentEngine, type AudioEngine } from '../../../src/audio/engine';
import { ExerciseView } from '../../../src/ui/exercises/ExerciseView';
import { getTemplate } from '../../../src/content/templates';
import { demoFor, hintMarksFor } from '../../../src/content/help';
import { createRng } from '../../../src/content/rng';
import type { FretPos } from '../../../src/theory';

beforeAll(async () => {
  await initI18n('en');
});

const ctx = { naming: 'letter', locale: 'en' } as const;
type Tap = Extract<Exercise, { type: 'fret-tap' }>;

/** A note-on-string question whose hint has landmark marks. */
function tapWithMarks(): Tap {
  for (let seed = 1; seed < 200; seed++) {
    const ex = getTemplate('note-on-string').generate(createRng(seed));
    if (ex.type === 'fret-tap' && hintMarksFor(ex).length > 0) return ex;
  }
  throw new Error('no seed with hint marks');
}

const wrongPos = (ex: Tap): FretPos => {
  const s = ex.accept[0]!.string;
  for (let f = 0; f <= 12; f++) if (!ex.accept.some((p) => p.fret === f)) return { string: s, fret: f };
  throw new Error('no wrong fret');
};

function view(ex: Exercise, props: Partial<React.ComponentProps<typeof ExerciseView>> = {}, engine: AudioEngine = createSilentEngine()) {
  return render(
    <AudioProvider engine={engine}>
      <NoteContextProvider value={ctx}>
        <ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} {...props} />
      </NoteContextProvider>
    </AudioProvider>,
  );
}

describe('Show me', () => {
  it('wrong answer: the button starts audio, lazy-loads the player below the panel and focuses its heading', async () => {
    const ex = tapWithMarks();
    const answered: Answer = { type: 'fret-tap', pos: wrongPos(ex) };
    const engine = { ...createSilentEngine(), ensureStarted: vi.fn(() => Promise.resolve(true)) };
    view(ex, { showHint: true, feedback: { correct: false }, answered }, engine);
    const btn = screen.getByRole('button', { name: /Show me/ });
    expect(engine.ensureStarted).not.toHaveBeenCalled();
    fireEvent.click(btn);
    expect(engine.ensureStarted).toHaveBeenCalledTimes(1);
    const heading = await screen.findByRole('heading', { name: /Show me/ });
    const region = heading.closest('section') as HTMLElement;
    expect(region).toHaveAccessibleName(/Show me/);
    expect(heading).toHaveFocus();
    // Not inside the feedback status live region (it has its own polite caption).
    expect(region.closest('[role="status"]')).toBeNull();
    expect(within(region).getByRole('button', { name: 'Next step' })).toBeInTheDocument();
    // The button gives way to the player (it has its own replay).
    expect(screen.queryByRole('button', { name: /^▶ Show me$|^Show me$/ })).toBeNull();
    // Still the same demo the content layer resolves.
    expect(demoFor(ex, answered)).not.toBeNull();
  });

  it('no Show me when correct, in placement (no showHint) or without a demo', () => {
    const ex = tapWithMarks();
    const answered: Answer = { type: 'fret-tap', pos: wrongPos(ex) };
    const a = view(ex, { showHint: true, feedback: { correct: true }, answered: { type: 'fret-tap', pos: ex.accept[0]! } });
    expect(screen.queryByRole('button', { name: /Show me/ })).toBeNull();
    a.unmount();
    const b = view(ex, { feedback: { correct: false }, answered });
    expect(screen.queryByRole('button', { name: /Show me/ })).toBeNull();
    b.unmount();
    const noDemo: Exercise = {
      id: 'x', templateId: 'nope', itemId: 'i', skillId: 's', prompt: { text: { key: 'lesson.check' } },
      type: 'choice', options: [{ text: { key: 'lesson.play' } }, { text: { key: 'lesson.wrong' } }], correct: 0,
    };
    view(noDemo, { showHint: true, feedback: { correct: false }, answered: { type: 'choice', index: 1 } });
    expect(screen.queryByRole('button', { name: /Show me/ })).toBeNull();
  });
});

describe('hint glow', () => {
  it('after the hint, the landmarks glow with a 💡 label; they stay ordinary tappable cells', () => {
    const ex = tapWithMarks();
    const marks = hintMarksFor(ex);
    const onSubmit = vi.fn();
    view(ex, { showHint: true, onSubmit });
    expect(document.querySelectorAll('[data-mark="hint"]')).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: /hint landmark/ })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    expect(document.querySelectorAll('[data-mark="hint"]')).toHaveLength(marks.length);
    const glowing = screen.getAllByRole('button', { name: /hint landmark/ });
    expect(glowing).toHaveLength(marks.length);
    const m = marks[0]!;
    const cell = screen.getByRole('button', { name: `String ${m.string}, fret ${m.fret}, hint landmark` });
    fireEvent.click(cell);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(onSubmit).toHaveBeenCalledWith({ type: 'fret-tap', pos: m });
    // Landmarks are never the answer.
    for (const p of marks) expect(ex.accept.some((a) => a.string === p.string && a.fret === p.fret)).toBe(false);
  });

  it('no glow without the hint, and none once answered', () => {
    const ex = tapWithMarks();
    const { rerender } = view(ex, { showHint: true });
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    expect(document.querySelectorAll('[data-mark="hint"]').length).toBeGreaterThan(0);
    rerender(
      <AudioProvider engine={createSilentEngine()}>
        <NoteContextProvider value={ctx}>
          <ExerciseView exercise={ex} onSubmit={vi.fn()} onContinue={vi.fn()} showHint feedback={{ correct: false }} answered={{ type: 'fret-tap', pos: wrongPos(ex) }} />
        </NoteContextProvider>
      </AudioProvider>,
    );
    expect(document.querySelectorAll('[data-mark="hint"]')).toHaveLength(0);
  });

  it('fret-build: note-anywhere hint glows its landmarks', () => {
    let ex: Exercise | null = null;
    for (let seed = 1; seed < 200 && !ex; seed++) {
      const e = getTemplate('note-anywhere').generate(createRng(seed));
      if (hintMarksFor(e).length > 0) ex = e;
    }
    if (!ex) throw new Error('no note-anywhere seed with marks');
    view(ex, { showHint: true });
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    expect(document.querySelectorAll('[data-mark="hint"]').length).toBe(hintMarksFor(ex).length);
  });
});
