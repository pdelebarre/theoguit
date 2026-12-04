import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Answer, Exercise } from '../../../src/content/types';
import { initI18n, NoteContextProvider } from '../../../src/i18n';
import type { DetectState } from '../../../src/mic/detector';
import { appStore } from '../../../src/store/appStore';
import { correctAnswerFor } from '../../../src/ui/e2eHook';
import { ExerciseView } from '../../../src/ui/exercises/ExerciseView';
import { MicProvider, type MicLib } from '../../../src/ui/mic/micSession';
import { createFakeMic, silentFrame, type FakeMic } from './fakeMic';

const fallback: Exercise = {
  id: 'fb',
  templateId: 'open-chord-name', itemId: 'open-chord:C',
  skillId: 'G3-1',
  prompt: { text: { key: 'lesson.wrong' } },
  type: 'choice',
  options: [{ text: { key: 'lesson.play' } }, { text: { key: 'lesson.quit' } }],
  correct: 0,
};
const playEx: Exercise = {
  id: 'p1',
  templateId: 'play-chord', itemId: 'play-chord:C',
  skillId: 'G3-1',
  prompt: { text: { key: 'lesson.check' } },
  type: 'play',
  target: { kind: 'chord', pcs: [0, 4, 7] },
  fallback,
};

/** A fake engine whose detector returns whatever the test sets in `next`. */
function fakeLib() {
  const ctl = { next: { state: 'listening' } as DetectState, created: 0, noise: [] as number[] };
  const lib: MicLib = {
    openMic: () => Promise.reject(new Error('not used')),
    loadCalibration: () => ({ noiseRms: 0.002, at: '2026-12-01T00:00:00Z' }),
    createDetector: (_target, calib) => {
      ctl.created++;
      ctl.noise.push(calib.noiseRms);
      return { push: () => ctl.next };
    },
  };
  return { lib, ctl };
}

let mic: FakeMic;
let t = 0;
const emit = (s: DetectState, ctl: { next: DetectState }) => {
  ctl.next = s;
  act(() => mic.emit(silentFrame((t += 50), 0.2)));
};

function setup(opts: { open?: boolean } = {}) {
  const { lib, ctl } = fakeLib();
  const onSubmit = vi.fn<(a: Answer) => void>();
  render(
    <NoteContextProvider value={{ naming: 'letter', locale: 'en' }}>
      <MemoryRouter>
      <MicProvider initial={opts.open === false ? undefined : { mic, lib }}>
        <ExerciseView exercise={playEx} onSubmit={onSubmit} onContinue={() => undefined} />
      </MicProvider>
      </MemoryRouter>
    </NoteContextProvider>,
  );
  return { ctl, onSubmit };
}

beforeAll(async () => {
  await initI18n('en');
});
beforeEach(() => {
  mic = createFakeMic();
  act(() => appStore.getState().resetProgress());
  act(() => appStore.getState().setMicMode(true));
});
afterEach(() => vi.restoreAllMocks());

describe('PlayExercise (mic mode)', () => {
  it('listens with a text status, no Check button, and a fresh detector using the saved calibration', () => {
    const { ctl } = setup();
    expect(screen.getByRole('status')).toHaveTextContent(/Listening/);
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Use the screen instead' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'The app was wrong' })).toBeNull();
    expect(ctl.created).toBe(1);
    expect(ctl.noise).toEqual([0.002]);
  });

  it('correct → submits play/correct once', () => {
    const { ctl, onSubmit } = setup();
    emit({ state: 'listening' }, ctl);
    emit({ state: 'correct' }, ctl);
    emit({ state: 'correct' }, ctl);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ type: 'play', result: 'correct' });
  });

  it('close → shows heard / missing / extra names and Try again, never submits', () => {
    const { ctl, onSubmit } = setup();
    emit({ state: 'close', heard: [0, 4], missing: [7], extra: [1] }, ctl);
    expect(screen.getByRole('status')).toHaveTextContent(/Almost/);
    expect(screen.getByText('✓ Heard: C, E')).toBeInTheDocument();
    expect(screen.getByText('– Missing: G')).toBeInTheDocument();
    expect(screen.getByText('+ Extra: C♯')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(ctl.created).toBe(2);
    expect(screen.getByRole('status')).toHaveTextContent(/Listening/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('announces heard/missing once on entering close; later close updates only refresh the list', () => {
    const { ctl } = setup();
    emit({ state: 'close', heard: [0, 4], missing: [7], extra: [] }, ctl);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Almost! Not quite yet. ✓ Heard: C, E – Missing: G');
    emit({ state: 'close', heard: [0], missing: [4, 7], extra: [] }, ctl);
    expect(screen.getByText('– Missing: E, G')).toBeInTheDocument();
    expect(status).toHaveTextContent('Almost! Not quite yet. ✓ Heard: C, E – Missing: G');
  });

  it('timeout → Try again and Use the screen instead', () => {
    const { ctl } = setup();
    emit({ state: 'timeout' }, ctl);
    expect(screen.getByRole('status')).toHaveTextContent(/didn't hear/);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use the screen instead' })).toBeInTheDocument();
  });

  it('"The app was wrong" appears after a non-correct state, submits override and records a report', () => {
    const report = vi.spyOn(appStore.getState(), 'recordMicReport');
    const { ctl, onSubmit } = setup();
    emit({ state: 'close', heard: [0], missing: [4, 7], extra: [] }, ctl);
    fireEvent.click(screen.getByRole('button', { name: 'The app was wrong' }));
    expect(onSubmit).toHaveBeenCalledWith({ type: 'play', result: 'override' });
    expect(report).toHaveBeenCalledWith({ itemId: 'play-chord:C', kind: 'chord' });
  });

  it('"Use the screen instead" renders the fallback, answered normally', () => {
    const { onSubmit } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Use the screen instead' }));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(onSubmit).toHaveBeenCalledWith({ type: 'choice', index: 0 });
  });

  it('mic mode on but the mic closed: the play prompt with Start listening and the screen option, never the bare fallback', () => {
    setup({ open: false });
    expect(screen.getByRole('button', { name: 'Start listening' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Use the screen instead' }));
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it('mic mode off: the fallback is shown', () => {
    act(() => appStore.getState().setMicMode(false));
    setup();
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start listening' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use the screen instead' })).toBeNull();
  });

  it('e2e answer: play/correct only while listening, else the fallback answer', () => {
    expect(correctAnswerFor(playEx, { listening: true })).toEqual({ type: 'play', result: 'correct' });
    expect(correctAnswerFor(playEx)).toEqual({ type: 'choice', index: 0 });
  });

  describe('out of tune?', () => {
    function Probe() {
      return <div data-testid="tuner">{useLocation().search}</div>;
    }
    function setupInLesson() {
      const { lib, ctl } = fakeLib();
      render(
        <NoteContextProvider value={{ naming: 'letter', locale: 'en' }}>
          <MemoryRouter initialEntries={['/lesson/G3-1?seed=4']}>
            <MicProvider initial={{ mic, lib }}>
              <Routes>
                <Route path="/lesson/:id" element={<ExerciseView exercise={playEx} onSubmit={() => undefined} onContinue={() => undefined} />} />
                <Route path="/tuner" element={<Probe />} />
              </Routes>
            </MicProvider>
          </MemoryRouter>
        </NoteContextProvider>,
      );
      return ctl;
    }
    const offer = () => screen.queryByRole('button', { name: /Open the tuner/ });

    it('offered from the second miss, not the first; close updates are not new misses', () => {
      const ctl = setupInLesson();
      emit({ state: 'close', heard: [0], missing: [4, 7], extra: [] }, ctl);
      emit({ state: 'close', heard: [0, 4], missing: [7], extra: [] }, ctl);
      expect(offer()).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      emit({ state: 'listening' }, ctl);
      emit({ state: 'timeout' }, ctl);
      expect(offer()).toBeInTheDocument();
      expect(screen.getByText('Notes sound off? Your guitar may be out of tune.')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(/out of tune/); // announced, not only shown
    });

    it('asks first (the lesson starts over), then opens the tuner with the lesson as the way back', () => {
      const ctl = setupInLesson();
      emit({ state: 'timeout' }, ctl);
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      emit({ state: 'listening' }, ctl);
      emit({ state: 'timeout' }, ctl);
      fireEvent.click(offer()!);
      expect(screen.getByRole('dialog', { name: 'Tune your guitar?' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Stay here' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(offer()!);
      fireEvent.click(screen.getByRole('button', { name: 'Go to the tuner' }));
      expect(screen.getByTestId('tuner')).toHaveTextContent('?return=%2Flesson%2FG3-1%3Fseed%3D4');
    });
  });
});

