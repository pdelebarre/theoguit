import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioProvider, type AudioEngine } from '../../../src/audio/engine';
import { initialState, type ProgressState } from '../../../src/game/progress';
import { readBest } from '../../../src/games/scores';
import type { Mode } from '../../../src/games/pools';
import { initI18n } from '../../../src/i18n';
import type { DetectState, Frame } from '../../../src/mic/detector';
import type { MicInput } from '../../../src/mic/input';
import { appStore } from '../../../src/store/appStore';
import type { MicLib } from '../../../src/ui/mic/micSession';
import { GameScreen } from '../../../src/ui/games/GameScreen';

vi.mock('../../../src/ui/e2eHook', async (orig) => ({ ...(await orig<typeof import('../../../src/ui/e2eHook')>()), E2E: true }));

const lvl = { level: 1 as const, lastPracticed: '2026-12-01', intervalDays: 1, lowReviews: 0 };

/** A fake mic whose frames carry the detector state the fake detector should report. */
function fakeMic(opts: { calibrated?: boolean; failAfter?: number } = {}) {
  let opens = 0;
  let listener: ((f: Frame) => void) | null = null;
  const stop = vi.fn();
  const mic: MicInput = {
    frames(cb) {
      listener = cb;
      return () => {
        if (listener === cb) listener = null;
      };
    },
    stop,
  };
  const targets: unknown[] = [];
  const lib: MicLib = {
    openMic: vi.fn(() => (++opens > (opts.failAfter ?? Infinity) ? Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })) : Promise.resolve(mic))),
    loadCalibration: () => (opts.calibrated === false ? null : ({ noiseRms: 0.001 } as ReturnType<MicLib['loadCalibration']>)),
    createDetector: ((target: unknown, _c: unknown, o: unknown) => {
      targets.push({ target, o });
      return { push: (f: Frame & { st?: DetectState }) => f.st ?? { state: 'listening' } };
    }) as MicLib['createDetector'],
  };
  const hear = (st: DetectState) => act(() => listener?.({ st } as unknown as Frame));
  return { mic, lib, stop, targets, hear, listening: () => listener !== null };
}

let engine: AudioEngine & { played: unknown[] };
function renderGame(mode: Mode, f: ReturnType<typeof fakeMic>) {
  return render(
    <AudioProvider engine={engine}>
      <MemoryRouter>
        <GameScreen mode={mode} range="low" mic={{ load: () => Promise.resolve(f.lib), createAudioContext: () => null }} />
      </MemoryRouter>
    </AudioProvider>,
  );
}
const start = async () => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Start' })));
};
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const board = () => document.querySelector('[data-result]');

beforeAll(() => initI18n('en'));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 5, 12), shouldAdvanceTime: true });
  localStorage.clear();
  const played: unknown[] = [];
  engine = { played, ensureStarted: () => Promise.resolve(true), play: (c) => (played.push(c), Promise.resolve(true)), sfx: () => undefined, setMuted: () => undefined };
  const skills = { 'G2-1': lvl, 'G2-2': lvl } as ProgressState['skills'];
  act(() => appStore.setState({ progress: { ...initialState('en'), skills }, micMode: true }));
});
afterEach(() => vi.useRealTimers());

describe('GameScreen with the guitar', () => {
  it('Start opens the mic; every round is Find it; the note held answers right, with no note played back', async () => {
    const f = fakeMic();
    renderGame('race', f);
    await start();
    expect(f.lib.openMic).toHaveBeenCalled();
    expect(f.listening()).toBe(true);
    const a = window.__theoguitAnswer!()!;
    expect(a.type).toBe('fret-tap');
    expect(f.targets.at(-1)).toMatchObject({ target: { kind: 'note' }, o: { closeAfterMs: 600 } });
    f.hear({ state: 'correct' });
    expect(board()?.getAttribute('data-result')).toBe('right');
    expect(engine.played).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^String \d, fret \d+$/ })).toBeNull();
  });

  it('a wrong note held is one miss, however long it lasts', async () => {
    const f = fakeMic();
    renderGame('score', f);
    await start();
    f.hear({ state: 'close', heard: [], missing: [4], extra: [5] });
    f.hear({ state: 'close', heard: [], missing: [4], extra: [6] });
    expect(board()?.getAttribute('data-result')).toBe('wrong');
    expect(screen.getByLabelText('2 lives left')).toBeInTheDocument();
  });

  it('a timeout from the detector is not a miss', async () => {
    const f = fakeMic();
    renderGame('race', f);
    await start();
    f.hear({ state: 'timeout' });
    expect(board()?.getAttribute('data-result')).toBe('');
  });

  it('no mic: says so once, plays by tap, and the score counts as a tap score', async () => {
    const f = fakeMic({ calibrated: false });
    renderGame('race', f);
    await start();
    expect(screen.getByText("Can't hear the guitar, so this game uses taps.")).toBeInTheDocument();
    for (let i = 0; i < 2; i++) {
      const a = window.__theoguitAnswer!()!;
      if (a.type === 'fret-tap') fireEvent.click(screen.getByRole('button', { name: new RegExp(`^String ${a.pos.string}, fret ${a.pos.fret}(,|$)`) }));
      else window.__theoguitSubmit!(a);
      wait(400);
    }
    wait(60_000);
    expect(readBest('race:low:tap')?.score).toBe(2);
    expect(readBest('race:low:mic')).toBeNull();
  });

  it('the mic is released on the end screen', async () => {
    const f = fakeMic();
    renderGame('race', f);
    await start();
    wait(61_000);
    expect(screen.getByText('Game over')).toBeInTheDocument();
    expect(f.stop).toHaveBeenCalled();
  });

  it('"Use taps instead" switches this game to taps', async () => {
    const f = fakeMic();
    renderGame('race', f);
    await start();
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Use taps instead' })));
    expect(f.stop).toHaveBeenCalled();
    expect(screen.getAllByRole('button', { name: /^String \d, fret \d+$/ }).length).toBeGreaterThan(0);
  });

  it('the games ask the detector never to time out', async () => {
    const f = fakeMic();
    renderGame('race', f);
    await start();
    expect(f.targets.at(-1)).toMatchObject({ o: { closeAfterMs: 600, timeoutMs: Infinity } });
  });

  it('the previous note still ringing is not a miss; another wrong note is', async () => {
    const f = fakeMic();
    renderGame('race', f);
    await start();
    const firstPc = (f.targets.at(-1) as { target: { pc: number } }).target.pc;
    f.hear({ state: 'correct' });
    wait(400);
    f.hear({ state: 'close', heard: [], missing: [], extra: [firstPc] });
    expect(board()?.getAttribute('data-result')).toBe('');
    f.hear({ state: 'close', heard: [], missing: [], extra: [(firstPc + 6) % 12] });
    expect(board()?.getAttribute('data-result')).toBe('wrong');
  });

  it('the mic failing after a pause: says so and goes on by tap', async () => {
    const f = fakeMic({ failAfter: 1 });
    renderGame('race', f);
    await start();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Resume' })));
    expect(screen.getByText("Can't hear the guitar, so this game uses taps.")).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^String \d, fret \d+$/ }).length).toBeGreaterThan(0);
  });

  it('Coaching: answers played on the guitar are not recorded, even after switching to taps', async () => {
    const f = fakeMic();
    renderGame('coach', f);
    await start();
    f.hear({ state: 'correct' });
    wait(400);
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Use taps instead' })));
    const a = window.__theoguitAnswer!()!;
    if (a.type !== 'fret-tap') throw new Error('find it expected');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^String ${a.pos.string}, fret ${a.pos.fret}(,|$)`) }));
    wait(400);
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Quit' })));
    const items = appStore.getState().progress.items;
    expect(Object.values(items).reduce((n, x) => n + x.seen, 0)).toBe(1);
  });
});
