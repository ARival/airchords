import { STYLES, type StyleId } from '../song/types';

/**
 * The editable sound of every instrument. A patch is plain data, one per style;
 * `INSTRUMENTS` describes each parameter so the editor and the validation are
 * both generated from it.
 */
export type InstrumentId = 'pad' | 'stab' | 'pluck' | 'bass' | 'sub' | 'kick' | 'snare' | 'clap' | 'hats' | 'fx';
export type Params = Record<string, number | string>;
export type Patch = Record<InstrumentId, Params>;

export interface ParamDef {
  id: string;
  label: string;
  def: number | string;
  /** Numeric range; absent for a choice parameter. */
  min?: number;
  max?: number;
  step?: number;
  unit?: 's' | 'Hz' | 'dB' | 'ct' | '%' | 'oct' | '';
  /** Logarithmic slider travel, for times and frequencies. */
  log?: boolean;
  options?: string[];
}

export interface SectionDef {
  title: string;
  params: ParamDef[];
  /** Ids of the attack, decay, sustain and release params to draw as an envelope. */
  env?: [string, string, string, string];
}

export interface InstrumentDef {
  id: InstrumentId;
  name: string;
  hint: string;
  sections: SectionDef[];
}

const WAVES = ['sawtooth', 'square', 'triangle', 'sine'];

const time = (id: string, label: string, def: number, max = 4): ParamDef => ({ id, label, def, min: 0.001, max, unit: 's', log: true });
const freq = (id: string, label: string, def: number, min: number, max: number): ParamDef => ({ id, label, def, min, max, unit: 'Hz', log: true });
const level = (def: number, id = 'level', label = 'Level'): ParamDef => ({ id, label, def, min: -48, max: 0, step: 0.5, unit: 'dB' });
const amount = (id: string, label: string, def: number, max = 1): ParamDef => ({ id, label, def, min: 0, max, step: 0.01, unit: '%' });

const osc = (wave: string, voices: number, detune: number, waves = WAVES): SectionDef => ({
  title: 'Oscillator',
  params: [
    { id: 'wave', label: 'Wave', def: wave, options: waves },
    { id: 'voices', label: 'Unison voices', def: voices, min: 1, max: 7, step: 1, unit: '' },
    { id: 'detune', label: 'Detune', def: detune, min: 0, max: 80, step: 1, unit: 'ct' },
  ],
});

const ampEnv = (a: number, d: number, s: number, r: number): SectionDef => ({
  title: 'Amp envelope',
  env: ['attack', 'decay', 'sustain', 'release'],
  params: [time('attack', 'Attack', a, 2), time('decay', 'Decay', d), amount('sustain', 'Sustain', s), time('release', 'Release', r)],
});

const filter = (cutoff: number, q: number, env: number): SectionDef => ({
  title: 'Filter',
  params: [
    freq('cutoff', 'Cutoff', cutoff, 40, 12000),
    { id: 'resonance', label: 'Resonance', def: q, min: 0, max: 15, step: 0.1, unit: '' },
    { id: 'envAmount', label: 'Envelope amount', def: env, min: 0, max: 7, step: 0.1, unit: 'oct' },
  ],
});

const filterEnv = (a: number, d: number, s: number, r: number): SectionDef => ({
  title: 'Filter envelope',
  env: ['fAttack', 'fDecay', 'fSustain', 'fRelease'],
  params: [time('fAttack', 'Attack', a, 2), time('fDecay', 'Decay', d), amount('fSustain', 'Sustain', s), time('fRelease', 'Release', r)],
});

const out = (db: number, ...more: ParamDef[]): SectionDef => ({ title: 'Output', params: [...more, level(db)] });

/** Sections run in signal-flow order: source, filter, envelopes, output. */
export const INSTRUMENTS: InstrumentDef[] = [
  {
    id: 'pad', name: 'Chords', hint: 'Sustained chord synth; also the chord preview',
    sections: [osc('sawtooth', 2, 7), filter(260, 2.5, 3.6), filterEnv(0.02, 0.6, 0.45, 0.5), ampEnv(0.03, 0.4, 0.85, 0.45), out(-21)],
  },
  {
    id: 'stab', name: 'Stab', hint: 'Rhythmic chord hits in drops',
    sections: [osc('sawtooth', 5, 45), ampEnv(0.005, 0.25, 0.5, 0.25), out(-16)],
  },
  {
    id: 'pluck', name: 'Pluck', hint: 'Arpeggio notes',
    sections: [
      osc('square', 2, 12),
      { title: 'Filter', params: [freq('cutoff', 'Cutoff', 3800, 200, 12000)] },
      ampEnv(0.003, 0.16, 0.05, 0.2),
      out(-19),
    ],
  },
  {
    id: 'bass', name: 'Bass', hint: 'Mid bass line',
    sections: [osc('sawtooth', 1, 0), filter(90, 2, 3.2), filterEnv(0.005, 0.15, 0.35, 0.1), ampEnv(0.005, 0.2, 0.7, 0.08), out(-11)],
  },
  {
    id: 'sub', name: 'Sub', hint: 'Low sub bass',
    sections: [
      { title: 'Oscillator', params: [{ id: 'wave', label: 'Wave', def: 'sine', options: ['sine', 'triangle'] }] },
      ampEnv(0.01, 0.1, 0.9, 0.15),
      out(-9),
    ],
  },
  {
    id: 'kick', name: 'Kick', hint: 'Synthesized kick drum',
    sections: [
      {
        title: 'Pitch',
        params: [
          freq('tune', 'Tune', 32.7, 25, 90),
          { id: 'sweep', label: 'Sweep depth', def: 6, min: 0.5, max: 10, step: 0.1, unit: 'oct' },
          time('sweepTime', 'Sweep time', 0.045, 0.3),
        ],
      },
      { title: 'Amp', params: [time('decay', 'Decay', 0.32, 1.5)] },
      out(-4),
    ],
  },
  {
    id: 'snare', name: 'Snare', hint: 'Noise snare with a tuned body',
    sections: [
      { title: 'Noise', params: [freq('tone', 'Tone', 1800, 400, 8000), time('decay', 'Decay', 0.16, 1)] },
      { title: 'Body', params: [freq('bodyTune', 'Tune', 98, 60, 400), level(-14, 'bodyLevel', 'Body level')] },
      out(-11),
    ],
  },
  {
    id: 'clap', name: 'Clap', hint: 'Filtered noise clap',
    sections: [{ title: 'Noise', params: [freq('tone', 'Tone', 1300, 400, 6000), time('decay', 'Decay', 0.13, 1)] }, out(-8)],
  },
  {
    id: 'hats', name: 'Hats', hint: 'Closed and open hi-hats',
    sections: [
      {
        title: 'Noise',
        params: [freq('tone', 'Tone', 8500, 2000, 15000), time('closedDecay', 'Closed decay', 0.035, 0.3), time('openDecay', 'Open decay', 0.22, 1.5)],
      },
      out(-20, level(-22, 'openLevel', 'Open level')),
    ],
  },
  {
    id: 'fx', name: 'Mix / FX', hint: 'Shared effects and master level',
    sections: [
      { title: 'Delay (pluck)', params: [amount('delayFeedback', 'Feedback', 0.3, 0.85), amount('delayMix', 'Mix', 0.25)] },
      { title: 'Reverb', params: [amount('reverb', 'Send', 0.25)] },
      { title: 'Sidechain', params: [amount('sidechain', 'Pump amount', 1, 1.5)] },
      { title: 'Master', params: [level(-2, 'master', 'Volume')] },
    ],
  },
];

export const INSTRUMENT_IDS = INSTRUMENTS.map((i) => i.id);
const paramsOf = (inst: InstrumentDef) => inst.sections.flatMap((s) => s.params);

/** How each style's starting sound differs from the shared defaults. */
const STYLE_SOUND: Record<StyleId, Partial<Record<InstrumentId, Params>>> = {
  house: {},
  trance: { pluck: { wave: 'sawtooth', cutoff: 5200 } },
  futureBass: { bass: { wave: 'square' } },
  dnb: { bass: { voices: 3, detune: 20 } },
};

export function defaultPatch(style: StyleId): Patch {
  const patch = {} as Patch;
  for (const inst of INSTRUMENTS) {
    patch[inst.id] = { ...Object.fromEntries(paramsOf(inst).map((p) => [p.id, p.def])), ...STYLE_SOUND[style]?.[inst.id] };
  }
  return patch;
}

export function clampParam(def: ParamDef, value: unknown, fallback: number | string): number | string {
  if (def.options) return typeof value === 'string' && def.options.includes(value) ? value : fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const v = Math.max(def.min!, Math.min(def.max!, value));
  return def.step ? Number((Math.round(v / def.step) * def.step).toFixed(6)) : v;
}

/** Turns stored or imported data into a complete, in-range patch for a style. */
export function normalizePatch(raw: unknown, style: StyleId): Patch {
  const patch = defaultPatch(style);
  if (!raw || typeof raw !== 'object') return patch;
  for (const inst of INSTRUMENTS) {
    const given = (raw as Record<string, unknown>)[inst.id];
    if (!given || typeof given !== 'object') continue;
    for (const p of paramsOf(inst)) {
      patch[inst.id][p.id] = clampParam(p, (given as Record<string, unknown>)[p.id], patch[inst.id][p.id]);
    }
  }
  return patch;
}

export function patchesEqual(a: Patch, b: Patch): boolean {
  return INSTRUMENTS.every((inst) => paramsOf(inst).every((p) => a[inst.id][p.id] === b[inst.id][p.id]));
}

/** Slider position (0-1) for a value, and back. */
export function toSlider(def: ParamDef, value: number): number {
  const { min, max } = def as { min: number; max: number };
  return def.log ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min);
}

export function fromSlider(def: ParamDef, t: number): number {
  const { min, max } = def as { min: number; max: number };
  const v = def.log ? min * Math.pow(max / min, t) : min + (max - min) * t;
  // Three significant figures is finer than anyone can hear and keeps stored values tidy.
  return clampParam(def, def.log ? Number(v.toPrecision(3)) : v, min) as number;
}

export function formatParam(def: ParamDef, value: number | string): string {
  if (typeof value === 'string') return value;
  switch (def.unit) {
    case 's':
      return value < 1 ? `${Math.round(value * 1000)} ms` : `${value.toFixed(2)} s`;
    case 'Hz':
      return value >= 1000 ? `${(value / 1000).toFixed(2)} kHz` : `${value >= 100 ? Math.round(value) : value.toFixed(1)} Hz`;
    case 'dB':
      return `${value.toFixed(1)} dB`;
    case '%':
      return `${Math.round(value * 100)}%`;
    case 'ct':
      return `${value} ct`;
    case 'oct':
      return `${value.toFixed(1)} oct`;
    default:
      return String(Number(value.toFixed(2)));
  }
}

export const isStyle = (s: unknown): s is StyleId => STYLES.includes(s as StyleId);
