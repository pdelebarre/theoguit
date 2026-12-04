import { chordNotes, noteAt, pitchClass, type ChordQuality, type Note, type PitchClass } from '../../theory';
import type { Rng } from '../rng';
import type { Answer, Demo, Exercise, MicTarget, Param, Template, Text } from '../types';
import { chordParam, listP, noteAltP, noteP, promptNote, promptNumber, ruleP, stripOctave } from './help-util';
import { noteOnStringLow, openChordName } from './guitar-l1';
import { noteOnStringUpper, powerName } from './guitar-l2';

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const sharpName = (pc: PitchClass): string => SHARP_NAMES[pc] as string;

type Chord = { root: Note; q: ChordQuality };

/** The chord named by the correct option of a choice fallback. */
function correctChord(fb: Exercise): Chord {
  if (fb.type !== 'choice') throw new Error('play: expected a choice fallback');
  const opt = fb.options[fb.correct];
  const p = opt && 'text' in opt ? opt.text.params?.chord : undefined;
  const chord = p && typeof p === 'object' && 'chord' in p ? p.chord : undefined;
  if (!chord) throw new Error('play: fallback correct option has no chord');
  return chord;
}

const play = (id: string, skillId: string, itemId: string, rng: Rng, text: Exercise['prompt']['text'], target: MicTarget, fallback: Exercise, media?: Exercise['prompt']['media']): Exercise => ({
  id: `${id}:${itemId}:${rng.int(0, 1e9)}`,
  templateId: id,
  itemId,
  skillId,
  prompt: media ? { text, media } : { text },
  type: 'play',
  target,
  fallback,
});

/** Show me for a play exercise: its fallback's replay (the learner's screen answer, when there is one, is marked). */
const fallbackDemo = (base: Template) => (ex: Exercise, answer?: Answer): Demo | null =>
  ex.type === 'play' ? base.demo(ex.fallback, answer?.type === 'play' ? undefined : answer) : null;

function playNote(id: string, skillId: string, base: Template): Template {
  return {
    id,
    skillId,
    generate(rng): Exercise {
      const fallback = base.generate(rng);
      if (fallback.type !== 'fret-tap') throw new Error('play-note: expected a fret-tap fallback');
      const pc = pitchClass(noteAt(fallback.accept[0]!));
      return play(id, skillId, `play-note:${pc}`, rng, { key: 'ex.play-note.prompt', params: fallback.prompt.text.params }, { kind: 'note', pc }, fallback);
    },
    hint: (ex): Text => ({
      key: 'help.play-note.hint',
      params: { note: noteP(promptNote(ex)), string: promptNumber(ex, 'string'), tuning: ruleP('tuning'), adjacent: ruleP('adjacentStrings'), octave: ruleP('octaveFret'), gaps: ruleP('naturalGaps') },
    }),
    // Mic path: the note's place on the string, explained as for the tap version.
    explain: (ex): Text[] => (ex.type === 'play' ? (base.explain?.(ex.fallback) ?? []).slice(0, 1) : []),
    demo: fallbackDemo(base),
  };
}

const playChord: Template = {
  id: 'play-chord',
  skillId: 'G3-1',
  generate(rng): Exercise {
    const fallback = openChordName.generate(rng);
    // The fallback's own chord answer is the single source of truth for the shown name.
    const chord = correctChord(fallback);
    const pcs = chordNotes(chord.root, chord.q).map(pitchClass);
    const name = fallback.itemId.replace(/^open-chord:/, '');
    const params: Record<string, Param> = { chord: { chord } };
    return play('play-chord', 'G3-1', `play-chord:${name}`, rng, { key: 'ex.play-chord.prompt', params }, { kind: 'chord', pcs }, fallback, fallback.prompt.media);
  },
  hint: (ex): Text => ({ key: 'help.play-chord.hint', params: { chord: ex.prompt.text.params?.chord as Param } }),
  explain(ex): Text[] {
    const chord = chordParam(ex.prompt.text);
    return [{ key: 'help.play-chord.why', params: { chord: { chord }, list: listP(chordNotes(chord.root, chord.q).map(stripOctave)) } }];
  },
  demo: fallbackDemo(openChordName),
};

const playPower: Template = {
  id: 'play-power',
  skillId: 'G8-1',
  generate(rng): Exercise {
    const fallback = powerName.generate(rng);
    const chord = correctChord(fallback);
    const [root, fifth] = chordNotes(chord.root, '5').map(pitchClass) as [PitchClass, PitchClass];
    const params: Record<string, Param> = { chord: { chord } };
    return play('play-power', 'G8-1', `play-power:${sharpName(root)}`, rng, { key: 'ex.play-power.prompt', params }, { kind: 'power', pcs: [root, fifth] }, fallback);
  },
  hint: (ex): Text => ({ key: 'help.play-power.hint', params: { chord: ex.prompt.text.params?.chord as Param, shape: ruleP('powerShape') } }),
  explain(ex): Text[] {
    const chord = chordParam(ex.prompt.text);
    const [root, fifth] = chordNotes(chord.root, '5').map(stripOctave) as [Note, Note];
    return [{ key: 'help.play-power.why', params: { chord: { chord }, root: noteAltP(root), fifth: noteAltP(fifth) } }];
  },
  demo: fallbackDemo(powerName),
};

export const PLAY_TEMPLATES: Template[] = [
  playNote('play-note-low', 'G2-1', noteOnStringLow),
  playNote('play-note-upper', 'G5-1', noteOnStringUpper),
  playChord,
  playPower,
];
