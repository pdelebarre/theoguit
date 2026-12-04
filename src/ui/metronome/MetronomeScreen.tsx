import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useAudio } from '../../audio/engine';
import type { MetronomeEngine } from '../../metronome/engine';
import { chordAt, findStyle, parseChord } from '../../metronome/styles';
import { useNoteFormatter } from '../../i18n';
import { parseNote } from '../../theory';
import {
  BPM_MAX,
  BPM_MIN,
  METERS,
  accentOf,
  beatsPerBar,
  clampBpm,
  createTapTempo,
  loadSettings,
  saveSettings,
  tempoName,
  type Accent,
  type Meter,
} from '../../metronome/logic';
import { Button } from '../Button';
import { Mascot } from '../Mascot';
import { onPageHidden } from '../mic/micLoader';
import { SoundSheet } from './SoundSheet';
import { safePath, withReturn } from '../tools/links';
import './metronome.css';
import '../tools/tools.css';

/** Test seam: how the click engine is made. The real one (and Tone) loads only on the first Start. */
export type EngineLoader = () => Promise<MetronomeEngine>;
const defaultLoader: EngineLoader = () => import('../../metronome/engine').then((m) => m.default());

/** Space toggles, except where Space already means something (sliders, fields, buttons). */
const SPACE_OWNERS = 'input, textarea, select, button, [contenteditable=""], [contenteditable="true"], [role="slider"]';

type Phase = 'idle' | 'starting' | 'on' | 'error';

export function MetronomeScreen({ loadEngine = defaultLoader }: { loadEngine?: EngineLoader } = {}) {
  const { t } = useTranslation();
  const audio = useAudio();
  const [params] = useSearchParams();
  const ret = safePath(params.get('return'));
  const fmt = useNoteFormatter();
  const [{ bpm, meter, style: styleId }, setSettings] = useState(() => {
    const saved = loadSettings();
    // A style this version does not know falls back to the click; a known one brings its own meter.
    const known = findStyle(saved.style);
    return known ? { ...saved, meter: known.meter } : { ...saved, style: null };
  });
  const style = findStyle(styleId);
  const [bar, setBar] = useState(0);
  const [picking, setPicking] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [beat, setBeat] = useState<number | null>(null);
  const [pulse, setPulse] = useState<{ n: number; accent: Accent }>({ n: 0, accent: 'weak' });
  const [announce, setAnnounce] = useState('');

  const engineRef = useRef<MetronomeEngine | null>(null);
  const loading = useRef<Promise<MetronomeEngine> | null>(null);
  const offBeat = useRef<(() => void) | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const tap = useRef(createTapTempo());
  const alive = useRef(true);
  /** Bumped by every start/stop: a start still loading when Stop (or hiding) comes gives up. */
  const gen = useRef(0);
  const settingsRef = useRef({ bpm, meter, style });
  settingsRef.current = { bpm, meter, style };

  const name = (b: number) => t(`metronome.tempo.${tempoName(b)}`);
  const running = phase === 'on';

  const clearVisuals = () => {
    for (const id of timers.current) clearTimeout(id);
    timers.current.clear();
    setBeat(null);
    setBar(0);
  };

  /** Visuals follow the audio: each beat lights up when its click is heard, not when it is scheduled. */
  const onBeat = (b: number, accent: Accent, delayMs: number, barNo = 0) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      setBeat(b);
      setBar(barNo);
      setPulse((p) => ({ n: p.n + 1, accent }));
    }, delayMs);
    timers.current.add(id);
  };

  const halt = () => {
    gen.current++;
    engineRef.current?.stop();
    clearVisuals();
  };

  const stop = () => {
    halt();
    setPhase('idle');
    setAnnounce(t('metronome.announce.stopped'));
  };

  const start = () => {
    const my = ++gen.current;
    setPhase('starting');
    // Inside the tap: unlock the app's audio context before any await (iOS).
    void audio.ensureStarted().catch(() => false);
    void (async () => {
      let eng: MetronomeEngine;
      try {
        eng = engineRef.current ?? (await (loading.current ??= loadEngine()));
      } catch {
        loading.current = null;
        if (alive.current && my === gen.current) setPhase('error');
        return;
      }
      if (!alive.current) {
        eng.dispose();
        return;
      }
      engineRef.current = eng;
      if (my !== gen.current) return;
      eng.setBpm(settingsRef.current.bpm);
      eng.setStyle(settingsRef.current.style);
      eng.setMeter(settingsRef.current.meter);
      offBeat.current ??= eng.onBeat(onBeat);
      const ok = await eng.start();
      if (!alive.current) return;
      if (my !== gen.current) {
        if (ok) eng.stop();
        return;
      }
      if (!ok) {
        setPhase('error');
        return;
      }
      setPhase('on');
      setAnnounce(t('metronome.announce.started', { bpm: settingsRef.current.bpm }));
    })();
  };

  const toggle = () => (phase === 'on' || phase === 'starting' ? stop() : start());
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;

  useEffect(() => {
    alive.current = true;
    const offHidden = onPageHidden(() => {
      halt();
      setPhase((p) => (p === 'on' || p === 'starting' ? 'idle' : p));
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(SPACE_OWNERS)) return;
      if (document.querySelector('[aria-modal="true"]')) return; // a dialog (the Tools sheet) is on top

      e.preventDefault(); // no page scroll
      toggleRef.current();
    };
    document.addEventListener('keydown', onKey);
    const pending = timers.current;
    const generation = gen;
    return () => {
      alive.current = false;
      generation.current++;
      offHidden();
      document.removeEventListener('keydown', onKey);
      for (const id of pending) clearTimeout(id);
      pending.clear();
      offBeat.current?.();
      offBeat.current = null;
      engineRef.current?.stop();
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount/unmount only; handlers read refs
  }, []);

  // Running engine follows the controls from its next beat; the device remembers them.
  useEffect(() => {
    engineRef.current?.setBpm(bpm);
    saveSettings({ bpm, meter, style: styleId });
  }, [bpm, meter, styleId]);
  useEffect(() => {
    engineRef.current?.setStyle(style);
    engineRef.current?.setMeter(meter);
  }, [meter, style]);

  const setBpm = (n: number, say: boolean) => {
    const b = clampBpm(n);
    setSettings((s) => ({ ...s, bpm: b }));
    if (say) setAnnounce(t('metronome.announce.tempo', { bpm: b, name: name(b) }));
  };
  const pickSound = (id: string | null) => {
    if (id === styleId) return;
    const next = findStyle(id);
    // A style brings its own meter and a typical tempo; the click keeps what is set.
    setSettings((s) => ({ bpm: next?.bpm ?? s.bpm, meter: next?.meter ?? s.meter, style: next?.id ?? null }));
    clearVisuals();
    setAnnounce(next ? t('metronome.announceStyle', { name: t(`metronome.styles.${next.id}`), bpm: next.bpm, meter: next.meter }) : t('metronome.announceClick'));
  };
  /** A chord symbol in the user's note naming: 'F#m7' → 'F♯m7' or 'Fa♯m7'. */
  const chordName = (symbol: string) => {
    const c = parseChord(symbol);
    return fmt(parseNote(c.root), { octave: false }) + c.suffix;
  };
  const setMeter = (m: Meter) => {
    if (m === meter || style) return;
    setSettings((s) => ({ ...s, meter: m }));
    clearVisuals(); // beats queued under the old meter must not light a dot of the new one
    setAnnounce(t('metronome.announce.meter', { meter: m }));
  };
  const onTap = () => {
    const b = tap.current.tap();
    // Announce only a new tempo: steady tapping would otherwise repeat it on every tap.
    if (b !== null) setBpm(b, b !== bpm);
  };

  const count = beatsPerBar(meter);
  const bob = pulse.n === 0 ? 'off' : pulse.n % 2 ? 'a' : 'b';

  return (
    <section className="metro" data-running={running}>
      <h1>{t('metronome.title')}</h1>

      <div className="metro__stage">
        <div className="metro__plec" data-testid="metro-plec" data-bob={running ? bob : 'off'} data-accent={pulse.accent}>
          <Mascot mood={running ? 'happy' : 'idle'} size={84} />
        </div>
        <div className="metro__dots" aria-hidden="true" data-count={count}>
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className="metro__dot" data-accent={accentOf(meter, i)} data-active={running && beat === i}>
              {i + 1}
            </span>
          ))}
        </div>
        {style && (
          <p className="metro__chords" data-testid="metro-chords">
            <span className="metro__chord-now">
              <span className="metro__chord-label">{t('metronome.chordNow')}</span> {chordName(chordAt(style, running ? bar : 0))}
            </span>
            <span className="metro__chord-next">
              <span className="metro__chord-label">{t('metronome.chordNext')}</span> {chordName(chordAt(style, (running ? bar : 0) + 1))}
            </span>
          </p>
        )}
        <div className="metro__tempo">
          <p className="metro__bpm" data-testid="metro-bpm">
            {/* Drawn, not the ♩ glyph: fallback music fonts render it with a huge advance on phones. */}
            <svg className="metro__note" viewBox="0 0 24 40" aria-hidden="true">
              <ellipse cx="9" cy="32" rx="8" ry="6" transform="rotate(-20 9 32)" />
              <rect x="15" y="2" width="3" height="30" rx="1.5" />
            </svg>
            <span className="sr-only">♩</span> = {bpm}
          </p>
          <p className="metro__name">{name(bpm)}</p>
        </div>
      </div>

      <button type="button" className="metro__sound" aria-haspopup="dialog" aria-expanded={picking} onClick={() => setPicking(true)}>
        <span className="metro__sound-label">{t('metronome.sound')}</span>
        <span className="metro__sound-value">
          <span aria-hidden="true">{style ? style.emoji : '🔔'} </span>
          {style ? t(`metronome.styles.${style.id}`) : t('metronome.click')}
        </span>
        <span aria-hidden="true">▾</span>
      </button>

      <div className="metro__speed">
        <button type="button" className="metro__step" aria-label={t('metronome.slower')} disabled={bpm <= BPM_MIN} onClick={() => setBpm(bpm - 1, true)}>
          <span aria-hidden="true">−</span>
        </button>
        <input
          type="range"
          className="metro__slider"
          min={BPM_MIN}
          max={BPM_MAX}
          step={1}
          value={bpm}
          aria-label={t('metronome.tempoLabel')}
          aria-valuetext={t('metronome.announce.tempo', { bpm, name: name(bpm) })}
          onChange={(e) => setBpm(Number(e.target.value), false)}
        />
        <button type="button" className="metro__step" aria-label={t('metronome.faster')} disabled={bpm >= BPM_MAX} onClick={() => setBpm(bpm + 1, true)}>
          <span aria-hidden="true">+</span>
        </button>
      </div>

      <div className="metro__row">
        <div className="metro__meters" role="group" aria-label={t('metronome.meter')} aria-describedby={style ? 'metro-meter-lock' : undefined}>
          {METERS.map((m) => (
            <button key={m} type="button" className="metro__meter" aria-pressed={m === meter} disabled={!!style && m !== meter} aria-label={t('metronome.meterLabel', { meter: m })} onClick={() => setMeter(m)}>
              {m}
            </button>
          ))}
        </div>
        {style && <p id="metro-meter-lock" className="metro__lock">{t('metronome.meterLocked')}</p>}
        <Button variant="ghost" className="metro__tap" onClick={onTap}>
          <span aria-hidden="true">👆 </span>
          {t('metronome.tap')}
        </Button>
      </div>

      {phase === 'error' && <p role="alert" className="mic__error">{t('metronome.failed')}</p>}

      <Button size="lg" variant={running ? 'secondary' : 'primary'} className="metro__go" onClick={toggle}>
        {phase === 'on' || phase === 'starting' ? t('metronome.stop') : t('metronome.start')}
      </Button>
      <p className="metro__hint">{t('metronome.hint')}</p>

      <p className="sr-only" role="status" aria-live="polite" data-testid="metro-live">{announce}</p>
      {picking && <SoundSheet current={styleId} onPick={pickSound} onClose={() => setPicking(false)} />}

      <nav className="toolnav">
        <Link to={ret ?? '/'}><span aria-hidden="true">←{'\u00a0'}</span>{t('tools.back')}</Link>
        <Link to={withReturn('/tuner', ret)}>{t('tools.toTuner')}</Link>
      </nav>
    </section>
  );
}
