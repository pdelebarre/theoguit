// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { MicTarget } from '../../src/content/types';
import {
  CHORD_HOLD_MS,
  CLOSE_AFTER_MS,
  NOTE_HOLD_MS,
  createDetector,
  type DetectState,
  type Frame,
  SILENCE_MIN,
  TIMEOUT_MS,
} from '../../src/mic/detector';
import { chordNotes, OPEN_CHORDS, parseNote, pitchClass, type ChordQuality, type PitchClass } from '../../src/theory';
import { buildFrame } from '../../src/mic/frame';
import { framesOf, resample } from './frames';
import { fixture } from './wav';

const CALIB = { noiseRms: 0.001 };

function run(target: MicTarget, frames: Frame[], calib = CALIB): DetectState[] {
  const d = createDetector(target, calib);
  return frames.map((f) => d.push(f));
}
const last = (states: DetectState[]): DetectState => states[states.length - 1]!;
const everCorrect = (states: DetectState[]): boolean => states.some((s) => s.state === 'correct');

const pc = (name: string): PitchClass => pitchClass(parseNote(name));
const note = (name: string): MicTarget => ({ kind: 'note', pc: pc(name) });
const chord = (root: string, q: Exclude<ChordQuality, '5'>): MicTarget => ({
  kind: 'chord',
  pcs: chordNotes(parseNote(root), q).map(pitchClass),
});
const power = (root: string): MicTarget => {
  const [r, f] = chordNotes(parseNote(root), '5').map(pitchClass);
  return { kind: 'power', pcs: [r!, f!] };
};

const OPEN_CHORD_TARGETS: MicTarget[] = (Object.keys(OPEN_CHORDS) as (keyof typeof OPEN_CHORDS)[]).map((name) =>
  name.endsWith('m') ? chord(name.slice(0, -1), 'min') : chord(name, 'maj'),
);
const NOTE_TARGETS: MicTarget[] = Array.from({ length: 12 }, (_, p) => ({ kind: 'note', pc: p }));
const POWER_TARGETS: MicTarget[] = Array.from({ length: 12 }, (_, p) => ({ kind: 'power', pcs: [p, (p + 7) % 12] }));
const ALL_TARGETS = [...NOTE_TARGETS, ...OPEN_CHORD_TARGETS, ...POWER_TARGETS];

describe('note targets', () => {
  it.each(['E2', 'A2', 'G3', 'B3', 'C4', 'E4'])('%s fixture is correct for its pitch class only', (name) => {
    const frames = framesOf(fixture(`note-${name}`));
    expect(last(run(note(name), frames)).state).toBe('correct');
    for (const delta of [1, 11]) {
      const neighbour: MicTarget = { kind: 'note', pc: (pc(name) + delta) % 12 };
      expect(everCorrect(run(neighbour, frames))).toBe(false);
    }
  });
});

describe('chord targets', () => {
  it.each([
    ['C', chord('C', 'maj')],
    ['G', chord('G', 'maj')],
    ['Am', chord('A', 'min')],
    ['E', chord('E', 'maj')],
  ] as const)('%s fixture is correct for its chord', (name, target) => {
    expect(last(run(target, framesOf(fixture(`chord-${name}`)))).state).toBe('correct');
  });

  it.each([
    ['C', chord('C', 'maj')],
    ['G', chord('G', 'maj')],
    ['Am', chord('A', 'min')],
    ['E', chord('E', 'maj')],
  ] as const)('%s fixture is not correct for any other open chord', (name, target) => {
    const frames = framesOf(fixture(`chord-${name}`));
    for (const other of OPEN_CHORD_TARGETS) {
      if (other.kind === 'chord' && target.kind === 'chord' && other.pcs.join() === target.pcs.join()) continue;
      expect(everCorrect(run(other, frames)), JSON.stringify(other)).toBe(false);
    }
  });

  it('C fixture with target E major is close, with G# missing', () => {
    const states = run(chord('E', 'maj'), framesOf(fixture('chord-C')));
    expect(everCorrect(states)).toBe(false);
    const s = last(states);
    expect(s.state).toBe('close');
    if (s.state !== 'close') return;
    expect(s.missing).toContain(pc('G#'));
    expect(s.heard).toContain(pc('E'));
  });

  it('reports close only after sustained sound', () => {
    const frames = framesOf(fixture('chord-C'));
    const states = run(chord('E', 'maj'), frames);
    const first = states.findIndex((s) => s.state === 'close');
    expect(first).toBeGreaterThan(0);
    expect(frames[first]!.time - frames[0]!.time).toBeGreaterThanOrEqual(CLOSE_AFTER_MS - 100);
  });

  it('a correct chord after a close one still becomes correct', () => {
    const wrong = framesOf(fixture('chord-C'));
    const right = framesOf(fixture('chord-E')).map((f) => ({ ...f, time: f.time + 2500 }));
    const states = run(chord('E', 'maj'), [...wrong, ...right]);
    expect(states[wrong.length - 1]!.state).toBe('close');
    expect(last(states).state).toBe('correct');
  });

  it('E chord with noise at -25 dBFS is still correct', () => {
    expect(last(run(chord('E', 'maj'), framesOf(fixture('chord-E-noise')))).state).toBe('correct');
  });

  it('needs the chord held for CHORD_HOLD_MS', () => {
    const frames = framesOf(fixture('chord-G'));
    const states = run(chord('G', 'maj'), frames);
    const first = states.findIndex((s) => s.state === 'correct');
    expect(first).toBeGreaterThan(0);
    // frames before the first correct must cover at least the hold time of sounding audio
    expect(frames[first]!.time - frames[0]!.time).toBeGreaterThanOrEqual(CHORD_HOLD_MS);
  });
});

describe('power chord targets', () => {
  it.each([
    ['A5', power('A')],
    ['E5', power('E')],
  ] as const)('%s fixture is correct', (name, target) => {
    expect(last(run(target, framesOf(fixture(`power-${name}`)))).state).toBe('correct');
  });

  it.each(['E2', 'A2', 'G3', 'B3', 'C4', 'E4'])('a lone %s string is never a power chord', (name) => {
    const frames = framesOf(fixture(`note-${name}`));
    for (const target of POWER_TARGETS) expect(everCorrect(run(target, frames)), JSON.stringify(target)).toBe(false);
  });

  it('a lone string gives close with the fifth missing', () => {
    const s = last(run(power('E'), framesOf(fixture('note-E2'))));
    expect(s).toEqual({ state: 'close', heard: [pc('E')], missing: [pc('B')] });
  });

  it('A5 fixture is not correct for E5 and vice versa', () => {
    expect(everCorrect(run(power('E'), framesOf(fixture('power-A5'))))).toBe(false);
    expect(everCorrect(run(power('A'), framesOf(fixture('power-E5'))))).toBe(false);
  });
});

describe('silence and noise (Review Focus 4)', () => {
  const span = TIMEOUT_MS + 500;

  it.each(['silence', 'noise'])('%s is never correct for any target and times out at 10 s', (name) => {
    const frames = framesOf(fixture(name), span);
    for (const target of ALL_TARGETS) {
      const states = run(target, frames);
      expect(everCorrect(states), JSON.stringify(target)).toBe(false);
      const t = states.findIndex((s) => s.state === 'timeout');
      expect(t, JSON.stringify(target)).toBeGreaterThan(0);
      expect(frames[t]!.time - frames[0]!.time).toBeGreaterThanOrEqual(TIMEOUT_MS);
      expect(frames[t - 1]!.time - frames[0]!.time).toBeLessThan(TIMEOUT_MS);
      expect(states.slice(t).every((s) => s.state === 'timeout')).toBe(true);
    }
  });

  it('silence stays listening (never close) until the timeout', () => {
    const states = run(chord('E', 'maj'), framesOf(fixture('silence'), span));
    const t = states.findIndex((s) => s.state === 'timeout');
    expect(states.slice(0, t).every((s) => s.state === 'listening')).toBe(true);
  });

  it('treats frames under the calibrated noise floor as silence', () => {
    const frames = framesOf(fixture('chord-E'));
    const loud = Math.max(...frames.map((f) => f.rms));
    expect(loud).toBeGreaterThan(SILENCE_MIN);
    const states = run(chord('E', 'maj'), frames, { noiseRms: loud });
    expect(states.every((s) => s.state === 'listening')).toBe(true);
  });
});

describe('latching', () => {
  it('stays correct once correct', () => {
    const frames = [...framesOf(fixture('chord-E')), ...framesOf(fixture('silence')).map((f) => ({ ...f, time: f.time + 2500 }))];
    const states = run(chord('E', 'maj'), frames);
    const first = states.findIndex((s) => s.state === 'correct');
    expect(first).toBeGreaterThan(0);
    expect(states.slice(first).every((s) => s.state === 'correct')).toBe(true);
  });
});

describe('device capture rates (frames built from 48 kHz and 44.1 kHz input)', () => {
  describe.each([48000, 44100])('%i Hz', (rate) => {
    const at = (name: string, durationMs?: number): Frame[] => framesOf(resample(fixture(name), rate), durationMs);

    it.each([
      ['chord-C', chord('C', 'maj')],
      ['chord-G', chord('G', 'maj')],
      ['chord-Am', chord('A', 'min')],
      ['chord-E', chord('E', 'maj')],
      ['chord-E-noise', chord('E', 'maj')],
      ['power-A5', power('A')],
      ['power-E5', power('E')],
      ['note-E2', note('E2')],
      ['note-C4', note('C4')],
    ] as const)('%s is correct', (name, target) => {
      expect(last(run(target, at(name))).state).toBe('correct');
    });

    it('C chord is not correct for E major', () => {
      expect(everCorrect(run(chord('E', 'maj'), at('chord-C')))).toBe(false);
    });

    it.each(['silence', 'noise'])('%s is never correct for any target', (name) => {
      const frames = at(name, 5000);
      for (const target of ALL_TARGETS) expect(everCorrect(run(target, frames)), JSON.stringify(target)).toBe(false);
    });
  });
});

describe('state machine (synthetic frames)', () => {
  const sine = (hz: number): Float32Array => Float32Array.from({ length: 4096 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / 16000));
  const A = buildFrame(sine(220), 16000, 0); // matches note A
  const WRONG = buildFrame(sine(233.08), 16000, 0); // A#
  const QUIET = buildFrame(new Float32Array(4096), 16000, 0);
  const seq = (...parts: [Frame, number][]): Frame[] => {
    const out: Frame[] = [];
    for (const [f, n] of parts) for (let i = 0; i < n; i++) out.push({ ...f, time: out.length * 50 });
    return out;
  };
  const firstCorrect = (states: DetectState[]): number => states.findIndex((s) => s.state === 'correct');

  it('becomes correct exactly when the hold time is reached', () => {
    const frames = seq([A, 20]);
    const i = firstCorrect(run(note('A'), frames));
    expect(frames[i]!.time).toBe(NOTE_HOLD_MS);
  });

  it('one bad frame breaks the streak and restarts the hold', () => {
    const frames = seq([A, 6], [WRONG, 1], [A, 20]); // matches at 0..250, wrong at 300, matches from 350
    const i = firstCorrect(run(note('A'), frames));
    expect(frames[i]!.time).toBe(350 + NOTE_HOLD_MS);
  });

  it('a silent gap breaks the streak and restarts the hold', () => {
    const frames = seq([A, 6], [QUIET, 2], [A, 20]); // matches from 400 again
    const i = firstCorrect(run(note('A'), frames));
    expect(frames[i]!.time).toBe(400 + NOTE_HOLD_MS);
  });

  it('times out while a wrong sound keeps playing', () => {
    const frames = seq([WRONG, 220]);
    const states = run(note('A'), frames);
    const t = states.findIndex((s) => s.state === 'timeout');
    expect(frames[t]!.time).toBe(TIMEOUT_MS);
    expect(states[t - 1]).toEqual({ state: 'close', heard: [pc('A#')], missing: [pc('A')] });
    expect(everCorrect(states)).toBe(false);
  });

  it('never reports close with nothing missing', () => {
    // wrong for 1.5 s, then the right note: the matching frames before the hold must not turn close into missing: []
    const states = run(note('A'), seq([WRONG, 32], [A, 20]));
    for (const s of states) if (s.state === 'close') expect(s.missing).toEqual([pc('A')]);
    expect(last(states).state).toBe('correct');
  });
});
