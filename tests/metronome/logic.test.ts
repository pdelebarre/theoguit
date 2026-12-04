import { describe, it, expect } from 'vitest';
import {
  BPM_MAX,
  BPM_MIN,
  accentOf,
  beatsPerBar,
  clampBpm,
  createTapTempo,
  loadSettings,
  saveSettings,
  tempoName,
  type Meter,
} from '../../src/metronome/logic';

function memoryStorage(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

function throwingStorage(): Storage {
  const boom = () => {
    throw new Error('SecurityError');
  };
  return { length: 0, clear: boom, getItem: boom, key: boom, removeItem: boom, setItem: boom };
}

describe('clampBpm', () => {
  it('rounds and clamps to 40..240', () => {
    expect(BPM_MIN).toBe(40);
    expect(BPM_MAX).toBe(240);
    expect(clampBpm(96)).toBe(96);
    expect(clampBpm(96.4)).toBe(96);
    expect(clampBpm(96.6)).toBe(97);
    expect(clampBpm(10)).toBe(40);
    expect(clampBpm(1000)).toBe(240);
    expect(clampBpm(-5)).toBe(40);
  });

  it('non-finite input falls back to a safe value', () => {
    expect(clampBpm(Number.NaN)).toBe(96);
    expect(clampBpm(Number.POSITIVE_INFINITY)).toBe(240);
    expect(clampBpm(Number.NEGATIVE_INFINITY)).toBe(40);
  });
});

describe('tempoName', () => {
  it.each([
    [40, 'largo'],
    [59, 'largo'],
    [60, 'adagio'],
    [75, 'adagio'],
    [76, 'andante'],
    [107, 'andante'],
    [108, 'moderato'],
    [119, 'moderato'],
    [120, 'allegro'],
    [167, 'allegro'],
    [168, 'presto'],
    [240, 'presto'],
  ])('%i BPM is %s', (bpm, name) => {
    expect(tempoName(bpm)).toBe(name);
  });
});

describe('meters and accents', () => {
  it('beatsPerBar', () => {
    expect(beatsPerBar('2/4')).toBe(2);
    expect(beatsPerBar('3/4')).toBe(3);
    expect(beatsPerBar('4/4')).toBe(4);
    expect(beatsPerBar('6/8')).toBe(6);
  });

  it('beat 0 is strong, others weak; 6/8 beat 3 is medium', () => {
    const all: Meter[] = ['2/4', '3/4', '4/4', '6/8'];
    for (const m of all) {
      const accents = Array.from({ length: beatsPerBar(m) }, (_, i) => accentOf(m, i));
      expect(accents[0]).toBe('strong');
      const expected = accents.map((_, i) => (i === 0 ? 'strong' : m === '6/8' && i === 3 ? 'medium' : 'weak'));
      expect(accents).toEqual(expected);
    }
  });
});

describe('tap tempo', () => {
  function tapper() {
    let t = 1000;
    const tt = createTapTempo(() => t);
    return {
      tapAt(dt: number) {
        t += dt;
        return tt.tap();
      },
      tt,
    };
  }

  it('one tap gives no bpm; two taps give the interval as bpm', () => {
    const { tapAt } = tapper();
    expect(tapAt(0)).toBeNull();
    expect(tapAt(500)).toBe(120);
  });

  it('averages the last up to 4 intervals', () => {
    const { tapAt } = tapper();
    tapAt(0);
    // first interval is old and must fall out of the window
    tapAt(700); // ~86 bpm
    tapAt(600);
    tapAt(600);
    tapAt(600);
    expect(tapAt(600)).toBe(100); // last 4 intervals = 600 ms
  });

  it('averages slightly uneven taps', () => {
    const { tapAt } = tapper();
    tapAt(0);
    tapAt(480);
    tapAt(520);
    expect(tapAt(500)).toBe(120);
  });

  it('a pause longer than 2 s starts over', () => {
    const { tapAt } = tapper();
    tapAt(0);
    expect(tapAt(500)).toBe(120);
    expect(tapAt(2500)).toBeNull();
    expect(tapAt(1000)).toBe(60);
  });

  it('an erratic tap starts a new run instead of averaging into a silly bpm', () => {
    const { tapAt } = tapper();
    tapAt(0);
    tapAt(500);
    tapAt(500);
    // sudden much faster tap: the new run starts from the previous tap
    expect(tapAt(150)).toBe(240); // 400 bpm clamped
    expect(tapAt(160)).toBe(240);
    // sudden slow tap after fast ones: new run, not an average of both
    expect(tapAt(1200)).toBe(50);
  });

  it('clamps very slow and very fast taps', () => {
    const slow = tapper();
    slow.tapAt(0);
    expect(slow.tapAt(1900)).toBe(40); // 31.6 bpm → 40
    const fast = tapper();
    fast.tapAt(0);
    expect(fast.tapAt(100)).toBe(240);
  });

  it('reset forgets earlier taps', () => {
    const { tapAt, tt } = tapper();
    tapAt(0);
    tapAt(500);
    tt.reset();
    expect(tapAt(500)).toBeNull();
  });

  it('defaults to a real clock', () => {
    const tt = createTapTempo();
    expect(tt.tap()).toBeNull();
  });
});

describe('settings persistence', () => {
  it('defaults when nothing is stored', () => {
    expect(loadSettings(memoryStorage())).toEqual({ bpm: 96, meter: '4/4', style: null });
  });

  it('remembers the backing-track style; junk style values are dropped', () => {
    const s = memoryStorage();
    saveSettings({ bpm: 92, meter: '4/4', style: 'blues' }, s);
    expect(loadSettings(s)).toEqual({ bpm: 92, meter: '4/4', style: 'blues' });
    const raw = (v: unknown) => memoryStorage({ 'theoguit.metronome': JSON.stringify({ bpm: 90, meter: '4/4', style: v }) });
    for (const bad of [42, '', 'Rock!', '<script>', 'x'.repeat(30), null]) expect(loadSettings(raw(bad)).style).toBeNull();
  });

  it('round-trips', () => {
    const s = memoryStorage();
    saveSettings({ bpm: 132, meter: '6/8', style: null }, s);
    expect(loadSettings(s)).toEqual({ bpm: 132, meter: '6/8', style: null });
  });

  it('corrupt JSON gives defaults', () => {
    expect(loadSettings(memoryStorage({ 'theoguit.metronome': '{oops' }))).toEqual({ bpm: 96, meter: '4/4', style: null });
  });

  it('wrong shapes give defaults per field; bpm is clamped', () => {
    const s = (v: unknown) => memoryStorage({ 'theoguit.metronome': JSON.stringify(v) });
    expect(loadSettings(s(null))).toEqual({ bpm: 96, meter: '4/4', style: null });
    expect(loadSettings(s([1, 2]))).toEqual({ bpm: 96, meter: '4/4', style: null });
    expect(loadSettings(s({ bpm: 'fast', meter: '5/4' }))).toEqual({ bpm: 96, meter: '4/4', style: null });
    expect(loadSettings(s({ bpm: 999, meter: '3/4' }))).toEqual({ bpm: 240, meter: '3/4', style: null });
  });

  it('throwing storage: load gives defaults, save does not throw', () => {
    const s = throwingStorage();
    expect(loadSettings(s)).toEqual({ bpm: 96, meter: '4/4', style: null });
    expect(() => saveSettings({ bpm: 100, meter: '3/4', style: null }, s)).not.toThrow();
  });

  it('defaults to localStorage', () => {
    localStorage.clear();
    saveSettings({ bpm: 70, meter: '2/4', style: null });
    expect(loadSettings()).toEqual({ bpm: 70, meter: '2/4', style: null });
    localStorage.clear();
  });
});
