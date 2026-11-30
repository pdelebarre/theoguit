import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAudio } from '../../audio/engine';
import { useText } from '../../i18n';
import type { Media, Option, Prompt } from '../../content/types';
import { Button } from '../Button';
import { Fretboard } from '../fretboard/Fretboard';
import { useMediaMarks } from './fretMarks';
import { ChordDiagram } from '../fretboard/ChordDiagram';
import { TabView } from '../fretboard/TabView';
import { RhythmView } from '../fretboard/RhythmView';
import './exercises.css';

function AudioPlay({ cue }: { cue: Extract<Media, { kind: 'audio' }>['cue'] }) {
  const { t } = useTranslation();
  const audio = useAudio();
  const [failed, setFailed] = useState(false);
  const play = async () => {
    // ensureStarted() resumes the audio context synchronously inside this tap (iOS).
    const ok = (await audio.ensureStarted()) && (await audio.play(cue));
    setFailed(!ok);
  };
  return (
    <div className="audio-play">
      <Button variant="secondary" onClick={() => void play()}>
        <span aria-hidden="true">▶</span> {t('lesson.play')}
      </Button>
      {failed && <p className="audio-play__hint" role="status">{t('lesson.audioFailed')}</p>}
    </div>
  );
}

function MediaFretboard({ media }: { media: Extract<Media, { kind: 'fretboard' }> }) {
  const marks = useMediaMarks(media);
  return <Fretboard fretRange={media.fretRange} marks={marks} />;
}

export function MediaView({ media }: { media: Media }) {
  switch (media.kind) {
    case 'fretboard':
      return <MediaFretboard media={media} />;
    case 'chord-diagram':
      return <ChordDiagram voicing={media.voicing} />;
    case 'tab':
      return <TabView positions={media.positions} />;
    case 'rhythm':
      return <RhythmView values={media.values} />;
    case 'audio':
      return <AudioPlay cue={media.cue} />;
  }
}

/** Content of an option / order item: text or media. */
export function OptionContent({ option }: { option: Option }) {
  const text = useText();
  return 'text' in option ? <>{text(option.text)}</> : <MediaView media={option.media} />;
}

/** `hideMedia`: the media is drawn elsewhere (a fretboard prompt shown on the answer board). */
export function PromptView({ prompt, hideMedia = false }: { prompt: Prompt; hideMedia?: boolean }) {
  const text = useText();
  return (
    <div className="prompt">
      <h2 className="prompt__text">{text(prompt.text)}</h2>
      {prompt.media && !hideMedia && (
        <div className="prompt__media">
          <MediaView media={prompt.media} />
        </div>
      )}
    </div>
  );
}
