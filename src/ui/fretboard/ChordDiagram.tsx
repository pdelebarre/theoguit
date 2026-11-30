import { useTranslation } from 'react-i18next';
import type { Voicing } from '../../theory';
import './fretboard.css';

const GX = 30; // string spacing
const GY = 28; // fret spacing
const LEFT = 26;
const TOP = 34;
const ROWS = 5;

export function ChordDiagram({ voicing }: { voicing: Voicing }) {
  const { t } = useTranslation();
  const played = voicing.frets.filter((f): f is number => f !== null && f > 0);
  const maxF = played.length ? Math.max(...played) : 0;
  const base = maxF > ROWS ? Math.min(...played) : 1;
  const w = LEFT * 2 + GX * 5;
  const h = TOP + GY * ROWS + 12;
  // index 0 = string 6 drawn leftmost
  const x = (i: number) => LEFT + i * GX;

  return (
    <svg className="chord" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t('fretboard.chord')}>
      {Array.from({ length: ROWS + 1 }, (_, r) => (
        <line
          key={r}
          className={r === 0 && base === 1 ? 'chord__nut' : 'chord__fret'}
          x1={x(0)}
          x2={x(5)}
          y1={TOP + r * GY}
          y2={TOP + r * GY}
        />
      ))}
      {voicing.frets.map((_, i) => (
        <line key={i} className="chord__string" x1={x(i)} x2={x(i)} y1={TOP} y2={TOP + ROWS * GY} />
      ))}
      {base > 1 && (
        <text className="chord__base" x={x(5) + 8} y={TOP + GY / 2 + 4}>
          {base}fr
        </text>
      )}
      {voicing.frets.map((f, i) => {
        if (f === null) {
          return (
            <text key={i} className="chord__mute" x={x(i)} y={TOP - 10} textAnchor="middle">
              x
            </text>
          );
        }
        if (f === 0) {
          return (
            <text key={i} className="chord__open" x={x(i)} y={TOP - 10} textAnchor="middle">
              o
            </text>
          );
        }
        const cy = TOP + (f - base + 0.5) * GY;
        const finger = voicing.fingers?.[i];
        return (
          <g key={i}>
            <circle className="chord__dot" cx={x(i)} cy={cy} r={11} />
            {finger ? (
              <text className="chord__finger" x={x(i)} y={cy + 4} textAnchor="middle">
                {finger}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
