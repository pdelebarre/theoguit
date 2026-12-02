// Renders the mic-detector audio fixtures (tests/fixtures/audio/*.wav) from the app's own
// CC-BY guitar samples (public/samples/guitar-acoustic) with the pre-installed Playwright Chromium.
// Each note repitches the nearest sample (playbackRate = 2^(semitones/12)) in an OfflineAudioContext,
// mono 16 kHz, 2.5 s, written as 16-bit PCM WAV. Noise is added in Node with a seeded PRNG so the
// output is deterministic.
// Usage: npm run fixtures
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const SAMPLES = new URL('../public/samples/guitar-acoustic/', import.meta.url);
const OUT = new URL('../tests/fixtures/audio/', import.meta.url);
const RATE = 16000;
const SECONDS = 2.5;
const STRUM_S = 0.025; // delay between strings in a strum
const PEAK = 0.5; // normalise each rendered sound to -6 dBFS peak

// Sample files and their MIDI numbers (one every 3 semitones, E2..C#5).
const SAMPLE_MIDI = { E2: 40, G2: 43, As2: 46, Cs3: 49, E3: 52, G3: 55, As3: 58, Cs4: 61, E4: 64, G4: 67, As4: 70, Cs5: 73 };

// Open-string MIDI numbers, index 0 = string 6 (as in src/theory Voicing.frets).
const OPEN = [40, 45, 50, 55, 59, 64];
// Fret lists (index 0 = string 6, null = muted). The open chords must equal OPEN_CHORDS in
// src/theory/chord.ts; tests/mic/fixtures.test.ts checks this.
const { open: OPEN_VOICINGS, power: POWER_VOICINGS } = JSON.parse(readFileSync(new URL('./fixture-voicings.json', import.meta.url), 'utf8'));
const VOICINGS = { ...OPEN_VOICINGS, ...POWER_VOICINGS }; // A5: A2 E3 A3 (root on string 6), E5: E2 B2 E3
const voicingMidi = (frets) => frets.flatMap((f, i) => (f === null ? [] : [OPEN[i] + f]));
const NOTE_MIDI = { E2: 40, A2: 45, G3: 55, B3: 59, E4: 64, C4: 60 };

const db = (dBFS) => 10 ** (dBFS / 20);

/** Deterministic Gaussian white noise with the given RMS (mulberry32 + Box-Muller). */
function noise(n, rms, seed) {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = 1 - rand();
    out[i] = rms * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  }
  return out;
}

function nearestSample(m) {
  let best = 'E2';
  for (const [name, sm] of Object.entries(SAMPLE_MIDI)) {
    if (Math.abs(sm - m) < Math.abs(SAMPLE_MIDI[best] - m)) best = name;
  }
  return best;
}

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return buf;
}

/** Renders a list of MIDI notes (strummed low to high) in the page; returns normalised samples. */
async function render(page, notes) {
  const voices = notes.map((m, i) => {
    const name = nearestSample(m);
    return { name, rate: 2 ** ((m - SAMPLE_MIDI[name]) / 12), at: i * STRUM_S };
  });
  const files = {};
  for (const v of voices) files[v.name] ??= readFileSync(new URL(`${v.name}.mp3`, SAMPLES)).toString('base64');
  const out = await page.evaluate(
    async ({ voices, files, RATE, SECONDS }) => {
      const ctx = new OfflineAudioContext(1, Math.round(RATE * SECONDS), RATE);
      const decoded = {};
      for (const [name, b64] of Object.entries(files)) {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        decoded[name] = await ctx.decodeAudioData(bytes.buffer);
      }
      for (const v of voices) {
        const src = ctx.createBufferSource();
        src.buffer = decoded[v.name];
        src.playbackRate.value = v.rate;
        src.connect(ctx.destination);
        src.start(v.at);
      }
      const rendered = await ctx.startRendering();
      return Array.from(rendered.getChannelData(0));
    },
    { voices, files, RATE, SECONDS },
  );
  const samples = Float32Array.from(out);
  const peak = samples.reduce((p, s) => Math.max(p, Math.abs(s)), 0);
  return samples.map((s) => (s / peak) * PEAK);
}

const N = Math.round(RATE * SECONDS);
const add = (a, b) => a.map((s, i) => s + b[i]);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const jobs = [
    ...Object.entries(NOTE_MIDI).map(([n, m]) => [`note-${n}`, () => render(page, [m])]),
    ...['C', 'G', 'Am', 'E'].map((c) => [`chord-${c}`, () => render(page, voicingMidi(VOICINGS[c]))]),
    ...['A5', 'E5'].map((c) => [`power-${c}`, () => render(page, voicingMidi(VOICINGS[c]))]),
    ['silence', async () => noise(N, db(-80), 1)], // near-digital silence (-80 dBFS hiss)
    ['noise', async () => noise(N, db(-30), 2)], // white noise at -30 dBFS RMS
    ['chord-E-noise', async () => add(await render(page, voicingMidi(VOICINGS.E)), noise(N, db(-25), 3))],
  ];
  for (const [name, make] of jobs) {
    const data = wav(await make());
    writeFileSync(new URL(`${name}.wav`, OUT), data);
    console.log('wrote', `${name}.wav`, `${(data.length / 1024).toFixed(1)} KB`);
  }
} finally {
  await browser.close();
}
