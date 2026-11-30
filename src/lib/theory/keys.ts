import { mod12 } from './notes';
import { chordPitchClasses, qualityByIntervals } from './chords';

export const MODES = {
  major: { name: 'Major', scale: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Minor', scale: [0, 2, 3, 5, 7, 8, 10] },
  dorian: { name: 'Dorian', scale: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { name: 'Phrygian', scale: [0, 1, 3, 5, 7, 8, 10] },
  lydian: { name: 'Lydian', scale: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { name: 'Mixolydian', scale: [0, 2, 4, 5, 7, 9, 10] },
  harmonicMinor: { name: 'Harmonic minor', scale: [0, 2, 3, 5, 7, 8, 11] },
} as const;

export type Mode = keyof typeof MODES;
export const MODE_IDS = Object.keys(MODES) as Mode[];
export const isMode = (m: unknown): m is Mode => typeof m === 'string' && m in MODES;

export interface KeySig {
  tonic: number;
  mode: Mode;
}

export interface KeyChord {
  root: number;
  quality: string;
  roman: string;
  /** Where the chord comes from when it is not diatonic. */
  source?: string;
}

/** Offset from each mode's tonic down to its relative major, for spelling. */
const REL_MAJOR: Record<Mode, number> = {
  major: 0, minor: 3, dorian: 10, phrygian: 8, lydian: 7, mixolydian: 5, harmonicMinor: 3,
};
const FLAT_MAJORS = new Set([5, 10, 3, 8, 1]);

export function prefersFlats(key: KeySig): boolean {
  return FLAT_MAJORS.has(mod12(key.tonic + REL_MAJOR[key.mode]));
}

const NUMERALS = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
const LOWER = new Set(['min', 'dim', 'min7', 'm7b5', 'dim7', 'm6', 'min9']);
const ROMAN_SUFFIX: Record<string, string> = {
  maj: '', min: '', dim: '°', aug: '+', '7': '7', maj7: 'maj7', min7: '7', m7b5: 'ø7', dim7: '°7',
};

export function roman(key: KeySig, root: number, qualityId: string): string {
  const n = NUMERALS[mod12(root - key.tonic)];
  const cased = LOWER.has(qualityId) ? n.toLowerCase() : n;
  return cased + (ROMAN_SUFFIX[qualityId] ?? qualityId);
}

/** The seven chords built on the scale degrees, as triads or seventh chords. */
export function diatonicChords(key: KeySig, sevenths = false): KeyChord[] {
  const scale = MODES[key.mode].scale;
  const out: KeyChord[] = [];
  for (let d = 0; d < 7; d++) {
    const at = (k: number) => scale[(d + k) % 7] + (d + k >= 7 ? 12 : 0) - scale[d];
    const triad = [0, at(2), at(4)];
    // Harmonic minor produces a few sevenths outside the quality table; use the triad there.
    const q = (sevenths && qualityByIntervals([...triad, at(6)])) || qualityByIntervals(triad);
    if (!q) continue;
    const root = mod12(key.tonic + scale[d]);
    out.push({ root, quality: q.id, roman: roman(key, root, q.id) });
  }
  return out;
}

const id = (c: { root: number; quality: string }) => `${c.root}|${c.quality}`;

/** Chords from the parallel modes (same tonic) that are not in the key itself. */
export function borrowedChords(key: KeySig, sevenths = false): KeyChord[] {
  const seen = new Set(diatonicChords(key, sevenths).map(id));
  const out: KeyChord[] = [];
  for (const mode of MODE_IDS) {
    if (mode === key.mode) continue;
    for (const c of diatonicChords({ tonic: key.tonic, mode }, sevenths)) {
      if (seen.has(id(c))) continue;
      seen.add(id(c));
      out.push({ ...c, roman: roman(key, c.root, c.quality), source: MODES[mode].name });
    }
  }
  return out;
}

/** Dominant sevenths that resolve to each major or minor chord of the key other than the tonic. */
export function secondaryDominants(key: KeySig): KeyChord[] {
  const diatonic = new Set(diatonicChords(key, true).map(id));
  const out: KeyChord[] = [];
  for (const target of diatonicChords(key).slice(1)) {
    if (target.quality !== 'maj' && target.quality !== 'min') continue;
    const c = { root: mod12(target.root + 7), quality: '7' };
    if (diatonic.has(id(c))) continue;
    out.push({ ...c, roman: `V7/${target.roman}`, source: 'Secondary dominant' });
  }
  return out;
}

/** Sus2 and sus4 chords on each scale degree whose notes all stay inside the key. */
export function susChords(key: KeySig): KeyChord[] {
  const scale = new Set(MODES[key.mode].scale.map((i) => mod12(key.tonic + i)));
  const out: KeyChord[] = [];
  for (const quality of ['sus2', 'sus4']) {
    for (const step of MODES[key.mode].scale) {
      const root = mod12(key.tonic + step);
      if (chordPitchClasses(root, quality).every((pc) => scale.has(pc))) {
        out.push({ root, quality, roman: roman(key, root, quality) });
      }
    }
  }
  return out;
}
