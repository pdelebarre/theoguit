import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Exercise } from '../../content/types';
import type { DetectState } from '../../mic/detector';
import type { MicInput } from '../../mic/input';
import { useNoteFormatter } from '../../i18n';
import { fromMidi, type PitchClass } from '../../theory';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import type { MicLib } from './micSession';
import './mic.css';

type PlayEx = Extract<Exercise, { type: 'play' }>;

export interface PlayExerciseProps {
  exercise: PlayEx;
  mic: MicInput;
  lib: MicLib;
  onResult: (r: 'correct' | 'override') => void;
  onUseScreen: () => void;
}

const sameState = (a: DetectState, b: DetectState) => JSON.stringify(a) === JSON.stringify(b);

/** Listens for the target on the shared mic. Renders only the listening UI; the prompt is shown by ExerciseView. */
export function PlayExercise({ exercise, mic, lib, onResult, onUseScreen }: PlayExerciseProps) {
  const { t } = useTranslation();
  const fmt = useNoteFormatter();
  const [attempt, setAttempt] = useState(0);
  const [st, setSt] = useState<DetectState>({ state: 'listening' });
  const [missedOnce, setMissedOnce] = useState(false);
  const done = useRef(false);
  const live = useRef(onResult);
  live.current = onResult;

  useEffect(() => {
    setSt({ state: 'listening' });
    const detector = lib.createDetector(exercise.target, { noiseRms: lib.loadCalibration()?.noiseRms ?? 0 });
    let last: DetectState = { state: 'listening' };
    const off = mic.frames((f) => {
      if (done.current) return;
      const next = detector.push(f);
      if (sameState(next, last)) return;
      last = next;
      if (next.state === 'correct') {
        done.current = true;
        off();
        live.current('correct');
        return;
      }
      setSt(next);
      if (next.state !== 'listening') setMissedOnce(true);
    });
    return off;
  }, [attempt, mic, lib, exercise.target]);

  const names = (pcs: PitchClass[]) => pcs.map((pc) => fmt(fromMidi(60 + pc, 'sharp'), { octave: false })).join(', ');
  const status =
    st.state === 'close' ? t('mic.play.close') : st.state === 'timeout' ? t('mic.play.timeout') : t('mic.play.listening');

  const override = () => {
    if (done.current) return;
    done.current = true;
    appStore.getState().recordMicReport({ itemId: exercise.itemId, kind: exercise.target.kind });
    onResult('override');
  };

  return (
    <div className="play" data-state={st.state}>
      <div className="play__status">
        {st.state === 'listening' && <span className="play__pulse" aria-hidden="true" />}
        <span aria-hidden="true">🎸</span>
        <p role="status" aria-live="polite">{status}</p>
      </div>
      {st.state === 'close' && (
        <ul className="play__notes">
          {st.heard.length > 0 && <li data-kind="heard">{t('mic.play.heard', { notes: names(st.heard) })}</li>}
          {st.missing.length > 0 && <li data-kind="missing">{t('mic.play.missing', { notes: names(st.missing) })}</li>}
          {st.extra.length > 0 && <li data-kind="extra">{t('mic.play.extra', { notes: names(st.extra) })}</li>}
        </ul>
      )}
      <div className="play__actions">
        {(st.state === 'close' || st.state === 'timeout') && (
          <Button size="lg" onClick={() => setAttempt((n) => n + 1)}>{t('mic.play.tryAgain')}</Button>
        )}
        <Button variant="secondary" onClick={onUseScreen}>{t('mic.play.useScreen')}</Button>
        {missedOnce && <Button variant="ghost" onClick={override}>{t('mic.play.appWrong')}</Button>}
      </div>
    </div>
  );
}
