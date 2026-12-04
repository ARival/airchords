<script lang="ts">
  import { playback, soundChanged, testInstrument, toggle } from '../lib/audio/engine.svelte';
  import { defaultPatch, formatParam, fromSlider, INSTRUMENTS, patchesEqual, toSlider, type InstrumentId, type ParamDef } from '../lib/audio/patch';
  import { deletePreset, loadPreset, resetInstrument, resetStyle, savePreset, setParam, sound } from '../lib/audio/patches.svelte';
  import { STYLE_DEFS } from '../lib/audio/styles';
  import { app, setStyle } from '../lib/song/state.svelte';
  import { STYLES, type StyleId } from '../lib/song/types';
  import Envelope from './Envelope.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let current = $state<InstrumentId>('pad');
  let presetId = $state('');
  let naming = $state(false);
  let name = $state('');

  const style = $derived(app.song.style);
  const patch = $derived(sound.patches[style]);
  const defaults = $derived(defaultPatch(style));
  const inst = $derived(INSTRUMENTS.find((i) => i.id === current)!);
  const params = $derived(patch[current]);
  const modified = $derived(!patchesEqual(patch, defaults));
  const SLIDER = 1000;

  function change(def: ParamDef, value: number | string) {
    setParam(style, current, def.id, value);
    soundChanged(current, def.id);
  }

  function pickStyle(next: StyleId) {
    setStyle(next);
    presetId = '';
    soundChanged();
  }

  function pickPreset(id: string) {
    presetId = id;
    if (id && loadPreset(id, style)) soundChanged();
  }

  function save() {
    presetId = savePreset(name, style).id;
    naming = false;
  }

  function removePreset() {
    const preset = sound.presets.find((p) => p.id === presetId);
    if (!preset || !confirm(`Delete the preset “${preset.name}”?`)) return;
    deletePreset(preset.id);
    presetId = '';
  }

  function resetAll() {
    if (!confirm(`Reset every ${STYLE_DEFS[style].name} sound to its default?`)) return;
    resetStyle(style);
    presetId = '';
    soundChanged();
  }

  function resetCurrent() {
    resetInstrument(style, current);
    soundChanged(current);
  }

  function startNaming() {
    name = sound.presets.find((p) => p.id === presetId)?.name ?? '';
    naming = true;
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="editor" role="dialog" aria-modal="true" aria-label="Sound editor">
  <header>
    <button onclick={onclose} aria-label="Back to song">←</button>
    <h2>Sound editor</h2>
    <button class="primary" onclick={toggle} aria-label={playback.playing ? 'Stop' : 'Play'}>{playback.playing ? '■' : '▶'}</button>
  </header>

  <div class="scroll">
    <section class="presets">
      <div class="pair">
        <div class="field">
          <label for="ed-style">Style</label>
          <select id="ed-style" value={style} onchange={(e) => pickStyle(e.currentTarget.value as StyleId)}>
            {#each STYLES as s}<option value={s}>{STYLE_DEFS[s].name}</option>{/each}
          </select>
        </div>
        <div class="field">
          <label for="ed-preset">Preset{modified ? ' · edited' : ' · default'}</label>
          <select id="ed-preset" value={presetId} onchange={(e) => pickPreset(e.currentTarget.value)}>
            <option value="">{sound.presets.length ? 'Load a preset…' : 'No saved presets'}</option>
            {#each sound.presets as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
          </select>
        </div>
      </div>
      {#if naming}
        <form class="naming" onsubmit={(e) => (e.preventDefault(), save())}>
          <!-- svelte-ignore a11y_autofocus -->
          <input bind:value={name} aria-label="Preset name" placeholder="Preset name" maxlength="40" autofocus />
          <button class="primary" disabled={!name.trim()}>Save</button>
          <button type="button" onclick={() => (naming = false)}>Cancel</button>
        </form>
      {:else}
        <div class="buttons">
          <button onclick={startNaming}>Save as…</button>
          <button class="danger" disabled={!presetId} onclick={removePreset}>Delete preset</button>
          <button disabled={!modified} onclick={resetAll}>Reset all</button>
        </div>
      {/if}
      {#if sound.saveFailed}<p class="warn" role="alert">This browser is not saving sounds (storage is full or blocked).</p>{/if}
    </section>

    <div class="tabs" role="tablist" aria-label="Instrument">
      {#each INSTRUMENTS as i}
        <button role="tab" aria-selected={current === i.id} class:on={current === i.id} onclick={() => (current = i.id)}>{i.name}</button>
      {/each}
    </div>
    <p class="hint">{inst.hint}</p>

    {#each inst.sections as section (current + section.title)}
      <section class="card">
        <h3>{section.title}</h3>
        {#if section.env}
          <Envelope
            attack={params[section.env[0]] as number}
            decay={params[section.env[1]] as number}
            sustain={params[section.env[2]] as number}
            release={params[section.env[3]] as number}
          />
        {/if}
        {#each section.params as def (def.id)}
          {@const value = params[def.id]}
          {@const changed = value !== defaults[current][def.id]}
          <div class="param">
            <div class="head">
              <label for="p-{def.id}">{def.label}</label>
              <button
                class="value"
                class:changed
                disabled={!changed}
                onclick={() => change(def, defaults[current][def.id])}
                aria-label="{def.label}: {formatParam(def, value)}{changed ? ', tap to reset' : ''}"
              >{formatParam(def, value)}{changed ? ' ↺' : ''}</button>
            </div>
            {#if def.options}
              <div class="seg" id="p-{def.id}" role="group">
                {#each def.options as option}
                  <button class:on={value === option} aria-pressed={value === option} onclick={() => change(def, option)}>{option}</button>
                {/each}
              </div>
            {:else}
              <input
                id="p-{def.id}"
                type="range"
                min="0"
                max={SLIDER}
                value={Math.round(toSlider(def, value as number) * SLIDER)}
                oninput={(e) => change(def, fromSlider(def, e.currentTarget.valueAsNumber / SLIDER))}
              />
            {/if}
          </div>
        {/each}
      </section>
    {/each}
  </div>

  <footer>
    <button class="primary test" disabled={playback.playing} onclick={() => testInstrument(current)}>
      {playback.playing ? 'Playing the song' : `▶ Test ${inst.name.toLowerCase()}`}
    </button>
    <button disabled={patchesEqual({ ...patch, [current]: defaults[current] }, patch)} onclick={resetCurrent}>Reset {inst.name.toLowerCase()}</button>
  </footer>
</div>

<style>
  .editor {
    position: fixed;
    inset: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  header,
  footer,
  .scroll {
    width: min(100%, 560px);
    margin: 0 auto;
    padding-left: 12px;
    padding-right: 12px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: calc(8px + env(safe-area-inset-top));
    padding-bottom: 8px;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: 17px;
  }
  header .primary {
    min-width: 56px;
  }
  .scroll {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-bottom: 12px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .buttons,
  .naming {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }
  .buttons button {
    flex: 1;
    padding: 0 4px;
    font-size: 14px;
  }
  .naming input {
    flex: 1;
  }
  .tabs {
    display: flex;
    gap: 6px;
    margin: 14px -12px 0;
    padding: 0 12px 6px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tabs button {
    flex: none;
    border-radius: 20px;
    padding: 0 14px;
  }
  .hint {
    margin: 4px 0 10px;
    font-size: 13px;
    color: var(--muted);
  }
  .card {
    margin-bottom: 10px;
    padding: 10px 12px 6px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
  }
  h3 {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .param {
    padding: 4px 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .head label {
    font-size: 14px;
    color: var(--text);
  }
  .value {
    min-height: 28px;
    padding: 0 8px;
    border: 0;
    background: none;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .value:disabled {
    opacity: 1;
  }
  .value.changed {
    color: var(--accent);
    font-weight: 600;
  }
  .seg {
    display: flex;
    gap: 4px;
    margin: 4px 0 6px;
  }
  .seg button {
    flex: 1;
    min-height: 36px;
    padding: 0 4px;
    font-size: 13px;
    text-transform: capitalize;
  }
  footer {
    display: flex;
    gap: 8px;
    padding-top: 10px;
    padding-bottom: calc(10px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
  }
  .test {
    flex: 1;
  }
  .warn {
    color: var(--danger);
    font-size: 13px;
  }
</style>
