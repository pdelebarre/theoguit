// The only mic module the UI imports, and only dynamically: `await import('../../mic')`.
export { openMic, MicOpenError, type MicInput, type MicError } from './input';
export { loadCalibration, saveCalibration, type Calibration } from './calibration';
export { createDetector, type DetectState, type Frame } from './detector';
export { detectPitch, freqToMidi } from './pitch';
export { MAX_NOISE_RMS, NOTE_CLARITY, SILENCE_FACTOR, SILENCE_MIN, silenceFloor } from './detector';
