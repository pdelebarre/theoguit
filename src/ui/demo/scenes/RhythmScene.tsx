import { useTranslation } from 'react-i18next';
import { BEATS, type NoteValue } from '../../../theory/rhythm';
import { RhythmView } from '../../fretboard/RhythmView';
import type { SceneProps } from './types';

const SYMBOL: Record<NoteValue, string> = { whole: '𝅝', half: '𝅗𝅥', quarter: '♩', eighth: '♪' };

/** Note values fill a bar of beat boxes, one value per step. */
export function RhythmScene({ scene, lit }: SceneProps<'rhythm'>) {
  const { t } = useTranslation();
  const total = scene.values.reduce((s, v) => s + BEATS[v], 0);
  const boxes = Math.max(scene.beatsPerBar, Math.ceil(total));
  const rest = boxes - total;
  return (
    <div className="demo-rhythm">
      <RhythmView values={scene.values} />
      <div className="demo-rhythm__bar" role="group" aria-label={t('demo.player.bar', { count: scene.beatsPerBar })}>
        <div className="demo-rhythm__beats" aria-hidden="true">
          {Array.from({ length: boxes }, (_, b) => (
            <span key={b} className={`demo-beat${b >= scene.beatsPerBar ? ' demo-beat--over' : ''}`}>
              {b + 1}
            </span>
          ))}
        </div>
        <div className="demo-rhythm__segs">
          {scene.values.map((v, i) => (
            <span
              key={i}
              className={`demo-rhythm__seg${lit.has(i) ? ' demo-rhythm__seg--lit' : ''}`}
              style={{ flexGrow: BEATS[v] }}
            >
              <span aria-hidden="true">{SYMBOL[v]}</span>
              <span className="sr-only">{t(`fretboard.${v}`)}</span>
            </span>
          ))}
          {rest > 0 && <span className="demo-rhythm__rest" style={{ flexGrow: rest }} aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
