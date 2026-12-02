import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MicInput } from '../../mic/input';
import { type MicModule, errorKey, gestureContext, loadMic, onPageHidden } from './micLoader';

/** What the lesson needs from the lazily loaded mic engine. */
export type MicLib = Pick<MicModule, 'openMic' | 'createDetector' | 'loadCalibration'>;
export type MicLoad = () => Promise<MicLib>;

export type OpenResult = 'on' | 'setup' | 'error' | 'cancelled';

export interface MicSession {
  /** The lesson's one open microphone, or null. */
  mic: MicInput | null;
  lib: MicLib | null;
  opening: boolean;
  /** i18n key of the last open error ('' when none). */
  error: string;
  /** Opens the mic; call from the user gesture. 'setup' = no calibration saved yet (mic not opened). */
  open(): Promise<OpenResult>;
  /** Whether the mic is set up (calibration saved), without opening it. 'error' = the engine failed to load. */
  ready(): Promise<'ready' | 'setup' | 'error'>;
  close(): void;
  /** Starts fetching the mic chunk (e.g. on hover/focus of the toggle) so the tap does not wait for it. */
  preload(): void;
}

const Ctx = createContext<MicSession | null>(null);

export function useMicSession(): MicSession | null {
  return useContext(Ctx);
}

export interface MicProviderProps {
  children: ReactNode;
  /** Test seam: replaces the dynamic import of the mic engine. */
  load?: MicLoad;
  /** Test seam: start with this mic already open. */
  initial?: { mic: MicInput; lib: MicLib };
  /** Test seam: how the gesture-time AudioContext is made (null when Web Audio is missing). */
  createAudioContext?: () => AudioContext | null;
}

/**
 * Holds one MicInput per lesson session, shared by every PlayExercise. It is opened only from a tap
 * while a play exercise is on screen (the toggle, or the exercise's "Start listening"), then kept for
 * the lesson; released when closed (toggle off), when the provider unmounts (lesson ends) or when the
 * page goes to the background.
 */
export function MicProvider({ children, load = loadMic, initial, createAudioContext = gestureContext }: MicProviderProps) {
  const [mic, setMic] = useState<MicInput | null>(initial?.mic ?? null);
  const [lib, setLib] = useState<MicLib | null>(initial?.lib ?? null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const micRef = useRef<MicInput | null>(initial?.mic ?? null);
  const libRef = useRef<MicLib | null>(initial?.lib ?? null);
  /** Bumped by every open/close: a stale open() result is released instead of used. */
  const gen = useRef(0);
  const alive = useRef(true);

  const close = useCallback(() => {
    gen.current++;
    micRef.current?.stop();
    micRef.current = null;
    if (alive.current) {
      setMic(null);
      setOpening(false);
    }
  }, []);

  const getLib = useCallback(async (): Promise<MicLib> => {
    if (libRef.current) return libRef.current;
    const l = await load();
    libRef.current = l;
    if (alive.current) setLib(l);
    return l;
  }, [load]);

  const preload = useCallback(() => {
    if (!libRef.current) void getLib().catch(() => undefined);
  }, [getLib]);

  const open = useCallback(async (): Promise<OpenResult> => {
    if (micRef.current) return 'on';
    const my = ++gen.current;
    setError('');
    setOpening(true);
    // iOS needs the AudioContext created and resumed inside the gesture. With the chunk already loaded
    // openMic does that itself (called synchronously below); otherwise make one now, before awaiting the chunk.
    let ctx: AudioContext | null = null;
    if (!libRef.current) {
      ctx = createAudioContext();
      if (ctx) void Promise.resolve(ctx.resume?.()).catch(() => undefined);
    }
    const dropCtx = () => {
      if (ctx) void Promise.resolve(ctx.close()).catch(() => undefined);
      ctx = null;
    };
    try {
      const l = libRef.current ?? (await getLib());
      if (!l.loadCalibration()) {
        dropCtx();
        if (my === gen.current && alive.current) setOpening(false);
        return 'setup';
      }
      if (my !== gen.current || !alive.current) {
        dropCtx();
        return 'cancelled';
      }
      const given = ctx;
      ctx = null; // openMic owns it now (closes it on failure)
      const m = await l.openMic(given ? { ctx: given } : undefined);
      if (my !== gen.current || !alive.current) {
        m.stop();
        return 'cancelled';
      }
      micRef.current = m;
      setMic(m);
      setOpening(false);
      return 'on';
    } catch (e) {
      dropCtx();
      if (my !== gen.current || !alive.current) return 'cancelled';
      setError(errorKey(e));
      setOpening(false);
      return 'error';
    }
  }, [getLib, createAudioContext]);

  const ready = useCallback(async (): Promise<'ready' | 'setup' | 'error'> => {
    try {
      const l = await getLib();
      return l.loadCalibration() ? 'ready' : 'setup';
    } catch (e) {
      if (alive.current) setError(errorKey(e));
      return 'error';
    }
  }, [getLib]);

  useEffect(() => {
    alive.current = true;
    const off = onPageHidden(close);
    return () => {
      off();
      close();
      alive.current = false;
    };
  }, [close]);

  const value = useMemo<MicSession>(
    () => ({ mic, lib, opening, error, open, ready, close, preload }),
    [mic, lib, opening, error, open, ready, close, preload],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
