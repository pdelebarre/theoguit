# Metronome backing tracks — design

The owner asked for a choice of backing tracks on the metronome instead of clicks: at least 15 styles (rock, country, waltz, jazz…). They opted out of questions, so the calls below are mine.

## Calls I made
- **Generated live, not recorded.** Tone.js (already lazy-loaded by the metronome) plays drums, bass and keys from pattern data on the metronome's own lookahead clock. This adds almost nothing to the download, follows any tempo exactly, needs no licensed audio and works offline.
- **Band minus guitar.** Each style plays drums, bass and a keyboard comp over a short chord progression; the learner brings the guitar. The screen shows the chord now and the next one, using the user's note naming, so you can strum along.
- **A style sets the time signature and a typical tempo.** Picking one sets its meter (waltz 3/4, ballad 6/8, polka 2/4…) and its default BPM; the tempo can then be changed freely. While a style plays, the meter buttons are locked and say so. "Click" is still the first choice and keeps today's behaviour.
- **16 styles:** Rock, Pop, Country, Folk, Blues shuffle, Jazz swing, Funk, Reggae, Bossa nova, Disco, Punk, Metal, Hip-hop, Waltz, 6/8 Ballad, Polka.
- **Changes take effect on the next beat** and start a new bar, as meter changes already do. The progression restarts at bar 1.
- **Remembered on the device** with the tempo and meter (`theoguit.metronome` gains `style`).

## Shape
- `src/metronome/styles.ts`: pure data and functions.
  - Each style has: id, emoji, meter, default BPM, steps per beat, swing, one-bar drum lanes as step strings (`x` accent, `o` normal, `-` ghost, `.` rest), a bass line and keys rhythm as step strings, and a chord progression (one chord per bar).
  - `eventsForBeat(style, bar, beat)` returns the hits for one beat: lane, offset within the beat (swing applied), length in beats, velocity and MIDI notes.
  - Chords are parsed from symbols (`A7`, `Dm7`, `Cmaj7`…). Keys are voiced in a mid range, bass in E1–D#2.
  - Bass degree characters: `R`, `3`, `5`, `6`, `7`, `8`, and `A` for a chromatic approach to the next bar's root.
- `src/metronome/band.ts`: the Tone instruments.
  - Drums: membrane kick; noise snare, rim and clap; metal hat, open hat and ride.
  - Bass: mono synth. Keys: poly synth.
  - Each hit goes in a try/catch; release and dispose happen on stop.
- `engine.ts`:
  - Gains `setStyle(style | null)` and a bar counter. Listeners receive the bar.
  - With a style on, each beat schedules that beat's band events instead of the click.
  - The band is injectable for tests.
- `MetronomeScreen`:
  - A "Sound" button opens a sheet with Click and the 16 styles, each with emoji, name and meter.
  - A chord strip shows "Now A · Next D", updated when each bar is heard.
  - The meter buttons are locked while a style is on.

## Out of scope
- Choosing the key or the progression.
- A volume mixer.
- Recorded audio.
