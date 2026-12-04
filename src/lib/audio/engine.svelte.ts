import * as Tone from 'tone';
import { app } from '../song/state.svelte';
import { thickVoicing } from '../theory/chords';
import { Accompanist } from './accompaniment';
import { createInstruments, type Instruments } from './instruments';
import type { InstrumentId } from './patch';
import { sound } from './patches.svelte';
import { STEPS } from './styles';

export const playback = $state({
  playing: false,
  /** 1/16 step currently sounding, or -1 when stopped. */
  step: -1,
  /** Steps handed to the accompaniment since the page loaded. */
  stepsPlayed: 0,
});

let inst: Instruments | undefined;
let accompanist: Accompanist | undefined;
let next = 0;
let style = '';

/** Starts the audio context; has to be called from a tap or click. */
async function ensureAudio(): Promise<Instruments> {
  await Tone.start();
  if (!inst) {
    style = app.song.style;
    inst = createInstruments(sound.patches[app.song.style]);
    accompanist = new Accompanist(inst);
  }
  syncStyle();
  return inst;
}

/** Loads the current style's sound into the synths when the style has changed. */
function syncStyle(): void {
  if (!inst || style === app.song.style) return;
  style = app.song.style;
  inst.applyPatch(sound.patches[app.song.style]);
}

/**
 * Pushes an edited sound to the running synths. With an instrument (and
 * parameter) only that part is updated, which keeps slider drags smooth.
 */
export function soundChanged(instrument?: InstrumentId, param?: string): void {
  if (!inst) return;
  const patch = sound.patches[app.song.style];
  style = app.song.style;
  if (instrument) inst.applyParam(patch, instrument, param);
  else inst.applyPatch(patch);
}

/** Plays an example of one instrument. During playback the song itself is the test. */
export async function testInstrument(instrument: InstrumentId): Promise<void> {
  const instruments = await ensureAudio();
  if (!playback.playing) instruments.test(instrument);
}

function tick(time: number): void {
  const song = app.song;
  const transport = Tone.getTransport();
  // The transport counts quarter notes; in 6/8 the song tempo counts dotted quarters.
  const bpm = song.tempo * (song.meter === '6/8' ? 1.5 : 1);
  if (transport.bpm.value !== bpm) transport.bpm.setValueAtTime(bpm, time);
  syncStyle();

  const spm = STEPS[song.meter];
  const total = song.measures * spm;
  if (next >= total) {
    if (!app.loop) {
      Tone.getDraw().schedule(stop, time);
      return;
    }
    next = Math.min(app.playFrom, song.measures - 1) * spm;
    accompanist!.reset(time);
  }
  const step = next++;
  try {
    accompanist!.step(song, step, time, 30 / bpm / 2);
  } catch (err) {
    // A synth refuses a note scheduled before one it already has (e.g. right after a
    // test sound from the editor). Dropping that one step is better than stalling playback.
    console.warn('Skipped a step:', err);
  }
  playback.stepsPlayed++;
  Tone.getDraw().schedule(() => {
    if (playback.playing) playback.step = step;
  }, time);
}

export async function play(): Promise<void> {
  await ensureAudio();
  const transport = Tone.getTransport();
  transport.stop();
  transport.cancel(0);
  accompanist!.reset(Tone.now());
  next = Math.min(app.playFrom, app.song.measures - 1) * STEPS[app.song.meter];
  transport.scheduleRepeat(tick, '16n', 0);
  transport.start('+0.05', 0);
  playback.playing = true;
}

export function stop(): void {
  const transport = Tone.getTransport();
  transport.stop();
  transport.cancel(0);
  accompanist?.reset(Tone.now());
  inst?.allOff();
  playback.playing = false;
  playback.step = -1;
}

export function toggle(): void {
  if (playback.playing) stop();
  else void play();
}

export async function audition(root: number, quality: string, inversion: number): Promise<void> {
  (await ensureAudio()).audition(thickVoicing(root, quality, inversion));
}
