import * as Tone from 'tone';
import type { Voices } from './accompaniment';
import type { StyleDef } from './styles';

const hz = (midi: number) => Tone.Frequency(midi, 'midi').toFrequency();

export interface Instruments extends Voices {
  /** Play a chord once, for previewing in the chord picker. */
  audition(midis: number[]): void;
  applyStyle(style: StyleDef): void;
  allOff(): void;
}

/** Builds every synth and effect. Must run after the audio context is started. */
export function createInstruments(): Instruments {
  const master = new Tone.Limiter(-1).toDestination();
  const out = new Tone.Gain(0.8).connect(master);
  const reverb = new Tone.Reverb({ decay: 3.2, wet: 1 }).connect(out);
  const reverbSend = new Tone.Gain(0.25).connect(reverb);
  const delay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.3, wet: 0.25 });
  // Everything harmonic passes through `duck`, which the kick pushes down (sidechain).
  const duck = new Tone.Gain(1).fan(out, reverbSend);

  // Main chord synth, after the Moog polysynths: two barely detuned saws per voice into a
  // resonant 24 dB low-pass with its own envelope, and no chorus. `padFilter` sits after
  // the voices so the intensity level can still open and close the whole sound.
  const padFilter = new Tone.Filter({ frequency: 2000, type: 'lowpass', rolloff: -24, Q: 1.2 });
  const pad = new Tone.PolySynth(Tone.MonoSynth, {
    oscillator: { type: 'fatsawtooth', count: 2, spread: 7 },
    envelope: { attack: 0.03, decay: 0.4, sustain: 0.85, release: 0.45 },
    filter: { type: 'lowpass', rolloff: -24, Q: 2.5 },
    filterEnvelope: { attack: 0.02, decay: 0.6, sustain: 0.45, release: 0.5, baseFrequency: 260, octaves: 3.6 },
    volume: -21,
  } as never).chain(padFilter, duck);

  const stab = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', count: 5, spread: 45 },
    envelope: { attack: 0.005, decay: 0.25, sustain: 0.5, release: 0.25 },
    volume: -16,
  } as never).connect(duck);

  const pluck = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsquare', count: 2, spread: 12 },
    envelope: { attack: 0.003, decay: 0.16, sustain: 0.05, release: 0.2 },
    volume: -19,
  } as never).chain(new Tone.Filter(3800, 'lowpass'), delay, duck);

  const bass = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.005, decay: 0.2, sustain: 0.7, release: 0.08 },
    filter: { Q: 2, type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.005, decay: 0.15, sustain: 0.35, release: 0.1, baseFrequency: 90, octaves: 3.2 },
    volume: -11,
  }).connect(duck);

  const sub = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.9, release: 0.15 },
    volume: -9,
  }).connect(duck);

  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.045,
    octaves: 6,
    envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.05 },
    volume: -4,
  }).connect(out);

  const noiseHit = (type: 'white' | 'pink', decay: number, volume: number, ...chain: Tone.ToneAudioNode[]) => {
    const synth = new Tone.NoiseSynth({ noise: { type }, envelope: { attack: 0.001, decay, sustain: 0, release: 0.02 }, volume });
    return chain.length ? synth.chain(...chain) : synth;
  };
  const snare = noiseHit('white', 0.16, -11, new Tone.Filter(1800, 'bandpass'), out);
  const snareBody = new Tone.MembraneSynth({
    pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.1, sustain: 0 }, volume: -14,
  }).connect(out);
  snare.connect(reverbSend);
  const clap = noiseHit('pink', 0.13, -8, new Tone.Filter(1300, 'bandpass'), out);
  clap.connect(reverbSend);
  const hatClosed = noiseHit('white', 0.035, -20, new Tone.Filter(8500, 'highpass'), out);
  const hatOpen = noiseHit('white', 0.22, -22, new Tone.Filter(7500, 'highpass'), out);
  const crash = noiseHit('white', 1.6, -17, new Tone.Filter(5000, 'highpass'), out);
  crash.connect(reverbSend);

  const riserFilter = new Tone.Filter({ frequency: 400, type: 'bandpass', Q: 1.5 });
  const riserGain = new Tone.Gain(0).fan(out, reverbSend);
  new Tone.Noise('white').chain(riserFilter, riserGain).start();

  const preview = new Tone.PolySynth(Tone.MonoSynth, {
    oscillator: { type: 'fatsawtooth', count: 2, spread: 7 },
    envelope: { attack: 0.01, decay: 0.4, sustain: 0.6, release: 0.5 },
    filter: { type: 'lowpass', rolloff: -24, Q: 2.5 },
    filterEnvelope: { attack: 0.01, decay: 0.5, sustain: 0.4, release: 0.5, baseFrequency: 300, octaves: 3.4 },
    volume: -19,
  } as never).connect(out);
  preview.connect(reverbSend);

  let padNotes: number[] = [];

  return {
    kick: (t, vel) => kick.triggerAttackRelease('C1', 0.3, t, vel),
    snare: (t, vel) => {
      snare.triggerAttackRelease(0.16, t, vel);
      snareBody.triggerAttackRelease('G2', 0.1, t, vel);
    },
    clap: (t, vel) => clap.triggerAttackRelease(0.13, t, vel),
    hat: (t, vel, open) => (open ? hatOpen.triggerAttackRelease(0.22, t, vel) : hatClosed.triggerAttackRelease(0.035, t, vel)),
    crash: (t) => crash.triggerAttackRelease(1.6, t, 0.9),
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
      duck.gain.setValueAtTime(1 - depth, t);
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
    audition: (midis) => {
      preview.releaseAll();
      preview.triggerAttackRelease(midis.map(hz), 0.9, Tone.now() + 0.02, 0.7);
    },
    applyStyle: (style) => bass.set({ oscillator: { type: style.bassWave } } as never),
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
}
