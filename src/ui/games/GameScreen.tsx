import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAudio } from '../../audio/engine';
import { createRng } from '../../content/rng';
import type { Answer, Exercise } from '../../content/types';
import { hintFor } from '../../content/help';
import { localDay } from '../../game/progress';
import { COACH_LEN, answer, comboOf, createGame, fix, pause, resume, tick, timeLeft, type GameState } from '../../games/game';
import { roundKinds, type Input, type Mode, type Range } from '../../games/pools';
import { grantGameXp, readBest, saveIfBest } from '../../games/scores';
import { useNoteFormatter, useText } from '../../i18n';
import { appStore, useAppStore } from '../../store/appStore';
import { noteAt, samePos, type FretPos, type Note, type StringNum } from '../../theory';
import { ConfirmDialog } from '../ConfirmDialog';
import { Button } from '../Button';
import { Mascot } from '../Mascot';
import { E2E, correctAnswerFor } from '../e2eHook';
import { OptionContent, PromptView } from '../exercises/PromptView';
import { Fretboard, type FretMark } from '../fretboard/Fretboard';
import { MicProvider, useMicSession, type MicProviderProps } from '../mic/micSession';
import { GameEnd, type GameOutcome } from './GameEnd';
import { GameMic } from './GameMic';
import '../exercises/exercises.css';
import './games.css';

/** How long the right / wrong flash stays before the next question. */
export const RIGHT_MS = 400;
export const WRONG_MS = 900;
const TICK_MS = 100;

/** The fret a question is about (item ids are `note-on-string:<string>:<fret>`). */
export function posOfItem(itemId: string): FretPos {
  const [, s, f] = itemId.split(':');
  return { string: Number(s) as StringNum, fret: Number(f) };
}

function isRight(ex: Exercise, a: Answer): boolean {
  if (ex.type === 'fret-tap' && a.type === 'fret-tap') return ex.accept.some((p) => samePos(p, a.pos));
  if (ex.type === 'choice' && a.type === 'choice') return a.index === ex.correct;
  return false;
}

/** The note to play for an answer: the tapped fret when right, else the right fret nearest to it. */
function soundPos(ex: Exercise, a: Answer, right: boolean): FretPos {
  if (ex.type === 'fret-tap' && a.type === 'fret-tap') {
    if (right) return a.pos;
    return [...ex.accept].sort((x, y) => Math.abs(x.fret - a.pos.fret) - Math.abs(y.fret - a.pos.fret))[0] ?? posOfItem(ex.itemId);
  }
  return posOfItem(ex.itemId);
}

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

interface Flash {
  result: 'right' | 'wrong';
  question: Exercise;
  answer: Answer | null;
}

export interface GameScreenProps {
  mode: Mode;
  range: Range;
  /** Test seams for the mic session. */
  mic?: Omit<MicProviderProps, 'children'>;
}

/** One note game: a ready screen, fast questions answered by tap or on the guitar, then the end screen. */
export function GameScreen({ mic, ...props }: GameScreenProps) {
  return (
    <MicProvider {...mic}>
      <GameBody {...props} />
    </MicProvider>
  );
}

function GameBody({ mode, range }: Omit<GameScreenProps, 'mic'>) {
  const { t } = useTranslation();
  const text = useText();
  const fmt = useNoteFormatter();
  const audio = useAudio();
  const navigate = useNavigate();
  const skills = useAppStore((s) => s.progress.skills);
  const micMode = useAppStore((s) => s.micMode);
  const rng = useMemo(() => createRng(Date.now()), []);

  const [phase, setPhase] = useState<'ready' | 'play' | 'end'>('ready');
  const session = useMicSession();
  const [input, setInput] = useState<Input>(micMode ? 'mic' : 'tap');
  const [micNotice, setMicNotice] = useState(false);
  const [tries, setTries] = useState(0);
  const [game, setGame] = useState<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const flashRef = useRef<Flash | null>(null);
  const [now, setNow] = useState(Date.now());
  const [penalty, setPenalty] = useState(0);
  const [quitting, setQuitting] = useState(false);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);
  const finished = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = useCallback((s: GameState) => {
    gameRef.current = s;
    setGame(s);
  }, []);
  const showFlash = (f: Flash | null) => {
    flashRef.current = f;
    setFlash(f);
  };

  /** Ends the game once: saves the best (complete games only), grants capped XP, records Coaching taps. */
  const finish = useCallback(
    (s: GameState, complete: boolean) => {
      if (finished.current) return;
      finished.current = true;
      const day = localDay(new Date());
      const value = mode === 'score' ? s.score : s.right;
      const key = `${mode}:${range}:${s.input}` as const;
      const before = readBest(key)?.score ?? 0;
      const newBest = complete && saveIfBest(key, value, day);
      const right = s.results.filter((r) => r.firstTry).length;
      const xp = grantGameXp(right, day);
      // Coaching tap answers only: a guitar answer does not say which fret was played.
      const records = mode === 'coach' ? s.results.filter((r) => r.input === 'tap').map((r) => ({ itemId: r.itemId, skillId: r.skillId, firstTry: r.firstTry })) : [];
      appStore.getState().finishGame({ records, xp });
      setOutcome({ value, best: Math.max(before, value), newBest, xp, capped: xp < right, missed: s.missed });
    },
    [mode, range],
  );

  const toEnd = useCallback(
    (s: GameState) => {
      session?.close();
      finish(s, true);
      setPhase('end');
    },
    [finish, session],
  );

  /** After the flash: the next question shows (or the end screen). */
  const afterFlash = (ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      showFlash(null);
      const s = gameRef.current;
      if (s?.over) toEnd(s);
    }, ms);
  };

  const begin = (inp: Input) => {
    finished.current = false;
    const at = Date.now();
    apply(createGame({ mode, range, input: inp, kinds: roundKinds(range, inp, skills) }, rng, at));
    setNow(at);
    setOutcome(null);
    showFlash(null);
    setPhase('play');
  };

  /** The mic could not start (or the learner chose taps): this game goes on by tap and counts as a tap game. */
  const toTaps = (notice: boolean) => {
    session?.close();
    setInput('tap');
    if (notice) setMicNotice(true);
    const s = gameRef.current;
    if (s && !s.over) apply({ ...s, input: 'tap' });
  };

  const start = () => {
    void audio.ensureStarted();
    if (input !== 'mic' || !session) return begin(input);
    // Opened from the tap itself (iOS needs the gesture).
    void session.open().then((r) => {
      if (r === 'on') return begin('mic');
      if (r === 'cancelled') return;
      setInput('tap');
      setMicNotice(true);
      begin('tap');
    });
  };

  /** Reopen the mic from a tap; if it cannot start any more, go on by tap and say so. */
  const listen = () => {
    if (!session) return toTaps(true);
    void session.open().then((r) => {
      if (r === 'error' || r === 'setup') toTaps(true);
    });
  };

  const submit = (a: Answer) => {
    const s = gameRef.current;
    if (s) respond(isRight(s.question, a), a);
  };

  /** One answer, right or not; `a` is null for a miss heard on the guitar. */
  const respond = (ok: boolean, a: Answer | null) => {
    const s = gameRef.current;
    // During a flash only a Coaching fix counts (the wrong flash stays until the right fret is found).
    if (!s || s.over || s.pausedAt !== null || (flashRef.current && !s.fixing)) return;
    const at = Date.now();
    const q = s.question;
    // On the guitar the learner hears their own note; playing it back would also reach the mic.
    if (s.input === 'tap' && a) void audio.play({ type: 'note', note: noteAt(soundPos(q, a, ok)) });
    if (s.fixing) {
      if (!ok) return;
      apply(fix(s, rng, at + RIGHT_MS));
      showFlash({ result: 'right', question: q, answer: a });
      afterFlash(RIGHT_MS);
      return;
    }
    const next = answer(s, ok, at, rng, at + (ok ? RIGHT_MS : WRONG_MS));
    apply(next);
    showFlash({ result: ok ? 'right' : 'wrong', question: q, answer: a });
    if (!ok && mode === 'race') setPenalty((n) => n + 1);
    // Coaching waits on a miss for the learner to tap the right fret.
    if (!next.fixing) afterFlash(ok ? RIGHT_MS : WRONG_MS);
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;
  const respondRef = useRef(respond);
  respondRef.current = respond;
  const onMic = useCallback((right: boolean) => {
    setTries((n) => n + 1);
    const q = gameRef.current?.question;
    if (!q) return;
    respondRef.current(right, right && q.type === 'fret-tap' ? { type: 'fret-tap', pos: q.accept[0]! } : null);
  }, []);

  // The clock: Race ends, a High score question runs out (a miss, with the wrong flash).
  useEffect(() => {
    if (phase !== 'play' || mode === 'coach') return;
    const id = setInterval(() => {
      const s = gameRef.current;
      if (!s) return;
      const at = Date.now();
      setNow(at);
      const next = tick(s, at, rng, at + WRONG_MS);
      if (next === s) return;
      apply(next);
      if (next.asked > s.asked) {
        showFlash({ result: 'wrong', question: s.question, answer: null });
        afterFlash(WRONG_MS);
      } else if (next.over && !flashRef.current) toEnd(next);
    }, TICK_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one clock per game
  }, [phase, mode]);

  // A timed game pauses when the app goes to the background.
  useEffect(() => {
    if (phase !== 'play' || mode === 'coach') return;
    const onVis = () => {
      const s = gameRef.current;
      if (s && document.visibilityState === 'hidden') apply(pause(s, Date.now())); // the mic session closes itself
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [phase, mode, apply]);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const shown = flash?.question ?? game?.question ?? null;

  // Keys 1-4 answer Name it.
  useEffect(() => {
    if (phase !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      const q = gameRef.current?.question;
      if (!q || q.type !== 'choice' || document.querySelector('[aria-modal="true"]')) return;
      const i = Number(e.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i < q.options.length) submitRef.current({ type: 'choice', index: i });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  // Test hook (Playwright build only).
  const shownRef = useRef(shown);
  shownRef.current = shown;
  useEffect(() => {
    if (!E2E) return;
    window.__theoguitAnswer = () => (shownRef.current ? correctAnswerFor(shownRef.current) : null);
    window.__theoguitSubmit = (a) => submitRef.current(a);
    return () => {
      delete window.__theoguitAnswer;
      delete window.__theoguitSubmit;
    };
  }, []);

  const quit = () => {
    const s = gameRef.current;
    if (mode === 'coach' || !s || phase !== 'play') {
      session?.close();
      if (s && phase === 'play' && s.results.length > 0) finish(s, false);
      navigate('/games');
      return;
    }
    // The clock stops while the learner decides.
    apply(pause(s, Date.now()));
    setQuitting(true);
  };
  const keepPlaying = () => {
    setQuitting(false);
    const s = gameRef.current;
    if (s) apply(resume(s, Date.now()));
  };

  if (phase === 'end' && outcome) {
    return <GameEnd mode={mode} outcome={outcome} onAgain={start} />;
  }

  const header = (
    <nav className="game__bar">
      <button type="button" className="game__quit" onClick={quit}>
        <span aria-hidden="true">←{' '}</span>{t('games.quit')}
      </button>
      {game && mode === 'race' && (
        <span className="game__clock">
          <span className="sr-only">{t('games.clock')} </span>
          {clock(timeLeft(game, now))}
          {penalty > 0 && flash?.result === 'wrong' && <span className="game__penalty"> {t('games.penalty')}</span>}
        </span>
      )}
      {game && mode === 'score' && (
        <>
          <span className="game__lives" aria-label={t('games.lives', { n: game.lives })}>
            {'♥'.repeat(game.lives)}
            <span className="game__lost">{'♥'.repeat(3 - game.lives)}</span>
          </span>
          <span className="game__score">
            ★ {game.score}
            {comboOf(game.streak) > 1 && <span className="game__combo"> {t('games.combo', { n: comboOf(game.streak) })}</span>}
          </span>
        </>
      )}
      {game && mode === 'race' && <span className="game__score">★ {game.right}</span>}
      {game && mode === 'coach' && (
        <span className="game__count">{t('games.question', { n: Math.min(flash || game.fixing ? game.asked : game.asked + 1, COACH_LEN), total: COACH_LEN })}</span>
      )}
    </nav>
  );

  if (phase === 'ready' || !game || !shown) {
    return (
      <section className="game game--ready">
        {header}
        <h1>{t(`games.mode.${mode}`)}</h1>
        <p>{t(`games.mode.${mode}Desc`)}</p>
        <p className="games__best">{t(`games.range.${range}`)}</p>
        <Mascot mood="happy" size={96} />
        <Button size="lg" onClick={start}>{t('games.start')}</Button>
      </section>
    );
  }

  const fixing = game.fixing;
  const wrongFlash = flash?.result === 'wrong';
  const showRight = wrongFlash || fixing;
  const resultText = flash ? (flash.result === 'right' ? t('games.right') : t('games.wrong', { note: rightName(shown, fmt) })) : '';
  const cheer = mode === 'coach' && (game.streak === 10 ? t('games.cheer10') : game.streak === 5 ? t('games.cheer5') : '');

  let marks: FretMark[] = [];
  if (shown.type === 'fret-tap') {
    const tapped = flash?.answer?.type === 'fret-tap' ? flash.answer.pos : null;
    const prefer = (promptNote(shown)?.acc ?? 0) < 0 ? 'flat' : 'sharp';
    const label = (p: FretPos) => fmt(noteAt(p, prefer), { octave: false });
    if (tapped && flash?.result === 'right') marks = [{ pos: tapped, label: label(tapped), style: 'correct' }];
    if (showRight) marks = shown.accept.map((p) => ({ pos: p, label: label(p), style: 'correct' as const }));
    if (tapped && wrongFlash) marks.push({ pos: tapped, label: label(tapped), style: 'wrong' });
  }
  const hint = fixing ? hintFor(shown) : null;
  const timeBar = mode === 'score' ? timeLeft(game, now) / game.limitMs : 0;

  return (
    <section className={`game game--${mode}`} data-paused={game.pausedAt !== null || undefined}>
      {header}
      {mode === 'score' && (
        <div className="game__timebar" role="progressbar" aria-label={t('games.clock')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(timeBar * 100)}>
          <span style={{ width: `${timeBar * 100}%` }} />
        </div>
      )}
      <div className="game__play" data-result={flash?.result ?? ''}>
        <PromptView prompt={shown.prompt} />
        {shown.type === 'fret-tap' && (
          <Fretboard
            fretRange={[0, 12]}
            strings={shown.strings}
            marks={marks}
            glow={fixing ? shown.accept : []}
            readOnly={game.input === 'mic'}
            onTap={game.input === 'tap' ? (p) => submit({ type: 'fret-tap', pos: p }) : undefined}
          />
        )}
        {shown.type === 'choice' && (
          <div className="game__opts" role="group" aria-label={t('games.answers')}>
            {shown.options.map((o, i) => {
              const picked = flash?.answer?.type === 'choice' && flash.answer.index === i;
              const state = (showRight || flash?.result === 'right') && i === shown.correct ? 'correct' : picked && wrongFlash ? 'wrong' : undefined;
              return (
                <button key={i} type="button" className="game__opt" data-state={state} onClick={() => submit({ type: 'choice', index: i })}>
                  <span className="game__key" aria-hidden="true">{i + 1}</span>
                  <OptionContent option={o} />
                </button>
              );
            })}
          </div>
        )}
      </div>
      {game.input === 'mic' && shown.type === 'fret-tap' && (
        <div className="game__mic">
          <GameMic
            question={shown}
            attempt={`${game.asked}:${game.fixing}:${tries}`}
            active={game.pausedAt === null && (!flash || game.fixing)}
            onResult={onMic}
            onListen={listen}
          />
          <button type="button" className="game__quit" onClick={() => toTaps(false)}>{t('games.useTaps')}</button>
        </div>
      )}
      {micNotice && <p className="game__notice" role="status">{t('games.micFallback')}</p>}
      <p className="game__status" aria-hidden="true">
        {fixing ? t('games.fixIt') : wrongFlash ? resultText : cheer || resultText}
      </p>
      {hint && <p className="game__hint">{text(hint)}</p>}
      {cheer && <Mascot mood="celebrate" size={64} className="game__plec" />}
      <div className="sr-only" aria-live="polite">
        {[resultText, fixing ? t('games.fixIt') : '', hint ? text(hint) : '', cheer, text(shown.prompt.text)].filter(Boolean).join(' ')}
      </div>
      {game.pausedAt !== null && !quitting && (
        <div className="dialog-backdrop">
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="game-paused">
            <h2 id="game-paused">{t('games.paused')}</h2>
            <Button
              size="lg"
              autoFocus
              onClick={() => {
                if (game.input === 'mic') listen();
                apply(resume(game, Date.now()));
              }}
            >
              {t('games.resume')}
            </Button>
          </div>
        </div>
      )}
      {quitting && (
        <ConfirmDialog
          title={t('games.quitTitle')}
          body={t('games.quitBody')}
          cancelLabel={t('games.quitCancel')}
          confirmLabel={t('games.quitConfirm')}
          onCancel={keepPlaying}
          onConfirm={() => {
            session?.close();
            navigate('/games');
          }}
        />
      )}
    </section>
  );
}

/** The note a Find it question asks for, spelled as asked. */
export function promptNote(ex: Exercise): Note | null {
  const p = ex.prompt.text.params?.note as { note?: Note } | undefined;
  return p?.note ?? null;
}

/** The right answer's name, for "It was …", spelled as the question spells it. */
function rightName(ex: Exercise, fmt: ReturnType<typeof useNoteFormatter>): string {
  const asked = ex.type === 'fret-tap' ? promptNote(ex) : null;
  return fmt(asked ?? noteAt(posOfItem(ex.itemId)), { octave: false });
}
