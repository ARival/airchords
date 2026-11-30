# Chordsong

A phone-first chord progression builder with an EDM auto-accompaniment. Svelte 5 + TypeScript + Vite; all sound is synthesized live with Tone.js.

```bash
npm install
npm run dev       # develop
npm run build     # static site in dist/
npm run test      # unit tests
npm run e2e       # phone-sized browser test (run build first)
```

## How it works

- **Grid:** 4 bars per row. Tap the grid to add a chord at the current snap (bar, beat or 1/8); tap a chord to edit it. A chord lasts until the next one. Tap a bar number to start playback from there.
- **Chord popup:** pick from the key (diatonic, borrowed from parallel modes, secondary dominants) or from all chords; tap notes to keep only chords containing them; choose an inversion. Every tap plays the chord.
- **Intensity (0-6)** is set per chord and holds until the next chord: 0 chord only, 1 intro/outro, 2 breakdown, 3 light groove, 4 buildup, 5 full groove, 6 drop.
- **Styles:** house, trance, future bass, drum & bass. Patterns live in `src/lib/audio/styles/` as step strings on a 1/16 grid and are easy to edit.
- **Songs** are saved in the browser's localStorage and can be downloaded or uploaded as JSON (`format: "chordsong"`, `version: 1`; see `src/lib/song/types.ts`). Chord `start` is counted in 1/8 notes from the start of the song.
