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

- **Grid:** 4 bars per row. Tap the grid to add a chord at the current snap (bar, beat or 1/8); tap a chord to edit it. Hold a chord to pick it up, drag it along the snap grid (across rows too) and release to place it. A chord lasts until the next one. Tap a bar number to start playback from there.
- **Chord panel:** slides up from the bottom and scrolls the row being edited to the top, where the proposed chord is highlighted in place. While it is open, tapping a chord on the grid selects it for editing; tapping an empty spot moves a chord that is still being added, or starts a new one if an existing chord was being edited. To move an existing chord, use the move button in the panel header: the panel shrinks to a Cancel / Confirm bar and a tap on the grid places the chord. Nothing changes in the song until Save or Confirm. Pick from the key (diatonic, borrowed from parallel modes, secondary dominants) or from all chords; tap notes to keep only chords containing them; choose an inversion. Every tap plays the chord.
- **Intensity (0-6)** is an optional command on a chord, like a tracker effect: switch on “Set intensity” to write one, and every later chord carries on at that level until the next command. A song starts at 0. Levels: 0 chord only, 1 intro/outro, 2 breakdown, 3 light groove, 4 buildup, 5 full groove, 6 drop.
- **Styles:** house, trance, future bass, drum & bass. Patterns live in `src/lib/audio/styles/` as step strings on a 1/16 grid and are easy to edit.
- **Sound editor** (the 🎛 button): every synth and drum can be edited per style while the song plays. Edits are saved automatically per style; named presets can be saved, loaded into any style and deleted. Parameters are declared in `src/lib/audio/patch.ts`, and the editor is generated from that list.
- **Songs** are saved in the browser's localStorage and can be downloaded or uploaded as JSON (`format: "chordsong"`, `version: 2`; see `src/lib/song/types.ts`). Version 1 files, which stored an intensity on every chord, still open and are reduced to the changes. Chord `start` is counted in 1/8 notes from the start of the song.
