import type { Meter, StyleId } from '../../song/types';
import { dnb } from './dnb';
import { futureBass } from './futureBass';
import { house } from './house';
import { trance } from './trance';
import type { Level, Pattern, StyleDef } from './types';

export type { Pattern, StyleDef } from './types';

export const STYLE_DEFS: Record<StyleId, StyleDef> = { house, trance, futureBass, dnb };

/** Steps (1/16 notes) per measure. */
export const STEPS: Record<Meter, number> = { '4/4': 16, '3/4': 12, '6/8': 12 };

/** Intensity 0: the chord on its own. */
const CHORD_ONLY: Pattern = { pad: true, padVel: 0.5, cutoff: 2600 };

const STEP_KEYS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'bass', 'sub', 'pluck', 'stab'] as const;

/** A 3/4 bar is the first three beats of the 4/4 bar. */
function cutToThreeFour(p: Pattern): Pattern {
  const out: Pattern = { ...p };
  for (const k of STEP_KEYS) {
    const s = p[k];
    if (!s) continue;
    let cut = '';
    for (let bar = 0; bar * 16 < Math.max(16, s.length); bar++) {
      for (let i = 0; i < 12; i++) cut += s[(bar * 16 + i) % s.length];
    }
    out[k] = cut;
  }
  return out;
}

const cache = new Map<string, Pattern>();

export function getPattern(style: StyleId, meter: Meter, intensity: number): Pattern {
  if (intensity <= 0) return CHORD_ONLY;
  const level = Math.min(6, Math.round(intensity)) as Level;
  const key = `${style}|${meter}|${level}`;
  let p = cache.get(key);
  if (!p) {
    const def = STYLE_DEFS[style] ?? house;
    // 6/8 has no sensible derivation from 4/4, so a style without one borrows house's.
    p =
      def.patterns[meter]?.[level] ??
      (meter === '3/4' ? cutToThreeFour(def.patterns['4/4'][level]) : house.patterns[meter]![level]!);
    cache.set(key, p);
  }
  return p;
}
