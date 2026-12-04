import { describe, expect, it } from 'vitest';
import {
  clampParam, defaultPatch, formatParam, fromSlider, INSTRUMENTS, normalizePatch, patchesEqual, toSlider,
} from '../src/lib/audio/patch';
import { STYLES } from '../src/lib/song/types';

const allParams = INSTRUMENTS.flatMap((i) => i.sections.flatMap((s) => s.params.map((p) => ({ inst: i.id, p }))));

describe('sound patches', () => {
  it('has in-range defaults and unique parameter ids for every instrument and style', () => {
    for (const inst of INSTRUMENTS) {
      const ids = inst.sections.flatMap((s) => s.params.map((p) => p.id));
      expect(new Set(ids).size, inst.id).toBe(ids.length);
      for (const s of inst.sections) for (const id of s.env ?? []) expect(ids, `${inst.id} ${s.title}`).toContain(id);
    }
    for (const style of STYLES) {
      const patch = defaultPatch(style);
      for (const { inst, p } of allParams) {
        expect(clampParam(p, patch[inst][p.id], 'bad'), `${style} ${inst}.${p.id}`).toBe(patch[inst][p.id]);
      }
      expect(patchesEqual(normalizePatch(JSON.parse(JSON.stringify(patch)), style), patch)).toBe(true);
    }
  });

  it('gives styles their own starting sound', () => {
    expect(defaultPatch('futureBass').bass.wave).toBe('square');
    expect(defaultPatch('dnb').bass.voices).toBe(3);
    expect(defaultPatch('house').bass.wave).toBe('sawtooth');
    expect(patchesEqual(defaultPatch('house'), defaultPatch('dnb'))).toBe(false);
  });

  it('repairs stored data: clamps numbers, rejects unknown choices, fills gaps', () => {
    const fixed = normalizePatch({ pad: { wave: 'banana', voices: 99, attack: -1, level: 'loud' }, kick: 7, extra: {} }, 'house');
    const base = defaultPatch('house');
    expect(fixed.pad).toMatchObject({ wave: 'sawtooth', voices: 7, attack: 0.001, level: base.pad.level });
    expect(fixed.kick).toEqual(base.kick);
    expect(Object.keys(fixed).sort()).toEqual(Object.keys(base).sort());
    expect(patchesEqual(normalizePatch(null, 'trance'), defaultPatch('trance'))).toBe(true);
  });

  it('maps sliders to values and back across the whole range', () => {
    for (const { inst, p } of allParams) {
      if (p.options) continue;
      expect(fromSlider(p, 0), `${inst}.${p.id}`).toBeCloseTo(p.min!, 5);
      expect(fromSlider(p, 1), `${inst}.${p.id}`).toBeCloseTo(p.max!, 5);
      const def = p.def as number;
      const back = fromSlider(p, toSlider(p, def));
      expect(Math.abs(back - def), `${inst}.${p.id}`).toBeLessThanOrEqual(Math.max(p.step ?? 0, Math.abs(def) * 0.01));
      let last = -Infinity;
      for (let t = 0; t <= 1; t += 0.05) {
        const v = fromSlider(p, t);
        expect(v).toBeGreaterThanOrEqual(last);
        last = v;
      }
    }
  });

  it('formats values with units', () => {
    const find = (inst: string, id: string) => allParams.find((x) => x.inst === inst && x.p.id === id)!.p;
    expect(formatParam(find('pad', 'attack'), 0.03)).toBe('30 ms');
    expect(formatParam(find('pad', 'release'), 1.5)).toBe('1.50 s');
    expect(formatParam(find('pluck', 'cutoff'), 3800)).toBe('3.80 kHz');
    expect(formatParam(find('pad', 'cutoff'), 260)).toBe('260 Hz');
    expect(formatParam(find('pad', 'level'), -21)).toBe('-21.0 dB');
    expect(formatParam(find('pad', 'sustain'), 0.85)).toBe('85%');
    expect(formatParam(find('pad', 'wave'), 'square')).toBe('square');
  });
});
