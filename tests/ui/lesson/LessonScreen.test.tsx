import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { initI18n } from '../../../src/i18n';
import { appStore } from '../../../src/store/appStore';
import { AudioProvider, createSilentEngine, type AudioEngine } from '../../../src/audio/engine';
import { LessonScreen } from '../../../src/ui/lesson/LessonScreen';
import { EndScreen } from '../../../src/ui/lesson/EndScreen';
import { lessonSeed } from '../../../src/ui/lesson/seed';
import type { Exercise } from '../../../src/content/types';
import type { DetectState } from '../../../src/mic/detector';
import { MicOpenError } from '../../../src/mic/input';
import type { MicLib } from '../../../src/ui/mic/micSession';
import { createFakeMic, silentFrame, type FakeMic } from '../mic/fakeMic';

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

describe('LessonScreen mic mode (Task 9)', () => {
  const fallback = mk('fb');
  const playEx: Exercise = {
    id: 'p',
    itemId: 'play-chord:C',
    skillId: 'L1',
    prompt: { text: { key: 'lesson.check' } },
    type: 'play',
    target: { kind: 'chord', pcs: [0, 4, 7] },
    fallback,
  };

  let fake: FakeMic;
  let next: DetectState;
  function micLib(over: Partial<MicLib> = {}): MicLib {
    return {
      openMic: () => Promise.resolve(fake),
      loadCalibration: () => ({ noiseRms: 0, at: '2026-12-01T00:00:00Z' }),
      createDetector: () => ({ push: () => next }),
      ...over,
    };
  }
  function setupMic(lib: MicLib, mode: 'lesson' | 'review' = 'lesson') {
    return render(
      <AudioProvider engine={engine}>
        <MemoryRouter initialEntries={['/lesson/L1']}>
          <Where />
          <Routes>
            <Route path="/lesson/:id" element={<LessonScreen lessonId="L1" mode={mode} exercises={[playEx, mk('b')]} mic={{ load: () => Promise.resolve(lib) }} />} />
            <Route path="/mic-setup" element={<SetupProbe />} />
            <Route path="/done" element={<EndScreen />} />
          </Routes>
        </MemoryRouter>
      </AudioProvider>,
    );
  }
  function SetupProbe() {
    const loc = useLocation();
    return <div data-testid="setup">{loc.search}</div>;
  }
  const toggle = () => screen.getByRole('switch', { name: '🎸 Guitar in hand' });

  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => {
    engine = { ...createSilentEngine(), ensureStarted: vi.fn(() => Promise.resolve(true)), sfx: vi.fn() };
    fake = createFakeMic();
    next = { state: 'listening' };
    act(() => appStore.getState().resetProgress());
    act(() => appStore.getState().setSettings({ locale: 'en' }));
    act(() => appStore.getState().setMicMode(false));
  });
  afterEach(() => vi.restoreAllMocks());

  it('toggle is off by default; play exercises show their fallback', () => {
    setupMic(micLib());
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('no toggle outside lessons (review)', () => {
    setupMic(micLib(), 'review');
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('mic-correct answer: +5 mic bonus feedback and result mic: true flows to finishLesson', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    expect(appStore.getState().micMode).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(/Listening/);
    next = { state: 'correct' };
    act(() => fake.emit(silentFrame(50, 0.2)));
    expect(screen.getByText('+5 mic bonus')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await answerCorrect();
    expect(spy.mock.calls[0]![0].results).toEqual([
      { itemId: 'play-chord:C', skillId: 'L1', firstTry: true, mic: true },
      { itemId: 'item-b', skillId: 'L1', firstTry: true },
    ]);
    expect(spy.mock.results[0]!.value.xp).toEqual({ base: 20, bonus: 10, micBonus: 5, total: 35 });
  });

  it('"The app was wrong" counts correct without mic bonus and records a report', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    fireEvent.click(toggle());
    await screen.findByRole('button', { name: 'Use the screen instead' });
    next = { state: 'timeout' };
    act(() => fake.emit(silentFrame(50, 0.2)));
    fireEvent.click(screen.getByRole('button', { name: 'The app was wrong' }));
    expect(screen.queryByText('+5 mic bonus')).toBeNull();
    expect(appStore.getState().progress.micReports).toMatchObject([{ itemId: 'play-chord:C', kind: 'chord' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await answerCorrect();
    expect(spy.mock.calls[0]![0].results[0]).toEqual({ itemId: 'play-chord:C', skillId: 'L1', firstTry: true });
  });

  it('"Use the screen instead": fallback answered normally, no mic flag', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    fireEvent.click(toggle());
    fireEvent.click(await screen.findByRole('button', { name: 'Use the screen instead' }));
    await answerCorrect();
    await answerCorrect();
    expect(spy.mock.calls[0]![0].results[0]).toEqual({ itemId: 'play-chord:C', skillId: 'L1', firstTry: true });
  });

  it('denied mic → toggle off with a message; the lesson is still answerable', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib({ openMic: () => Promise.reject(new MicOpenError('denied')) }));
    fireEvent.click(toggle());
    expect(await screen.findByRole('alert')).toHaveTextContent(/Microphone access was blocked/);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(appStore.getState().micMode).toBe(false);
    await answerCorrect();
    await answerCorrect();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('no calibration yet → goes to mic setup with a return path', async () => {
    setupMic(micLib({ loadCalibration: () => null }));
    fireEvent.click(toggle());
    expect(await screen.findByTestId('setup')).toHaveTextContent('?return=%2Flesson%2FL1');
    expect(appStore.getState().micMode).toBe(true);
  });

  it('releases the mic when toggled off, when the page is hidden, and on unmount', async () => {
    const view = setupMic(micLib());
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    fireEvent.click(toggle());
    expect(fake.stopped).toBe(true);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(appStore.getState().micMode).toBe(false);
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();

    fake = createFakeMic();
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    vis.mockRestore();
    expect(fake.stopped).toBe(true);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');

    fake = createFakeMic();
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    view.unmount();
    expect(fake.stopped).toBe(true);
  });
});
