<script lang="ts">
  import { playback } from '../lib/audio/engine.svelte';
  import { app } from '../lib/song/state.svelte';
  import { chordEnd, EPM, keyAt, positionLabel, snapEighths } from '../lib/song/time';
  import type { ChordEvent } from '../lib/song/types';
  import { chordName } from '../lib/theory/chords';
  import { MODES, prefersFlats } from '../lib/theory/keys';
  import { pcName } from '../lib/theory/notes';

  let { onpick }: { onpick: (start: number, existing: ChordEvent | null) => void } = $props();

  const epm = $derived(EPM[app.song.meter]);
  const rowLen = $derived(epm * 4);
  const snapE = $derived(snapEighths(app.song.meter, app.snap));
  const rowCount = $derived(Math.ceil(app.song.measures / 4));

  /** Each chord is drawn as one block per row it crosses. */
  const blocks = $derived.by(() => {
    const song = app.song;
    const rows: { left: number; width: number; head: boolean; chord: ChordEvent; name: string; keyChange: string }[][] =
      Array.from({ length: rowCount }, () => []);
    song.chords.forEach((chord, i) => {
      const end = chordEnd(song, i);
      const key = chord.key ?? keyAt(song, chord.start);
      const flat = prefersFlats(key);
      const name = chord.rest ? 'N.C.' : chordName(chord.root, chord.quality, chord.inversion, flat);
      const keyChange = chord.key ? `${pcName(chord.key.tonic, flat)} ${MODES[chord.key.mode].name}` : '';
      for (let r = Math.floor(chord.start / rowLen); r * rowLen < end && r < rowCount; r++) {
        const a = Math.max(chord.start, r * rowLen);
        const b = Math.min(end, (r + 1) * rowLen);
        rows[r].push({
          left: ((a - r * rowLen) / rowLen) * 100,
          width: ((b - a) / rowLen) * 100,
          head: a === chord.start,
          chord,
          name,
          keyChange,
        });
      }
    });
    return rows;
  });

  const playRow = $derived(playback.step < 0 ? -1 : Math.floor(playback.step / 2 / rowLen));
  const playLeft = $derived(((playback.step / 2) % rowLen) / rowLen * 100);

  let rowEls: HTMLElement[] = $state([]);
  $effect(() => {
    if (playRow >= 0) rowEls[playRow]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  function tap(pos: number) {
    const existing = app.song.chords.find((c) => c.start >= pos && c.start < pos + snapE) ?? null;
    onpick(existing ? existing.start : pos, existing);
  }
</script>

<div class="seq">
  {#each { length: rowCount } as _, r}
    {@const count = Math.min(4, app.song.measures - r * 4)}
    <div class="row" bind:this={rowEls[r]}>
      <div class="nums">
        {#each { length: count } as _, m}
          {@const n = r * 4 + m}
          <button
            class="num"
            class:from={app.playFrom === n}
            onclick={() => (app.playFrom = n)}
            aria-label="Start playback from bar {n + 1}"
            aria-pressed={app.playFrom === n}>{app.playFrom === n ? '▸ ' : ''}{n + 1}</button
          >
        {/each}
      </div>
      <div class="lane">
        {#each blocks[r] as b}
          <div class="block i{b.chord.intensity}" class:tail={!b.head} class:rest={b.chord.rest} style="left:{b.left}%;width:{b.width}%">
            {#if b.head}
              <span class="name">{b.name}</span>
              <span class="meta">{b.chord.intensity}{b.keyChange ? ` · ${b.keyChange}` : ''}</span>
            {/if}
          </div>
        {/each}
        {#each { length: count } as _, m}
          <div class="measure">
            {#each { length: epm / snapE } as _, s}
              {@const pos = (r * 4 + m) * epm + s * snapE}
              <button class="slot" onclick={() => tap(pos)} aria-label={positionLabel(app.song.meter, pos)}></button>
            {/each}
          </div>
        {/each}
        {#if playRow === r}<div class="playhead" style="left:{playLeft}%"></div>{/if}
      </div>
    </div>
  {/each}
</div>

<style>
  .seq {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .nums {
    display: flex;
  }
  .num {
    width: 25%;
    min-height: 24px;
    padding: 0 4px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--muted);
    font-size: 12px;
    text-align: left;
  }
  .num.from {
    color: var(--accent);
    font-weight: 700;
  }
  .lane {
    position: relative;
    display: flex;
    height: 68px;
    border-radius: 10px;
    background: var(--surface);
    overflow: hidden;
  }
  .measure {
    display: flex;
    width: 25%;
    border-left: 2px solid var(--line);
  }
  .measure:first-of-type {
    border-left-color: transparent;
  }
  .slot {
    flex: 1;
    min-width: 0;
    min-height: 0;
    height: 100%;
    padding: 0;
    border: 0;
    border-left: 1px dashed color-mix(in srgb, var(--line) 70%, transparent);
    border-radius: 0;
    background: none;
  }
  .slot:first-child {
    border-left: 0;
  }
  .slot:active {
    background: color-mix(in srgb, var(--accent) 30%, transparent);
  }
  .block {
    position: absolute;
    top: 4px;
    bottom: 4px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 3px 0 5px;
    border-left: 3px solid var(--ic);
    border-radius: 5px;
    background: color-mix(in srgb, var(--ic) 42%, transparent);
    z-index: 1;
    overflow: hidden;
    white-space: nowrap;
    pointer-events: none;
  }
  .block.tail {
    border-left: 0;
    border-radius: 0 5px 5px 0;
    opacity: 0.6;
  }
  .block.rest {
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ic) 35%, transparent) 0 6px, transparent 6px 12px);
  }
  .name {
    font-size: 14px;
    font-weight: 700;
    line-height: 1.2;
  }
  .meta {
    font-size: 10px;
    color: color-mix(in srgb, var(--text) 75%, transparent);
  }
  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: #fff;
    z-index: 2;
    pointer-events: none;
  }
</style>
