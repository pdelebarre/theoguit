import { UNLOCKED_BY, type Range } from '../../games/pools';

/** The i18n key of the unit whose first lesson unlocks a range (for "Unlocks with …"). */
export const unitOf = (range: Range): string => `unit.${UNLOCKED_BY[range].split('-')[0]}`;
