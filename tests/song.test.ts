import { describe, expect, it } from 'vitest';
import { blankSong, normalizeSong, parseSong, serializeSong } from '../src/lib/song/io';
import { chordEnd, chordIndexAt, convertMeter, intensityRun, keyAt, snapEighths } from '../src/lib/song/time';
import type { ChordEvent, Song } from '../src/lib/song/types';

const chord = (start: number, over: Partial<ChordEvent> = {}): ChordEvent => ({
  start, root: 0, quality: 'maj', inversion: 0, intensity: 3, key: null, rest: false, ...over,
});

function song(chords: ChordEvent[], over: Partial<Song> = {}): Song {
  return { ...blankSong(), chords, ...over };
}

describe('import / export', () => {
  it('round-trips a song', () => {
    const s = song([chord(0, { quality: 'min7', inversion: 2, key: { tonic: 3, mode: 'dorian' } }), chord(5, { rest: true, intensity: 6 })], {
      title: 'Test', tempo: 138, meter: '6/8', style: 'trance', measures: 12,
    });
    expect(parseSong(serializeSong(s))).toEqual(s);
  });

  it('rejects files that are not songs', () => {
    expect(() => parseSong('nope')).toThrow(/valid JSON/);
    expect(() => parseSong('[]')).toThrow(/Chordsong/);
    expect(() => parseSong('{"format":"chordsong","version":2,"chords":[]}')).toThrow(/version/);
    expect(() => parseSong('{"format":"chordsong","version":1}')).toThrow(/chord list/);
  });

  it('clamps values and drops bad chords', () => {
    const s = normalizeSong({
      format: 'chordsong', version: 1, tempo: 999, meter: '5/4', style: 'polka', measures: 2,
      chords: [
        chord(4, { intensity: 42, inversion: 9, root: 14 }),
        chord(4, { quality: 'min' }),
        chord(99),
        chord(0, { quality: 'nonsense' }),
        null,
      ],
    });
    expect(s.tempo).toBe(240);
    expect(s.meter).toBe('4/4');
    expect(s.style).toBe('house');
    expect(s.chords).toEqual([chord(4, { quality: 'min' })]);
    const clamped = normalizeSong({ format: 'chordsong', version: 1, chords: [chord(0, { intensity: 42, inversion: 9, root: 14 })] });
    expect(clamped.chords[0]).toMatchObject({ intensity: 6, inversion: 2, root: 2 });
  });
});

describe('timing', () => {
  const s = song([chord(0, { intensity: 1 }), chord(8, { intensity: 4, key: { tonic: 7, mode: 'major' } }), chord(12, { intensity: 4 }), chord(16, { intensity: 6 })], { measures: 4 });

  it('finds the sounding chord and where it ends', () => {
    expect(chordIndexAt(s.chords, 0)).toBe(0);
    expect(chordIndexAt(s.chords, 11.5)).toBe(1);
    expect(chordIndexAt(song([chord(4)]).chords, 3)).toBe(-1);
    expect(chordEnd(s, 0)).toBe(8);
    expect(chordEnd(s, 3)).toBe(32);
  });

  it('applies key changes to later chords only', () => {
    expect(keyAt(s, 8)).toEqual(s.key);
    expect(keyAt(s, 9)).toEqual({ tonic: 7, mode: 'major' });
  });

  it('spans a buildup across consecutive chords', () => {
    expect(intensityRun(s, 1)).toEqual([8, 16]);
    expect(intensityRun(s, 2)).toEqual([8, 16]);
    expect(intensityRun(s, 3)).toEqual([16, 32]);
  });

  it('snaps per meter', () => {
    expect([snapEighths('4/4', 'bar'), snapEighths('4/4', 'beat'), snapEighths('4/4', 'eighth')]).toEqual([8, 2, 1]);
    expect([snapEighths('6/8', 'bar'), snapEighths('6/8', 'beat')]).toEqual([6, 3]);
    expect(snapEighths('3/4', 'beat')).toBe(2);
  });

  it('keeps chords in their bar when the meter changes', () => {
    const moved = convertMeter([chord(0), chord(4), chord(8), chord(15)], '4/4', '6/8');
    expect(moved.map((c) => c.start)).toEqual([0, 3, 6, 11]);
    expect(convertMeter(moved, '6/8', '3/4')).toBe(moved);
    expect(convertMeter(moved, '6/8', '4/4').map((c) => c.start)).toEqual([0, 4, 8, 15]);
  });
});
