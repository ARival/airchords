<script lang="ts">
  import { fileName, serializeSong } from '../lib/song/io';
  import { app, deleteSong, duplicateSong, importSong, newSong, openSong, saveNow } from '../lib/song/state.svelte';
  import type { Song } from '../lib/song/types';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();
  let error = $state('');
  let fileInput: HTMLInputElement;

  function download() {
    const song = $state.snapshot(app.song) as Song;
    const url = URL.createObjectURL(new Blob([serializeSong(song)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(song);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function upload(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      importSong(await file.text());
      error = '';
      onclose();
    } catch (err) {
      error = `Could not open “${file.name}”: ${err instanceof Error ? err.message : 'unknown error'}`;
    }
  }

  function open(id: string) {
    if (!openSong(id)) error = 'That song could not be read from this browser’s storage.';
    else onclose();
  }

  function remove(id: string, title: string) {
    if (confirm(`Delete “${title}”? This cannot be undone.`)) deleteSong(id);
  }

  $effect(() => {
    saveNow();
  });
</script>

<Sheet title="Songs" {onclose}>
  <div class="actions">
    <button onclick={() => (newSong(), onclose())}>New</button>
    <button onclick={() => (duplicateSong(), onclose())}>Duplicate</button>
    <button onclick={download}>Download</button>
    <button onclick={() => fileInput.click()}>Upload</button>
    <input bind:this={fileInput} type="file" accept=".json,application/json" onchange={upload} hidden data-testid="upload" />
  </div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <ul>
    {#each app.library as entry (entry.id)}
      <li class:current={entry.id === app.song.id}>
        <button class="open" onclick={() => open(entry.id)}>
          <b>{entry.title}</b>
          <small>{entry.id === app.song.id ? 'Open now · ' : ''}{new Date(entry.updated).toLocaleString()}</small>
        </button>
        <button class="danger" onclick={() => remove(entry.id, entry.title)} aria-label="Delete {entry.title}">✕</button>
      </li>
    {/each}
  </ul>
  <p class="label">Songs are kept in this browser. Download a song to back it up or move it to another device.</p>
</Sheet>

<style>
  .actions {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
  .actions button {
    padding: 0 4px;
    font-size: 14px;
  }
  ul {
    list-style: none;
    margin: 12px 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  li {
    display: flex;
    gap: 6px;
  }
  .open {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 6px 12px;
    min-width: 0;
    text-align: left;
  }
  li.current .open {
    border-color: var(--accent);
  }
  small {
    color: var(--muted);
    font-size: 12px;
  }
  .error {
    color: var(--danger);
    font-size: 14px;
  }
</style>
