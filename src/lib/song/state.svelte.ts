import { blankSong, MAX_MEASURES, newId, parseSong } from './io';
import { lastSongId, listSongs, loadSong, removeSong, saveSong, type LibraryEntry } from './storage';
import { convertMeter, EPM, placeChord, totalEighths, type Snap } from './time';
import type { ChordEvent, Meter, Song, StyleId } from './types';
import { STYLE_DEFS } from '../audio/styles';
import { mod12 } from '../theory/notes';

function initialSong(): Song {
  const last = lastSongId();
  const entries = listSongs();
  for (const id of [last, ...entries.map((e) => e.id)]) {
    const song = id && loadSong(id);
    if (song) return song;
  }
  return blankSong();
}

export const app = $state({
  song: initialSong(),
  library: listSongs() as LibraryEntry[],
  snap: 'beat' as Snap,
  loop: true,
  /** Measure index playback starts from. */
  playFrom: 0,
  saveFailed: false,
});

/**
 * The chord panel's session. While it is open the sequencer previews `preview`
 * in place of the chord at `original`; nothing reaches the song until Save.
 */
export const editor = $state({
  open: false,
  /** Bumped on every open so the panel starts from fresh state. */
  session: 0,
  /** Proposed start, in eighths. */
  pos: 0,
  /** Start of the chord being edited, or null when adding. */
  original: null as number | null,
  preview: null as ChordEvent | null,
  /** False until a chord (or a rest) has been chosen for the preview. */
  picked: false,
  /** Move mode: the panel shrinks to a bar and taps on the grid place the chord being edited. */
  moving: false,
  /** Where the proposal sat when move mode began, to go back to on cancel. */
  moveFrom: 0,
  /** True when the panel was reopened on another chord while already open, so it swaps in place instead of sliding. */
  swapped: false,
});

export function openEditor(pos: number, original: number | null): void {
  Object.assign(editor, { open: true, moving: false, swapped: editor.open, session: editor.session + 1, pos, original, preview: null, picked: false });
}

export function startMove(): void {
  editor.moveFrom = editor.pos;
  editor.moving = true;
}

export function cancelMove(): void {
  editor.pos = editor.moveFrom;
  editor.moving = false;
}

export function closeEditor(): void {
  editor.open = false;
  editor.moving = false;
  editor.swapped = false;
  editor.preview = null;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export function saveNow(): void {
  clearTimeout(timer);
  timer = undefined;
  app.saveFailed = !saveSong($state.snapshot(app.song) as Song);
  app.library = listSongs();
}

/** Call after any change to the song; saves shortly afterwards. */
export function touch(): void {
  clearTimeout(timer);
  timer = setTimeout(saveNow, 400);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => timer && saveNow());
}

export function upsertChord(chord: ChordEvent, originalStart?: number): void {
  app.song.chords = placeChord(app.song.chords, chord, originalStart);
  touch();
}

export function removeChord(start: number): void {
  app.song.chords = app.song.chords.filter((c) => c.start !== start);
  touch();
}

/** Move a chord to a free position. Returns false (and does nothing) when another chord starts there. */
export function moveChord(from: number, to: number): boolean {
  const chord = app.song.chords.find((c) => c.start === from);
  if (!chord || from === to || to < 0 || to >= totalEighths(app.song)) return false;
  if (app.song.chords.some((c) => c.start === to)) return false;
  upsertChord({ ...($state.snapshot(chord) as ChordEvent), start: to }, from);
  return true;
}

export function setMeter(meter: Meter): void {
  closeEditor();
  app.song.chords = convertMeter($state.snapshot(app.song.chords) as ChordEvent[], app.song.meter, meter);
  app.song.meter = meter;
  touch();
}

export function setStyle(style: StyleId): void {
  app.song.style = style;
  // A fresh song takes the style's usual tempo; an existing one keeps its own.
  if (!app.song.chords.length) app.song.tempo = STYLE_DEFS[style].tempo;
  touch();
}

export function addMeasures(n = 4): void {
  app.song.measures = Math.min(MAX_MEASURES, app.song.measures + n);
  touch();
}

/** Number of chords that removing the last n measures would delete. */
export function chordsInLastMeasures(n = 4): number {
  const end = (app.song.measures - n) * EPM[app.song.meter];
  return app.song.chords.filter((c) => c.start >= end).length;
}

export function removeMeasures(n = 4): void {
  if (app.song.measures <= n) return;
  closeEditor();
  app.song.measures -= n;
  const end = totalEighths(app.song);
  app.song.chords = app.song.chords.filter((c) => c.start < end);
  app.playFrom = Math.min(app.playFrom, app.song.measures - 1);
  touch();
}

export function transpose(semitones: number): void {
  const shift = (k: { tonic: number }) => (k.tonic = mod12(k.tonic + semitones));
  shift(app.song.key);
  for (const c of app.song.chords) {
    c.root = mod12(c.root + semitones);
    if (c.key) shift(c.key);
  }
  touch();
}

function show(song: Song): void {
  if (timer) saveNow();
  closeEditor();
  app.song = song;
  app.playFrom = 0;
  saveNow();
}

export function newSong(): void {
  show(blankSong());
}

export function openSong(id: string): boolean {
  const song = loadSong(id);
  if (song) show(song);
  return !!song;
}

export function duplicateSong(): void {
  const copy = $state.snapshot(app.song) as Song;
  show({ ...copy, id: newId(), title: `${copy.title} copy` });
}

export function deleteSong(id: string): void {
  removeSong(id);
  app.library = listSongs();
  if (id !== app.song.id) return;
  clearTimeout(timer);
  timer = undefined;
  const next = app.library.map((e) => loadSong(e.id)).find((s) => s);
  show(next ?? blankSong());
}

/** Imports a song from JSON text. Throws with a readable message when the file is invalid. */
export function importSong(text: string): void {
  const song = parseSong(text);
  if (listSongs().some((e) => e.id === song.id)) song.id = newId();
  show(song);
}
