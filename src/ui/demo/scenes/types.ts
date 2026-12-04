import type { FretPos } from '../../../theory';
import type { Demo } from '../../../content/types';

export type TurnStatus = 'idle' | 'right' | 'wrong';

/** Your-turn state handed to a scene once the demo has reached its answer. */
export interface SceneTurn {
  status: TurnStatus;
  /** Wrong taps so far: each one restarts the target pulse. */
  tries: number;
  onChip: (index: number) => void;
  onFret: (pos: FretPos) => void;
}

export interface SceneProps<S extends Demo['scene']['kind']> {
  scene: Extract<Demo['scene'], { kind: S }>;
  /** Items lit so far (cumulative over the steps shown). */
  lit: ReadonlySet<number>;
  /** The answer step is showing: answer items glow. */
  final: boolean;
  answerFocus: number[];
  yours?: Demo['yours'];
  tapTarget?: Demo['tapTarget'];
  /** Present only while the learner may tap (after the last step). */
  turn?: SceneTurn;
  /** Bumped on every step shown (re-triggers step animations such as the strum). */
  beat: number;
  /** The current step plays a chord (strum). */
  strum: boolean;
}

export const isFretTargets = (t: Demo['tapTarget']): t is FretPos[] => Array.isArray(t) && t.length > 0 && typeof t[0] === 'object';
export const isChipTargets = (t: Demo['tapTarget']): t is number[] => Array.isArray(t) && t.length > 0 && typeof t[0] === 'number';
