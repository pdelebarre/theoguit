import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AudioProvider, createSilentEngine } from '../../../src/audio/engine';
import { initI18n, NoteContextProvider } from '../../../src/i18n';
import { MicOpenError } from '../../../src/mic/input';
import { TunerScreen, stringFor } from '../../../src/ui/mic/TunerScreen';
import { createFakeMic, sineFrame, silentFrame } from './fakeMic';

beforeAll(async () => {
  await initI18n('en');
});

async function start(mic = createFakeMic(), engine = createSilentEngine(), naming: 'letter' | 'solfege' = 'letter') {
  render(
    <MemoryRouter>
      <NoteContextProvider value={{ naming, locale: 'en' }}>
        <AudioProvider engine={engine}>
          <TunerScreen micFactory={() => Promise.resolve(mic)} />
        </AudioProvider>
      </NoteContextProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Start tuner' }));
  await screen.findByText(/pluck a string$/i);
  return mic;
}

describe('TunerScreen', () => {
  it('shows the nearest note and In tune with a check', async () => {
    const mic = await start();
    act(() => mic.emit(sineFrame(100, 110))); // A2 exactly
    expect(await screen.findByTestId('tuner-note')).toHaveTextContent('A');
    expect(screen.getByText(/In tune/)).toHaveTextContent('✓');
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '0');
  });

  it('reports sharp notes with cents and advice, using the user naming', async () => {
    const mic = await start(createFakeMic(), createSilentEngine(), 'solfege');
    act(() => mic.emit(sineFrame(100, 110 * Math.pow(2, 30 / 1200)))); // A2 + 30 cents
    expect(await screen.findByTestId('tuner-note')).toHaveTextContent('La');
    const v = Number(screen.getByRole('meter').getAttribute('aria-valuenow'));
    expect(v).toBeGreaterThanOrEqual(28);
    expect(v).toBeLessThanOrEqual(32);
    expect(screen.getByRole('status')).toHaveTextContent(/loosen/);
    expect(screen.getByRole('status')).not.toHaveTextContent(/cents/);
    expect(screen.queryByText(/In tune/)).toBeNull();
  });

  it('ignores silence', async () => {
    const mic = await start();
    act(() => mic.emit(silentFrame(100, 0.0005)));
    expect(screen.queryByTestId('tuner-note')).toBeNull();
  });

  it('plays the reference string on tap', async () => {
    const engine = { ...createSilentEngine(), ensureStarted: vi.fn().mockResolvedValue(true), play: vi.fn().mockResolvedValue(true) };
    await start(createFakeMic(), engine);
    fireEvent.click(screen.getByRole('button', { name: 'String 5, A' }));
    await waitFor(() => expect(engine.play).toHaveBeenCalled());
    expect(engine.play).toHaveBeenCalledWith({ type: 'note', note: { letter: 'A', acc: 0, octave: 2 } });
    expect(engine.ensureStarted).toHaveBeenCalled();
  });

  it('stops the mic on Stop', async () => {
    const mic = createFakeMic();
    render(
      <MemoryRouter>
        <TunerScreen micFactory={() => Promise.resolve(mic)} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start tuner' }));
    await screen.findByText(/pluck a string$/i);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(mic.stopped).toBe(true);
  });

  it('a high saved calibration is capped: a plucked string still shows', async () => {
    localStorage.setItem('theoguit.mic', JSON.stringify({ noiseRms: 0.2, at: '2026-01-01T00:00:00.000Z' }));
    try {
      const mic = await start();
      act(() => mic.emit(sineFrame(100, 110))); // rms ≈ 0.21: under 3 × 0.2, over 3 × 0.03
      expect(await screen.findByTestId('tuner-note')).toHaveTextContent('A');
    } finally {
      localStorage.clear();
    }
  });

  it('creates and resumes the audio context synchronously in the tap and hands it to the mic (iOS)', () => {
    const resume = vi.fn().mockResolvedValue(undefined);
    const ctx = { resume, close: vi.fn().mockResolvedValue(undefined) } as unknown as AudioContext;
    const createAudioContext = vi.fn(() => ctx);
    const factory = vi.fn<(opts?: { ctx?: AudioContext }) => Promise<ReturnType<typeof createFakeMic>>>(() => new Promise(() => undefined));
    render(
      <MemoryRouter>
        <TunerScreen micFactory={factory} createAudioContext={createAudioContext} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start tuner' }));
    // Still inside the click: nothing awaited yet.
    expect(createAudioContext).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(1);
    return waitFor(() => expect(factory).toHaveBeenCalledWith({ ctx }));
  });

  it('a mic that opens after the page was hidden is released, and the tuner is idle', async () => {
    const mic = createFakeMic();
    let resolve!: (m: typeof mic) => void;
    const pending = new Promise<typeof mic>((r) => { resolve = r; });
    const factory = vi.fn(() => pending);
    render(
      <MemoryRouter>
        <TunerScreen micFactory={factory} createAudioContext={() => null} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start tuner' }));
    expect(await screen.findByRole('button', { name: 'Opening microphone…' })).toBeDisabled();
    await waitFor(() => expect(factory).toHaveBeenCalled());
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await act(async () => { resolve(mic); await pending; });
    spy.mockRestore();
    expect(mic.stopped).toBe(true);
    expect(screen.getByRole('button', { name: 'Start tuner' })).toBeEnabled();
    expect(screen.queryByText(/pluck a string$/i)).toBeNull();
  });

  it('releases the microphone when the page is hidden while listening', async () => {
    const mic = await start();
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    spy.mockRestore();
    expect(mic.stopped).toBe(true);
    expect(screen.getByRole('button', { name: 'Start tuner' })).toBeInTheDocument();
  });

  it('shows a friendly message when the microphone is denied', async () => {
    render(
      <MemoryRouter>
        <TunerScreen micFactory={() => Promise.reject(new MicOpenError('denied'))} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start tuner' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked/);
  });

  it('highlights the string being tuned: low E and high E stay apart', async () => {
    const mic = await start();
    const btn = (n: number) => screen.getByRole('button', { name: new RegExp(`^String ${n},`) });
    act(() => mic.emit(sineFrame(100, 82.41))); // E2: string 6
    await waitFor(() => expect(btn(6)).toHaveAttribute('data-active', 'true'));
    expect(btn(1)).not.toHaveAttribute('data-active');
    act(() => mic.emit(sineFrame(200, 329.63))); // E4: string 1
    await waitFor(() => expect(btn(1)).toHaveAttribute('data-active', 'true'));
    expect(btn(6)).not.toHaveAttribute('data-active');
  });

  it('stringFor: the nearest open string within 3 semitones, else none', () => {
    expect(stringFor(40)).toBe(6); // E2
    expect(stringFor(42)).toBe(6); // F#2, closer to E2 than A2
    expect(stringFor(44)).toBe(5); // G#2, one below A2
    expect(stringFor(64)).toBe(1); // E4
    expect(stringFor(36)).toBeNull(); // C2, too far below
    expect(stringFor(72)).toBeNull(); // C5, too far above
  });

  it('Back goes to the return target (Home by default); the metronome link carries it on', () => {
    const v = render(
      <MemoryRouter initialEntries={['/tuner?return=%2Flesson%2FG3-1']}>
        <TunerScreen micFactory={() => Promise.resolve(createFakeMic())} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/lesson/G3-1');
    expect(screen.getByRole('link', { name: 'Open the metronome' })).toHaveAttribute('href', '/metronome?return=%2Flesson%2FG3-1');
    v.unmount();
    render(
      <MemoryRouter initialEntries={['/tuner']}>
        <TunerScreen micFactory={() => Promise.resolve(createFakeMic())} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: /Settings/ })).toBeNull();
  });
});

