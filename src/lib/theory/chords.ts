import { mod12, pcName } from './notes';

export interface Quality {
  id: string;
  /** Suffix appended to the root name, e.g. "m7". */
  suffix: string;
  name: string;
  intervals: number[];
}

export const QUALITIES: Quality[] = [
  { id: 'maj', suffix: '', name: 'Major', intervals: [0, 4, 7] },
  { id: 'min', suffix: 'm', name: 'Minor', intervals: [0, 3, 7] },
  { id: 'dim', suffix: 'dim', name: 'Diminished', intervals: [0, 3, 6] },
  { id: 'aug', suffix: 'aug', name: 'Augmented', intervals: [0, 4, 8] },
  { id: 'sus2', suffix: 'sus2', name: 'Suspended 2nd', intervals: [0, 2, 7] },
  { id: 'sus4', suffix: 'sus4', name: 'Suspended 4th', intervals: [0, 5, 7] },
  { id: '6', suffix: '6', name: 'Major 6th', intervals: [0, 4, 7, 9] },
  { id: 'm6', suffix: 'm6', name: 'Minor 6th', intervals: [0, 3, 7, 9] },
  { id: '7', suffix: '7', name: 'Dominant 7th', intervals: [0, 4, 7, 10] },
  { id: 'maj7', suffix: 'maj7', name: 'Major 7th', intervals: [0, 4, 7, 11] },
  { id: 'min7', suffix: 'm7', name: 'Minor 7th', intervals: [0, 3, 7, 10] },
  { id: 'm7b5', suffix: 'm7♭5', name: 'Half-diminished', intervals: [0, 3, 6, 10] },
  { id: 'dim7', suffix: 'dim7', name: 'Diminished 7th', intervals: [0, 3, 6, 9] },
  { id: 'add9', suffix: 'add9', name: 'Add 9', intervals: [0, 4, 7, 14] },
  { id: '9', suffix: '9', name: 'Dominant 9th', intervals: [0, 4, 7, 10, 14] },
  { id: 'maj9', suffix: 'maj9', name: 'Major 9th', intervals: [0, 4, 7, 11, 14] },
  { id: 'min9', suffix: 'm9', name: 'Minor 9th', intervals: [0, 3, 7, 10, 14] },
  { id: '11', suffix: '11', name: 'Dominant 11th', intervals: [0, 7, 10, 14, 17] },
  { id: '13', suffix: '13', name: 'Dominant 13th', intervals: [0, 4, 10, 14, 21] },
];

const BY_ID = new Map(QUALITIES.map((q) => [q.id, q]));

export function quality(id: string): Quality {
  return BY_ID.get(id) ?? QUALITIES[0];
}

export const isQuality = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);

export function qualityByIntervals(intervals: number[]): Quality | undefined {
  const key = intervals.join(',');
  return QUALITIES.find((q) => q.intervals.join(',') === key);
}

export function chordPitchClasses(root: number, qualityId: string): number[] {
  return quality(qualityId).intervals.map((i) => mod12(root + i));
}

/** True when the chord contains every one of the given pitch classes. */
export function chordContains(root: number, qualityId: string, pcs: number[]): boolean {
  const have = new Set(chordPitchClasses(root, qualityId));
  return pcs.every((pc) => have.has(mod12(pc)));
}

export function inversionCount(qualityId: string): number {
  return quality(qualityId).intervals.length;
}

export function clampInversion(qualityId: string, inversion: number): number {
  return Math.max(0, Math.min(inversionCount(qualityId) - 1, Math.floor(inversion) || 0));
}

/**
 * MIDI notes for a chord, lowest first. Each inversion step moves the lowest
 * note up an octave; the result is kept in a mid register.
 */
export function voicing(root: number, qualityId: string, inversion = 0): number[] {
  const q = quality(qualityId);
  const base = 48 + mod12(root);
  let notes = q.intervals.map((i) => base + i).sort((a, b) => a - b);
  const inv = clampInversion(qualityId, inversion);
  for (let i = 0; i < inv; i++) {
    notes.push(notes.shift()! + 12);
    notes.sort((a, b) => a - b);
  }
  while (notes[0] >= 58) notes = notes.map((n) => n - 12);
  return notes;
}

/**
 * A wide two-handed voicing for the main chord synth, lowest note first.
 * Left hand: bass note, fifth, bass note an octave up (the fifth only in root
 * position, where it is sure to belong to the chord). Right hand: the remaining
 * chord tones climbing from there, capped by the bass note again on top.
 * C major gives C2 G2 C3 | E3 G3 C4.
 */
export function thickVoicing(root: number, qualityId: string, inversion = 0): number[] {
  const bass = bassPc(root, qualityId, inversion);
  const low = 36 + bass;
  const left = [low, low + 12];
  const fifth = quality(qualityId).intervals.find((i) => i >= 6 && i <= 8);
  if (bass === mod12(root) && fifth) left.splice(1, 0, low + fifth);
  const above = [...new Set(chordPitchClasses(root, qualityId).map((pc) => mod12(pc - bass)))]
    .filter((offset) => offset > 0)
    .sort((a, b) => a - b);
  return [...left, ...above.map((offset) => low + 12 + offset), low + 24];
}

/** Pitch class of the lowest note, i.e. the bass of a slash chord. */
export function bassPc(root: number, qualityId: string, inversion = 0): number {
  return mod12(voicing(root, qualityId, inversion)[0]);
}

/** Bass register MIDI note (E1..D♯2) for a pitch class. */
export function bassMidi(pc: number): number {
  const p = mod12(pc);
  return p >= 4 ? 24 + p : 36 + p;
}

export function chordName(root: number, qualityId: string, inversion = 0, preferFlat = false): string {
  const name = pcName(root, preferFlat) + quality(qualityId).suffix;
  const bass = bassPc(root, qualityId, inversion);
  return bass === mod12(root) ? name : `${name}/${pcName(bass, preferFlat)}`;
}

export const INVERSION_LABELS = ['Root', '1st', '2nd', '3rd', '4th'];
