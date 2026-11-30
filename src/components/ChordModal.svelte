<script lang="ts">
  import { untrack } from 'svelte';
  import { audition } from '../lib/audio/engine.svelte';
  import { app, removeChord, upsertChord } from '../lib/song/state.svelte';
  import { chordIndexAt, keyAt, positionLabel, totalEighths } from '../lib/song/time';
  import { INTENSITIES, type ChordEvent } from '../lib/song/types';
  import {
    chordContains, chordName, chordPitchClasses, clampInversion, INVERSION_LABELS, inversionCount, QUALITIES, quality,
  } from '../lib/theory/chords';
  import {
    borrowedChords, diatonicChords, MODE_IDS, MODES, prefersFlats, roman, secondaryDominants, susChords, type KeyChord, type KeySig,
  } from '../lib/theory/keys';
  import { IS_BLACK, pcName } from '../lib/theory/notes';
  import Sheet from './Sheet.svelte';

  let { start, existing, onclose }: { start: number; existing: ChordEvent | null; onclose: () => void } = $props();

  // The popup edits a private copy; nothing reaches the song until Save.
  const init = untrack(() => ({ start, existing }));
  const inheritedKey = keyAt(app.song, init.start);
  const before = app.song.chords[chordIndexAt(app.song.chords, init.start - 1)];

  let pos = $state(init.start);
  let key = $state<KeySig>({ ...(init.existing?.key ?? inheritedKey) });
  let modulate = $state(!!init.existing?.key);
  let sel = $state<{ root: number; quality: string } | null>(
    init.existing && !init.existing.rest ? { root: init.existing.root, quality: init.existing.quality } : null,
  );
  let inversion = $state(init.existing?.inversion ?? 0);
  let intensity = $state(init.existing?.intensity ?? before?.intensity ?? 3);
  let rest = $state(init.existing?.rest ?? false);
  let tab = $state<'key' | 'all'>('key');
  let sevenths = $state(false);
  let filter = $state<number[]>([]);
  let allRoot = $state(init.existing?.root ?? inheritedKey.tonic);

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

  function save() {
    upsertChord(
      {
        start: pos,
        root: sel?.root ?? key.tonic,
        quality: sel?.quality ?? 'maj',
        inversion: sel ? clampInversion(sel.quality, inversion) : 0,
        intensity,
        key: modulate ? { ...key } : null,
        rest: rest || !sel,
      },
      existing?.start,
    );
    onclose();
  }

  function remove() {
    if (existing) removeChord(existing.start);
    onclose();
  }

  const isSel = (c: { root: number; quality: string }) => sel?.root === c.root && sel?.quality === c.quality;
</script>

{#snippet chip(c: KeyChord | { root: number; quality: string; roman?: string; source?: string })}
  <button class="chip" class:on={isSel(c) && !rest} onclick={() => pick(c)} title={c.source}>
    {#if c.roman}<small>{c.roman}</small>{/if}
    <b>{chordName(c.root, c.quality, 0, flat)}</b>
  </button>
{/snippet}

<Sheet title={existing ? 'Edit chord' : 'Add chord'} {onclose}>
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
    <button disabled={!sel || rest} onclick={() => sel && audition(sel.root, sel.quality, inversion)} aria-label="Play chord">▶</button>
  </div>

  <div class="field">
    <span class="label">Inversion</span>
    <div class="seg">
      {#each { length: sel ? inversionCount(sel.quality) : 3 } as _, i}
        <button class:on={inversion === i} disabled={!sel || rest} onclick={() => setInversion(i)}>{INVERSION_LABELS[i]}</button>
      {/each}
    </div>
  </div>

  <div class="field">
    <label for="intensity">Intensity (accompaniment, until the next chord)</label>
    <select id="intensity" bind:value={intensity} class="i{intensity} intensity">
      {#each INTENSITIES as lv}
        <option value={lv.level}>{lv.level} · {lv.name} ({lv.hint})</option>
      {/each}
    </select>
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
      <select bind:value={key.tonic} aria-label="Key tonic">
        {#each { length: 12 } as _, pc}<option value={pc}>{pcName(pc, prefersFlats({ tonic: pc, mode: key.mode }))}</option>{/each}
      </select>
      <select bind:value={key.mode} aria-label="Key mode">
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

  <h3>Placement</h3>
  <div class="line">
    <span class="label">{positionLabel(app.song.meter, pos)}</span>
    <span class="nudge">
      <button disabled={pos <= 0} onclick={() => pos--} aria-label="Move an eighth earlier">◀</button>
      <button disabled={pos >= totalEighths(app.song) - 1} onclick={() => pos++} aria-label="Move an eighth later">▶</button>
    </span>
  </div>
  <label class="check">
    <input type="checkbox" bind:checked={modulate} />
    Change the song's key to {pcName(key.tonic, flat)} {MODES[key.mode].name} from this chord on (set the key under “From key”)
  </label>
  {#if keyChanged && !modulate}
    <p class="label">Browsing another key. Without the box ticked, the chord is simply borrowed from it.</p>
  {/if}

  {#snippet actions()}
    {#if existing}<button class="danger" onclick={remove}>Delete</button>{/if}
    <button class:on={rest} aria-pressed={rest} onclick={() => (rest = !rest)}>Rest</button>
    <span class="grow"></span>
    <button onclick={onclose}>Cancel</button>
    <button class="primary" disabled={!sel && !rest} onclick={save}>Save</button>
  {/snippet}
</Sheet>

<style>
  .current,
  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .big {
    font-size: 24px;
    font-weight: 700;
  }
  .nudge {
    display: flex;
    gap: 6px;
  }
  .nudge button {
    min-height: 32px;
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
    border-left: 6px solid var(--ic);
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
