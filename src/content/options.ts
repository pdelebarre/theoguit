import type { Option } from './types';
import type { Rng } from './rng';

/** Builds up to n shuffled options (correct + distractors), deduplicated by JSON. */
export function buildOptions(rng: Rng, correct: Option, distractors: Option[], n = 4): { options: Option[]; correct: number } {
  const correctKey = JSON.stringify(correct);
  const seen = new Set<string>([correctKey]);
  const picked: Option[] = [];
  for (const d of rng.shuffle(distractors)) {
    const k = JSON.stringify(d);
    if (seen.has(k)) continue;
    seen.add(k);
    picked.push(d);
    if (picked.length >= n - 1) break;
  }
  const options = rng.shuffle([correct, ...picked]);
  return { options, correct: options.findIndex((o) => JSON.stringify(o) === correctKey) };
}
