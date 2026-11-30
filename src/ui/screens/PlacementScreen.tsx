import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { checkAnswer } from '../../content/check';
import { PLACEMENT_TEMPLATES, UNITS } from '../../content/curriculum';
import { createRng } from '../../content/rng';
import type { Rng } from '../../content/rng';
import { getTemplate } from '../../content/templates';
import type { Answer, Exercise } from '../../content/types';
import { MAX_QUESTIONS, placementNext, startPlacement } from '../../game/placement';
import type { PlacementState } from '../../game/placement';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { ExerciseView } from '../exercises/ExerciseView';
import { lessonSeed } from '../lesson/seed';
import { Mascot } from '../Mascot';
import { ProgressBar } from '../ProgressBar';
import './onboarding.css';

type Track = 'theory' | 'guitar';

function makeExercise(s: PlacementState, rng: Rng): Exercise {
  const unitId = s.units[s.probe] ?? '';
  const ids = PLACEMENT_TEMPLATES[unitId] ?? [];
  return getTemplate(ids[s.askedAtProbe % ids.length] as string).generate(rng);
}

function PlacementRun({ track }: { track: Track }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const trackUnits = UNITS.filter((u) => u.track === track);
  const rng = useRef<Rng>(createRng(lessonSeed(search)));
  const [state, setState] = useState<PlacementState>(() => startPlacement(trackUnits.map((u) => u.id)));
  const [exercise, setExercise] = useState<Exercise>(() => makeExercise(state, rng.current));
  const [result, setResult] = useState<number | null>(null);

  const answer = (correct: boolean) => {
    const r = placementNext(state, correct);
    if ('done' in r) {
      appStore.getState().applyPlacement(track, r.unitsPassed);
      setResult(r.unitsPassed);
      return;
    }
    setState(r);
    setExercise(makeExercise(r, rng.current));
  };

  const trackName = t(`home.track.${track}`);

  if (result !== null) {
    const unit = trackUnits[result];
    const next = () => {
      if (track === 'theory') {
        navigate('/placement/guitar');
      } else {
        appStore.getState().setSettings({ onboarded: true });
        navigate('/');
      }
    };
    return (
      <section className="placement">
        <Mascot mood="celebrate" size={96} />
        <h1>{t('placement.resultTitle', { track: trackName })}</h1>
        <p>{unit ? t('placement.startAt', { unit: t(unit.titleKey) }) : t('placement.allDone')}</p>
        <Button size="lg" onClick={next}>{track === 'theory' ? t('placement.continue') : t('placement.finish')}</Button>
      </section>
    );
  }

  return (
    <section className="placement">
      <h1>{t('placement.title', { track: trackName })}</h1>
      <div className="placement__top">
        <ProgressBar value={state.asked / MAX_QUESTIONS} label={t('placement.progress')} />
      </div>
      <ExerciseView
        key={`${exercise.id}:${state.asked}`}
        exercise={exercise}
        onSubmit={(a: Answer) => answer(checkAnswer(exercise, a).correct)}
        onContinue={() => undefined}
      />
      <Button variant="secondary" onClick={() => answer(false)}>{t('placement.notSure')}</Button>
    </section>
  );
}

export function PlacementScreen() {
  const { track } = useParams();
  if (track !== 'theory' && track !== 'guitar') return <Navigate to="/" replace />;
  return <PlacementRun key={track} track={track} />;
}
