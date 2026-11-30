<script lang="ts">
  import { untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { audition } from '../lib/audio/engine.svelte';
  import { app, cancelMove, closeEditor, editor, removeChord, startMove, upsertChord } from '../lib/song/state.svelte';
  import { chordIndexAt, intensityAt, keyAt, positionLabel, totalEighths } from '../lib/song/time';
  import { INTENSITIES, type ChordEvent } from '../lib/song/types';
  import {
    chordContains, chordName, chordPitchClasses, clampInversion, INVERSION_LABELS, inversionCount, QUALITIES,
  } from '../lib/theory/chords';
  import {
    borrowedChords, diatonicChords, MODE_IDS, MODES, prefersFlats, roman, secondaryDominants, susChords, type KeyChord, type KeySig,
  } from '../lib/theory/keys';
  import { IS_BLACK, pcName } from '../lib/theory/notes';

  // The panel edits a private draft; the sequencer previews it, and nothing reaches the song until Save.
  const existing = untrack(() => {
    const c = app.song.chords.find((c) => c.start === editor.original);
    return c ? ($state.snapshot(c) as ChordEvent) : null;
  });

  /** The song without the chord being edited: what the draft is placed into. */
  const others = $derived(app.song.chords.filter((c) => c.start !== editor.original));
  const inheritedKey = $derived(keyAt({ ...app.song, chords: others }, editor.pos));
  const inheritedLevel = $derived(intensityAt(others, chordIndexAt(others, editor.pos - 1)));
  const replaced = $derived(others.find((c) => c.start === editor.pos));

  /** Null follows the key in force at the proposed position. */
  let keyChoice = $state<KeySig | null>(existing?.key ?? null);
  const key = $derived(keyChoice ?? inheritedKey);
  let modulate = $state(!!existing?.key);
  let sel = $state<{ root: number; quality: string } | null>(
    existing && !existing.rest ? { root: existing.root, quality: existing.quality } : null,
  );
  let inversion = $state(existing?.inversion ?? 0);
  /** An intensity command is only written when deliberately switched on. */
  let tagged = $state(existing?.intensity !== undefined);
  let level = $state(existing?.intensity ?? untrack(() => inheritedLevel));
  let rest = $state(existing?.rest ?? false);
  let tab = $state<'key' | 'all'>('key');
  let sevenths = $state(false);
  let filter = $state<number[]>([]);
  let allRoot = $state(existing?.root ?? untrack(() => inheritedKey.tonic));

  const flat = $derived(prefersFlats(key));
  const matches = (c: { root: number; quality: string }) => chordContains(c.root, c.quality, filter);
  const groups = $derived(
    [
      { title: 'In key', chords: diatonicChords(key, sevenths) },
      { title: 'Suspended', chords: susChords(key) },
      { title: 'Borrowed from parallel modes', chords: borrowedChords(key, sevenths) },
      { title: 'Secondary dominants', chords: secondaryDominants(key) },
    ].map((g) => ({ ...g, chords: g.chords.filter(matches) })),
  );
  const rootHasMatch = $derived(
    Array.from({ length: 12 }, (_, root) => QUALITIES.some((q) => matches({ root, quality: q.id }))),
  );
  const allQualities = $derived(QUALITIES.filter((q) => matches({ root: allRoot, quality: q.id })));
  const selNotes = $derived(sel ? chordPitchClasses(sel.root, sel.quality) : []);
  const keyChanged = $derived(key.tonic !== inheritedKey.tonic || key.mode !== inheritedKey.mode);

  const draft = $derived<ChordEvent>({
    start: editor.pos,
    root: sel?.root ?? key.tonic,
    quality: sel?.quality ?? 'maj',
    inversion: sel ? clampInversion(sel.quality, inversion) : 0,
    ...(tagged ? { intensity: level } : {}),
    key: modulate ? { ...key } : null,
    rest: rest || !sel,
  });
  $effect(() => {
    editor.preview = draft;
    editor.picked = !!sel || rest;
  });

  function pick(c: { root: number; quality: string }) {
    sel = { root: c.root, quality: c.quality };
    rest = false;
    inversion = clampInversion(c.quality, inversion);
    void audition(c.root, c.quality, inversion);
  }

  function setInversion(i: number) {
    inversion = i;
    if (sel) void audition(sel.root, sel.quality, i);
  }

  function toggleNote(pc: number) {
    filter = filter.includes(pc) ? filter.filter((p) => p !== pc) : [...filter, pc];
  }

  function toggleTag() {
    tagged = !tagged;
    // Start from what is already playing here, so switching it on changes nothing by itself.
    if (tagged && existing?.intensity === undefined) level = inheritedLevel;
  }

  function save() {
    upsertChord(draft, editor.original ?? undefined);
    closeEditor();
  }

  function remove() {
    if (existing) removeChord(existing.start);
    closeEditor();
  }

  const isSel = (c: { root: number; quality: string }) => sel?.root === c.root && sel?.quality === c.quality;
  const title = existing ? 'Edit chord' : 'Add chord';
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (editor.moving ? cancelMove() : closeEditor())} />

{#snippet chip(c: KeyChord | { root: number; quality: string; roman?: string; source?: string })}
  <button class="chip" class:on={isSel(c) && !rest} onclick={() => pick(c)} title={c.source}>
    {#if c.roman}<small>{c.roman}</small>{/if}
    <b>{chordName(c.root, c.quality, 0, flat)}</b>
  </button>
{/snippet}

<div class="panel" class:moving={editor.moving} role="dialog" aria-label={editor.moving ? 'Move chord' : title} transition:fly|global={{ y: 520, duration: editor.swapped ? 0 : 240, opacity: 1 }}>
  {#if editor.moving}
    <div class="movebar">
      <div class="where">
        <h2>Move {draft.rest ? 'rest' : chordName(draft.root, draft.quality, draft.inversion, flat)}</h2>
        <span class="label pos">{positionLabel(app.song.meter, editor.pos)} · tap the grid to place it</span>
      </div>
      <button onclick={cancelMove}>Cancel</button>
      <button class="primary" onclick={save}>Confirm</button>
    </div>
  {:else}
  <header>
    <div class="where">
      <h2>{title}</h2>
      <span class="label pos">{positionLabel(app.song.meter, editor.pos)}</span>
    </div>
    <button class="small" disabled={editor.pos <= 0} onclick={() => editor.pos--} aria-label="Move an eighth earlier">◀</button>
    <button class="small" disabled={editor.pos >= totalEighths(app.song) - 1} onclick={() => editor.pos++} aria-label="Move an eighth later">▶</button>
    {#if existing}
      <button class="small" onclick={startMove} aria-label="Move chord" title="Move chord">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />
        </svg>
      </button>
    {/if}
    <button class="close" onclick={closeEditor} aria-label="Close">✕</button>
  </header>
  <div class="body">
    {#if replaced}
      <p class="replace" role="status">
        Saving here replaces {replaced.rest ? 'the rest' : chordName(replaced.root, replaced.quality, replaced.inversion, flat)} at this position.
      </p>
    {/if}
    <div class="current">
      <div>
        <div class="big">{rest || !sel ? (rest ? 'N.C. (rest)' : 'Pick a chord') : chordName(sel.root, sel.quality, inversion, flat)}</div>
        <div class="label">
          {#if sel && !rest}
            {roman(key, sel.root, sel.quality)} · {selNotes.map((p) => pcName(p, flat)).join(' ')}
          {:else}
            &nbsp;
          {/if}
        </div>
      </div>
      <div class="seg inv" role="group" aria-label="Inversion">
        {#each { length: sel ? inversionCount(sel.quality) : 3 } as _, i}
          <button class:on={inversion === i} disabled={!sel || rest} onclick={() => setInversion(i)}>{INVERSION_LABELS[i]}</button>
        {/each}
      </div>
      <button disabled={!sel || rest} onclick={() => sel && audition(sel.root, sel.quality, inversion)} aria-label="Play chord">▶</button>
    </div>

    <div class="intensity i{tagged ? level : inheritedLevel}">
      <button class:on={tagged} aria-pressed={tagged} onclick={toggleTag}>Set intensity</button>
      {#if tagged}
        <select id="intensity" aria-label="Intensity from this chord on" bind:value={level}>
          {#each INTENSITIES as lv}
            <option value={lv.level}>{lv.level} · {lv.name} ({lv.hint})</option>
          {/each}
        </select>
      {:else}
        <span class="label inherit">Carries on at {inheritedLevel} · {INTENSITIES[inheritedLevel].name}</span>
      {/if}
    </div>

    <div class="field">
      <span class="label">Filter by notes{filter.length ? ` (${filter.map((p) => pcName(p, flat)).join(' ')})` : ''}</span>
      <div class="keys">
        {#each IS_BLACK as black, pc}
          <button class="pkey" class:black class:on={filter.includes(pc)} aria-pressed={filter.includes(pc)} onclick={() => toggleNote(pc)}>
            {pcName(pc, flat)}
          </button>
        {/each}
      </div>
      {#if filter.length}<button class="link" onclick={() => (filter = [])}>Clear filter</button>{/if}
    </div>

    <div class="seg tabs">
      <button class:on={tab === 'key'} onclick={() => (tab = 'key')}>From key</button>
      <button class:on={tab === 'all'} onclick={() => (tab = 'all')}>All chords</button>
    </div>

    {#if tab === 'key'}
      <div class="keyrow">
        <select value={key.tonic} onchange={(e) => (keyChoice = { ...key, tonic: Number(e.currentTarget.value) })} aria-label="Key tonic">
          {#each { length: 12 } as _, pc}<option value={pc}>{pcName(pc, prefersFlats({ tonic: pc, mode: key.mode }))}</option>{/each}
        </select>
        <select value={key.mode} onchange={(e) => (keyChoice = { ...key, mode: e.currentTarget.value as KeySig['mode'] })} aria-label="Key mode">
          {#each MODE_IDS as m}<option value={m}>{MODES[m].name}</option>{/each}
        </select>
        <button class:on={sevenths} aria-pressed={sevenths} onclick={() => (sevenths = !sevenths)}>7ths</button>
      </div>
      {#each groups as g}
        {#if g.chords.length}
          <h3>{g.title}</h3>
          <div class="chips">{#each g.chords as c}{@render chip(c)}{/each}</div>
        {/if}
      {/each}
      {#if groups.every((g) => !g.chords.length)}
        <p class="label">No chord in this key contains those notes. Try “All chords”.</p>
      {/if}
    {:else}
      <h3>Root</h3>
      <div class="keys">
        {#each IS_BLACK as black, pc}
          <button class="pkey" class:black class:on={allRoot === pc} disabled={!rootHasMatch[pc]} onclick={() => (allRoot = pc)}>
            {pcName(pc, flat)}
          </button>
        {/each}
      </div>
      <h3>Chord</h3>
      <div class="chips">
        {#each allQualities as q}{@render chip({ root: allRoot, quality: q.id })}{/each}
      </div>
      {#if !allQualities.length}<p class="label">No {pcName(allRoot, flat)} chord contains those notes.</p>{/if}
    {/if}

    <label class="check">
      <input type="checkbox" bind:checked={modulate} />
      Change the song's key to {pcName(key.tonic, flat)} {MODES[key.mode].name} from this chord on (set the key under “From key”)
    </label>
    {#if keyChanged && !modulate}
      <p class="label">Browsing another key. Without the box ticked, the chord is simply borrowed from it.</p>
    {/if}
  </div>
  <footer>
    {#if existing}<button class="danger" onclick={remove}>Delete</button>{/if}
    <button class:on={rest} aria-pressed={rest} onclick={() => (rest = !rest)}>Rest</button>
    <span class="grow"></span>
    <button onclick={closeEditor}>Cancel</button>
    <button class="primary" disabled={!sel && !rest} onclick={save}>Save</button>
  </footer>
  {/if}
</div>

<style>
  .panel {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    margin: 0 auto;
    width: min(100%, 560px);
    height: var(--panel-h);
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--line);
    border-bottom: 0;
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.5);
    z-index: 15;
    transition: height 0.24s ease;
  }
  .panel.moving {
    height: calc(64px + env(safe-area-inset-bottom));
  }
  .movebar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
  }
  .small svg {
    display: block;
  }
  header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 8px 6px 16px;
  }
  .where {
    flex: 1;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  .small {
    min-height: 34px;
  }
  .close {
    border: 0;
    background: none;
    min-width: 40px;
  }
  .body {
    flex: 1;
    overflow-y: auto;
    padding: 4px 16px 12px;
    overscroll-behavior: contain;
  }
  footer {
    display: flex;
    gap: 8px;
    padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
  }
  .replace {
    margin: 0 0 8px;
    padding: 6px 10px;
    border: 1px solid var(--danger);
    border-radius: 8px;
    font-size: 13px;
  }
  .current {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .current > div:first-child {
    flex: 1;
    min-width: 0;
  }
  .inv {
    flex: none;
  }
  .inv button {
    padding: 0 8px;
  }
  .big {
    font-size: 24px;
    font-weight: 700;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 12px;
  }
  .seg {
    display: flex;
    gap: 4px;
  }
  .seg button {
    flex: 1;
    padding: 0 4px;
  }
  .tabs {
    margin-top: 14px;
  }
  .seg button {
    min-height: 36px;
  }
  .intensity {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    padding-left: 8px;
    border-left: 6px solid var(--ic);
    border-radius: 4px;
  }
  .intensity button {
    flex: none;
  }
  .intensity select {
    flex: 1;
  }
  .keys {
    display: flex;
    gap: 2px;
  }
  .pkey {
    flex: 1;
    min-width: 0;
    min-height: 48px;
    padding: 0;
    font-size: 12px;
    background: #e9eaf2;
    color: #1a1b24;
    border-color: transparent;
    border-radius: 6px;
  }
  .pkey.black {
    background: #0b0c11;
    color: #d5d7e4;
    border-color: var(--line);
    min-height: 40px;
    align-self: flex-start;
  }
  .pkey.on {
    background: var(--accent);
    color: var(--accent-ink);
  }
  .link {
    align-self: flex-start;
    min-height: 28px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font-size: 13px;
  }
  .keyrow {
    display: flex;
    gap: 6px;
    margin-top: 10px;
  }
  .keyrow select {
    flex: 1;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 13px;
    color: var(--text);
  }
  .check input {
    min-height: 0;
    width: 18px;
    height: 18px;
    flex: none;
  }
  h3 {
    margin: 14px 0 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .chips {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
    gap: 6px;
  }
  .chip {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    padding: 2px 4px;
    line-height: 1.2;
  }
  .chip small {
    font-size: 11px;
    color: var(--muted);
  }
  .chip.on small {
    color: inherit;
  }
  .grow {
    flex: 1;
  }
  p.label {
    margin: 8px 0 0;
  }
</style>
