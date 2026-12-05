import type { Mode, Range } from '../../games/pools';

/** Placeholder until the game screen lands (next task). */
export function GameScreen({ mode, range }: { mode: Mode; range: Range }) {
  return <p data-game={`${mode}:${range}`} />;
}
