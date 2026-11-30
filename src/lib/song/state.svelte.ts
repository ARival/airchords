import { blankSong, MAX_MEASURES, newId, parseSong } from './io';
import { lastSongId, listSongs, loadSong, removeSong, saveSong, type LibraryEntry } from './storage';
import { convertMeter, EPM, sortChords, totalEighths, type Snap } from './time';
import type { ChordEvent, Meter, Song } from './types';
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
  const rest = app.song.chords.filter((c) => c.start !== originalStart && c.start !== chord.start);
  app.song.chords = sortChords([...rest, chord]);
  touch();
}

export function removeChord(start: number): void {
  app.song.chords = app.song.chords.filter((c) => c.start !== start);
  touch();
}

export function setMeter(meter: Meter): void {
  app.song.chords = convertMeter($state.snapshot(app.song.chords) as ChordEvent[], app.song.meter, meter);
  app.song.meter = meter;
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
