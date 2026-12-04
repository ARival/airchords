<script lang="ts">
  import ChordPanel from './components/ChordPanel.svelte';
  import Library from './components/Library.svelte';
  import Sequencer from './components/Sequencer.svelte';
  import SynthEditor from './components/SynthEditor.svelte';
  import { playback, toggle } from './lib/audio/engine.svelte';
  import { STYLE_DEFS } from './lib/audio/styles';
  import { MAX_MEASURES } from './lib/song/io';
  import { addMeasures, app, chordsInLastMeasures, closeEditor, editor, removeMeasures, setMeter, setStyle, touch, transpose } from './lib/song/state.svelte';
  import { SNAPS, type Snap } from './lib/song/time';
  import { METERS, STYLES, type Meter, type StyleId } from './lib/song/types';
  import { MODE_IDS, MODES, prefersFlats } from './lib/theory/keys';
  import { pcName } from './lib/theory/notes';

  let libraryOpen = $state(false);
  let editorOpen = $state(false);

  const SNAP_LABELS: Record<Snap, string> = { bar: 'Bar', beat: 'Beat', eighth: '1/8' };

  function setTempo(v: number) {
    if (!Number.isFinite(v)) return;
    app.song.tempo = Math.max(40, Math.min(240, Math.round(v)));
    touch();
  }

  function removeRow() {
    const lost = chordsInLastMeasures(4);
    if (lost && !confirm(`The last 4 bars contain ${lost} chord${lost > 1 ? 's' : ''}. Remove them?`)) return;
    removeMeasures(4);
  }
</script>

<header class="top">
  <button onclick={() => { closeEditor(); libraryOpen = true; }} aria-label="Songs">☰</button>
  <input class="title" aria-label="Song title" bind:value={app.song.title} oninput={touch} maxlength="80" />
  <button onclick={() => { closeEditor(); editorOpen = true; }} aria-label="Sound editor">🎛</button>
  <button class:on={app.loop} aria-pressed={app.loop} onclick={() => (app.loop = !app.loop)} aria-label="Loop">⟳</button>
  <button class="primary play" onclick={toggle} aria-label={playback.playing ? 'Stop' : 'Play'}>{playback.playing ? '■' : '▶'}</button>
</header>

<section class="settings">
  <div class="field tempo">
    <label for="tempo">Tempo</label>
    <div class="row">
      <button onclick={() => setTempo(app.song.tempo - 1)} aria-label="Slower">−</button>
      <input id="tempo" type="number" inputmode="numeric" min="40" max="240" value={app.song.tempo}
        onchange={(e) => { setTempo(e.currentTarget.valueAsNumber); e.currentTarget.value = String(app.song.tempo); }} />
      <button onclick={() => setTempo(app.song.tempo + 1)} aria-label="Faster">+</button>
    </div>
  </div>
  <div class="field">
    <label for="meter">Meter</label>
    <select id="meter" value={app.song.meter} onchange={(e) => setMeter(e.currentTarget.value as Meter)}>
      {#each METERS as m}<option>{m}</option>{/each}
    </select>
  </div>
  <div class="field">
    <label for="style">Style</label>
    <select id="style" value={app.song.style} onchange={(e) => setStyle(e.currentTarget.value as StyleId)}>
      {#each STYLES as s}<option value={s}>{STYLE_DEFS[s].name}</option>{/each}
    </select>
  </div>
  <div class="field key">
    <label for="tonic">Key</label>
    <div class="row">
      <select id="tonic" bind:value={app.song.key.tonic} onchange={touch}>
        {#each { length: 12 } as _, pc}<option value={pc}>{pcName(pc, prefersFlats({ tonic: pc, mode: app.song.key.mode }))}</option>{/each}
      </select>
      <select aria-label="Mode" bind:value={app.song.key.mode} onchange={touch}>
        {#each MODE_IDS as m}<option value={m}>{MODES[m].name}</option>{/each}
      </select>
    </div>
  </div>
  <div class="field transpose">
    <span class="label">Transpose</span>
    <div class="row">
      <button onclick={() => transpose(-1)} aria-label="Transpose down a semitone">−</button>
      <button onclick={() => transpose(1)} aria-label="Transpose up a semitone">+</button>
    </div>
  </div>
  <div class="field snap">
    <span class="label">Snap</span>
    <div class="row">
      {#each SNAPS as s}
        <button class:on={app.snap === s} aria-pressed={app.snap === s} onclick={() => (app.snap = s)}>{SNAP_LABELS[s]}</button>
      {/each}
    </div>
  </div>
</section>

{#if app.saveFailed}
  <p class="warn" role="alert">This browser is not saving songs (storage is full or blocked). Download the song to keep it.</p>
{/if}

<main class:editing={editor.open && !editor.moving} class:placing={editor.moving}>
  <Sequencer />
  {#if !app.song.chords.length}
    <p class="hint">Tap anywhere on the grid to add a chord. Hold a chord to drag it.</p>
  {/if}
  <div class="rows">
    <button disabled={app.song.measures <= 4} onclick={removeRow}>− 4 bars</button>
    <span class="label">{app.song.measures} bars</span>
    <button disabled={app.song.measures >= MAX_MEASURES} onclick={() => addMeasures(4)}>+ 4 bars</button>
  </div>
</main>

{#if editor.open}
  {#key editor.session}<ChordPanel />{/key}
{/if}
{#if editorOpen}
  <SynthEditor onclose={() => (editorOpen = false)} />
{/if}
{#if libraryOpen}
  <Library onclose={() => (libraryOpen = false)} />
{/if}

<style>
  .top {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    gap: 6px;
    padding: calc(8px + env(safe-area-inset-top)) 0 8px;
    background: var(--bg);
  }
  .title {
    flex: 1;
    font-weight: 600;
  }
  .play {
    min-width: 56px;
  }
  .settings {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
    padding: 4px 0 14px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 3px;
    grid-column: span 2;
    min-width: 0;
  }
  .field.key,
  .field.snap {
    grid-column: span 3;
  }
  .field.key {
    order: 1;
  }
  .field.snap {
    order: 2;
  }
  .field.transpose {
    order: 3;
    grid-column: span 6;
    flex-direction: row;
    align-items: center;
    gap: 10px;
  }
  .row {
    display: flex;
    gap: 4px;
    min-width: 0;
  }
  .row > * {
    flex: 1;
    min-width: 0;
    padding: 0 4px;
  }
  .tempo input {
    flex: 1.4;
    text-align: center;
    padding: 0;
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .tempo input::-webkit-inner-spin-button {
    display: none;
  }
  .tempo button {
    flex: 0 0 30px;
  }
  select {
    padding: 0 6px;
  }
  main.editing {
    /* Room to scroll any row up to the top, clear of the chord panel. */
    padding-bottom: 100dvh;
  }
  main.placing {
    padding-bottom: 80px;
  }
  .rows {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
  }
  .hint {
    text-align: center;
    color: var(--muted);
    font-size: 14px;
  }
  .warn {
    padding: 8px 12px;
    border: 1px solid var(--danger);
    border-radius: 10px;
    font-size: 14px;
  }
</style>
