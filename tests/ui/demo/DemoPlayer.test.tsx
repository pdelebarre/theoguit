import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, cleanup, render, screen, within } from '@testing-library/react';
import i18n from 'i18next';
import { AudioProvider, type AudioEngine } from '../../../src/audio/engine';
import { initI18n, NoteContextProvider, renderText } from '../../../src/i18n';
import { DemoPlayer } from '../../../src/ui/demo/DemoPlayer';
import DefaultDemoPlayer from '../../../src/ui/demo/DemoPlayer';
import { getTemplate } from '../../../src/content/templates';
import { demoFor } from '../../../src/content/help';
import { createRng } from '../../../src/content/rng';
import type { Answer, Demo, Exercise } from '../../../src/content/types';
import type { FretPos } from '../../../src/theory';

beforeAll(async () => {
  await initI18n('en');
});

const ctx = { naming: 'letter', locale: 'en' } as const;

function engine(): AudioEngine & { play: ReturnType<typeof vi.fn> } {
  return {
    ensureStarted: vi.fn(() => Promise.resolve(true)),
    play: vi.fn(() => Promise.resolve(true)),
    sfx: vi.fn(),
    setMuted: vi.fn(),
  };
}

function setReducedMotion(reduce: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (q: string) => ({
      matches: reduce && q.includes('prefers-reduced-motion'),
      media: q,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

function mount(demo: Demo, audio = engine(), onDone = vi.fn()) {
  const utils = render(
    <AudioProvider engine={audio}>
      <NoteContextProvider value={ctx}>
        <DemoPlayer demo={demo} onDone={onDone} />
      </NoteContextProvider>
    </AudioProvider>,
  );
  return { ...utils, audio, onDone };
}

const gen = (id: string, seed = 3): Exercise => getTemplate(id).generate(createRng(seed));
const demoOf = (ex: Exercise, answer?: Answer): Demo => {
  const d = demoFor(ex, answer);
  if (!d) throw new Error(`no demo for ${ex.templateId}`);
  return d;
};
const captionText = (d: Demo, i: number) => {
  const c = d.steps[i]?.caption;
  return c ? renderText(i18n.t.bind(i18n), c, ctx) : '';
};
const caption = () => document.querySelector('.demo__caption') as HTMLElement;
const btn = (name: RegExp) => screen.getByRole('button', { name });
const tick = (ms = 700) => act(() => { vi.advanceTimersByTime(ms); });
/** Lets auto-advance run to the end (each step schedules the next after rendering). */
const playThrough = (d: Demo) => { for (let i = 0; i < d.steps.length; i++) tick(); };
/** Steps through to the end with the Next button. */
const toEnd = (d: Demo) => { for (let i = 1; i < d.steps.length; i++) fireEvent.click(btn(/^Next step$/)); };

beforeEach(() => {
  vi.useFakeTimers();
  setReducedMotion(false);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('DemoPlayer playback', () => {
  const ex = gen('scale-step-pattern'); // notes line, 7 steps, sounds on each
  const d = demoOf(ex);

  it('is also the default export (React.lazy)', () => {
    expect(DefaultDemoPlayer).toBe(DemoPlayer);
  });

  it('auto-advances every 700 ms (450 ms past 6 steps), playing each step sound, captions in a polite live region', () => {
    const { audio, onDone } = mount(d);
    expect(caption()).toHaveAttribute('aria-live', 'polite');
    expect(caption()).toHaveTextContent(captionText(d, 0));
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenLastCalledWith(d.steps[0]?.sound);
    for (let i = 1; i < d.steps.length; i++) {
      tick();
      expect(caption()).toHaveTextContent(captionText(d, i));
      expect(audio.play).toHaveBeenLastCalledWith(d.steps[i]?.sound);
    }
    const soundCount = d.steps.filter((s) => s.sound).length;
    expect(audio.play).toHaveBeenCalledTimes(soundCount);
    tick(5000);
    expect(audio.play).toHaveBeenCalledTimes(soundCount);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('long demos (more than 6 steps) step every 450 ms, short ones every 700 ms', () => {
    expect(d.steps.length).toBeGreaterThan(6);
    mount(d);
    tick(449);
    expect(caption()).toHaveTextContent(captionText(d, 0));
    tick(1);
    expect(caption()).toHaveTextContent(captionText(d, 1));
    cleanup();
    const short = demoOf(gen('note-on-string'));
    expect(short.steps.length).toBeLessThanOrEqual(6);
    mount(short);
    tick(450);
    expect(caption()).toHaveTextContent(captionText(short, 0));
    tick(250);
    expect(caption()).toHaveTextContent(captionText(short, 1));
  });

  it('mascot thinks while playing, celebrates with a sparkle on the last step', () => {
    mount(d);
    expect(screen.getByRole('img', { name: /thinking/ })).toBeInTheDocument();
    expect(document.querySelector('.demo__sparkle')).toBeNull();
    playThrough(d);
    expect(screen.getByRole('img', { name: /celebrating/ })).toBeInTheDocument();
    expect(document.querySelector('.demo__sparkle')).not.toBeNull();
  });

  it('pause stops the auto-advance; play resumes', () => {
    const { audio } = mount(d);
    fireEvent.click(btn(/^Pause$/));
    tick(3000);
    expect(caption()).toHaveTextContent(captionText(d, 0));
    expect(audio.play).toHaveBeenCalledTimes(1);
    fireEvent.click(btn(/^Play$/));
    tick();
    expect(caption()).toHaveTextContent(captionText(d, 1));
  });

  it('steps back and forward manually (pausing), playing the step sound', () => {
    const { audio } = mount(d);
    fireEvent.click(btn(/^Next step$/));
    fireEvent.click(btn(/^Next step$/));
    expect(caption()).toHaveTextContent(captionText(d, 2));
    fireEvent.click(btn(/^Previous step$/));
    expect(caption()).toHaveTextContent(captionText(d, 1));
    expect(audio.play).toHaveBeenLastCalledWith(d.steps[1]?.sound);
    tick(3000);
    expect(caption()).toHaveTextContent(captionText(d, 1));
    expect(btn(/^Previous step$/)).toBeEnabled();
  });

  it('replay resets to the first step and plays again', () => {
    mount(d);
    playThrough(d);
    fireEvent.click(btn(/^Replay$/));
    expect(caption()).toHaveTextContent(captionText(d, 0));
    expect(screen.getByRole('img', { name: /thinking/ })).toBeInTheDocument();
    tick();
    expect(caption()).toHaveTextContent(captionText(d, 1));
  });

  it('lights chips cumulatively', () => {
    mount(d);
    expect(document.querySelectorAll('.demo-chip--lit')).toHaveLength(1);
    tick();
    tick();
    expect(document.querySelectorAll('.demo-chip--lit')).toHaveLength(3);
  });

  it('unmount mid-play clears timers: no further play calls', () => {
    const { audio, unmount } = mount(d);
    tick();
    const n = audio.play.mock.calls.length;
    unmount();
    tick(10_000);
    expect(audio.play).toHaveBeenCalledTimes(n);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('controls have accessible names and a CSS rule giving them (and chips) ≥44px targets', () => {
    mount(d);
    for (const name of [/^Pause$/, /^Previous step$/, /^Next step$/, /^Replay$/]) {
      expect(btn(name)).toHaveClass('demo__ctrl');
    }
    const css = readFileSync('src/ui/demo/demo.css', 'utf8');
    for (const sel of ['.demo__ctrl', '.demo-chip']) {
      const rule = new RegExp(`\\n\\${sel} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
      for (const prop of ['min-width', 'min-height']) {
        const px = Number(new RegExp(`${prop}:\\s*(\\d+)px`).exec(rule)?.[1]);
        expect(px, `${sel} ${prop}`).toBeGreaterThanOrEqual(44);
      }
    }
  });

  it('rapid Next taps land on the last step once each, with no timer left', () => {
    const { audio } = mount(d);
    for (let k = 0; k < 20; k++) {
      const next = btn(/^Next step$/);
      if (!(next as HTMLButtonElement).disabled) fireEvent.click(next);
    }
    expect(caption()).toHaveTextContent(captionText(d, d.steps.length - 1));
    expect(audio.play).toHaveBeenCalledTimes(d.steps.filter((s) => s.sound).length);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('replay mid-play leaves exactly one pending timer', () => {
    mount(d);
    tick();
    tick();
    fireEvent.click(btn(/^Replay$/));
    expect(vi.getTimerCount()).toBe(1);
    expect(caption()).toHaveTextContent(captionText(d, 0));
  });

  it('Play after the final step restarts from the top; Pause then stops it', () => {
    mount(d);
    playThrough(d);
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.click(btn(/^Play$/));
    expect(caption()).toHaveTextContent(captionText(d, 0));
    tick();
    expect(caption()).toHaveTextContent(captionText(d, 1));
    fireEvent.click(btn(/^Pause$/));
    tick(3000);
    expect(caption()).toHaveTextContent(captionText(d, 1));
    expect(btn(/^Play$/)).toBeInTheDocument();
  });

  it('a parent re-render with a new-but-equal demo does not restart playback', () => {
    const audio = engine();
    const tree = (demo: Demo) => (
      <AudioProvider engine={audio}>
        <NoteContextProvider value={ctx}>
          <DemoPlayer demo={demo} />
        </NoteContextProvider>
      </AudioProvider>
    );
    const { rerender } = render(tree(d));
    tick(400);
    rerender(tree(structuredClone(d)));
    tick(300);
    expect(caption()).toHaveTextContent(captionText(d, 1));
    rerender(tree(structuredClone(d)));
    tick();
    expect(caption()).toHaveTextContent(captionText(d, 2));
  });
});

describe('reduced motion', () => {
  it('shows the final state with every step, no timers, no sparkle animation', () => {
    setReducedMotion(true);
    const ex = gen('scale-step-pattern');
    const d = demoOf(ex);
    const { audio } = mount(d);
    expect(vi.getTimerCount()).toBe(0);
    expect(caption()).toHaveTextContent(captionText(d, d.steps.length - 1));
    const all = document.querySelectorAll('.demo__steps li');
    expect(all).toHaveLength(d.steps.filter((s) => s.caption).length);
    expect(document.querySelector('.demo__sparkle')).toBeNull();
    expect(screen.getByRole('button', { name: /^Play$/ })).toBeInTheDocument();
    // manual stepping still works
    fireEvent.click(btn(/^Previous step$/));
    expect(caption()).toHaveTextContent(captionText(d, d.steps.length - 2));
    expect(audio.play).toHaveBeenLastCalledWith(d.steps[d.steps.length - 2]?.sound);
    expect(vi.getTimerCount()).toBe(0);
    // play steps without timers either
    fireEvent.click(btn(/^Play$/));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('calls onDone once on mount for a demo without Your turn', () => {
    setReducedMotion(true);
    const { onDone } = mount(demoOf(gen('scale-step-pattern')));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.click(btn(/^Previous step$/));
    fireEvent.click(btn(/^Next step$/));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a matchMedia that throws counts as no reduced motion', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => {
        throw new Error('nope');
      },
    });
    const d = demoOf(gen('scale-step-pattern'));
    mount(d);
    expect(caption()).toHaveTextContent(captionText(d, 0));
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe('scenes from real demos', () => {
  it('notes circle (alphabet) and your turn: wrong nudges with a pulse, right nails it', () => {
    const ex = gen('alphabet-next');
    const d = demoOf(ex);
    expect(d.scene.kind === 'notes' && d.scene.layout).toBe('circle');
    const { onDone, audio } = mount(d);
    expect(document.querySelector('.demo-notes--circle')).not.toBeNull();
    // no tappable chips before the end
    expect(document.querySelectorAll('button.demo-chip')).toHaveLength(0);
    toEnd(d);
    // one live region: the final caption, then the prompt
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
    expect(caption()).toHaveTextContent(captionText(d, d.steps.length - 1));
    const turn = () => caption().querySelector('.demo__turn') as HTMLElement;
    expect(turn()).toHaveTextContent('Your turn: tap it!');
    const chips = Array.from(document.querySelectorAll<HTMLButtonElement>('button.demo-chip'));
    expect(chips.length).toBe(d.scene.kind === 'notes' ? d.scene.notes.length : 0);
    const target = d.tapTarget as number[];
    const goal = chips[target[0] as number] as HTMLButtonElement;
    const wrong = chips.findIndex((_, i) => !target.includes(i));
    fireEvent.click(chips[wrong] as HTMLButtonElement);
    const first = turn();
    expect(first).toHaveTextContent('Almost! Look for the glow');
    expect(goal).toHaveClass('demo-chip--pulse');
    const pulse1 = goal.className;
    expect(screen.getByRole('img', { name: /cheering/ })).toBeInTheDocument();
    // a second wrong tap re-announces (new node) and restarts the pulse (new class)
    fireEvent.click(chips[wrong] as HTMLButtonElement);
    expect(turn()).toHaveTextContent('Almost! Look for the glow');
    expect(turn()).not.toBe(first);
    expect(goal).toHaveClass('demo-chip--pulse');
    expect(goal.className).not.toBe(pulse1);
    fireEvent.click(goal);
    expect(turn()).toHaveTextContent('Nailed it!');
    expect(screen.getByRole('img', { name: /smiling/ })).toBeInTheDocument();
    expect(document.querySelector('.demo__sparkle')).not.toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(audio.sfx).toHaveBeenCalledTimes(1);
    // taps after nailing it are ignored
    const nailed = turn();
    fireEvent.click(chips[wrong] as HTMLButtonElement);
    fireEvent.click(goal);
    expect(turn()).toBe(nailed);
    expect(turn()).toHaveTextContent('Nailed it!');
    expect(audio.sfx).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('notes line shows gap labels and marks the learner pick wrong (×)', () => {
    const ex = gen('sharp-flat', 1);
    if (ex.type !== 'choice') throw new Error('choice');
    const wrongIdx = (ex.correct + 1) % ex.options.length;
    const d = demoOf(ex, { type: 'choice', index: wrongIdx });
    mount(d);
    toEnd(d);
    expect(document.querySelectorAll('.demo-gap').length).toBe(d.scene.kind === 'notes' ? (d.scene.gaps ?? []).filter(Boolean).length : -1);
    expect(document.querySelectorAll('.demo-chip--answer').length).toBe(d.answerFocus.length);
    expect(Array.isArray(d.yours)).toBe(true);
    const yours = document.querySelector('.demo-chip--yours') as HTMLElement;
    expect(yours).toHaveTextContent('×');
    expect(yours).toHaveTextContent('Your pick');
  });

  it('fretboard: points lit cumulatively, answer glows, wrong pick ×, your turn on frets', () => {
    const ex = gen('note-on-string');
    if (ex.type !== 'fret-tap') throw new Error('fret-tap');
    const right = ex.accept[0] as FretPos;
    const wrongPos: FretPos = { string: right.string, fret: right.fret === 0 ? 2 : right.fret - 1 };
    const d = demoOf(ex, { type: 'fret-tap', pos: wrongPos });
    mount(d);
    // outside Your turn the board is inert: no tabbable or announced fret buttons
    expect(document.querySelector('.demo-board')).toHaveAttribute('inert');
    expect(screen.queryAllByRole('button', { name: /^String / })).toHaveLength(0);
    const marks = () => document.querySelectorAll('.demo-board .fretboard__mark');
    expect(document.querySelectorAll('.demo-board .fretboard__mark--wrong')).toHaveLength(1);
    const before = marks().length;
    toEnd(d);
    expect(marks().length).toBeGreaterThan(before);
    expect(document.querySelector('.demo-board--glow .fretboard__mark--correct')).not.toBeNull();
    expect(document.querySelector('.fretboard__mark--wrong')).toHaveTextContent('×');
    const target = (d.tapTarget as FretPos[])[0] as FretPos;
    const board = document.querySelector('.demo-board') as HTMLElement;
    fireEvent.click(within(board).getByRole('button', { name: `String ${wrongPos.string}, fret ${wrongPos.fret}` }));
    expect(document.querySelector('.demo__turn')).toHaveTextContent('Almost! Look for the glow');
    expect(document.querySelector('.demo-board--pulse')).not.toBeNull();
    expect(board).not.toHaveAttribute('inert');
    fireEvent.click(within(board).getByRole('button', { name: `String ${target.string}, fret ${target.fret}` }));
    expect(document.querySelector('.demo__turn')).toHaveTextContent('Nailed it!');
  });

  it('scale-position: tapping any one target spot counts', () => {
    const ex = gen('scale-position');
    const d = demoOf(ex);
    mount(d);
    toEnd(d);
    const targets = d.tapTarget as FretPos[];
    const pick = targets[targets.length - 1] as FretPos;
    fireEvent.click(screen.getByRole('button', { name: `String ${pick.string}, fret ${pick.fret}` }));
    expect(document.querySelector('.demo__turn')).toHaveTextContent('Nailed it!');
  });

  it('chord: correct diagram and yours side by side, tones as chips, strum on its step', () => {
    const ex = gen('open-chord-name');
    if (ex.type !== 'choice') throw new Error('choice');
    const d = demoOf(ex, { type: 'choice', index: (ex.correct + 1) % ex.options.length });
    expect(d.scene.kind === 'chord' && d.scene.yours).toBeTruthy();
    const { audio } = mount(d);
    expect(document.querySelectorAll('.demo-chord svg.chord')).toHaveLength(2);
    expect(document.querySelector('.demo-chord__yours')).toHaveTextContent('×');
    expect(document.querySelectorAll('.demo-chord .demo-chip')).toHaveLength(3);
    toEnd(d);
    expect(audio.play).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'chord' }));
    expect(document.querySelector('.demo-chord--strum')).not.toBeNull();
    // no your-turn for a chord scene
    expect(document.querySelector('.demo__turn')).toBeNull();
  });

  it('rhythm: beat boxes fill the bar value by value', () => {
    const ex = gen('rhythm-beats');
    const d = demoOf(ex);
    mount(d);
    expect(document.querySelectorAll('.demo-beat')).toHaveLength(d.scene.kind === 'rhythm' ? d.scene.beatsPerBar : -1);
    expect(document.querySelectorAll('.demo-rhythm__seg--lit')).toHaveLength(1);
    toEnd(d);
    expect(document.querySelectorAll('.demo-rhythm__seg--lit')).toHaveLength(d.scene.kind === 'rhythm' ? d.scene.values.length : -1);
  });
});
