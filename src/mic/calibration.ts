export interface Calibration { noiseRms: number; at: string }

const KEY = 'theoguit.mic';

export function loadCalibration(): Calibration | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Calibration> | null;
    if (!v || typeof v.noiseRms !== 'number' || !Number.isFinite(v.noiseRms) || v.noiseRms < 0 || typeof v.at !== 'string') return null;
    return { noiseRms: v.noiseRms, at: v.at };
  } catch {
    return null;
  }
}

export function saveCalibration(c: Calibration): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* storage unavailable: calibration just is not remembered */
  }
}
