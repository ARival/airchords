import type { KeySig } from '../theory/keys';
import type { ChordEvent, Meter, Song } from './types';

/** 1/8 notes per measure. */
export const EPM: Record<Meter, number> = { '4/4': 8, '3/4': 6, '6/8': 6 };
/** 1/8 notes per beat. */
export const BEAT_EIGHTHS: Record<Meter, number> = { '4/4': 2, '3/4': 2, '6/8': 3 };

export const SNAPS = ['bar', 'beat', 'eighth'] as const;
export type Snap = (typeof SNAPS)[number];

export function snapEighths(meter: Meter, snap: Snap): number {
  return snap === 'bar' ? EPM[meter] : snap === 'beat' ? BEAT_EIGHTHS[meter] : 1;
}

export const totalEighths = (song: Pick<Song, 'measures' | 'meter'>) => song.measures * EPM[song.meter];

/** Index of the chord sounding at a position, or -1 before the first chord. */
export function chordIndexAt(chords: ChordEvent[], eighth: number): number {
  let idx = -1;
  for (let i = 0; i < chords.length && chords[i].start <= eighth; i++) idx = i;
  return idx;
}

/** A chord lasts until the next chord, or the end of the song. */
export function chordEnd(song: Song, idx: number): number {
  return idx + 1 < song.chords.length ? song.chords[idx + 1].start : totalEighths(song);
}

/** The key in force at a position: the last key change strictly before it, else the song key. */
export function keyAt(song: Song, eighth: number): KeySig {
  let key = song.key;
  for (const c of song.chords) {
    if (c.start >= eighth) break;
    if (c.key) key = c.key;
  }
  return key;
}

/** Start and end (in eighths) of the run of consecutive chords sharing chord idx's intensity. */
export function intensityRun(song: Song, idx: number): [number, number] {
  const level = song.chords[idx].intensity;
  let a = idx;
  let b = idx;
  while (a > 0 && song.chords[a - 1].intensity === level) a--;
  while (b + 1 < song.chords.length && song.chords[b + 1].intensity === level) b++;
  return [song.chords[a].start, chordEnd(song, b)];
}

export function sortChords(chords: ChordEvent[]): ChordEvent[] {
  const byStart = new Map<number, ChordEvent>();
  for (const c of chords) byStart.set(c.start, c);
  return [...byStart.values()].sort((a, b) => a.start - b.start);
}

/** Move chords to the same measure and relative place within it under a new meter. */
export function convertMeter(chords: ChordEvent[], from: Meter, to: Meter): ChordEvent[] {
  const a = EPM[from];
  const b = EPM[to];
  if (a === b) return chords;
  return sortChords(
    chords.map((c) => {
      const within = Math.min(b - 1, Math.round(((c.start % a) * b) / a));
      return { ...c, start: Math.floor(c.start / a) * b + within };
    }),
  );
}

export function positionLabel(meter: Meter, eighth: number): string {
  const epm = EPM[meter];
  const beat = (eighth % epm) / BEAT_EIGHTHS[meter] + 1;
  return `Bar ${Math.floor(eighth / epm) + 1}, beat ${Number.isInteger(beat) ? beat : beat.toFixed(2).replace(/0$/, '')}`;
}
