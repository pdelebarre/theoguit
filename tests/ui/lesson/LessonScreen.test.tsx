import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { initI18n } from '../../../src/i18n';
import { appStore } from '../../../src/store/appStore';
import { AudioProvider, createSilentEngine, type AudioEngine } from '../../../src/audio/engine';
import { LessonScreen } from '../../../src/ui/lesson/LessonScreen';
import { EndScreen } from '../../../src/ui/lesson/EndScreen';
import { lessonSeed } from '../../../src/ui/lesson/seed';
import type { Exercise } from '../../../src/content/types';

const mk = (id: string): Exercise => ({
  id,
  itemId: `item-${id}`,
  skillId: 'L1',
  prompt: { text: { key: 'lesson.check' } },
  type: 'choice',
  options: [{ text: { key: 'lesson.play' } }, { text: { key: 'lesson.wrong' } }],
  correct: 0,
});

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}</div>;
}

let engine: AudioEngine;
function setup(extra?: { cardKey?: string }) {
  return render(
    <AudioProvider engine={engine}>
      <MemoryRouter initialEntries={['/lesson/L1']}>
        <Where />
        <Routes>
          <Route path="/lesson/:id" element={<LessonScreen lessonId="L1" mode="lesson" exercises={[mk('a'), mk('b')]} {...extra} />} />
          <Route path="/done" element={<EndScreen />} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>
    </AudioProvider>,
  );
}

async function answerCorrect() {
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

describe('LessonScreen', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => {
    engine = { ...createSilentEngine(), ensureStarted: vi.fn(() => Promise.resolve(true)), sfx: vi.fn() };
    act(() => appStore.getState().resetProgress());
    act(() => appStore.getState().setSettings({ locale: 'en' }));
  });
  afterEach(() => vi.restoreAllMocks());

  it('completes a 2-exercise lesson, calls finishLesson with 2 results and shows the end screen', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setup();
    await answerCorrect();
    expect(engine.sfx).toHaveBeenCalledWith('correct');
    await answerCorrect();
    expect(spy).toHaveBeenCalledTimes(1);
    const input = spy.mock.calls[0]![0];
    expect(input.mode).toBe('lesson');
    expect(input.lessonId).toBe('L1');
    expect(input.results).toEqual([
      { itemId: 'item-a', skillId: 'L1', firstTry: true },
      { itemId: 'item-b', skillId: 'L1', firstTry: true },
    ]);
    expect(screen.getByTestId('where')).toHaveTextContent('/done');
    expect(screen.getByText(/20 XP|\+?30 XP/)).toBeInTheDocument();
  });

  it('re-queues a wrong answer', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Not quite' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(engine.sfx).toHaveBeenCalledWith('wrong');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await answerCorrect();
    await answerCorrect();
    expect(spy.mock.calls[0]![0].results.map((r) => r.firstTry)).toEqual([false, true]);
  });

  it('shows the explanation card first and unlocks audio on first tap, not on mount', () => {
    setup({ cardKey: 'lesson.praise.0' });
    expect(screen.getByText('Nice!')).toBeInTheDocument();
    expect(engine.ensureStarted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(engine.ensureStarted).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('close opens a confirm dialog; Keep going dismisses, Quit goes home', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Close lesson' }));
    const dlg = screen.getByRole('dialog');
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close lesson' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quit' }));
    expect(screen.getByText('home')).toBeInTheDocument();
  });
});

describe('EndScreen', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  it('redirects home without state', () => {
    render(
      <MemoryRouter initialEntries={['/done']}>
        <Routes>
          <Route path="/done" element={<EndScreen />} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('home')).toBeInTheDocument();
  });
});

describe('lessonSeed', () => {
  it('ignores ?seed= unless VITE_E2E is set', () => {
    vi.stubEnv('VITE_E2E', '');
    expect(lessonSeed('?seed=42', 1234)).toBe(1234);
    vi.stubEnv('VITE_E2E', '1');
    expect(lessonSeed('?seed=42', 1234)).toBe(42);
    expect(lessonSeed('', 1234)).toBe(1234);
    vi.unstubAllEnvs();
  });
});
