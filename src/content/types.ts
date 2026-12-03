import type { Note, PitchClass, IntervalName, ChordQuality, Voicing, NoteValue, StringNum, FretPos } from '../theory';
import type { Rng } from './rng';

export type RuleName =
  | 'sharpsOrder' | 'flatsOrder' | 'flatsKey' | 'naturalGaps' | 'stepFrets' | 'majorSteps' | 'beatValues' | 'noteNames'
  | 'tuning' | 'adjacentStrings' | 'octaveFret' | 'stringJump' | 'powerShape' | 'stringLines';

export type Param =
  | string
  | number
  | { note: Note; /** also show the common name for unusual spellings, e.g. E♯ (= F) */ alt?: true }
  /** A list of notes, rendered joined with arrows (a path or a spelled scale). */
  | { notes: Note[] }
  /** A list of notes, rendered comma-separated (e.g. the accidentals of a key signature). */
  | { list: Note[] }
  /** A general theory rule, rendered from `help.rule.<name>` in the user's naming (hints use these; the leak test ignores them). */
  | { rule: RuleName }
  | { interval: IntervalName }
  | { chord: { root: Note; q: ChordQuality } };

/** i18n key + params, formatted at render time. */
export interface Text { key: string; params?: Record<string, Param> }

export type AudioCue =
  | { type: 'note'; note: Note }
  | { type: 'notes-seq'; notes: Note[] }
  | { type: 'chord'; notes: Note[] };

/** A mark on a prompt fretboard; `note` (when given) is the spelling used for its label. */
export interface FretboardMediaMark { pos: FretPos; label?: 'note' | 'root' | 'dot'; note?: Note }

export type Media =
  | { kind: 'fretboard'; marks: FretboardMediaMark[]; fretRange: [number, number] }
  | { kind: 'chord-diagram'; voicing: Voicing }
  | { kind: 'tab'; positions: FretPos[] }
  | { kind: 'audio'; cue: AudioCue }
  | { kind: 'rhythm'; values: NoteValue[] };

export interface Prompt { text: Text; media?: Media }

export type Option = { text: Text } | { media: Media };

export type Exercise = { id: string; templateId: string; itemId: string; skillId: string; prompt: Prompt } & (
  | { type: 'choice'; options: Option[]; correct: number }
  | { type: 'fret-tap'; fretRange: [number, number]; strings?: StringNum[]; accept: FretPos[] }
  | { type: 'fret-build'; fretRange: [number, number]; strings?: StringNum[]; target: { pitchClasses: PitchClass[]; exactPositions?: FretPos[] } }
  | { type: 'order'; items: Option[]; correctOrder: number[] }
  | { type: 'play'; target: MicTarget; fallback: Exercise }
);

export type Answer =
  | { type: 'choice'; index: number }
  | { type: 'fret-tap'; pos: FretPos }
  | { type: 'fret-build'; positions: FretPos[] }
  | { type: 'order'; order: number[] }
  | { type: 'play'; result: 'correct' | 'override' };

export interface Template {
  id: string;
  skillId: string;
  generate(rng: Rng): Exercise;
  /** Nudge toward the answer without revealing it. */
  hint?(ex: Exercise): Text;
  /** Line 1 states/derives the answer; optional line 2 comments on the learner's answer. */
  explain?(ex: Exercise, answer?: Answer): Text[];
}

/** skillId = lesson id */
export interface Lesson { id: string; unitId: string; cardKey?: string; templates: { templateId: string; count: number }[];
  /** Mic mode: `share` of the lesson's exercises are replaced by this play template. */
  micTemplates?: { templateId: string; share: number }[];
}

export interface Unit { id: string; track: 'theory' | 'guitar'; level: 1 | 2; titleKey: string; lessons: Lesson[]; softPrereq?: string[] }

/** What a mic "play it" exercise listens for (pitch classes, C = 0). */
export type MicTarget =
  | { kind: 'note'; pc: PitchClass }
  | { kind: 'chord'; pcs: PitchClass[] }
  | { kind: 'power'; pcs: [PitchClass, PitchClass] };
