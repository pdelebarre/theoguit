import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface Wav { sampleRate: number; samples: Float32Array }

/** Tiny reader for the 16-bit PCM mono WAV fixtures in tests/fixtures/audio. */
export function readWav(path: string): Wav {
  const buf = readFileSync(path);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`not a WAV: ${path}`);
  let off = 12;
  let sampleRate = 0;
  let channels = 0;
  let bits = 0;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      if (buf.readUInt16LE(body) !== 1) throw new Error('only PCM WAV is supported');
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bits = buf.readUInt16LE(body + 14);
    } else if (id === 'data') {
      if (channels !== 1 || bits !== 16) throw new Error('only 16-bit mono WAV is supported');
      const n = Math.floor(size / 2);
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) samples[i] = buf.readInt16LE(body + i * 2) / 32768;
      return { sampleRate, samples };
    }
    off = body + size + (size % 2);
  }
  throw new Error(`no data chunk: ${path}`);
}

export const fixture = (name: string): Wav => readWav(resolve(process.cwd(), 'tests/fixtures/audio', `${name}.wav`));
