import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Answer, Exercise } from '../../../src/content/types';
import { initI18n } from '../../../src/i18n';
import { appStore } from '../../../src/store/appStore';
import { ExerciseView } from '../../../src/ui/exercises/ExerciseView';
import { MicProvider, type MicLib } from '../../../src/ui/mic/micSession';
import { createFakeMic } from './fakeMic';

// The Playwright build sets VITE_E2E; here the hook is switched on for this file only.
vi.mock('../../../src/ui/e2eHook', async (orig) => ({ ...(await orig<typeof import('../../../src/ui/e2eHook')>()), E2E: true }));

const fallback: Exercise = {
  id: 'fb', templateId: 'open-chord-name', itemId: 'fb', skillId: 'G3-1', prompt: { text: { key: 'lesson.wrong' } },
  type: 'choice', options: [{ text: { key: 'lesson.play' } }, { text: { key: 'lesson.quit' } }], correct: 1,
};
const playEx: Exercise = {
  id: 'p', templateId: 'play-chord', itemId: 'play-chord:C', skillId: 'G3-1', prompt: { text: { key: 'lesson.check' } },
  type: 'play', target: { kind: 'chord', pcs: [0, 4, 7] }, fallback,
};
const lib: MicLib = {
  openMic: () => Promise.reject(new Error('unused')),
  loadCalibration: () => ({ noiseRms: 0, at: 'x' }),
  createDetector: () => ({ push: () => ({ state: 'listening' }) }),
};

beforeAll(async () => {
  await initI18n('en');
});

describe('e2e hook on a play exercise', () => {
  it('answers play/correct while listening and submits it; the fallback answer otherwise', () => {
    const onSubmit = vi.fn<(a: Answer) => void>();
    act(() => appStore.getState().setMicMode(true));
    const view = render(
      <MemoryRouter>
      <MicProvider initial={{ mic: createFakeMic(), lib }}>
        <ExerciseView exercise={playEx} onSubmit={onSubmit} onContinue={() => undefined} />
      </MicProvider>
      </MemoryRouter>,
    );
    const a = window.__theoguitAnswer!()!;
    expect(a).toEqual({ type: 'play', result: 'correct' });
    act(() => window.__theoguitSubmit!(a));
    expect(onSubmit).toHaveBeenCalledWith({ type: 'play', result: 'correct' });
    view.unmount();
    act(() => appStore.getState().setMicMode(false));

    render(<ExerciseView exercise={playEx} onSubmit={onSubmit} onContinue={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
    expect(window.__theoguitAnswer!()).toEqual({ type: 'choice', index: 1 });
  });
});
