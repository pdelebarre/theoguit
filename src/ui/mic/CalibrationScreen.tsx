import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { MicTarget } from '../../content/types';
import type { MicInput } from '../../mic/input';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { type MicFactory, type MicModule, errorKey, loadMic, onPageHidden, safeReturn } from './micLoader';
import './mic.css';

const MEASURE_MS = 1000;
const E_PC = 4;
const STEPS = {
  string: { target: { kind: 'note', pc: E_PC } as MicTarget, limitMs: 5000 },
  chord: { target: { kind: 'chord', pcs: [4, 8, 11] } as MicTarget, limitMs: 8000 },
} as const;
type Step = 'intro' | 'opening' | 'quiet' | 'string' | 'chord' | 'done' | 'error';
const TOTAL = 4;

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
export function CalibrationScreen({ micFactory }: { micFactory?: MicFactory } = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const back = safeReturn(params.get('return'));
  const [step, setStep] = useState<Step>('intro');
  const [error, setError] = useState('');
  const [passed, setPassed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const mod = useRef<MicModule | null>(null);
  const mic = useRef<MicInput | null>(null);
  const noise = useRef(0);

  const release = () => {
    mic.current?.stop();
    mic.current = null;
  };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    void loadMic().catch(() => undefined); // preload so the tap does not wait for the chunk
    const off = onPageHidden(() => {
      release();
      setPassed(false);
      setTimedOut(false);
      setStep((s) => (s === 'done' || s === 'error' ? s : 'intro'));
    });
    return () => {
      alive.current = false;
      off();
      release();
    };
  }, []);

  const allow = async () => {
    setStep('opening');
    try {
      mod.current = await loadMic();
      const m = await (micFactory ?? mod.current.openMic)();
      if (!alive.current) {
        m.stop();
        return;
      }
      mic.current = m;
      setStep('quiet');
    } catch (e) {
      if (!alive.current) return;
      setError(errorKey(e));
      setStep('error');
    }
  };

  const go = (s: Step) => {
    setPassed(false);
    setTimedOut(false);
    setStep(s);
  };

  // Frame handling for the three listening steps.
  useEffect(() => {
    const m = mic.current;
    const lib = mod.current;
    if (!m || !lib || (step !== 'quiet' && step !== 'string' && step !== 'chord')) return;
    let start: number | null = null;
    let finished = false;
    if (step === 'quiet') {
      const levels: number[] = [];
      return m.frames((f) => {
        if (finished) return;
        start ??= f.time;
        levels.push(f.rms);
        if (f.time - start >= MEASURE_MS) {
          finished = true;
          noise.current = median(levels);
          go('string');
        }
      });
    }
    const { target, limitMs } = STEPS[step];
    const detector = lib.createDetector(target, { noiseRms: noise.current });
    return m.frames((f) => {
      if (finished) return;
      start ??= f.time;
      if (detector.push(f).state === 'correct') {
        finished = true;
        setPassed(true);
      } else if (f.time - start >= limitMs) {
        finished = true;
        setTimedOut(true);
      }
    });
  }, [step]);

  const finish = () => {
    release();
    mod.current?.saveCalibration({ noiseRms: noise.current, at: new Date().toISOString() });
    // Came from a lesson's "Guitar in hand" toggle: the restarted lesson mixes in "play it" exercises.
    if (back.startsWith('/lesson/')) appStore.getState().setMicMode(true);
    setStep('done');
  };
  const next = () => (step === 'string' ? go('chord') : finish());
  const n = step === 'quiet' ? 2 : step === 'string' ? 3 : step === 'chord' ? 4 : 1;

  return (
    <section className="calib">
      <h1>{t('mic.setup.title')}</h1>
      {step !== 'done' && step !== 'error' && <p className="calib__step">{t('mic.setup.step', { n, total: TOTAL })}</p>}

      {(step === 'intro' || step === 'opening') && (
        <>
          <p className="mic__privacy">{t('mic.privacy')}</p>
          <Button size="lg" disabled={step === 'opening'} onClick={() => void allow()}>
            {step === 'opening' ? t('mic.setup.opening') : t('mic.setup.allow')}
          </Button>
        </>
      )}

      {step === 'error' && (
        <>
          <p role="alert" className="mic__error">{t(error)}</p>
          <Button size="lg" variant="secondary" onClick={() => navigate(back)}>{t('mic.back')}</Button>
        </>
      )}

      {step === 'quiet' && (
        <>
          <h2>{t('mic.setup.quietTitle')}</h2>
          <p>{t('mic.setup.quietBody')}</p>
          <div className="calib__pulse" aria-hidden="true" />
        </>
      )}

      {(step === 'string' || step === 'chord') && (
        <>
          <h2>{t(`mic.setup.${step}Title`)}</h2>
          <p>{t(`mic.setup.${step}Body`)}</p>
          <p className="calib__result" role="status" data-state={passed ? 'good' : 'idle'}>
            {passed ? `✓ ${t('mic.setup.heard')}` : timedOut ? t('mic.setup.timedOut') : ''}
          </p>
          <div className="calib__actions">
            {passed || timedOut ? (
              <Button size="lg" onClick={next}>{t('mic.setup.next')}</Button>
            ) : (
              <Button size="lg" variant="secondary" onClick={next}>{t('mic.setup.skip')}</Button>
            )}
          </div>
        </>
      )}

      {step === 'done' && (
        <>
          <h2>{t('mic.setup.doneTitle')}</h2>
          <p>{t('mic.setup.doneBody')}</p>
          <Button size="lg" onClick={() => navigate(back)}>{t('mic.setup.done')}</Button>
        </>
      )}
    </section>
  );
}
