import { useTranslation } from 'react-i18next';
import type { NoteValue } from '../../theory/rhythm';
import './fretboard.css';

const STEP = 44;
const START = 56;
const LINE_Y = 52;
const STEM = 34;

function Glyph({ value, x }: { value: NoteValue; x: number }) {
  const hollow = value === 'whole' || value === 'half';
  const stem = value !== 'whole';
  return (
    <g data-note={value} className="rhythm__note">
      <ellipse
        cx={x}
        cy={LINE_Y}
        rx={7}
        ry={5}
        transform={`rotate(-20 ${x} ${LINE_Y})`}
        className={hollow ? 'rhythm__head rhythm__head--hollow' : 'rhythm__head'}
      />
      {stem && <line className="rhythm__stem" x1={x + 6} x2={x + 6} y1={LINE_Y - 1} y2={LINE_Y - STEM} />}
      {value === 'eighth' && (
        <path className="rhythm__flag" d={`M${x + 6} ${LINE_Y - STEM} q10 8 6 20`} fill="none" />
      )}
    </g>
  );
}

export function RhythmView({ values }: { values: NoteValue[] }) {
  const { t } = useTranslation();
  const w = START + values.length * STEP + 12;
  const label = `${t('fretboard.rhythm')}: ${t('fretboard.timeSig')}, ${values.map((v) => t(`fretboard.${v}`)).join(', ')}`;
  return (
    <div className="rhythm">
      <svg width={w} height={90} viewBox={`0 0 ${w} 90`} role="img" aria-label={label}>
        <line className="rhythm__staff" x1={4} x2={w - 4} y1={LINE_Y} y2={LINE_Y} />
        <text className="rhythm__sig" x={26} y={LINE_Y - 4} textAnchor="middle">
          4
        </text>
        <text className="rhythm__sig" x={26} y={LINE_Y + 20} textAnchor="middle">
          4
        </text>
        {values.map((v, i) => (
          <Glyph key={i} value={v} x={START + i * STEP + STEP / 2} />
        ))}
      </svg>
    </div>
  );
}
