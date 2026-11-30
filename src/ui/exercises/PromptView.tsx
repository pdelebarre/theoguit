import { useTranslation } from 'react-i18next';
import { noteAt } from '../../theory';
import type { FretPos } from '../../theory';
import { useAudio } from '../../audio/engine';
import { useNoteFormatter, useText } from '../../i18n';
import type { Media, Option, Prompt } from '../../content/types';
import { Button } from '../Button';
import { Fretboard, type FretMark } from '../fretboard/Fretboard';
import { ChordDiagram } from '../fretboard/ChordDiagram';
import { TabView } from '../fretboard/TabView';
import { RhythmView } from '../fretboard/RhythmView';
import './exercises.css';

function AudioPlay({ cue }: { cue: Extract<Media, { kind: 'audio' }>['cue'] }) {
  const { t } = useTranslation();
  const audio = useAudio();
  const play = async () => {
    await audio.ensureStarted();
    await audio.play(cue);
  };
  return (
    <Button variant="secondary" onClick={() => void play()}>
      <span aria-hidden="true">▶</span> {t('lesson.play')}
    </Button>
  );
}

function MediaFretboard({ media }: { media: Extract<Media, { kind: 'fretboard' }> }) {
  const fmt = useNoteFormatter();
  const marks: FretMark[] = media.marks.map((m: { pos: FretPos; label?: 'note' | 'root' | 'dot' }) => {
    const style = m.label ?? 'note';
    return { pos: m.pos, style, label: style === 'dot' ? '' : fmt(noteAt(m.pos)) };
  });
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

export function PromptView({ prompt }: { prompt: Prompt }) {
  const text = useText();
  return (
    <div className="prompt">
      <h2 className="prompt__text">{text(prompt.text)}</h2>
      {prompt.media && (
        <div className="prompt__media">
          <MediaView media={prompt.media} />
        </div>
      )}
    </div>
  );
}
