import { beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Text } from '../../../src/content/types';
import { appStore } from '../../../src/store/appStore';
import { MicProvider, type MicLib } from '../../../src/ui/mic/micSession';
import { createFakeMic } from '../mic/fakeMic';
import { initI18n, NoteContextProvider } from '../../../src/i18n';
import { AudioProvider, createSilentEngine } from '../../../src/audio/engine';
import { ExerciseView } from '../../../src/ui/exercises/ExerciseView';
import { getTemplate } from '../../../src/content/templates';
import { hintFor } from '../../../src/content/help';
import { renderText } from '../../../src/i18n';
import { createRng } from '../../../src/content/rng';

beforeAll(async () => {
  await initI18n('en');
});

const lib: MicLib = {
  openMic: () => Promise.reject(new Error('unused')),
  loadCalibration: () => ({ noiseRms: 0, at: 'x' }),
  createDetector: () => ({ push: () => ({ state: 'listening' }) }),
};
const ex = () => getTemplate('interval-name').generate(createRng(5));
const ctx = { naming: 'letter', locale: 'en' } as const;

function view(props: Partial<React.ComponentProps<typeof ExerciseView>> = {}) {
  return render(
    <AudioProvider engine={createSilentEngine()}>
      <NoteContextProvider value={ctx}>
        <ExerciseView exercise={ex()} onSubmit={vi.fn()} onContinue={vi.fn()} {...props} />
      </NoteContextProvider>
    </AudioProvider>,
  );
}

describe('hint button', () => {
  it('reveals the hint in a polite status region and calls onHint once', () => {
    const onHint = vi.fn();
    view({ showHint: true, onHint });
    const region = document.querySelector('.hint') as HTMLElement;
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).not.toHaveAttribute('role', 'status');
    expect(region).toBeEmptyDOMElement();
    const expected = renderText(i18n.t.bind(i18n), hintFor(ex())!, ctx);
    const btn = screen.getByRole('button', { name: /Hint/ });
    btn.focus();
    fireEvent.click(btn);
    expect(onHint).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.hint')).toBe(region);
    expect(region).toHaveTextContent(expected);
    const used = screen.getByRole('button', { name: /Hint used/ });
    expect(used).toHaveAttribute('aria-disabled', 'true');
    expect(used).toHaveFocus();
    fireEvent.click(used);
    expect(onHint).toHaveBeenCalledTimes(1);
  });

  it('no button without showHint (placement)', () => {
    view();
    expect(screen.queryByRole('button', { name: /Hint/ })).toBeNull();
  });

  it('hint stays visible with the feedback after answering', () => {
    const { rerender } = view({ showHint: true });
    fireEvent.click(screen.getByRole('button', { name: /Hint/ }));
    rerender(
      <AudioProvider engine={createSilentEngine()}>
        <NoteContextProvider value={ctx}>
          <ExerciseView exercise={ex()} onSubmit={vi.fn()} onContinue={vi.fn()} showHint feedback={{ correct: true }} />
        </NoteContextProvider>
      </AudioProvider>,
    );
    expect(document.querySelector('.hint__text')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Hint/ })).toBeNull();
  });
});

describe('play hints follow the displayed form', () => {
  it.each(['play-chord', 'play-power'])('%s with the mic off shows the on-screen hint, which never names the answer', (id) => {
    for (let seed = 1; seed <= 20; seed++) {
      const play = getTemplate(id).generate(createRng(seed));
      if (play.type !== 'play' || play.fallback.type !== 'choice') throw new Error('expected play with a choice fallback');
      const right = renderText(i18n.t.bind(i18n), (play.fallback.options[play.fallback.correct] as { text: Text }).text, ctx);
      const { unmount } = render(
        <AudioProvider engine={createSilentEngine()}>
          <NoteContextProvider value={ctx}>
            <ExerciseView exercise={play} onSubmit={vi.fn()} onContinue={vi.fn()} showHint />
          </NoteContextProvider>
        </AudioProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: /Hint/ }));
      const shown = document.querySelector('.hint__text')?.textContent ?? '';
      expect(shown, `${id}#${seed}`).not.toBe('');
      // The play template's hint names the chord ("Use the diagram of Am" / "For A5"): it must not be the one shown.
      expect(shown, `${id}#${seed}`).not.toContain(`💡 ${renderText(i18n.t.bind(i18n), hintFor(play)!, ctx)}`);
      expect(shown, `${id}#${seed}`).not.toMatch(new RegExp(`(?<![\\p{L}\\p{N}])${right}(?![\\p{L}\\p{N}])(?=[:,. ]*(?:strum|play just))`, 'u'));
      expect(shown).toBe(`💡 ${renderText(i18n.t.bind(i18n), hintFor(play.fallback)!, ctx)}`);
      unmount();
    }
  });

  it('with the mic on, shows the play hint', () => {
    act(() => appStore.getState().setMicMode(true));
    const play = getTemplate('play-chord').generate(createRng(3));
    render(
      <AudioProvider engine={createSilentEngine()}>
        <NoteContextProvider value={ctx}>
          <MemoryRouter>
          <MicProvider initial={{ mic: createFakeMic(), lib }}>
            <ExerciseView exercise={play} onSubmit={vi.fn()} onContinue={vi.fn()} showHint />
          </MicProvider>
          </MemoryRouter>
        </NoteContextProvider>
      </AudioProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Hint/ }));
    expect(document.querySelector('.hint__text')?.textContent).toBe(`💡 ${renderText(i18n.t.bind(i18n), hintFor(play)!, ctx)}`);
    act(() => appStore.getState().setMicMode(false));
  });
});
