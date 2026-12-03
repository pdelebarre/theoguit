# Mic detector audio fixtures

Mono 16 kHz, 2.5 s, 16-bit PCM WAV files used by `tests/mic/*.test.ts`.

## Provenance

Rendered from the app's own acoustic guitar samples in `public/samples/guitar-acoustic/`, which come
from **tonejs-instruments** (`samples/guitar-acoustic`, https://github.com/nbrosowsky/tonejs-instruments)
by **Nicholas Brosowsky**, licensed **Creative Commons Attribution 3.0** (CC-BY 3.0,
https://creativecommons.org/licenses/by/3.0/). See `public/samples/guitar-acoustic/SOURCE.md`.
Modifications: each note repitches the nearest sample (`playbackRate = 2^(semitones/12)`), chords mix
several notes strummed low to high 25 ms apart, every sound is normalized to -6 dBFS peak, and
deterministic white noise is added where listed. These derived files are under the same CC-BY 3.0 license.

## Files

| File | Content |
| --- | --- |
| `note-E2/A2/G3/B3/C4/E4.wav` | single notes |
| `chord-C/G/Am/E.wav` | open voicings from `OPEN_CHORDS` (`src/theory/chord.ts`), strummed |
| `power-A5.wav` | A2 E3 A3 (root on string 6, fret 5) |
| `power-E5.wav` | E2 B2 E3 (open) |
| `silence.wav` | white noise at -80 dBFS RMS (near silence) |
| `noise.wav` | white noise at -30 dBFS RMS |
| `chord-E-noise.wav` | `chord-E` + white noise at -25 dBFS RMS |

The "wrong chord" case reuses `chord-C.wav` with an E major target.

## Regenerate

```sh
npm run fixtures   # node scripts/render-fixtures.mjs (Playwright Chromium + OfflineAudioContext)
```

Fret lists live in `scripts/fixture-voicings.json`; `tests/mic/fixtures.test.ts` checks the open chords against `OPEN_CHORDS`.
