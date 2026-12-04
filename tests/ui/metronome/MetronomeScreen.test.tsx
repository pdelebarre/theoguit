import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, NoteContextProvider } from '../../../src/i18n';
import type { Accent, Meter } from '../../../src/metronome/logic';
import type { MetronomeEngine } from '../../../src/metronome/engine';
import type { Style } from '../../../src/metronome/styles';
import { MetronomeScreen } from '../../../src/ui/metronome/MetronomeScreen';

type BeatCb = (beat: number, accent: Accent, delayMs: number, bar: number) => void;

function createFakeEngine(startResult = true) {
  const listeners = new Set<BeatCb>();
  const engine = {
    running: false,
    disposed: false,
    bpm: 0,
    meter: '' as Meter | '',
    style: null as string | null,
    start: vi.fn(() => {
      engine.running = startResult;
      return Promise.resolve(startResult);
    }),
    stop: vi.fn(() => {
      engine.running = false;
    }),
    setBpm: vi.fn((b: number) => {
      engine.bpm = b;
    }),
    setMeter: vi.fn((m: Meter) => {
      engine.meter = m;
    }),
    setStyle: vi.fn((st: Style | null) => {
      engine.style = st?.id ?? null;
      if (st) engine.meter = st.meter;
    }),
    onBeat: vi.fn((cb: BeatCb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }),
    dispose: vi.fn(() => {
      engine.disposed = true;
      engine.running = false;
      listeners.clear();
    }),
    beat(beat: number, accent: Accent = beat === 0 ? 'strong' : 'weak', delayMs = 0, bar = 0) {
      for (const cb of [...listeners]) cb(beat, accent, delayMs, bar);
    },
    listenerCount: () => listeners.size,
  };
  return engine satisfies MetronomeEngine & Record<string, unknown>;
}
type FakeEngine = ReturnType<typeof createFakeEngine>;

function renderScreen(engine: FakeEngine = createFakeEngine()) {
  const loadEngine = vi.fn(() => Promise.resolve(engine));
  const utils = render(
    <MemoryRouter>
      <MetronomeScreen loadEngine={loadEngine} />
    </MemoryRouter>,
  );
  return { engine, loadEngine, ...utils };
}

async function startIt(engine: FakeEngine) {
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  await screen.findByRole('button', { name: 'Stop' });
  await waitFor(() => expect(document.querySelector('.metro')).toHaveAttribute('data-running', 'true'));
  expect(engine.start).toHaveBeenCalled();
}

const bpmText = () => screen.getByTestId('metro-bpm').textContent;
const dots = () => document.querySelectorAll('.metro__dot');
const activeDot = () => document.querySelector('.metro__dot[data-active="true"]');

beforeAll(async () => {
  await initI18n('en');
});
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

describe('MetronomeScreen', () => {
  it('shows the default tempo, its name and four dots', () => {
    renderScreen();
    expect(screen.getByRole('heading', { name: 'Metronome' })).toBeInTheDocument();
    expect(bpmText()).toBe('♩ = 96');
    expect(screen.getByText('Andante')).toBeInTheDocument();
    expect(dots()).toHaveLength(4);
    expect(dots()[0]).toHaveAttribute('data-accent', 'strong');
  });

  it('loads the engine only on the first Start, then starts and stops it', async () => {
    const { engine, loadEngine } = renderScreen();
    expect(loadEngine).not.toHaveBeenCalled();
    await startIt(engine);
    expect(loadEngine).toHaveBeenCalledTimes(1);
    expect(engine.setBpm).toHaveBeenCalledWith(96);
    expect(engine.setMeter).toHaveBeenCalledWith('4/4');
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(engine.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    await startIt(engine);
    expect(loadEngine).toHaveBeenCalledTimes(1);
  });

  it('lights the beat dots when the clicks are heard (after delayMs)', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    vi.useFakeTimers();
    act(() => engine.beat(0, 'strong', 80));
    expect(activeDot()).toBeNull();
    act(() => vi.advanceTimersByTime(80));
    expect(activeDot()).toBe(dots()[0]);
    act(() => {
      engine.beat(1, 'weak', 0);
      vi.advanceTimersByTime(0);
    });
    expect(activeDot()).toBe(dots()[1]);
  });

  it('stop clears pending beat visuals', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    vi.useFakeTimers();
    act(() => engine.beat(2, 'weak', 100));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    act(() => vi.advanceTimersByTime(200));
    expect(activeDot()).toBeNull();
  });

  it('shows an error when the sound cannot start', async () => {
    const engine = createFakeEngine(false);
    renderScreen(engine);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/sound/i);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('−/+ change by 1 and clamp at 40 and 240', async () => {
    localStorage.setItem('theoguit.metronome', JSON.stringify({ bpm: 41, meter: '4/4' }));
    const { engine } = renderScreen();
    const slower = screen.getByRole('button', { name: 'Slower' });
    fireEvent.click(slower);
    fireEvent.click(slower);
    expect(bpmText()).toBe('♩ = 40');
    expect(slower).toBeDisabled();
    fireEvent.change(screen.getByRole('slider', { name: 'Tempo (BPM)' }), { target: { value: '239' } });
    const faster = screen.getByRole('button', { name: 'Faster' });
    fireEvent.click(faster);
    fireEvent.click(faster);
    expect(bpmText()).toBe('♩ = 240');
    expect(screen.getByText('Presto')).toBeInTheDocument();
    await startIt(engine);
    expect(engine.setBpm).toHaveBeenLastCalledWith(240);
  });

  it('the slider sets the tempo and updates a running engine', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    const slider = screen.getByRole('slider', { name: 'Tempo (BPM)' });
    fireEvent.change(slider, { target: { value: '60' } });
    expect(bpmText()).toBe('♩ = 60');
    expect(screen.getByText('Adagio')).toBeInTheDocument();
    expect(slider).toHaveAttribute('aria-valuetext', '60 BPM, Adagio');
    expect(engine.setBpm).toHaveBeenLastCalledWith(60);
    expect(engine.start).toHaveBeenCalledTimes(1); // no restart
  });

  it('tap tempo sets the BPM from the taps', () => {
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      renderScreen();
      const tap = screen.getByRole('button', { name: 'Tap tempo' });
      fireEvent.click(tap);
      now += 500;
      fireEvent.click(tap);
      now += 500;
      fireEvent.click(tap);
      expect(bpmText()).toBe('♩ = 120');
    } finally {
      spy.mockRestore();
    }
  });

  it('switching the time signature changes the dot count and tells the engine', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    const three = screen.getByRole('button', { name: '3/4 time' });
    expect(three).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(three);
    expect(three).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '4/4 time' })).toHaveAttribute('aria-pressed', 'false');
    expect(dots()).toHaveLength(3);
    expect(engine.setMeter).toHaveBeenLastCalledWith('3/4');
    fireEvent.click(screen.getByRole('button', { name: '6/8 time' }));
    expect(dots()).toHaveLength(6);
    expect(dots()[3]).toHaveAttribute('data-accent', 'medium');
  });

  it('restores and saves settings', () => {
    localStorage.setItem('theoguit.metronome', JSON.stringify({ bpm: 132, meter: '6/8' }));
    renderScreen();
    expect(bpmText()).toBe('♩ = 132');
    expect(screen.getByRole('button', { name: '6/8 time' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Faster' }));
    fireEvent.click(screen.getByRole('button', { name: '2/4 time' }));
    expect(JSON.parse(localStorage.getItem('theoguit.metronome')!)).toEqual({ bpm: 133, meter: '2/4', style: null });
  });

  it('unmount stops and disposes the engine and drops pending visuals', async () => {
    const { engine, unmount } = renderScreen();
    await startIt(engine);
    vi.useFakeTimers();
    act(() => engine.beat(0, 'strong', 100));
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(engine.disposed).toBe(true);
    expect(engine.running).toBe(false);
    expect(engine.listenerCount()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('an engine that loads after unmount is disposed', async () => {
    const engine = createFakeEngine();
    let resolve!: (e: FakeEngine) => void;
    const { unmount } = render(
      <MemoryRouter>
        <MetronomeScreen loadEngine={() => new Promise((r) => (resolve = r))} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    unmount();
    await act(async () => resolve(engine));
    expect(engine.start).not.toHaveBeenCalled();
    expect(engine.disposed).toBe(true);
  });

  it('stops when the page is hidden', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(engine.stop).toHaveBeenCalled();
    expect(engine.running).toBe(false);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('Space toggles start/stop, but not while the slider has focus', async () => {
    const { engine } = renderScreen();
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    await screen.findByRole('button', { name: 'Stop' });
    expect(engine.start).toHaveBeenCalledTimes(1);
    const slider = screen.getByRole('slider', { name: 'Tempo (BPM)' });
    slider.focus();
    fireEvent.keyDown(slider, { key: ' ', code: 'Space' });
    expect(engine.stop).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('announces start, stop and tempo changes politely, never each beat', async () => {
    const { engine } = renderScreen();
    const live = screen.getByTestId('metro-live');
    expect(live).toHaveAttribute('aria-live', 'polite');
    await startIt(engine);
    expect(live).toHaveTextContent('Metronome on, 96 BPM');
    vi.useFakeTimers();
    act(() => {
      engine.beat(1, 'weak', 0);
      vi.advanceTimersByTime(0);
    });
    expect(live).toHaveTextContent('Metronome on, 96 BPM');
    vi.useRealTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Faster' }));
    expect(live).toHaveTextContent('97 BPM, Andante');
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(live).toHaveTextContent('Metronome off');
  });

  it('Plec bobs on each beat', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    const plec = screen.getByTestId('metro-plec');
    const before = plec.getAttribute('data-bob');
    act(() => engine.beat(0, 'strong', 0));
    await waitFor(() => expect(plec.getAttribute('data-bob')).not.toBe(before));
    expect(plec).toHaveAttribute('data-accent', 'strong');
  });
});

describe('backing tracks', () => {
  const soundButton = () => screen.getByRole('button', { name: /^Sound/ });
  const pick = (name: string) => {
    fireEvent.click(soundButton());
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
  };

  it('the sheet offers the click and at least 15 styles, the current one pressed', () => {
    renderScreen();
    expect(soundButton()).toHaveTextContent('Click');
    fireEvent.click(soundButton());
    const sheet = screen.getByRole('dialog', { name: 'Choose a sound' });
    const options = sheet.querySelectorAll('.sound__opt');
    expect(options.length).toBeGreaterThanOrEqual(16);
    expect(screen.getByRole('button', { name: /^Click/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Click/ })).toHaveFocus();
  });

  it('a style sets its meter and tempo, locks the meter buttons, shows the chords and is remembered', () => {
    renderScreen();
    pick('Waltz');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(soundButton()).toHaveTextContent('Waltz');
    expect(bpmText()).toBe('♩ = 132');
    expect(screen.getByRole('button', { name: '3/4 time' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '4/4 time' })).toBeDisabled();
    expect(screen.getByText('Set by the style')).toBeInTheDocument();
    expect(screen.getByTestId('metro-chords')).toHaveTextContent(/Now G.*Next G/);
    expect(screen.getByTestId('metro-live')).toHaveTextContent('Waltz: 132 BPM, 3/4');
    expect(JSON.parse(localStorage.getItem('theoguit.metronome')!)).toEqual({ bpm: 132, meter: '3/4', style: 'waltz' });
  });

  it('back to the click: meters unlock and the tempo stays', () => {
    renderScreen();
    pick('Blues shuffle');
    fireEvent.click(screen.getByRole('button', { name: 'Faster' }));
    pick('Click');
    expect(bpmText()).toBe('♩ = 93');
    expect(screen.getByRole('button', { name: '3/4 time' })).toBeEnabled();
    expect(screen.queryByTestId('metro-chords')).toBeNull();
  });

  it('the engine plays the style; the chord follows the bar as it is heard', async () => {
    const { engine } = renderScreen();
    pick('Blues shuffle');
    await startIt(engine);
    expect(engine.setStyle).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'blues' }));
    expect(screen.getByTestId('metro-chords')).toHaveTextContent(/Now A7.*Next A7/);
    act(() => engine.beat(0, 'strong', 0, 3));
    await waitFor(() => expect(screen.getByTestId('metro-chords')).toHaveTextContent(/Now A7.*Next D7/));
    act(() => engine.beat(0, 'strong', 0, 4));
    await waitFor(() => expect(screen.getByTestId('metro-chords')).toHaveTextContent(/Now D7.*Next D7/));
  });

  it('switching style while running goes to the engine at once', async () => {
    const { engine } = renderScreen();
    await startIt(engine);
    pick('Reggae');
    expect(engine.style).toBe('reggae');
    pick('Click');
    expect(engine.style).toBeNull();
  });

  it('on reload a saved style brings its own meter, whatever meter was stored', () => {
    localStorage.setItem('theoguit.metronome', JSON.stringify({ bpm: 120, meter: '4/4', style: 'waltz' }));
    renderScreen();
    expect(screen.getByRole('button', { name: '3/4 time' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelectorAll('.metro__dot')).toHaveLength(3);
  });

  it('a saved style this version does not know falls back to the click', () => {
    localStorage.setItem('theoguit.metronome', JSON.stringify({ bpm: 100, meter: '4/4', style: 'zydeco' }));
    renderScreen();
    expect(soundButton()).toHaveTextContent('Click');
  });

  it('chords follow the note naming', () => {
    render(
      <NoteContextProvider value={{ naming: 'solfege', locale: 'en' }}>
        <MemoryRouter>
          <MetronomeScreen loadEngine={() => Promise.resolve(createFakeEngine())} />
        </MemoryRouter>
      </NoteContextProvider>,
    );
    pick('Jazz swing');
    expect(screen.getByTestId('metro-chords')).toHaveTextContent(/Now Re\s?m7/i);
  });
});

describe('getting around', () => {
  const at = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <MetronomeScreen loadEngine={() => Promise.resolve(createFakeEngine())} />
      </MemoryRouter>,
    );

  it('Back goes Home and the tuner link has no return when opened from Tools', () => {
    at('/metronome');
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Tune first?' })).toHaveAttribute('href', '/tuner');
    expect(screen.queryByRole('link', { name: /Settings/ })).toBeNull();
  });

  it('opened from a lesson: Back returns there and the tuner link carries the way back', () => {
    at('/metronome?return=%2Flesson%2FT3-1');
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/lesson/T3-1');
    expect(screen.getByRole('link', { name: 'Tune first?' })).toHaveAttribute('href', '/tuner?return=%2Flesson%2FT3-1');
  });

  it('an unsafe return is ignored', () => {
    at('/metronome?return=%2F%2Fevil.example');
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/');
  });

  it('Space does nothing while a dialog is open on top (the Tools sheet)', () => {
    const { engine, loadEngine } = renderScreen();
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    const link = document.createElement('a');
    link.href = '/tuner';
    modal.appendChild(link);
    document.body.appendChild(modal);
    fireEvent.keyDown(link, { key: ' ' });
    expect(loadEngine).not.toHaveBeenCalled();
    expect(engine.start).not.toHaveBeenCalled();
    modal.remove();
  });

  describe('races and chatter', () => {
    it('Stop while the engine is still loading: never starts, back to Start', async () => {
      const engine = createFakeEngine();
      let resolve!: (e: FakeEngine) => void;
      const loadEngine = vi.fn(() => new Promise<FakeEngine>((r) => (resolve = r)));
      render(<MemoryRouter><MetronomeScreen loadEngine={loadEngine} /></MemoryRouter>);
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
      await act(async () => resolve(engine));
      expect(engine.start).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    });

    it('Start, Stop, Start: one engine, one beat listener', async () => {
      const { engine, loadEngine } = renderScreen();
      await startIt(engine);
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
      await startIt(engine);
      expect(loadEngine).toHaveBeenCalledTimes(1);
      expect(engine.onBeat).toHaveBeenCalledTimes(1);
      expect(engine.listenerCount()).toBe(1);
    });

    it('Space on a focused button does not toggle the metronome', async () => {
      const { engine } = renderScreen();
      const faster = screen.getByRole('button', { name: 'Faster' });
      faster.focus();
      fireEvent.keyDown(faster, { key: ' ' });
      await act(async () => {});
      expect(engine.start).not.toHaveBeenCalled();
    });

    it('a beat queued under the old meter does not light a dot after a meter change', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { engine } = renderScreen();
      await startIt(engine);
      act(() => engine.beat(1, 'weak', 200));
      fireEvent.click(screen.getByRole('button', { name: '3/4 time' }));
      act(() => vi.advanceTimersByTime(300));
      expect(activeDot()).toBeNull();
    });

    it('tap tempo only announces when the BPM changes', () => {
      let now = 1000;
      const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
      try {
        renderScreen();
        const live = screen.getByTestId('metro-live');
        const tap = screen.getByRole('button', { name: 'Tap tempo' });
        fireEvent.click(tap);
        now += 500;
        fireEvent.click(tap);
        expect(live.textContent).toMatch(/120 BPM/);
        live.textContent = '';
        now += 500;
        fireEvent.click(tap); // still 120 BPM: nothing new to say
        expect(live.textContent).toBe('');
      } finally {
        spy.mockRestore();
      }
    });
  });
});
