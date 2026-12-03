import { beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { fireEvent, render, screen } from '@testing-library/react';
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
