import { describe, expect, it } from 'vitest';
import { bassPc, chordContains, chordPitchClasses, chordName, QUALITIES, thickVoicing, voicing } from '../src/lib/theory/chords';
import { borrowedChords, diatonicChords, MODE_IDS, MODES, secondaryDominants, susChords } from '../src/lib/theory/keys';

const names = (cs: { root: number; quality: string }[]) => cs.map((c) => chordName(c.root, c.quality));

describe('chords', () => {
  it('builds inversions by raising the lowest note', () => {
    expect(voicing(0, 'maj', 0)).toEqual([48, 52, 55]);
    expect(voicing(0, 'maj', 1)).toEqual([52, 55, 60]);
    expect(voicing(0, 'maj', 2)).toEqual([55, 60, 64]);
    expect(bassPc(9, 'min7', 1)).toBe(0);
  });

  it('keeps every voicing in a playable register with all chord tones', () => {
    for (const q of QUALITIES)
      for (let root = 0; root < 12; root++)
        for (let inv = 0; inv < q.intervals.length; inv++) {
          const v = voicing(root, q.id, inv);
          expect(v).toHaveLength(q.intervals.length);
          expect(v[0]).toBeGreaterThanOrEqual(36);
          expect(v[v.length - 1]).toBeLessThanOrEqual(84);
        }
  });

  it('builds the wide two-handed voicing: root-fifth-root, then the rest with the root on top', () => {
    expect(thickVoicing(0, 'maj')).toEqual([36, 43, 48, 52, 55, 60]);
    expect(thickVoicing(9, 'min7')).toEqual([45, 52, 57, 60, 64, 67, 69]);
    // Inverted: the left hand doubles the bass note and skips the fifth, which may not be in the chord.
    expect(thickVoicing(5, 'maj', 1)).toEqual([45, 57, 60, 65, 69]);
    for (const q of QUALITIES)
      for (let root = 0; root < 12; root++)
        for (let inv = 0; inv < q.intervals.length; inv++) {
          const v = thickVoicing(root, q.id, inv);
          expect(v).toEqual([...v].sort((a, b) => a - b));
          expect(new Set(v.map((n) => n % 12))).toEqual(new Set(chordPitchClasses(root, q.id)));
          expect(v.at(-1)! - v[0]).toBe(24);
        }
  });

  it('names slash chords', () => {
    expect(chordName(9, 'min7', 1)).toBe('Am7/C');
    expect(chordName(10, 'maj', 0, true)).toBe('B♭');
  });

  it('filters by contained notes', () => {
    expect(chordContains(0, 'maj', [4, 7])).toBe(true);
    expect(chordContains(0, 'maj', [4, 9])).toBe(false);
    expect(chordContains(0, 'maj', [])).toBe(true);
    const withCEG = QUALITIES.flatMap((q) => Array.from({ length: 12 }, (_, root) => ({ root, quality: q.id }))).filter(
      (c) => chordContains(c.root, c.quality, [0, 4, 7]),
    );
    expect(names(withCEG)).toEqual(expect.arrayContaining(['C', 'Am7', 'Cmaj7', 'C7', 'Fmaj9']));
    expect(names(withCEG)).not.toContain('Cm');
  });
});

describe('keys', () => {
  it('lists diatonic triads and sevenths', () => {
    expect(names(diatonicChords({ tonic: 0, mode: 'major' }))).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(diatonicChords({ tonic: 0, mode: 'major' }).map((c) => c.roman)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    expect(names(diatonicChords({ tonic: 9, mode: 'minor' }, true))).toEqual(['Am7', 'Bm7♭5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7']);
  });

  it('gives seven chords in every mode and key', () => {
    for (const mode of MODE_IDS)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const sevenths of [false, true]) expect(diatonicChords({ tonic, mode }, sevenths)).toHaveLength(7);
  });

  it('borrows from parallel modes without repeating diatonic chords', () => {
    const key = { tonic: 0, mode: 'major' as const };
    const borrowed = borrowedChords(key);
    expect(names(borrowed)).toEqual(expect.arrayContaining(['Cm', 'Fm', 'A♯', 'G♯', 'D♯']));
    expect(borrowed.find((c) => c.root === 8 && c.quality === 'maj')?.roman).toBe('♭VI');
    const diatonic = new Set(names(diatonicChords(key)));
    expect(names(borrowed).filter((n) => diatonic.has(n))).toEqual([]);
    expect(new Set(names(borrowed)).size).toBe(borrowed.length);
  });

  it('finds secondary dominants', () => {
    const sec = secondaryDominants({ tonic: 0, mode: 'major' });
    expect(sec.map((c) => `${c.roman}=${chordName(c.root, c.quality)}`)).toEqual([
      'V7/ii=A7', 'V7/iii=B7', 'V7/IV=C7', 'V7/V=D7', 'V7/vi=E7',
    ]);
  });

  it('lists the sus chords that stay in the key', () => {
    expect(names(susChords({ tonic: 0, mode: 'major' }))).toEqual([
      'Csus2', 'Dsus2', 'Fsus2', 'Gsus2', 'Asus2', 'Csus4', 'Dsus4', 'Esus4', 'Gsus4', 'Asus4',
    ]);
    expect(susChords({ tonic: 0, mode: 'major' }).map((c) => c.roman).slice(0, 2)).toEqual(['Isus2', 'IIsus2']);
    expect(names(susChords({ tonic: 9, mode: 'minor' }))).toEqual(expect.arrayContaining(['Asus2', 'Asus4', 'Esus4', 'Dsus2']));
    for (const mode of MODE_IDS)
      for (let tonic = 0; tonic < 12; tonic++) {
        const key = { tonic, mode };
        const scale = new Set(MODES[mode].scale.map((i) => (tonic + i) % 12));
        const sus = susChords(key);
        expect(sus.length).toBeGreaterThan(0);
        expect(new Set(names(sus)).size).toBe(sus.length);
        for (const c of sus) expect(chordPitchClasses(c.root, c.quality).every((pc) => scale.has(pc))).toBe(true);
      }
  });
});
