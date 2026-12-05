import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { noteAt, samePos, type FretPos, type StringNum } from '../../theory';
import { useNoteFormatter } from '../../i18n/useNoteFormatter';
import './fretboard.css';

export type MarkStyle = 'root' | 'note' | 'dot' | 'correct' | 'wrong';
export interface FretMark {
  pos: FretPos;
  label: string;
  style: MarkStyle;
}

export interface FretboardProps {
  fretRange: [number, number];
  strings?: StringNum[];
  marks?: FretMark[];
  selected?: FretPos[];
  onTap?: (p: FretPos) => void;
  /** Display only: no tap targets at all (e.g. a game answered on the guitar). */
  readOnly?: boolean;
  showNoteNames?: boolean;
  /** Hint landmarks: a pulsing 💡 ring, also named on the cell. Purely visual: tapping works as on any cell. */
  glow?: FretPos[];
}

const CELL = 44;
const ALL: StringNum[] = [1, 2, 3, 4, 5, 6];
const SINGLE_INLAYS = [3, 5, 7, 9];

export function Fretboard({
  fretRange,
  strings = ALL,
  marks = [],
  selected = [],
  onTap,
  readOnly = false,
  showNoteNames = false,
  glow = [],
}: FretboardProps) {
  const { t } = useTranslation();
  const fmt = useNoteFormatter();
  const [min, max] = fretRange;
  const rows = [...strings].sort((a, b) => a - b); // string 1 on top
  const frets = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const width = frets.length * CELL;
  const height = rows.length * CELL;
  const [activeRaw, setActive] = useState<FretPos>({ string: rows[0] ?? 1, fret: min });
  const inGrid = rows.includes(activeRaw.string) && activeRaw.fret >= min && activeRaw.fret <= max;
  const active: FretPos = inGrid ? activeRaw : { string: rows[0] ?? 1, fret: min };
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const key = (p: FretPos) => `${p.string}:${p.fret}`;
  const cx = (fret: number) => (fret - min) * CELL + CELL / 2;
  const cy = (s: StringNum) => rows.indexOf(s) * CELL + CELL / 2;

  const move = (e: KeyboardEvent, p: FretPos) => {
    const ri = rows.indexOf(p.string);
    let next: FretPos | null = null;
    if (e.key === 'ArrowRight' && p.fret < max) next = { ...p, fret: p.fret + 1 };
    else if (e.key === 'ArrowLeft' && p.fret > min) next = { ...p, fret: p.fret - 1 };
    else if (e.key === 'ArrowUp' && ri > 0) next = { ...p, string: rows[ri - 1] ?? p.string };
    else if (e.key === 'ArrowDown' && ri < rows.length - 1) next = { ...p, string: rows[ri + 1] ?? p.string };
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
    if (next) {
      setActive(next);
      refs.current.get(key(next))?.focus();
    }
  };

  // Bring what the learner must see (the revealed answer, else the hint glow) into view:
  // on a phone the board scrolls sideways and fret 10 would be off-screen.
  const scrollRef = useRef<HTMLDivElement>(null);
  const correct = marks.filter((m) => m.style === 'correct').map((m) => m.pos);
  const focusPos = correct.length ? [...correct, ...selected] : glow;
  const focusKey = focusPos.map(key).join(',');
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !focusKey || typeof el.scrollTo !== 'function') return;
    const xs = focusKey.split(',').map((k) => cx(Number(k.split(':')[1])));
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    // Centre the span when it fits; otherwise centre the first target (the answer).
    const centre = hi - lo + CELL <= el.clientWidth ? (lo + hi) / 2 : (xs[0] ?? lo);
    let smooth = true;
    try {
      smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      smooth = true;
    }
    el.scrollTo({ left: Math.max(0, centre - el.clientWidth / 2), behavior: smooth ? 'smooth' : 'auto' });
    // cx depends only on `min`, already part of the key via positions; recompute on range change too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, min]);

  const wires = frets.filter((f) => f >= 1);
  const midY = height / 2;

  return (
    <div className="fretboard" role="group" aria-label={t('fretboard.label')} ref={scrollRef}>
      <div className="fretboard__inner" style={{ width, height }}>
        <svg className="fretboard__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <rect className="fretboard__wood" x={0} y={0} width={width} height={height} rx={6} />
          {SINGLE_INLAYS.filter((f) => frets.includes(f)).map((f) => (
            <circle key={f} className="fretboard__inlay" cx={cx(f)} cy={midY} r={6} />
          ))}
          {frets.includes(12) && (
            <>
              <circle className="fretboard__inlay" cx={cx(12)} cy={midY - CELL} r={6} />
              <circle className="fretboard__inlay" cx={cx(12)} cy={midY + CELL} r={6} />
            </>
          )}
          {wires.map((f) => (
            <line
              key={f}
              className={f === 1 && min <= 1 ? 'fretboard__nut' : 'fretboard__fret'}
              x1={(f - min) * CELL}
              x2={(f - min) * CELL}
              y1={0}
              y2={height}
            />
          ))}
          {rows.map((s) => (
            <line key={s} className="fretboard__string" x1={0} x2={width} y1={cy(s)} y2={cy(s)} strokeWidth={1 + (s - 1) * 0.6} />
          ))}
          {showNoteNames &&
            rows.flatMap((s) =>
              frets.map((f) => (
                <text key={`n${s}:${f}`} className="fretboard__name" x={cx(f)} y={cy(s) + 4} textAnchor="middle">
                  {fmt(noteAt({ string: s, fret: f }))}
                </text>
              )),
            )}
          {glow.map((p) => (
            <g key={`g${key(p)}`} className="fretboard__glow" data-mark="hint">
              <circle className="fretboard__glowring" cx={cx(p.fret)} cy={cy(p.string)} r={18} />
              <text className="fretboard__glowicon" x={cx(p.fret) + 13} y={cy(p.string) - 9} textAnchor="middle">💡</text>
            </g>
          ))}
          {marks.map((m, i) => (
            <MarkShape key={i} mark={m} x={cx(m.pos.fret)} y={cy(m.pos.string)} />
          ))}
          {selected.map((p) => (
            <circle key={key(p)} data-selected="true" className="fretboard__ring" cx={cx(p.fret)} cy={cy(p.string)} r={19} />
          ))}
        </svg>
        {!readOnly && rows.flatMap((s) =>
          frets.map((f) => {
            const p = { string: s, fret: f };
            const isActive = samePos(p, active);
            return (
              <button
                key={key(p)}
                ref={(el) => {
                  if (el) refs.current.set(key(p), el);
                  else refs.current.delete(key(p));
                }}
                type="button"
                className="fretboard__cell"
                style={{
                  left: (f - min) * CELL,
                  top: rows.indexOf(s) * CELL,
                  width: CELL,
                  height: CELL,
                  minWidth: CELL,
                  minHeight: CELL,
                }}
                tabIndex={isActive ? 0 : -1}
                aria-label={t(glow.some((q) => samePos(q, p)) ? 'fretboard.cellHint' : 'fretboard.cell', { string: s, fret: f })}
                aria-pressed={selected.some((q) => samePos(q, p))}
                onFocus={() => setActive(p)}
                onKeyDown={(e) => move(e, p)}
                onClick={() => {
                  setActive(p);
                  onTap?.(p);
                }}
              />
            );
          }),
        )}
      </div>
    </div>
  );
}

function MarkShape({ mark, x, y }: { mark: FretMark; x: number; y: number }) {
  const { style, label } = mark;
  const text = style === 'correct' ? '✓' : style === 'wrong' ? '×' : label;
  return (
    <g className={`fretboard__mark fretboard__mark--${style}`}>
      {style === 'root' && <rect data-mark="root" x={x - 14} y={y - 14} width={28} height={28} rx={6} />}
      {style === 'note' && <circle data-mark="note" cx={x} cy={y} r={14} />}
      {style === 'dot' && <circle data-mark="dot" cx={x} cy={y} r={7} />}
      {style === 'correct' && <circle data-mark="correct" cx={x} cy={y} r={14} />}
      {style === 'wrong' && <circle data-mark="wrong" cx={x} cy={y} r={14} />}
      {style !== 'dot' && text && (
        <text x={x} y={y + 5} textAnchor="middle" className="fretboard__marktext">
          {text}
        </text>
      )}
    </g>
  );
}
