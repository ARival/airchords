import { chordEnd, chordIndexAt, intensityAt, intensityRun } from '../song/time';
import type { Song } from '../song/types';
import { bassMidi, bassPc, thickVoicing, voicing } from '../theory/chords';
import { getPattern } from './styles';

/** Everything the accompaniment can ask the sound engine to do. Times are in seconds. */
export interface Voices {
  kick(time: number, vel: number): void;
  snare(time: number, vel: number): void;
  clap(time: number, vel: number): void;
  hat(time: number, vel: number, open: boolean): void;
  crash(time: number): void;
  bass(midi: number, dur: number, time: number, vel: number): void;
  sub(midi: number, dur: number, time: number, vel: number): void;
  pluck(midi: number, dur: number, time: number, vel: number): void;
  stab(midis: number[], dur: number, time: number, vel: number): void;
  padOn(midis: number[], time: number, vel: number): void;
  padOff(time: number): void;
  padCutoff(hz: number, time: number): void;
  /** Dip the harmonic instruments by `depth`, recovering over `len` seconds. */
  duck(depth: number, time: number, len: number): void;
  /** Noise riser at progress 0-1 through a buildup. */
  riser(progress: number, time: number, dur: number): void;
  riserOff(time: number): void;
}

const DRUM_VEL: Record<string, number> = { X: 1, x: 0.75, o: 0.4 };
const BASS_OFFSET: Record<string, number> = { r: 0, u: 12, f: 7 };

const at = (pattern: string | undefined, step: number) => (pattern ? pattern[step % pattern.length] : '.');

/** Plays the song one 1/16 step at a time, reading the song afresh on every step. */
export class Accompanist {
  private sounding = '';
  private lastIntensity = -1;
  private padHeld = false;
  private cutoff = 0;
  private rising = false;

  constructor(private v: Voices) {}

  reset(time = 0): void {
    this.silence(time);
    this.sounding = '';
    this.lastIntensity = -1;
    this.cutoff = 0;
  }

  private silence(time: number): void {
    if (this.padHeld) this.v.padOff(time);
    this.padHeld = false;
    if (this.rising) this.v.riserOff(time);
    this.rising = false;
  }

  private setCutoff(hz: number, time: number): void {
    if (Math.abs(hz - this.cutoff) < 1) return;
    this.cutoff = hz;
    this.v.padCutoff(hz, time);
  }

  /** @param dur length of one step in seconds */
  step(song: Song, step: number, time: number, dur: number): void {
    const idx = chordIndexAt(song.chords, step / 2);
    if (idx < 0) {
      this.silence(time);
      this.sounding = '';
      return;
    }
    const v = this.v;
    const ch = song.chords[idx];
    const intensity = intensityAt(song.chords, idx);
    const pat = getPattern(song.style, song.meter, intensity);
    const notes = ch.rest ? [] : voicing(ch.root, ch.quality, ch.inversion);

    // Re-trigger the harmony when a new chord starts, or the sounding chord was edited.
    const sig = [idx, ch.start, ch.root, ch.quality, ch.inversion, ch.rest, intensity, song.style].join('|');
    if (sig !== this.sounding) {
      this.sounding = sig;
      if (this.padHeld) v.padOff(time);
      this.padHeld = pat.pad && notes.length > 0;
      if (this.padHeld) v.padOn(thickVoicing(ch.root, ch.quality, ch.inversion), time, pat.padVel ?? 0.5);
      if (pat.crash && intensity !== this.lastIntensity) v.crash(time);
      this.lastIntensity = intensity;
    }

    // Buildup: progress runs across every consecutive buildup chord.
    let progress = 0;
    if (pat.roll) {
      const [a, b] = intensityRun(song, idx);
      const since = step - a * 2;
      progress = since / Math.max(1, (b - a) * 2);
      const every = progress < 0.5 ? 4 : progress < 0.75 ? 2 : 1;
      const vel = 0.35 + 0.6 * progress;
      if (since % every === 0) v.snare(time, vel);
      if (progress >= 0.94) v.snare(time + dur / 2, vel);
      v.riser(progress, time, dur);
      this.rising = true;
      this.setCutoff(pat.cutoff * (1 + 4 * progress), time);
    } else {
      if (this.rising) v.riserOff(time);
      this.rising = false;
      this.setCutoff(pat.cutoff, time);
    }

    const kick = DRUM_VEL[at(pat.kick, step)];
    // The kick drops out for the last quarter of a buildup.
    if (kick && progress < 0.75) {
      v.kick(time, kick);
      if (pat.duck) v.duck(pat.duck, time, dur * 3);
    }
    const snare = DRUM_VEL[at(pat.snare, step)];
    if (snare) v.snare(time, snare);
    const clap = DRUM_VEL[at(pat.clap, step)];
    if (clap) v.clap(time, clap);
    const ohat = DRUM_VEL[at(pat.ohat, step)];
    if (ohat) v.hat(time, ohat, true);
    const hat = DRUM_VEL[at(pat.hat, step)];
    if (hat && !ohat) v.hat(time, hat, false);

    if (!notes.length) return;
    // Never let a note ring past the end of its chord.
    const left = (chordEnd(song, idx) * 2 - step) * dur;
    const len = (steps: number) => Math.max(0.03, Math.min(steps * dur * 0.9, left - 0.01));
    const low = bassMidi(bassPc(ch.root, ch.quality, ch.inversion));

    const bass = at(pat.bass, step);
    const bassOff = BASS_OFFSET[bass.toLowerCase()];
    if (bassOff !== undefined) v.bass(low + bassOff, len(pat.bassLen ?? 1), time, bass === bass.toLowerCase() ? 0.8 : 1);

    const sub = at(pat.sub, step);
    const subOff = BASS_OFFSET[sub.toLowerCase()];
    if (subOff !== undefined) v.sub(low + subOff, len(pat.subLen ?? 2), time, 0.8);

    const pluck = Number(at(pat.pluck, step));
    if (pluck >= 1) {
      const i = pluck - 1;
      v.pluck(notes[i % notes.length] + 12 * (1 + Math.floor(i / notes.length)), len(1.5), time, 0.6);
    }

    const stab = DRUM_VEL[at(pat.stab, step)];
    if (stab) v.stab(notes.map((n) => n + 12), len(1.6), time, stab * 0.7);
  }
}
