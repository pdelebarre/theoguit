import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AudioProvider, createSilentEngine } from '../../../src/audio/engine';
import { initI18n, NoteContextProvider } from '../../../src/i18n';
import { MicOpenError } from '../../../src/mic/input';
import { TunerScreen } from '../../../src/ui/mic/TunerScreen';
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

  it('shows a friendly message when the microphone is denied', async () => {
    render(
      <MemoryRouter>
        <TunerScreen micFactory={() => Promise.reject(new MicOpenError('denied'))} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start tuner' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked/);
  });
});
