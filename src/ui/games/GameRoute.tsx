import { lazy, Suspense } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { MODES, RANGES, rangeUnlocked, type Mode, type Range } from '../../games/pools';
import { useAppStore } from '../../store/appStore';

/** Lazy: the game screen, its timers and the mic code stay out of the entry chunk. */
const GameScreen = lazy(() => import('./GameScreen').then((m) => ({ default: m.GameScreen })));

/** `/games/:mode?range=…`: an unknown game or a range not unlocked yet goes back to the hub. */
export function GameRoute() {
  const { mode } = useParams();
  const [params] = useSearchParams();
  const range = params.get('range');
  const skills = useAppStore((s) => s.progress.skills);
  if (!MODES.includes(mode as Mode) || !RANGES.includes(range as Range) || !rangeUnlocked(range as Range, skills)) {
    return <Navigate to="/games" replace />;
  }
  return (
    <Suspense fallback={null}>
      <GameScreen key={`${mode}:${range}`} mode={mode as Mode} range={range as Range} />
    </Suspense>
  );
}
