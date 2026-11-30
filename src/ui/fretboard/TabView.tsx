import { useTranslation } from 'react-i18next';
import type { FretPos, StringNum } from '../../theory';
import './fretboard.css';

const LINE = 22;
const STEP = 36;
const PAD = 24;
const LINES: StringNum[] = [1, 2, 3, 4, 5, 6];

export function TabView({ positions }: { positions: FretPos[] }) {
  const { t } = useTranslation();
  const w = PAD * 2 + Math.max(1, positions.length) * STEP;
  const h = LINE * 5 + 2 * 14;
  const y = (s: StringNum) => 14 + (s - 1) * LINE;
  return (
    <div className="tabview">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t('fretboard.tab')}>
        {LINES.map((s) => (
          <line key={s} data-tab-line={s} className="tabview__line" x1={PAD / 2} x2={w - PAD / 2} y1={y(s)} y2={y(s)} />
        ))}
        {positions.map((p, i) => {
          const x = PAD + i * STEP + STEP / 2;
          return (
            <g key={i}>
              <rect className="tabview__bg" x={x - 10} y={y(p.string) - 10} width={20} height={20} />
              <text className="tabview__fret" x={x} y={y(p.string) + 5} textAnchor="middle">
                {p.fret}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
