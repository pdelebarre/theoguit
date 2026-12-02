import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
import { createRng } from '../../content/rng';
import { findLesson, findUnit } from '../../content/curriculum';
import { localDay } from '../../game/progress';
import { selectReviewItems } from '../../game/review';
import { appStore, useAppStore } from '../../store/appStore';
import { LessonScreen } from './LessonScreen';
import { buildLessonExercises, buildReviewExercises, buildTestOutExercises } from './runner';
import { lessonSeed } from './seed';

function Empty({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <section>
      <p>{message}</p>
      <Link to="/">{t('screens.backHome')}</Link>
    </section>
  );
}

/** One seed per mount. */
function useSeed(): number {
  const { search } = useLocation();
  const [seed] = useState(() => lessonSeed(search));
  return seed;
}

export function LessonRoute() {
  const { t } = useTranslation();
  const { lessonId = '' } = useParams();
  const seed = useSeed();
  const lesson = findLesson(lessonId);
  // Mic mode as it was when the lesson started: toggling mid-lesson does not rebuild the queue.
  const [micAtStart] = useState(() => appStore.getState().micMode);
  const exercises = useMemo(() => (lesson ? buildLessonExercises(lesson, createRng(seed), { mic: micAtStart }) : []), [lesson, seed, micAtStart]);
  if (!lesson) return <Empty message={t('lesson.notFound')} />;
  return (
    <LessonScreen
      key={lessonId}
      lessonId={lesson.id}
      unitId={lesson.unitId}
      cardKey={lesson.cardKey}
      mode="lesson"
      micCapable={(lesson.micTemplates?.length ?? 0) > 0}
      exercises={exercises}
    />
  );
}

export function ReviewRoute() {
  const { t } = useTranslation();
  const seed = useSeed();
  const progress = useAppStore((s) => s.progress);
  // Snapshot at mount: finishing the review changes progress and must not rebuild the queue.
  const [progressAtStart] = useState(progress);
  const exercises = useMemo(() => {
    const slots = selectReviewItems(progressAtStart, localDay(new Date()), 10);
    return buildReviewExercises(slots, createRng(seed), findLesson);
  }, [progressAtStart, seed]);
  if (exercises.length === 0) return <Empty message={t('lesson.nothingToReview')} />;
  return <LessonScreen lessonId="review" mode="review" exercises={exercises} />;
}

export function TestOutRoute() {
  const { t } = useTranslation();
  const { unitId = '' } = useParams();
  const seed = useSeed();
  const unit = findUnit(unitId);
  const exercises = useMemo(() => (unit ? buildTestOutExercises(unit, createRng(seed)) : []), [unit, seed]);
  if (!unit || exercises.length === 0) return <Empty message={t('lesson.notFound')} />;
  return <LessonScreen key={unitId} lessonId={unit.id} unitId={unit.id} mode="testout" exercises={exercises} />;
}
