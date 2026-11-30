import * as Tone from 'tone';
import { app } from '../song/state.svelte';
import { thickVoicing } from '../theory/chords';
import { Accompanist } from './accompaniment';
import { createInstruments, type Instruments } from './instruments';
import { STEPS, STYLE_DEFS } from './styles';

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
    inst = createInstruments();
    accompanist = new Accompanist(inst);
  }
  return inst;
}

function tick(time: number): void {
  const song = app.song;
  const transport = Tone.getTransport();
  // The transport counts quarter notes; in 6/8 the song tempo counts dotted quarters.
  const bpm = song.tempo * (song.meter === '6/8' ? 1.5 : 1);
  if (transport.bpm.value !== bpm) transport.bpm.value = bpm;
  if (style !== song.style) {
    style = song.style;
    inst!.applyStyle(STYLE_DEFS[song.style]);
  }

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
  accompanist!.step(song, step, time, 30 / bpm / 2);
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
