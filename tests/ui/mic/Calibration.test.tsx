import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { NoteContextProvider } from '../../../src/i18n';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '../../../src/i18n';
import { MicOpenError } from '../../../src/mic/input';
import { loadCalibration } from '../../../src/mic/calibration';
import { appStore } from '../../../src/store/appStore';
import { CalibrationScreen } from '../../../src/ui/mic/CalibrationScreen';
import { safeReturn } from '../../../src/ui/mic/micLoader';
import { createFakeMic, silentFrame, sineFrame } from './fakeMic';

beforeAll(async () => {
  await initI18n('en');
});
beforeEach(() => localStorage.clear());

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

function renderAt(
  path: string,
  factory: (opts?: { ctx?: AudioContext }) => Promise<ReturnType<typeof createFakeMic>>,
  opts: { createAudioContext?: () => AudioContext | null; naming?: 'letter' | 'solfege' } = {},
) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <NoteContextProvider value={{ naming: opts.naming ?? 'letter', locale: 'en' }}>
        <Routes>
          <Route path="/mic-setup" element={<CalibrationScreen micFactory={factory} createAudioContext={opts.createAudioContext ?? (() => null)} />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </NoteContextProvider>
    </MemoryRouter>,
  );
}

describe('CalibrationScreen', () => {
  it('explains privacy first, measures the median noise, saves and returns', async () => {
    const mic = createFakeMic();
    appStore.getState().setMicMode(false);
    renderAt('/mic-setup?return=/lesson/x', () => Promise.resolve(mic));
    expect(screen.getByText(/Audio never leaves your phone/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await screen.findByRole('heading', { name: 'Stay quiet' });
    // median of these is 0.004 (the 0.2 spike is an outlier)
    const rms = [0.004, 0.004, 0.2, 0.003, 0.005, 0.004];
    act(() => {
      rms.forEach((r, i) => mic.emit(silentFrame(1000 + i * 50, r)));
      mic.emit(silentFrame(2100, 0.004));
    });
    await screen.findByRole('heading', { name: /open 6th string/ });
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await screen.findByRole('heading', { name: 'Strum the E chord' });
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await screen.findByRole('heading', { name: 'All set!' });
    expect(loadCalibration()?.noiseRms).toBeCloseTo(0.004, 5);
    expect(mic.stopped).toBe(true);
    expect(appStore.getState().micMode).toBe(true); // set up from a lesson: mic mode on for the session
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/lesson/x');
  });

  it('defaults the return path to /settings and ignores unsafe ones, saving nothing when denied', async () => {
    renderAt('/mic-setup?return=//evil.example', () => Promise.reject(new MicOpenError('denied')));
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked/);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    expect(loadCalibration()).toBeNull();
  });

  async function toStringStep(mic: ReturnType<typeof createFakeMic>) {
    renderAt('/mic-setup', () => Promise.resolve(mic));
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await screen.findByRole('heading', { name: 'Stay quiet' });
    act(() => {
      mic.emit(silentFrame(0, 0.002));
      mic.emit(silentFrame(1100, 0.002));
    });
    await screen.findByRole('heading', { name: /open 6th string/ });
  }

  it('string step: hearing a low E shows the check and offers Next', async () => {
    const mic = createFakeMic();
    await toStringStep(mic);
    act(() => {
      for (let t = 2000; t <= 2800; t += 50) mic.emit(sineFrame(t, 82.41));
    });
    expect(await screen.findByText(/Got it!/)).toHaveTextContent('✓');
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Strum the E chord' });
  });

  it('string step: silence for 5 s times out kindly and offers Next', async () => {
    const mic = createFakeMic();
    await toStringStep(mic);
    act(() => {
      mic.emit(silentFrame(2000, 0.001));
      mic.emit(silentFrame(7100, 0.001));
    });
    expect(await screen.findByText(/No worries/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
  });

  it('a too-noisy room is rejected and re-measured, never saved', async () => {
    const mic = createFakeMic();
    renderAt('/mic-setup', () => Promise.resolve(mic));
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await screen.findByRole('heading', { name: 'Stay quiet' });
    act(() => {
      mic.emit(silentFrame(0, 0.1)); // e.g. music playing
      mic.emit(silentFrame(1100, 0.1));
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Too noisy — try again somewhere quieter');
    expect(screen.getByRole('heading', { name: 'Stay quiet' })).toBeInTheDocument();
    expect(loadCalibration()).toBeNull();
    // Measuring again in a quieter spot goes on to the next step.
    act(() => {
      mic.emit(silentFrame(2000, 0.005));
      mic.emit(silentFrame(3100, 0.005));
    });
    await screen.findByRole('heading', { name: /open 6th string/ });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    await screen.findByRole('heading', { name: 'All set!' });
    expect(loadCalibration()?.noiseRms).toBeCloseTo(0.005, 5);
  });

  it('names the notes in the user naming', async () => {
    const mic = createFakeMic();
    renderAt('/mic-setup', () => Promise.resolve(mic), { naming: 'solfege' });
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await screen.findByRole('heading', { name: 'Stay quiet' });
    act(() => {
      mic.emit(silentFrame(0, 0.002));
      mic.emit(silentFrame(1100, 0.002));
    });
    await screen.findByRole('heading', { name: /open 6th string/ });
    expect(screen.getByText('Pluck the thick low Mi string and let it ring.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByRole('heading', { name: 'Strum the Mi chord' })).toBeInTheDocument();
    expect(screen.getByText('Strum the open Mi major chord — all six strings.')).toBeInTheDocument();
  });

  it('creates and resumes the audio context synchronously in the tap and hands it to the mic (iOS)', async () => {
    const resume = vi.fn().mockResolvedValue(undefined);
    const ctx = { resume, close: vi.fn().mockResolvedValue(undefined) } as unknown as AudioContext;
    const createAudioContext = vi.fn(() => ctx);
    const factory = vi.fn<(opts?: { ctx?: AudioContext }) => Promise<ReturnType<typeof createFakeMic>>>(() => Promise.resolve(createFakeMic()));
    renderAt('/mic-setup', factory, { createAudioContext });
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    expect(createAudioContext).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(1);
    await screen.findByRole('heading', { name: 'Stay quiet' });
    expect(factory).toHaveBeenCalledWith({ ctx });
  });

  it('a mic that opens after the page was hidden is released, back at the start', async () => {
    const mic = createFakeMic();
    let resolve!: (m: typeof mic) => void;
    const pending = new Promise<typeof mic>((r) => { resolve = r; });
    const factory = vi.fn(() => pending);
    renderAt('/mic-setup', factory);
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await waitFor(() => expect(factory).toHaveBeenCalled()); // the mic is being opened
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await act(async () => { resolve(mic); await pending; });
    spy.mockRestore();
    expect(mic.stopped).toBe(true);
    expect(screen.queryByRole('heading', { name: 'Stay quiet' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Allow microphone' })).toBeEnabled();
  });

  it('releases a microphone that opens after the screen was left', async () => {
    const mic = createFakeMic();
    let resolve!: (m: typeof mic) => void;
    const pending = new Promise<typeof mic>((r) => { resolve = r; });
    const factory = vi.fn(() => pending);
    const { unmount } = render(
      <MemoryRouter initialEntries={['/mic-setup']}>
        <CalibrationScreen micFactory={factory} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await waitFor(() => expect(factory).toHaveBeenCalled());
    unmount();
    await act(async () => { resolve(mic); await pending; });
    expect(mic.stopped).toBe(true);
  });

  it('releases the microphone when the page is hidden', async () => {
    const mic = createFakeMic();
    renderAt('/mic-setup', () => Promise.resolve(mic));
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    await screen.findByRole('heading', { name: 'Stay quiet' });
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    spy.mockRestore();
    expect(mic.stopped).toBe(true);
    expect(screen.getByRole('button', { name: 'Allow microphone' })).toBeInTheDocument();
  });
});

describe('safeReturn', () => {
  it.each([
    ['/lesson/x', '/lesson/x'],
    ['/settings?a=1#h', '/settings?a=1#h'],
    ['//evil.example', '/settings'],
    ['/\\evil.example', '/settings'],
    ['/a\\b', '/settings'],
    ['/a\nb', '/settings'],
    ['https://evil.example', '/settings'],
    ['', '/settings'],
    [null, '/settings'],
  ])('%j -> %s', (input, out) => expect(safeReturn(input)).toBe(out));
});
