import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MicInput } from '../../mic/input';
import { type MicModule, errorKey, loadMic, onPageHidden } from './micLoader';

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
}

/**
 * Holds one MicInput per lesson session, shared by every PlayExercise. Released when closed,
 * when the provider unmounts (lesson ends) or when the page goes to the background.
 */
export function MicProvider({ children, load = loadMic, initial }: MicProviderProps) {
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
    try {
      // When the chunk is already loaded, openMic runs synchronously inside the gesture (iOS needs that).
      const l = libRef.current ?? (await getLib());
      if (!l.loadCalibration()) {
        if (my === gen.current && alive.current) setOpening(false);
        return 'setup';
      }
      const m = await l.openMic();
      if (my !== gen.current || !alive.current) {
        m.stop();
        return 'cancelled';
      }
      micRef.current = m;
      setMic(m);
      setOpening(false);
      return 'on';
    } catch (e) {
      if (my !== gen.current || !alive.current) return 'cancelled';
      setError(errorKey(e));
      setOpening(false);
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

  const value = useMemo<MicSession>(() => ({ mic, lib, opening, error, open, close, preload }), [mic, lib, opening, error, open, close, preload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
