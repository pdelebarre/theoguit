import { useTranslation } from 'react-i18next';
import { useNoteFormatter, useText } from '../../../i18n';
import { ChordDiagram } from '../../fretboard/ChordDiagram';
import { Chip } from './Chip';
import type { SceneProps } from './types';

/** The right chord's diagram (and the learner's pick beside it), its tones as chips; the diagram strums on its step. */
export function ChordScene({ scene, lit, final, answerFocus, beat, strum }: SceneProps<'chord'>) {
  const { t } = useTranslation();
  const fmt = useNoteFormatter();
  const text = useText();
  return (
    <div className={`demo-chord${strum ? ' demo-chord--strum' : ''}`}>
      <div className="demo-chord__pair">
        <figure className="demo-chord__fig demo-chord__right">
          <div key={strum ? beat : 'still'} className="demo-chord__diagram">
            <ChordDiagram voicing={scene.correct.voicing} />
          </div>
          <figcaption>
            <span aria-hidden="true" className="demo-chord__mark">✓ </span>
            <span className="sr-only">{t('demo.player.answer')}: </span>
            {text(scene.correct.name)}
          </figcaption>
        </figure>
        {scene.yours && (
          <figure className="demo-chord__fig demo-chord__yours">
            <div className="demo-chord__diagram">
              <ChordDiagram voicing={scene.yours.voicing} />
            </div>
            <figcaption>
              <span aria-hidden="true" className="demo-chord__mark">× </span>
              <span className="sr-only">{t('demo.player.yourPick')}: </span>
              {text(scene.yours.name)}
            </figcaption>
          </figure>
        )}
      </div>
      <div className="demo-chord__tones" role="group" aria-label={t('demo.player.tones')}>
        {scene.correct.tones.map((n, i) => (
          <Chip key={i} label={fmt(n)} lit={lit.has(i)} answer={final && answerFocus.includes(i)} />
        ))}
      </div>
    </div>
  );
}
