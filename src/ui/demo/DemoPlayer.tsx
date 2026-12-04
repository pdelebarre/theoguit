import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FretPos } from '../../theory';
import type { Demo } from '../../content/types';
import { useAudio } from '../../audio/engine';
import { useText } from '../../i18n';
import { Mascot, type MascotMood } from '../Mascot';
import { Button } from '../Button';
import { NotesScene } from './scenes/NotesScene';
import { FretboardScene } from './scenes/FretboardScene';
import { ChordScene } from './scenes/ChordScene';
import { RhythmScene } from './scenes/RhythmScene';
import { isChipTargets, isFretTargets, type SceneTurn, type TurnStatus } from './scenes/types';
import './demo.css';

/** Auto-advance pace; long demos (more than 6 steps) go quicker. */
export const STEP_MS = 700;
export const LONG_STEP_MS = 450;
const LONG_DEMO = 6;
const SPARKS = 12;

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  } catch {
    return false;
  }
}

export interface DemoPlayerProps {
  demo: Demo;
  /** Called once: when the answer step is first reached (no Your turn), or when the Your-turn tap is right. */
  onDone?: () => void;
}

/**
 * "Show me": replays a demo step by step (auto-advance, sound per step), then, when the scene is tappable, asks the
 * learner to tap the answer themselves. Pure practice: reports nothing but `onDone`.
 * Reduced motion: starts on the final step, never auto-advances, lists every step, no sparkle.
 */
export function DemoPlayer({ demo, onDone }: DemoPlayerProps) {
  const { t } = useTranslation();
  const text = useText();
  const audio = useAudio();
  const titleId = useId();
  const [reduced] = useState(prefersReducedMotion);
  const last = demo.steps.length - 1;
  /** `n` counts every step shown (replays included), to re-trigger step animations. */
  const [view, setView] = useState({ i: reduced ? last : 0, n: 0 });
  const [playing, setPlaying] = useState(!reduced);
  /** Your-turn state; `tries` counts wrong taps so each one re-pulses and re-announces. */
  const [turn, setTurn] = useState<{ status: TurnStatus; tries: number }>({ status: 'idle', tries: 0 });
  const turnRef = useRef(turn.status);
  turnRef.current = turn.status;

  const audioRef = useRef(audio);
  audioRef.current = audio;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // Playback reads the demo through a ref: a parent re-render with a new-but-equal demo must not restart the timer.
  // To start over with another demo, render `<DemoPlayer key={…} demo={…} />`.
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const doneRef = useRef(false);
  const startedRef = useRef(false);

  const sound = useCallback(
    (i: number) => {
      const cue = demoRef.current.steps[i]?.sound;
      if (cue) void audioRef.current.play(cue).catch(() => false);
    },
    [],
  );

  const show = useCallback(
    (i: number) => {
      setView((v) => ({ i, n: v.n + 1 }));
      setTurn({ status: 'idle', tries: 0 });
      sound(i);
    },
    [sound],
  );

  // The Show me tap mounted us: sound the first step shown (once, even under StrictMode's double effects).
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    sound(reduced ? last : 0);
  }, [sound, reduced, last]);

  const auto = playing && !reduced && view.i < last;
  useEffect(() => {
    if (!auto) return undefined;
    const id = setTimeout(() => {
      if (view.i + 1 >= last) setPlaying(false);
      show(view.i + 1);
    }, demo.steps.length > LONG_DEMO ? LONG_STEP_MS : STEP_MS);
    return () => clearTimeout(id);
  }, [auto, view, last, show, demo.steps.length]);

  const final = view.i === last;
  const tappable = (demo.tapTarget?.length ?? 0) > 0;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current?.();
  }, []);
  useEffect(() => {
    if (final && !tappable) finish();
  }, [final, tappable, finish]);

  const answer = useCallback(
    (right: boolean) => {
      if (turnRef.current === 'right') return; // nailed: further taps do nothing
      turnRef.current = right ? 'right' : 'wrong';
      setTurn((tu) => (right ? { status: 'right', tries: tu.tries } : { status: 'wrong', tries: tu.tries + 1 }));
      if (right) {
        audioRef.current.sfx('correct');
        finish();
      }
    },
    [finish],
  );

  const sceneTurn: SceneTurn | undefined = useMemo(
    () =>
      final && tappable
        ? {
            status: turn.status,
            tries: turn.tries,
            onChip: (i: number) => answer(isChipTargets(demo.tapTarget) && demo.tapTarget.includes(i)),
            onFret: (p: FretPos) =>
              answer(isFretTargets(demo.tapTarget) && demo.tapTarget.some((q) => q.string === p.string && q.fret === p.fret)),
          }
        : undefined,
    [final, tappable, turn, answer, demo.tapTarget],
  );

  const lit = useMemo(() => {
    const s = new Set<number>();
    demo.steps.slice(0, view.i + 1).forEach((st) => st.focus.forEach((f) => s.add(f)));
    return s;
  }, [demo, view.i]);

  const step = demo.steps[view.i];
  const common = {
    lit,
    final,
    answerFocus: demo.answerFocus,
    yours: demo.yours,
    tapTarget: demo.tapTarget,
    turn: sceneTurn,
    beat: view.n,
    strum: step?.sound?.type === 'chord',
  };

  const togglePlay = () => {
    if (auto) {
      setPlaying(false);
      return;
    }
    if (reduced) {
      show(final ? 0 : view.i + 1); // no auto-advance: Play steps once
      return;
    }
    setPlaying(true);
    if (final) show(0);
  };
  const go = (i: number) => {
    setPlaying(false);
    show(Math.max(0, Math.min(last, i)));
  };
  const replay = () => {
    setPlaying(!reduced);
    show(0);
  };

  const status = turn.status;
  const mood: MascotMood = status === 'right' ? 'happy' : status === 'wrong' ? 'encourage' : final ? 'celebrate' : 'thinking';
  const turnMsg = !final || !tappable ? '' : status === 'right' ? t('demo.player.nailed') : status === 'wrong' ? t('demo.player.almost') : t('demo.player.yourTurn');
  const sparkle = !reduced && final && status !== 'wrong';

  return (
    <section className={`demo${reduced ? ' demo--still' : ''}`} aria-labelledby={titleId}>
      <h3 id={titleId} className="demo__title" tabIndex={-1}>
        <span aria-hidden="true">▶ </span>
        {t('demo.player.title')}
      </h3>
      <div className="demo__top">
        <Mascot mood={mood} size={64} className="demo__mascot" />
        {/* One live region: the final caption, then the Your-turn prompt (re-keyed per try so it is re-announced). */}
        <p className="demo__caption" aria-live="polite">
          <span className="demo__line">{step?.caption ? text(step.caption) : ''}</span>
          {turnMsg && (
            <span key={`${status}-${turn.tries}`} className={`demo__turn${status !== 'idle' ? ` demo__turn--${status}` : ''}`}>
              {' '}
              {turnMsg}
            </span>
          )}
        </p>
      </div>
      <div className="demo__stage">
        {demo.scene.kind === 'notes' && <NotesScene scene={demo.scene} {...common} />}
        {demo.scene.kind === 'fretboard' && <FretboardScene scene={demo.scene} {...common} />}
        {demo.scene.kind === 'chord' && <ChordScene scene={demo.scene} {...common} />}
        {demo.scene.kind === 'rhythm' && <RhythmScene scene={demo.scene} {...common} />}
        {sparkle && (
          <div key={`${view.n}-${status}`} className="demo__sparkle" aria-hidden="true">
            {Array.from({ length: SPARKS }, (_, k) => (
              <span key={k} className="demo__spark" style={{ ['--a' as string]: `${(360 / SPARKS) * k}deg`, ['--k' as string]: k % 4 }} />
            ))}
          </div>
        )}
      </div>
      <div className="demo__controls" role="group" aria-label={t('demo.player.controls')}>
        <Button variant="primary" className="demo__ctrl demo__ctrl--play" aria-label={t(auto ? 'demo.player.pause' : 'demo.player.play')} onClick={togglePlay}>
          <span aria-hidden="true">{auto ? '⏸' : '▶'}</span>
        </Button>
        <Button variant="ghost" className="demo__ctrl" aria-label={t('demo.player.prev')} disabled={view.i === 0} onClick={() => go(view.i - 1)}>
          <span aria-hidden="true">⏮</span>
        </Button>
        <Button variant="ghost" className="demo__ctrl" aria-label={t('demo.player.next')} disabled={final} onClick={() => go(view.i + 1)}>
          <span aria-hidden="true">⏭</span>
        </Button>
        <Button variant="ghost" className="demo__ctrl" aria-label={t('demo.player.replay')} onClick={replay}>
          <span aria-hidden="true">↺</span>
        </Button>
        <span className="demo__count" aria-hidden="true">
          {view.i + 1}/{demo.steps.length}
        </span>
      </div>
      {reduced && (
        <ol className="demo__steps" aria-label={t('demo.player.steps')}>
          {demo.steps.flatMap((s, i) => (s.caption ? [<li key={i}>{text(s.caption)}</li>] : []))}
        </ol>
      )}
    </section>
  );
}

export default DemoPlayer;
