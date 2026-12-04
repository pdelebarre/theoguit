import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import i18n from 'i18next';
import { initI18n, renderText } from '../../../src/i18n';
import { appStore } from '../../../src/store/appStore';
import { AudioProvider, createSilentEngine, type AudioEngine } from '../../../src/audio/engine';
import { LessonScreen } from '../../../src/ui/lesson/LessonScreen';
import { EndScreen } from '../../../src/ui/lesson/EndScreen';
import { lessonSeed } from '../../../src/ui/lesson/seed';
import type { Exercise, Option, Text } from '../../../src/content/types';
import type { DetectState } from '../../../src/mic/detector';
import { MicOpenError } from '../../../src/mic/input';
import type { MicLib } from '../../../src/ui/mic/micSession';
import { getTemplate } from '../../../src/content/templates';
import { createRng } from '../../../src/content/rng';
import { demoFor } from '../../../src/content/help';
import { createFakeMic, silentFrame, type FakeMic } from '../mic/fakeMic';
import { localDay } from '../../../src/game/progress';

const mk = (id: string): Exercise => ({
  id,
  templateId: 't',
  itemId: `item-${id}`,
  skillId: 'L1',
  prompt: { text: { key: 'lesson.check' } },
  type: 'choice',
  options: [{ text: { key: 'lesson.play' } }, { text: { key: 'lesson.wrong' } }],
  correct: 0,
});

const textOf = (o: Option): Text => {
  if (!('text' in o)) throw new Error('expected a text option');
  return o.text;
};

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

const realExercise = (): Exercise => getTemplate('interval-name').generate(createRng(5));
function setupReal(extra?: { cardKey?: string; mode?: 'lesson' | 'review' | 'testout' }) {
  const ex = realExercise();
  return render(
    <AudioProvider engine={engine}>
      <MemoryRouter initialEntries={['/lesson/L1']}>
        <Routes>
          <Route path="/lesson/:id" element={<LessonScreen lessonId="L1" mode={extra?.mode ?? 'lesson'} exercises={[ex]} cardKey={extra?.cardKey} />} />
          <Route path="/done" element={<EndScreen />} />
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

  it('hint then a correct answer: 5 XP for that exercise, no perfect bonus', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    const a = { ...getTemplate('interval-name').generate(createRng(5)), id: 'ra' };
    const b = { ...getTemplate('interval-name').generate(createRng(6)), id: 'rb' };
    render(
      <AudioProvider engine={engine}>
        <MemoryRouter initialEntries={['/lesson/L1']}>
          <Routes>
            <Route path="/lesson/:id" element={<LessonScreen lessonId="L1" mode="lesson" exercises={[a, b]} />} />
            <Route path="/done" element={<EndScreen />} />
          </Routes>
        </MemoryRouter>
      </AudioProvider>,
    );
    const solve = (ex: Exercise) => {
      fireEvent.click(document.querySelectorAll('.option')[ex.type === 'choice' ? ex.correct : 0] as HTMLElement);
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    };
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    solve(a);
    solve(b);
    expect(spy.mock.calls[0]![0].results.map((r) => r.firstTry)).toEqual([false, true]);
    expect(screen.getByText(/15 XP/)).toBeInTheDocument();
    expect(screen.queryByText(/perfect bonus/)).toBeNull();
  });

  it('wrong answer shows Why lines with the correct answer; retry shows the hint button again', () => {
    setupReal();
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    const ex = realExercise();
    const wrong = ex.type === 'choice' ? (ex.correct === 0 ? 1 : 0) : 0;
    fireEvent.click(document.querySelectorAll('.option')[wrong] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Why:')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review the lesson card' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('button', { name: /Hint$/ })).toBeEnabled();
  });

  it('Show me and a right Your-turn tap change neither the results nor the XP', async () => {
    let ex: Exercise | null = null;
    for (let seed = 1; seed < 100 && !ex; seed++) {
      const e = getTemplate('note-on-string').generate(createRng(seed));
      if (e.type === 'fret-tap') ex = e;
    }
    if (!ex || ex.type !== 'fret-tap') throw new Error('expected fret-tap');
    const tap = ex;
    const s = tap.accept[0]!.string;
    const wrongFret = [...Array(13).keys()].find((f) => !tap.accept.some((p) => p.fret === f))!;
    const cellIn = (root: HTMLElement, fret: number) => within(root).getByRole('button', { name: `String ${s}, fret ${fret}` });
    const run = async (showMe: boolean) => {
      act(() => appStore.getState().resetProgress());
      const spy = vi.spyOn(appStore.getState(), 'finishLesson');
      const view = render(
        <AudioProvider engine={engine}>
          <MemoryRouter initialEntries={['/lesson/L1']}>
            <Routes>
              <Route path="/lesson/:id" element={<LessonScreen lessonId="L1" mode="lesson" exercises={[tap]} />} />
              <Route path="/done" element={<EndScreen />} />
            </Routes>
          </MemoryRouter>
        </AudioProvider>,
      );
      const board = () => document.querySelector('.exercise > .fretboard') as HTMLElement;
      fireEvent.click(cellIn(board(), wrongFret));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      if (showMe) {
        fireEvent.click(screen.getByRole('button', { name: /Show me/ }));
        const heading = await screen.findByRole('heading', { name: /Show me/ });
        const player = heading.closest('section') as HTMLElement;
        const next = within(player).getByRole('button', { name: 'Next step' });
        while (!(next as HTMLButtonElement).disabled) fireEvent.click(next);
        const target = demoFor(tap, { type: 'fret-tap', pos: { string: s, fret: wrongFret } })!.tapTarget as { string: number; fret: number }[];
        fireEvent.click(cellIn(player, target[0]!.fret));
        expect(within(player).getByText(/Nailed it!/)).toBeInTheDocument();
      }
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      fireEvent.click(cellIn(board(), tap.accept[0]!.fret));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      const out = { results: spy.mock.calls[0]![0].results, xp: appStore.getState().progress.xpTotal, end: screen.getByText(/\d+ XP/).textContent };
      spy.mockRestore();
      view.unmount();
      return out;
    };
    const plain = await run(false);
    const shown = await run(true);
    expect(shown).toEqual(plain);
    expect(plain.results.map((r) => r.firstTry)).toEqual([false]);
  });

  it('hint, wrong, then correct on the retry: 5 XP for that exercise (not double-penalised)', () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupReal();
    const ex = realExercise();
    const right = ex.type === 'choice' ? ex.correct : 0;
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    fireEvent.click(document.querySelectorAll('.option')[right === 0 ? 1 : 0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(document.querySelectorAll('.option')[right] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(spy.mock.calls[0]![0].results.map((r) => r.firstTry)).toEqual([false]);
    expect(spy.mock.results[0]!.value.xp).toMatchObject({ base: 5, bonus: 0 });
  });

  it.each(['review', 'testout'] as const)('no "Review the lesson card" button in %s mode', (mode) => {
    setupReal({ mode, cardKey: 'lesson.praise.0' });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const ex = realExercise();
    fireEvent.click(document.querySelectorAll('.option')[ex.type === 'choice' && ex.correct === 0 ? 1 : 0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Why:')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review the lesson card' })).toBeNull();
  });

  it('card dialog: opens from a wrong answer, closes with Escape and restores focus', () => {
    setupReal({ cardKey: 'lesson.praise.0' });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const ex = realExercise();
    const wrong = ex.type === 'choice' ? (ex.correct === 0 ? 1 : 0) : 0;
    fireEvent.click(document.querySelectorAll('.option')[wrong] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const btn = screen.getByRole('button', { name: 'Review the lesson card' });
    btn.focus();
    fireEvent.click(btn);
    const dlg = screen.getByRole('dialog');
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    expect(dlg).toHaveTextContent('Nice!');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(btn).toHaveFocus();
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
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
    templateId: 'play-chord', itemId: 'play-chord:C',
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
  interface Opts {
    mode?: 'lesson' | 'review';
    micCapable?: boolean;
    exercises?: Exercise[];
    load?: () => Promise<MicLib>;
    createAudioContext?: () => AudioContext | null;
  }
  function setupMic(lib: MicLib, o: Opts = {}) {
    const mic = { load: o.load ?? (() => Promise.resolve(lib)), createAudioContext: o.createAudioContext ?? (() => null) };
    return render(
      <AudioProvider engine={engine}>
        <MemoryRouter initialEntries={['/lesson/L1']}>
          <Where />
          <Routes>
            <Route
              path="/lesson/:id"
              element={<LessonScreen lessonId="L1" mode={o.mode ?? 'lesson'} micCapable={o.micCapable ?? true} exercises={o.exercises ?? [mk('b'), playEx]} mic={mic} />}
            />
            <Route path="/mic-setup" element={<SetupProbe />} />
            <Route path="/tuner" element={<TunerProbe />} />
            <Route path="/done" element={<EndScreen />} />
          </Routes>
        </MemoryRouter>
      </AudioProvider>,
    );
  }
  function TunerProbe() {
    const loc = useLocation();
    return <div data-testid="tuner">{loc.search}</div>;
  }
  function SetupProbe() {
    const loc = useLocation();
    return <div data-testid="setup">{loc.search}</div>;
  }
  const toggle = () => screen.getByRole('switch', { name: 'Guitar in hand' });
  const turnOn = async () => {
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
  };
  const emit = (s: DetectState) => {
    next = s;
    act(() => fake.emit(silentFrame(50, 0.2)));
  };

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
    // Today's tune-up nudge already shown: only its own test sees it.
    localStorage.setItem('theoguit.tuneNudge', localDay(new Date()));
  });
  afterEach(() => vi.restoreAllMocks());

  const startListening = () => screen.getByRole('button', { name: 'Start listening' });

  it('toggle is off by default, its name has no emoji; play exercises show their fallback', () => {
    setupMic(micLib(), { exercises: [playEx, mk('b')] });
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(toggle()).toHaveTextContent('🎸');
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start listening' })).toBeNull();
  });

  it('no toggle in lessons without play variants, nor in reviews', () => {
    const v = setupMic(micLib(), { micCapable: false });
    expect(screen.queryByRole('switch')).toBeNull();
    v.unmount();
    setupMic(micLib(), { mode: 'review', micCapable: false });
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('the toggle shows ON whenever mic mode is on, without opening the mic', async () => {
    const openMic = vi.fn(() => Promise.resolve(fake));
    act(() => appStore.getState().setMicMode(true));
    setupMic(micLib({ openMic }));
    await act(async () => undefined);
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
    expect(openMic).not.toHaveBeenCalled();
  });

  it('preloads the mic engine on mount; with it cached, a tap on a play exercise opens the mic synchronously', async () => {
    const load = vi.fn(() => Promise.resolve(lib));
    const openMic = vi.fn(() => Promise.resolve(fake));
    const lib = micLib({ openMic });
    setupMic(lib, { load, exercises: [playEx, mk('b')] });
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => undefined); // let the preload settle
    fireEvent.click(toggle());
    expect(openMic).toHaveBeenCalledTimes(1); // no await between the click and openMic
    expect(openMic).toHaveBeenCalledWith(undefined);
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
  });

  it('without the engine cached, an AudioContext is created and resumed in the click and handed to openMic', async () => {
    let release!: (l: MicLib) => void;
    const pending = new Promise<MicLib>((r) => (release = r));
    const openMic = vi.fn(() => Promise.resolve(fake));
    const ctx = { resume: vi.fn(() => Promise.resolve()), close: vi.fn(() => Promise.resolve()) } as unknown as AudioContext;
    const createAudioContext = vi.fn(() => ctx);
    setupMic(micLib({ openMic }), { load: () => pending, createAudioContext, exercises: [playEx, mk('b')] });
    fireEvent.click(toggle());
    expect(createAudioContext).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(openMic).not.toHaveBeenCalled();
    await act(async () => release(micLib({ openMic })));
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    expect(openMic).toHaveBeenCalledWith({ ctx });
    expect(ctx.close).not.toHaveBeenCalled();
  });

  it('toggling on while a play exercise shows: the mic opens and that exercise listens right away', async () => {
    setupMic(micLib(), { exercises: [playEx, mk('b')] });
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
    await turnOn();
    expect(await screen.findByRole('status')).toHaveTextContent(/Listening/);
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Use the screen instead' })).toBeInTheDocument();
  });

  it('toggling on elsewhere does not open the mic; the play exercise then offers Start listening (one tap)', async () => {
    const openMic = vi.fn(() => Promise.resolve(fake));
    setupMic(micLib({ openMic }));
    await act(async () => undefined);
    await turnOn();
    expect(openMic).not.toHaveBeenCalled();
    expect(appStore.getState().micMode).toBe(true);
    await answerCorrect();
    // Never silently the fallback: the play prompt with Start listening and the screen option.
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Use the screen instead' })).toBeInTheDocument();
    fireEvent.click(startListening());
    expect(openMic).toHaveBeenCalledTimes(1); // inside the tap (iOS)
    expect(await screen.findByRole('status')).toHaveTextContent(/Listening/);
  });

  it('turning on suggests a tune-up once a day; before any answer it goes straight to the tuner, then back', async () => {
    localStorage.removeItem('theoguit.tuneNudge');
    setupMic(micLib());
    await act(async () => undefined);
    await turnOn();
    const nudge = screen.getByRole('button', { name: /Tuned up\? Check in 10 seconds/ });
    fireEvent.click(toggle()); // off: the nudge goes
    expect(screen.queryByRole('button', { name: /Tuned up/ })).toBeNull();
    expect(nudge).not.toBeInTheDocument();
    await turnOn(); // same day: no second nudge
    expect(screen.queryByRole('button', { name: /Tuned up/ })).toBeNull();
    expect(localStorage.getItem('theoguit.tuneNudge')).toBe(localDay(new Date()));
  });

  it('the tune-up nudge leads to the tuner with the lesson as the way back', async () => {
    localStorage.removeItem('theoguit.tuneNudge');
    setupMic(micLib());
    await act(async () => undefined);
    await turnOn();
    fireEvent.click(screen.getByRole('button', { name: /Tuned up/ }));
    expect(screen.getByTestId('tuner')).toHaveTextContent('?return=%2Flesson%2FL1');
  });

  it('the tune-up nudge after an answer asks first: the lesson starts over', async () => {
    localStorage.removeItem('theoguit.tuneNudge');
    setupMic(micLib());
    await act(async () => undefined);
    await answerCorrect();
    await turnOn();
    fireEvent.click(screen.getByRole('button', { name: /Tuned up/ }));
    expect(screen.getByRole('dialog', { name: 'Tune your guitar?' })).toHaveTextContent('This lesson starts over when you come back.');
    fireEvent.click(screen.getByRole('button', { name: 'Stay here' }));
    expect(screen.queryByTestId('tuner')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tuned up/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to the tuner' }));
    expect(screen.getByTestId('tuner')).toBeInTheDocument();
  });

  it('a lesson built without play exercises: toggling on says they start next lesson and opens nothing', async () => {
    const openMic = vi.fn(() => Promise.resolve(fake));
    setupMic(micLib({ openMic }), { exercises: [mk('a'), mk('b')] });
    await act(async () => undefined);
    await turnOn();
    expect(screen.getByText('Play-it exercises start in your next lesson')).toBeInTheDocument();
    expect(openMic).not.toHaveBeenCalled();
    expect(appStore.getState().micMode).toBe(true);
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText('Play-it exercises start in your next lesson')).toBeNull();
  });

  it('mic-correct answer: +5 mic bonus feedback and result mic: true flows to finishLesson', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    await turnOn();
    expect(appStore.getState().micMode).toBe(true);
    await answerCorrect();
    fireEvent.click(startListening());
    expect(await screen.findByRole('status')).toHaveTextContent(/Listening/);
    emit({ state: 'correct' });
    expect(screen.getByText('+5 mic bonus')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(spy.mock.calls[0]![0].results).toEqual([
      { itemId: 'item-b', skillId: 'L1', firstTry: true },
      { itemId: 'play-chord:C', skillId: 'L1', firstTry: true, mic: true },
    ]);
    expect(spy.mock.results[0]!.value.xp).toEqual({ base: 20, bonus: 10, micBonus: 5, total: 35 });
  });

  it('hinted + mic-verified correct: 5 base + 5 mic bonus, no perfect bonus', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    const real = { ...getTemplate('play-chord').generate(createRng(2)), skillId: 'L1' };
    setupMic(micLib(), { exercises: [real] });
    await turnOn();
    fireEvent.click(screen.getByRole('button', { name: /Hint$/ }));
    await screen.findAllByText(/Listening/);
    emit({ state: 'correct' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(spy.mock.calls[0]![0].results).toEqual([{ itemId: real.itemId, skillId: 'L1', firstTry: false, mic: true }]);
    expect(spy.mock.results[0]!.value.xp).toEqual({ base: 5, bonus: 0, micBonus: 5, total: 10 });
  });

  it('play exercise: a wrong tap on the fallback shows the fallback Why (correct answer included)', () => {
    const real = getTemplate('play-chord').generate(createRng(2));
    if (real.type !== 'play' || real.fallback.type !== 'choice') throw new Error('expected play with choice fallback');
    const fb = real.fallback;
    setupMic(micLib(), { exercises: [{ ...real, skillId: 'L1' }], micCapable: false });
    fireEvent.click(document.querySelectorAll('.option')[fb.correct === 0 ? 1 : 0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const why = document.querySelector('.feedback__why') as HTMLElement;
    expect(why).not.toBeNull();
    const right = renderText(i18n.t.bind(i18n), textOf(fb.options[fb.correct]!), { naming: 'letter', locale: 'en' });
    expect(why).toHaveTextContent(right);
  });

  it('"The app was wrong" after Try again: correct, first try kept, no mic bonus, report recorded', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    await turnOn();
    await answerCorrect();
    fireEvent.click(startListening());
    await screen.findByRole('status');
    emit({ state: 'close', heard: [0], missing: [4, 7], extra: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    emit({ state: 'timeout' });
    fireEvent.click(screen.getByRole('button', { name: 'The app was wrong' }));
    expect(screen.queryByText('+5 mic bonus')).toBeNull();
    expect(appStore.getState().progress.micReports).toMatchObject([{ itemId: 'play-chord:C', kind: 'chord' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(spy.mock.calls[0]![0].results[1]).toEqual({ itemId: 'play-chord:C', skillId: 'L1', firstTry: true });
  });

  it('"Use the screen instead": fallback answered normally, recorded under the fallback item, no mic flag', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    await turnOn();
    await answerCorrect();
    fireEvent.click(startListening());
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'Use the screen instead' }));
    await answerCorrect();
    expect(spy.mock.calls[0]![0].results[1]).toEqual({ itemId: 'item-fb', skillId: 'L1', firstTry: true });
  });

  it('mic mode off: a play exercise answered on its tap fallback is recorded under the fallback item', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib());
    await answerCorrect();
    await answerCorrect();
    expect(spy.mock.calls[0]![0].results[1]).toEqual({ itemId: 'item-fb', skillId: 'L1', firstTry: true });
  });

  it('denied mic → toggle off with a message; the lesson is still answerable', async () => {
    const spy = vi.spyOn(appStore.getState(), 'finishLesson');
    setupMic(micLib({ openMic: () => Promise.reject(new MicOpenError('denied')) }), { exercises: [playEx, mk('b')] });
    fireEvent.click(toggle());
    expect(await screen.findByRole('alert')).toHaveTextContent(/Microphone access was blocked/);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(appStore.getState().micMode).toBe(false);
    await answerCorrect();
    await answerCorrect();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('denied from Start listening → mic mode off with a message, the fallback shows', async () => {
    setupMic(micLib({ openMic: () => Promise.reject(new MicOpenError('denied')) }));
    await act(async () => undefined);
    await turnOn();
    await answerCorrect();
    fireEvent.click(startListening());
    expect(await screen.findByRole('alert')).toHaveTextContent(/Microphone access was blocked/);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('no calibration and nothing answered yet → straight to mic setup; mic mode not set by the redirect', async () => {
    setupMic(micLib({ loadCalibration: () => null }));
    fireEvent.click(toggle());
    expect(await screen.findByTestId('setup')).toHaveTextContent('?return=%2Flesson%2FL1');
    expect(appStore.getState().micMode).toBe(false);
  });

  it('no calibration after an answer → asks first; Keep going stays, confirming goes to setup', async () => {
    setupMic(micLib({ loadCalibration: () => null }));
    await answerCorrect();
    fireEvent.click(toggle());
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Set up the mic now?');
    expect(dialog).toHaveTextContent('This lesson will restart.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('where')).toHaveTextContent('/lesson/L1');
    fireEvent.click(toggle());
    fireEvent.click(await screen.findByRole('button', { name: 'Set up the mic' }));
    expect(await screen.findByTestId('setup')).toHaveTextContent('?return=%2Flesson%2FL1');
  });

  it('toggling off while the mic is still opening releases the late mic', async () => {
    let resolve!: (m: FakeMic) => void;
    setupMic(micLib({ openMic: () => new Promise<FakeMic>((r) => (resolve = r)) }), { exercises: [playEx, mk('b')] });
    await act(async () => undefined);
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(toggle());
    await act(async () => resolve(fake));
    expect(fake.stopped).toBe(true);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(appStore.getState().micMode).toBe(false);
  });

  it('releases the mic when toggled off, when the page is hidden (mode stays on: Start listening again), and on unmount', async () => {
    const view = setupMic(micLib(), { exercises: [playEx, mk('b')] });
    await turnOn();
    await screen.findByRole('status');
    fireEvent.click(toggle());
    expect(fake.stopped).toBe(true);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(appStore.getState().micMode).toBe(false);

    fake = createFakeMic();
    await turnOn();
    await screen.findByRole('status');
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    vis.mockRestore();
    expect(fake.stopped).toBe(true);
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
    expect(startListening()).toBeInTheDocument();

    fake = createFakeMic();
    fireEvent.click(startListening());
    await screen.findByRole('status');
    view.unmount();
    expect(fake.stopped).toBe(true);
  });
});
