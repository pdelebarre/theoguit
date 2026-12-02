import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initI18n } from '../../../src/i18n';
import { MicOpenError } from '../../../src/mic/input';
import { loadCalibration } from '../../../src/mic/calibration';
import { CalibrationScreen } from '../../../src/ui/mic/CalibrationScreen';
import { createFakeMic, silentFrame } from './fakeMic';

beforeAll(async () => {
  await initI18n('en');
});
beforeEach(() => localStorage.clear());

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

function renderAt(path: string, factory: () => Promise<ReturnType<typeof createFakeMic>>) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mic-setup" element={<CalibrationScreen micFactory={factory} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CalibrationScreen', () => {
  it('explains privacy first, measures the median noise, saves and returns', async () => {
    const mic = createFakeMic();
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
    await screen.findByRole('heading', { name: /E chord/ });
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await screen.findByRole('heading', { name: 'All set!' });
    expect(loadCalibration()?.noiseRms).toBeCloseTo(0.004, 5);
    expect(mic.stopped).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/lesson/x');
  });

  it('defaults the return path to /settings and ignores unsafe ones', async () => {
    const mic = createFakeMic();
    renderAt('/mic-setup?return=//evil.example', () => Promise.reject(new MicOpenError('denied')));
    fireEvent.click(screen.getByRole('button', { name: 'Allow microphone' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked/);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    expect(mic.stopped).toBe(false);
    expect(loadCalibration()).toBeNull();
  });
});
