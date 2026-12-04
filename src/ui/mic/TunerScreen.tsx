import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useAudio } from '../../audio/engine';
import { useNoteFormatter } from '../../i18n';
import { STANDARD_TUNING, fromMidi, midi } from '../../theory';
import type { StringNum } from '../../theory';
import type { MicInput } from '../../mic/input';
import { Button } from '../Button';
import {
  type AudioContextFactory,
  type MicFactory,
  type MicModule,
  dropContext,
  errorKey,
  gestureContext,
  loadMic,
  onPageHidden,
  startGestureContext,
} from './micLoader';
import { safePath, withReturn } from '../tools/links';
import './mic.css';
import '../tools/tools.css';

const IN_TUNE_CENTS = 10;
const HOLD_MS = 600; // keep the last reading briefly between plucks
const STRINGS: StringNum[] = [6, 5, 4, 3, 2, 1];

interface Reading { midi: number; cents: number; time: number }

/** Furthest a reading may be from a string's note and still count as tuning that string (semitones). */
const STRING_RANGE = 3;

/** The standard-tuning string closest to the heard note, if one is near: low E and high E stay apart. */
export function stringFor(m: number): StringNum | null {
  let best: StringNum | null = null;
  let gap = Infinity;
  for (const s of STRINGS) {
    const d = Math.abs(midi(STANDARD_TUNING[s]) - m);
    if (d <= STRING_RANGE && d < gap) {
      best = s;
      gap = d;
    }
  }
  return best;
}

export function TunerScreen({ micFactory, createAudioContext = gestureContext }: { micFactory?: MicFactory; createAudioContext?: AudioContextFactory } = {}) {
  const { t } = useTranslation();
  const fmt = useNoteFormatter();
  const audio = useAudio();
  const [params] = useSearchParams();
  const ret = safePath(params.get('return'));
  const [phase, setPhase] = useState<'idle' | 'opening' | 'on' | 'error'>('idle');
  const [error, setError] = useState('');
  const [reading, setReading] = useState<Reading | null>(null);
  const [soundFailed, setSoundFailed] = useState(false);
  const micRef = useRef<MicInput | null>(null);
  const offRef = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  /** Bumped by every start/stop: an open that resolves after a stop (or the page hiding) is released. */
  const gen = useRef(0);

  const stop = () => {
    gen.current++;
    offRef.current?.();
    offRef.current = null;
    micRef.current?.stop();
    micRef.current = null;
    setReading(null);
  };
  useEffect(() => {
    alive.current = true;
    void loadMic().catch(() => undefined); // preload so the tap does not wait for the chunk
    const off = onPageHidden(() => {
      stop();
      setPhase((p) => (p === 'on' || p === 'opening' ? 'idle' : p));
    });
    return () => {
      alive.current = false;
      off();
      stop();
    };
  }, []);

  const start = () => {
    const my = ++gen.current;
    const stale = () => my !== gen.current || !alive.current;
    setPhase('opening');
    // iOS: the AudioContext must be created and resumed here, inside the tap, before any await.
    let ctx = startGestureContext(createAudioContext);
    void (async () => {
      try {
        const mod: MicModule = await loadMic();
        if (stale()) {
          dropContext(ctx);
          return;
        }
        const opts = ctx ? { ctx } : undefined;
        ctx = null; // openMic owns it now (closes it on failure)
        const mic = await (micFactory ?? mod.openMic)(opts);
        if (stale() || document.visibilityState === 'hidden') {
          mic.stop();
          if (!stale()) setPhase('idle');
          return;
        }
        micRef.current = mic;
        const silence = mod.silenceFloor(mod.loadCalibration()?.noiseRms ?? 0);
        offRef.current = mic.frames((f) => {
          const p = f.rms >= silence ? mod.detectPitch(f.samples, f.sampleRate) : null;
          if (p && p.clarity >= mod.NOTE_CLARITY) {
            const m = mod.freqToMidi(p.freq);
            const nearest = Math.round(m);
            setReading({ midi: nearest, cents: (m - nearest) * 100, time: f.time });
          } else {
            setReading((r) => (r && f.time - r.time > HOLD_MS ? null : r));
          }
        });
        setPhase('on');
      } catch (e) {
        dropContext(ctx);
        if (stale()) return;
        setError(errorKey(e));
        setPhase('error');
      }
    })();
  };

  const playRef = async (s: StringNum) => {
    const ok = (await audio.ensureStarted()) && (await audio.play({ type: 'note', note: STANDARD_TUNING[s] }));
    setSoundFailed(!ok);
  };

  const tuning = reading ? stringFor(reading.midi) : null;
  const cents = reading ? Math.max(-50, Math.min(50, Math.round(reading.cents))) : 0;
  const inTune = reading !== null && Math.abs(reading.cents) <= IN_TUNE_CENTS;
  const status = !reading ? t('mic.tuner.listening') : inTune ? `${t('mic.tuner.inTune')} ✓` : reading.cents < 0 ? t('mic.tuner.low') : t('mic.tuner.high');
  const centsText = reading && !inTune ? t('mic.tuner.cents', { value: cents > 0 ? `+${cents}` : `${cents}` }) : '';

  return (
    <section className="tuner">
      <h1>{t('mic.tuner.title')}</h1>

      {phase === 'on' ? (
        <>
          <div className="tuner__note" data-testid={reading ? 'tuner-note' : undefined} aria-live="off">
            {reading ? fmt(fromMidi(reading.midi, 'sharp'), { octave: false }) : '–'}
          </div>
          <div
            className="tuner__meter"
            role="meter"
            aria-label={t('mic.tuner.needle')}
            aria-valuemin={-50}
            aria-valuemax={50}
            aria-valuenow={cents}
            aria-valuetext={t('mic.tuner.cents', { value: cents > 0 ? `+${cents}` : `${cents}` })}
            data-state={!reading ? 'idle' : inTune ? 'good' : 'off'}
          >
            <span className="tuner__zone" aria-hidden="true" />
            <span className="tuner__needle" aria-hidden="true" style={{ left: `${cents + 50}%` }} />
            <span className="tuner__tick tuner__tick--l" aria-hidden="true">♭</span>
            <span className="tuner__tick tuner__tick--r" aria-hidden="true">♯</span>
          </div>
          <p className="tuner__status" data-state={!reading ? 'idle' : inTune ? 'good' : 'off'}>
            <span role="status">{status}</span>
            {centsText && <span className="tuner__cents"> · {centsText}</span>}
          </p>
          <Button variant="secondary" onClick={() => { stop(); setPhase('idle'); }}>{t('mic.tuner.stop')}</Button>
        </>
      ) : (
        <div className="tuner__intro">
          <p>{t('mic.tuner.intro')}</p>
          <p className="mic__privacy">{t('mic.privacy')}</p>
          {phase === 'error' && <p role="alert" className="mic__error">{t(error)}</p>}
          <Button size="lg" disabled={phase === 'opening'} onClick={start}>
            {phase === 'opening' ? t('mic.tuner.opening') : t('mic.tuner.start')}
          </Button>
        </div>
      )}

      <div className="tuner__refs">
        <h2>{t('mic.tuner.refTitle')}</h2>
        <div className="tuner__strings">
          {STRINGS.map((s) => {
            const name = fmt(STANDARD_TUNING[s], { octave: false });
            return (
              <button key={s} type="button" className="tuner__string" data-active={tuning === s || undefined} aria-label={t('mic.tuner.refString', { n: s, note: name })} onClick={() => void playRef(s)}>
                {name}
              </button>
            );
          })}
        </div>
        {soundFailed && <p className="mic__error" role="status">{t('mic.tuner.refFailed')}</p>}
      </div>

      <nav className="toolnav">
        <Link to={ret ?? '/'}><span aria-hidden="true">←{'\u00a0'}</span>{t('tools.back')}</Link>
        <Link to={withReturn('/metronome', ret)}>{t('tools.toMetronome')}</Link>
      </nav>
    </section>
  );
}
