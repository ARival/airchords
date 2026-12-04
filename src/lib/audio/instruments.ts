import * as Tone from 'tone';
import type { Voices } from './accompaniment';
import { INSTRUMENT_IDS, type InstrumentId, type Patch } from './patch';

const hz = (midi: number) => Tone.Frequency(midi, 'midi').toFrequency();

export interface Instruments extends Voices {
  /** Play a chord once, for previewing in the chord picker. */
  audition(midis: number[]): void;
  /** Play a short example of one instrument, for the sound editor. */
  test(inst: InstrumentId): void;
  applyPatch(patch: Patch): void;
  /** Re-applies one instrument; with `param`, only what that parameter affects. */
  applyParam(patch: Patch, inst: InstrumentId, param?: string): void;
  allOff(): void;
}

// Patch values are validated on the way in (see normalizePatch), so they are read loosely here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type P = Record<string, any>;

const OSC = new Set(['wave', 'voices', 'detune']);
const AMP = new Set(['attack', 'decay', 'sustain', 'release']);
const FILTER = new Set(['cutoff', 'resonance', 'envAmount', 'fAttack', 'fDecay', 'fSustain', 'fRelease']);
const hits = (param: string | undefined, group: Set<string>) => !param || group.has(param);

const oscOf = (p: P) => (p.voices > 1 ? { type: `fat${p.wave}`, count: p.voices, spread: p.detune } : { type: p.wave });
const ampOf = (p: P) => ({ attack: p.attack, decay: p.decay, sustain: p.sustain, release: p.release });
const filterOf = (p: P) => ({
  filter: { Q: p.resonance },
  filterEnvelope: {
    baseFrequency: p.cutoff, octaves: p.envAmount, attack: p.fAttack, decay: p.fDecay, sustain: p.fSustain, release: p.fRelease,
  },
});

/** Builds every synth and effect. Must run after the audio context is started. */
export function createInstruments(patch: Patch): Instruments {
  const master = new Tone.Limiter(-1).toDestination();
  const out = new Tone.Gain(0.8).connect(master);
  const reverb = new Tone.Reverb({ decay: 3.2, wet: 1 }).connect(out);
  const reverbSend = new Tone.Gain(0.25).connect(reverb);
  const delay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.3, wet: 0.25 });
  // Everything harmonic passes through `duck`, which the kick pushes down (sidechain).
  const duck = new Tone.Gain(1).fan(out, reverbSend);

  // Main chord synth: each voice has its own resonant low-pass and filter envelope.
  // `padFilter` sits after the voices so the intensity level can open and close the whole sound.
  const padFilter = new Tone.Filter({ frequency: 2000, type: 'lowpass', rolloff: -24, Q: 1.2 });
  const voiceFilter = { type: 'lowpass', rolloff: -24 };
  const pad = new Tone.PolySynth(Tone.MonoSynth, { filter: voiceFilter } as never).chain(padFilter, duck);
  const preview = new Tone.PolySynth(Tone.MonoSynth, { filter: voiceFilter } as never).connect(out);
  preview.connect(reverbSend);

  const stab = new Tone.PolySynth(Tone.Synth).connect(duck);
  const pluckFilter = new Tone.Filter(3800, 'lowpass');
  const pluck = new Tone.PolySynth(Tone.Synth).chain(pluckFilter, delay, duck);
  const bass = new Tone.MonoSynth({ filter: voiceFilter } as never).connect(duck);
  const sub = new Tone.Synth().connect(duck);

  const kick = new Tone.MembraneSynth({ envelope: { attack: 0.001, sustain: 0, release: 0.05 } }).connect(out);

  const noiseHit = (type: 'white' | 'pink', filterType: BiquadFilterType, reverbed: boolean) => {
    const filter = new Tone.Filter(1000, filterType).connect(out);
    const synth = new Tone.NoiseSynth({ noise: { type }, envelope: { attack: 0.001, sustain: 0, release: 0.02 } }).connect(filter);
    if (reverbed) filter.connect(reverbSend);
    return { synth, filter };
  };
  const snare = noiseHit('white', 'bandpass', true);
  const snareBody = new Tone.MembraneSynth({ pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.1, sustain: 0 } }).connect(out);
  const clap = noiseHit('pink', 'bandpass', true);
  const hatClosed = noiseHit('white', 'highpass', false);
  const hatOpen = noiseHit('white', 'highpass', false);
  const crash = noiseHit('white', 'highpass', true);
  crash.filter.frequency.value = 5000;
  crash.synth.set({ envelope: { decay: 1.6 }, volume: -17 });

  const riserFilter = new Tone.Filter({ frequency: 400, type: 'bandpass', Q: 1.5 });
  const riserGain = new Tone.Gain(0).fan(out, reverbSend);
  new Tone.Noise('white').chain(riserFilter, riserGain).start();

  // Values the triggers need at play time.
  const live = { kickTune: 32.7, kickDecay: 0.32, snareDecay: 0.16, bodyTune: 98, clapDecay: 0.13, closedDecay: 0.035, openDecay: 0.22, sidechain: 1 };

  const appliers: Record<InstrumentId, (p: P, param?: string) => void> = {
    pad: (p, k) => {
      for (const s of [pad, preview]) {
        if (hits(k, OSC)) s.set({ oscillator: oscOf(p) } as never);
        if (hits(k, AMP)) s.set({ envelope: ampOf(p) } as never);
        if (hits(k, FILTER)) s.set(filterOf(p) as never);
      }
      pad.volume.value = p.level;
      preview.volume.value = p.level + 2;
    },
    stab: (p, k) => {
      if (hits(k, OSC)) stab.set({ oscillator: oscOf(p) } as never);
      if (hits(k, AMP)) stab.set({ envelope: ampOf(p) });
      stab.volume.value = p.level;
    },
    pluck: (p, k) => {
      if (hits(k, OSC)) pluck.set({ oscillator: oscOf(p) } as never);
      if (hits(k, AMP)) pluck.set({ envelope: ampOf(p) });
      pluckFilter.frequency.value = p.cutoff;
      pluck.volume.value = p.level;
    },
    bass: (p, k) => {
      if (hits(k, OSC)) bass.set({ oscillator: oscOf(p) } as never);
      if (hits(k, AMP)) bass.set({ envelope: ampOf(p) });
      if (hits(k, FILTER)) bass.set(filterOf(p) as never);
      bass.volume.value = p.level;
    },
    sub: (p, k) => {
      if (hits(k, OSC)) sub.set({ oscillator: { type: p.wave } } as never);
      if (hits(k, AMP)) sub.set({ envelope: ampOf(p) });
      sub.volume.value = p.level;
    },
    kick: (p) => {
      live.kickTune = p.tune;
      live.kickDecay = p.decay;
      kick.set({ pitchDecay: p.sweepTime, octaves: p.sweep, envelope: { decay: p.decay } });
      kick.volume.value = p.level;
    },
    snare: (p) => {
      live.snareDecay = p.decay;
      live.bodyTune = p.bodyTune;
      snare.filter.frequency.value = p.tone;
      snare.synth.set({ envelope: { decay: p.decay } });
      snare.synth.volume.value = p.level;
      snareBody.volume.value = p.bodyLevel;
    },
    clap: (p) => {
      live.clapDecay = p.decay;
      clap.filter.frequency.value = p.tone;
      clap.synth.set({ envelope: { decay: p.decay } });
      clap.synth.volume.value = p.level;
    },
    hats: (p) => {
      live.closedDecay = p.closedDecay;
      live.openDecay = p.openDecay;
      hatClosed.filter.frequency.value = p.tone;
      hatOpen.filter.frequency.value = p.tone * 0.88;
      hatClosed.synth.set({ envelope: { decay: p.closedDecay } });
      hatOpen.synth.set({ envelope: { decay: p.openDecay } });
      hatClosed.synth.volume.value = p.level;
      hatOpen.synth.volume.value = p.openLevel;
    },
    fx: (p) => {
      live.sidechain = p.sidechain;
      delay.feedback.value = p.delayFeedback;
      delay.wet.value = p.delayMix;
      reverbSend.gain.value = p.reverb;
      out.gain.value = Tone.dbToGain(p.master);
    },
  };

  let padNotes: number[] = [];

  const voices: Voices = {
    kick: (t, vel) => kick.triggerAttackRelease(live.kickTune, live.kickDecay, t, vel),
    snare: (t, vel) => {
      snare.synth.triggerAttackRelease(live.snareDecay, t, vel);
      snareBody.triggerAttackRelease(live.bodyTune, 0.1, t, vel);
    },
    clap: (t, vel) => clap.synth.triggerAttackRelease(live.clapDecay, t, vel),
    hat: (t, vel, open) =>
      open ? hatOpen.synth.triggerAttackRelease(live.openDecay, t, vel) : hatClosed.synth.triggerAttackRelease(live.closedDecay, t, vel),
    crash: (t) => crash.synth.triggerAttackRelease(1.6, t, 0.9),
    bass: (midi, dur, t, vel) => bass.triggerAttackRelease(hz(midi), dur, t, vel),
    sub: (midi, dur, t, vel) => sub.triggerAttackRelease(hz(midi), dur, t, vel),
    pluck: (midi, dur, t, vel) => pluck.triggerAttackRelease(hz(midi), dur, t, vel),
    stab: (midis, dur, t, vel) => stab.triggerAttackRelease(midis.map(hz), dur, t, vel),
    padOn: (midis, t, vel) => {
      padNotes = midis;
      pad.triggerAttack(midis.map(hz), t, vel);
    },
    padOff: (t) => {
      if (padNotes.length) pad.triggerRelease(padNotes.map(hz), t);
      padNotes = [];
    },
    padCutoff: (freq, t) => padFilter.frequency.rampTo(Math.min(16000, freq), 0.08, t),
    duck: (depth, t, len) => {
      duck.gain.cancelScheduledValues(t);
      duck.gain.setValueAtTime(Math.max(0, 1 - depth * live.sidechain), t);
      duck.gain.linearRampToValueAtTime(1, t + len);
    },
    riser: (p, t, dur) => {
      riserGain.gain.linearRampToValueAtTime(0.02 + 0.2 * p, t + dur);
      riserFilter.frequency.exponentialRampToValueAtTime(400 * Math.pow(22, p), t + dur);
    },
    riserOff: (t) => {
      riserGain.gain.cancelScheduledValues(t);
      riserGain.gain.setTargetAtTime(0, t, 0.02);
    },
  };

  // A minor, voiced wide for the chord synth and compact for the stab.
  const WIDE = [45, 52, 57, 60, 64, 69];
  const TRIAD = [69, 72, 76];
  const tests: Record<InstrumentId, (t: number) => void> = {
    pad: (t) => preview.triggerAttackRelease(WIDE.map(hz), 1.2, t, 0.7),
    stab: (t) => [0, 0.3, 0.45].forEach((d) => voices.stab(TRIAD, 0.18, t + d, 0.7)),
    pluck: (t) => [69, 72, 76, 81, 76, 72].forEach((n, i) => voices.pluck(n, 0.15, t + i * 0.13, 0.6)),
    bass: (t) => [33, 45, 33].forEach((n, i) => voices.bass(n, 0.18, t + i * 0.22, 0.9)),
    sub: (t) => voices.sub(33, 0.8, t, 0.8),
    kick: (t) => voices.kick(t, 1),
    snare: (t) => voices.snare(t, 0.9),
    clap: (t) => voices.clap(t, 0.9),
    hats: (t) => {
      [0, 0.12, 0.24].forEach((d) => voices.hat(t + d, 0.8, false));
      voices.hat(t + 0.36, 0.8, true);
    },
    fx: (t) => {
      voices.kick(t, 1);
      voices.duck(0.7, t, 0.35);
      preview.triggerAttackRelease(WIDE.map(hz), 0.8, t, 0.6);
      tests.pluck(t);
    },
  };
  // Mono voices reject a note scheduled at or before their previous one.
  let lastTest = 0;

  const self: Instruments = {
    ...voices,
    audition: (midis) => {
      preview.releaseAll();
      preview.triggerAttackRelease(midis.map(hz), 0.9, Tone.now() + 0.02, 0.7);
    },
    test: (inst) => {
      const t = Tone.now() + 0.03;
      // Ignore taps that arrive while the previous example is still playing.
      if (t < lastTest + 0.9) return;
      lastTest = t;
      tests[inst](t);
    },
    applyPatch: (next) => INSTRUMENT_IDS.forEach((id) => appliers[id](next[id])),
    applyParam: (next, inst, param) => appliers[inst](next[inst], param),
    allOff: () => {
      const now = Tone.now();
      pad.releaseAll(now);
      stab.releaseAll(now);
      pluck.releaseAll(now);
      padNotes = [];
      riserGain.gain.cancelScheduledValues(now);
      riserGain.gain.setTargetAtTime(0, now, 0.02);
      duck.gain.cancelScheduledValues(now);
      duck.gain.setValueAtTime(1, now);
    },
  };
  self.applyPatch(patch);
  return self;
}
