import type { KeySig } from '../theory/keys';

export const METERS = ['4/4', '3/4', '6/8'] as const;
export type Meter = (typeof METERS)[number];

export const STYLES = ['house', 'trance', 'futureBass', 'dnb'] as const;
export type StyleId = (typeof STYLES)[number];

export const INTENSITIES = [
  { level: 0, name: 'None', hint: 'chord only' },
  { level: 1, name: 'Intro / outro', hint: 'soft pad, sub' },
  { level: 2, name: 'Breakdown / bridge', hint: 'pad, pluck, no kick' },
  { level: 3, name: 'Light groove', hint: 'soft kick, hats' },
  { level: 4, name: 'Buildup', hint: 'snare roll, riser' },
  { level: 5, name: 'Full groove', hint: 'hard drums, bass' },
  { level: 6, name: 'Drop / peak', hint: 'everything, lead stabs' },
] as const;
export const MAX_INTENSITY = INTENSITIES.length - 1;

export interface ChordEvent {
  /** Position in 1/8 notes from the start of the song. */
  start: number;
  root: number;
  quality: string;
  inversion: number;
  /**
   * Optional accompaniment-intensity command. Like a tracker effect it stays in
   * force until the next chord that carries one; a song starts at 0.
   */
  intensity?: number;
  /** A key change that applies from this chord onward, or null. */
  key: KeySig | null;
  /** Silence the harmony; drums still follow the intensity. */
  rest: boolean;
}

export interface Song {
  format: 'chordsong';
  version: 2;
  id: string;
  title: string;
  /** Beats per minute; the beat is a quarter note, or a dotted quarter in 6/8. */
  tempo: number;
  meter: Meter;
  key: KeySig;
  style: StyleId;
  measures: number;
  /** Sorted by start, one chord per start position. */
  chords: ChordEvent[];
}
