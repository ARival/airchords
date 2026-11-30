import { describe, expect, it } from 'vitest';
import { Accompanist, type Voices } from '../src/lib/audio/accompaniment';
import { getPattern, STEPS, STYLE_DEFS } from '../src/lib/audio/styles';
import { blankSong } from '../src/lib/song/io';
import { METERS, STYLES, type ChordEvent, type Song } from '../src/lib/song/types';

type Call = { voice: keyof Voices; step: number; args: unknown[] };

function run(song: Song, steps = song.measures * STEPS[song.meter]) {
  const calls: Call[] = [];
  let step = 0;
  const voices = new Proxy({} as Voices, {
    get: (_, voice: string) => (...args: unknown[]) => calls.push({ voice: voice as keyof Voices, step, args }),
  });
  const acc = new Accompanist(voices);
  for (; step < steps; step++) acc.step(song, step, step * 0.1, 0.1);
  const count = (voice: keyof Voices) => calls.filter((c) => c.voice === voice).length;
  return { calls, count, stepsOf: (voice: keyof Voices) => calls.filter((c) => c.voice === voice).map((c) => c.step) };
}

const chord = (start: number, intensity: number, over: Partial<ChordEvent> = {}): ChordEvent => ({
  start, root: 9, quality: 'min', inversion: 0, intensity, key: null, rest: false, ...over,
});
const song = (chords: ChordEvent[], over: Partial<Song> = {}): Song => ({ ...blankSong(), measures: 1, chords, ...over });

const STEP_KEYS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'bass', 'sub', 'pluck', 'stab'] as const;

describe('patterns', () => {
  it('has a pattern for every style, meter and intensity, with bar-aligned lengths', () => {
    for (const style of STYLES)
      for (const meter of METERS)
        for (let level = 1; level <= 6; level++) {
          const p = getPattern(style, meter, level);
          const where = `${style} ${meter} ${level}`;
          expect(p.pad || p.stab || p.kick, where).toBeTruthy();
          for (const k of STEP_KEYS) {
            const s = p[k];
            if (!s) continue;
            // A pattern must tile evenly into one or two bars so it cannot drift against the bar line.
            expect((STEPS[meter] * 2) % s.length, `${where} ${k}="${s}"`).toBe(0);
          }
        }
  });

  it('gets fuller as intensity rises', () => {
    for (const style of STYLES)
      for (const meter of METERS) {
        // A breakdown (2) trades drums for a busy arp, so it is compared with the intro only.
        const count = (level: number) => {
          const r = run(song([chord(0, level)], { style, meter, measures: 2 }));
          return r.calls.filter((c) => !['padCutoff', 'duck', 'padOn', 'padOff'].includes(c.voice)).length;
        };
        const hits = [1, 3, 5, 6].map(count);
        expect(hits, `${style} ${meter}`).toEqual([...hits].sort((a, b) => a - b));
        expect(hits[3], `${style} ${meter}`).toBeGreaterThan(hits[0]);
        expect(count(2), `${style} ${meter}`).toBeGreaterThan(count(1));
      }
  });

  it('uses the right drums per section', () => {
    for (const style of STYLES)
      for (const meter of METERS) {
        const at = (level: number) => run(song([chord(0, level)], { style, meter, measures: 2 }));
        const where = `${style} ${meter}`;
        for (const quiet of [1, 2]) expect(at(quiet).count('kick'), where).toBe(0);
        expect(at(3).count('kick'), where).toBeGreaterThan(0);
        expect(at(5).count('kick'), where).toBeGreaterThan(0);
        expect(at(5).count('snare') + at(5).count('clap'), where).toBeGreaterThan(0);
        expect(at(6).count('crash'), where).toBe(1);
        expect(at(6).count('stab'), where).toBeGreaterThan(0);
      }
  });
});

describe('accompanist', () => {
  it('plays only the chord at intensity 0', () => {
    const r = run(song([chord(0, 0)]));
    expect(new Set(r.calls.map((c) => c.voice))).toEqual(new Set(['padOn', 'padCutoff']));
    expect(r.calls.find((c) => c.voice === 'padOn')!.args[0]).toEqual([45, 52, 57, 60, 64, 69]);
  });

  it('is silent before the first chord', () => {
    expect(run(song([chord(8, 5)], { measures: 2 })).calls.every((c) => c.step >= 16)).toBe(true);
  });

  it('holds intensity until the next chord and re-triggers the pad on each chord', () => {
    const r = run(song([chord(0, 5), chord(8, 1)], { measures: 2 }));
    expect(r.stepsOf('kick')).toEqual([0, 4, 8, 12]);
    expect(r.stepsOf('padOn')).toEqual([0, 16]);
    expect(r.stepsOf('padOff')).toEqual([16]);
  });

  it('keeps the last intensity command on chords that carry none', () => {
    const plain = (start: number): ChordEvent => ({ start, root: 9, quality: 'min', inversion: 0, key: null, rest: false });
    const r = run(song([plain(0), chord(8, 5), plain(16), chord(24, 0)], { measures: 4 }));
    expect(r.stepsOf('kick')).toEqual([16, 20, 24, 28, 32, 36, 40, 44]);
  });

  it('keeps drums but drops harmony on a rest', () => {
    const r = run(song([chord(0, 5, { rest: true })]));
    expect(r.count('kick')).toBe(4);
    expect(r.count('padOn') + r.count('bass') + r.count('pluck')).toBe(0);
  });

  it('follows the inversion in the bass', () => {
    const bassNote = (inversion: number) => run(song([chord(0, 5, { inversion })])).calls.find((c) => c.voice === 'bass')!.args[0];
    expect(bassNote(0)).toBe(33);
    expect(bassNote(1)).toBe(36);
  });

  it('builds up: roll accelerates, kick drops out, riser climbs, then stops', () => {
    const r = run(song([chord(0, 4), chord(8, 4), chord(16, 6)], { measures: 3 }));
    const rolls = r.stepsOf('snare').filter((s) => s < 32);
    const firstHalf = rolls.filter((s) => s < 16).length;
    const lastQuarter = rolls.filter((s) => s >= 24).length;
    expect(firstHalf).toBe(4);
    expect(lastQuarter).toBeGreaterThanOrEqual(8);
    expect(r.stepsOf('kick').filter((s) => s >= 24 && s < 32)).toEqual([]);
    const riser = r.calls.filter((c) => c.voice === 'riser').map((c) => c.args[0] as number);
    expect(riser).toEqual([...riser].sort((a, b) => a - b));
    expect(riser.at(-1)).toBeGreaterThan(0.9);
    expect(r.stepsOf('riserOff')).toEqual([32]);
    expect(r.stepsOf('crash')).toEqual([32]);
  });

  it('never schedules a note past the end of its chord', () => {
    for (const style of STYLES) {
      const r = run(song([chord(0, 6), chord(3, 5), chord(4, 3)], { style }));
      for (const c of r.calls) {
        if (!['bass', 'sub', 'pluck', 'stab'].includes(c.voice)) continue;
        const end = c.step < 6 ? 6 : c.step < 8 ? 8 : 16;
        expect(c.step + (c.args[1] as number) / 0.1, `${style} ${c.voice} at ${c.step}`).toBeLessThanOrEqual(end);
      }
    }
  });

  it('uses hand-written 6/8 and derived 3/4 patterns', () => {
    expect(run(song([chord(0, 5)], { meter: '6/8' })).stepsOf('kick')).toEqual([0, 6]);
    expect(run(song([chord(0, 5)], { meter: '3/4' })).stepsOf('kick')).toEqual([0, 4, 8]);
    expect(run(song([chord(0, 5)], { meter: '3/4' })).stepsOf('clap')).toEqual([4]);
    expect(Object.keys(STYLE_DEFS)).toEqual([...STYLES]);
  });
});
