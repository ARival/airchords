import type { Meter } from '../../song/types';

/**
 * One bar (or more) of accompaniment on a 1/16-note grid. Step strings repeat
 * for the length of the chord, so "x..." means "every quarter note".
 *
 * Drum steps:  X accent, x normal, o ghost, . rest
 * Bass steps:  r root, u root an octave up, f fifth (capitals accent)
 * Pluck steps: 1-9 pick a chord tone counting up from the lowest note
 */
export interface Pattern {
  kick?: string;
  snare?: string;
  clap?: string;
  hat?: string;
  ohat?: string;
  bass?: string;
  /** Bass note length in steps. */
  bassLen?: number;
  sub?: string;
  subLen?: number;
  pluck?: string;
  /** Short full-chord hits on the lead synth. */
  stab?: string;
  /** Sustain the chord on the pad for its whole length. */
  pad: boolean;
  padVel?: number;
  /** Pad low-pass cutoff in Hz. */
  cutoff: number;
  /** Sidechain depth (0-1) applied on every kick. */
  duck?: number;
  /** Crash cymbal when this intensity is entered. */
  crash?: boolean;
  /** Buildup: accelerating snare roll, riser and opening filter across the section. */
  roll?: boolean;
}

export type Level = 1 | 2 | 3 | 4 | 5 | 6;
export type LevelPatterns = Record<Level, Pattern>;

export interface StyleDef {
  name: string;
  /** Suggested tempo, applied when the style is picked on an empty song. */
  tempo: number;
  bassWave: 'sawtooth' | 'square' | 'fatsawtooth';
  patterns: { '4/4': LevelPatterns } & Partial<Record<Meter, Partial<LevelPatterns>>>;
}
