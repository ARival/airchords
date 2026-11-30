<script lang="ts">
  import { playback } from '../lib/audio/engine.svelte';
  import { app, editor, moveChord, openEditor } from '../lib/song/state.svelte';
  import { chordEnd, chordIndexAt, EPM, keyAt, placeChord, positionLabel, snapEighths, totalEighths } from '../lib/song/time';
  import type { ChordEvent } from '../lib/song/types';
  import { chordName } from '../lib/theory/chords';
  import { MODES, prefersFlats } from '../lib/theory/keys';
  import { pcName } from '../lib/theory/notes';

  /** How long a chord has to be held before it can be dragged. */
  const HOLD_MS = 380;
  /** Finger travel that turns a press into a scroll instead of a hold. */
  const SLOP = 10;

  const epm = $derived(EPM[app.song.meter]);
  const rowLen = $derived(epm * 4);
  const snapE = $derived(snapEighths(app.song.meter, app.snap));
  const rowCount = $derived(Math.ceil(app.song.measures / 4));

  /** A chord picked up by holding it: `from` is where it sat, `pos` where it would land. */
  let moving = $state<{ id: number; chord: ChordEvent; from: number; pos: number; grab: number } | null>(null);

  /** The chord shown in place of the song's own: one being dragged, or the chord panel's draft. */
  const proposal = $derived.by(() => {
    if (editor.open) return editor.preview && { chord: { ...editor.preview, start: editor.pos }, original: editor.original };
    return moving && { chord: { ...moving.chord, start: moving.pos }, original: moving.from };
  });
  const shown = $derived(proposal ? placeChord(app.song.chords, proposal.chord, proposal.original) : app.song.chords);

  /** Each chord is drawn as one block per row it crosses. */
  const blocks = $derived.by(() => {
    const song = { ...app.song, chords: shown };
    const rows: {
      left: number; width: number; head: boolean; chord: ChordEvent; name: string; keyChange: string; level: number; proposed: boolean;
    }[][] = Array.from({ length: rowCount }, () => []);
    let level = 0;
    song.chords.forEach((chord, i) => {
      const end = chordEnd(song, i);
      const key = chord.key ?? keyAt(song, chord.start);
      const flat = prefersFlats(key);
      const proposed = chord === proposal?.chord;
      const name =
        proposed && editor.open && !editor.picked ? '?' : chord.rest ? 'N.C.' : chordName(chord.root, chord.quality, chord.inversion, flat);
      const keyChange = chord.key ? `${pcName(chord.key.tonic, flat)} ${MODES[chord.key.mode].name}` : '';
      level = chord.intensity ?? level;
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
          level,
          proposed,
        });
      }
    });
    return rows;
  });

  const playRow = $derived(playback.step < 0 ? -1 : Math.floor(playback.step / 2 / rowLen));
  const playLeft = $derived(((playback.step / 2) % rowLen) / rowLen * 100);
  const editRow = $derived(editor.open ? Math.floor(editor.pos / rowLen) : -1);

  let seqEl: HTMLElement;
  let rowEls: HTMLElement[] = $state([]);
  let laneEls: HTMLElement[] = $state([]);
  $effect(() => {
    if (playRow >= 0 && !editor.open && !moving) rowEls[playRow]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  // While the panel is open, the row being edited sits at the top, clear of the panel.
  $effect(() => {
    if (editRow >= 0 && !moving && !editor.moving) rowEls[editRow]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  function tap(pos: number) {
    if (editor.moving) {
      // Move mode: a tap places the chord, but never on top of another one.
      if (!app.song.chords.some((c) => c.start === pos && c.start !== editor.original)) editor.pos = pos;
      return;
    }
    const existing = app.song.chords.find((c) => c.start >= pos && c.start < pos + snapE);
    if (existing) {
      // Tapping a chord selects it, unless it is the one already in the panel.
      if (!editor.open || existing.start !== editor.original) openEditor(existing.start, existing.start);
    } else if (editor.open && editor.original === null) {
      // A chord that is still being added follows the tap.
      editor.pos = pos;
    } else {
      // An existing chord stays where it is; an empty spot starts a new chord there.
      openEditor(pos, null);
    }
  }

  // Hold a chord to pick it up, drag it along the snap grid, release to place it.
  let press: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  let pointer = { x: 0, y: 0 };
  let swallowClick = false;
  let frame = 0;

  /** Song position (fractional eighths) under a viewport point, taking the nearest row. */
  function eighthAt(x: number, y: number): number {
    let row = 0;
    let best = Infinity;
    laneEls.forEach((el, r) => {
      if (!el || r >= rowCount) return;
      const b = el.getBoundingClientRect();
      const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
      if (d < best) [best, row] = [d, r];
    });
    const b = laneEls[row].getBoundingClientRect();
    const frac = Math.max(0, Math.min(0.9999, (x - b.left) / b.width));
    return (row + frac) * rowLen;
  }

  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || moving || !(e.target as Element).closest('.lane')) return;
    const at = eighthAt(e.clientX, e.clientY);
    const chord = shown[chordIndexAt(shown, Math.floor(at))];
    // While the panel is open only its own draft can be dragged.
    if (!chord || (editor.open && chord.start !== editor.pos)) return;
    cancelPress();
    const id = e.pointerId;
    pointer = { x: e.clientX, y: e.clientY };
    press = {
      id,
      x: e.clientX,
      y: e.clientY,
      timer: setTimeout(() => {
        press = null;
        moving = { id, chord: $state.snapshot(chord) as ChordEvent, from: chord.start, pos: chord.start, grab: at };
        try {
          seqEl.setPointerCapture(id);
        } catch {
          /* the pointer is already gone */
        }
        navigator.vibrate?.(12);
        frame = requestAnimationFrame(autoScroll);
      }, HOLD_MS),
    };
  }

  function drag() {
    if (!moving) return;
    const delta = eighthAt(pointer.x, pointer.y) - moving.grab;
    // Stay put until dragged at least half a grid step, then land on the grid.
    let pos = moving.from;
    if (Math.round(delta / snapE) !== 0) {
      const last = Math.floor((totalEighths(app.song) - 1) / snapE) * snapE;
      pos = Math.max(0, Math.min(last, Math.round((moving.from + delta) / snapE) * snapE));
    }
    if (pos === moving.pos) return;
    // A chord cannot be dropped on top of another one; only a draft in the open panel may replace one.
    const taken = app.song.chords.some((c) => c.start === pos && c.start !== (editor.open ? editor.original : moving!.from));
    if (taken && (editor.moving || !editor.open)) return;
    if (editor.open) editor.pos = pos;
    moving.pos = pos;
  }

  function move(e: PointerEvent) {
    if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) cancelPress();
    if (moving?.id !== e.pointerId) return;
    pointer = { x: e.clientX, y: e.clientY };
    drag();
  }

  /** Scrolls the page while a chord is held near the top or bottom of the visible grid. */
  function autoScroll() {
    if (!moving) return;
    const top = 64;
    const bottom = document.querySelector('.panel')?.getBoundingClientRect().top ?? window.innerHeight;
    const speed = pointer.y < top + 36 ? -7 : pointer.y > bottom - 36 ? 7 : 0;
    if (speed) {
      window.scrollBy(0, speed);
      drag();
    }
    frame = requestAnimationFrame(autoScroll);
  }

  function up(e: PointerEvent) {
    if (press?.id === e.pointerId) cancelPress();
    if (moving?.id !== e.pointerId) return;
    const { from, pos } = moving;
    moving = null;
    cancelAnimationFrame(frame);
    // The release must not also count as a tap on the slot underneath.
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 400);
    if (e.type === 'pointerup' && !editor.open) moveChord(from, pos);
  }

  function clickCapture(e: MouseEvent) {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }

  // Once a chord is picked up the page must not scroll under the finger; only a
  // non-passive touchmove listener can stop that.
  $effect(() => {
    const block = (e: TouchEvent) => moving && e.preventDefault();
    seqEl.addEventListener('touchmove', block, { passive: false });
    return () => seqEl.removeEventListener('touchmove', block);
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="seq"
  class:moving
  bind:this={seqEl}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onclickcapture={clickCapture}
  oncontextmenu={(e) => e.preventDefault()}
>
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
      <div class="lane" bind:this={laneEls[r]}>
        {#each blocks[r] as b}
          <div
            class="block i{b.level}"
            class:tail={!b.head}
            class:rest={b.chord.rest}
            class:proposed={b.proposed}
            class:lifted={b.proposed && !!moving}
            style="left:{b.left}%;width:{b.width}%"
          >
            {#if b.head}
              <span class="name">{b.name}</span>
              <span class="meta">{[b.chord.intensity, b.keyChange].filter((v) => v !== undefined && v !== '').join(' · ')}</span>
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
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .seq.moving {
    cursor: grabbing;
  }
  .row {
    /* Lands below the sticky header when scrolled to the top. */
    scroll-margin-top: calc(60px + env(safe-area-inset-top));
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
  .block.proposed {
    z-index: 2;
    border-left-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 38%, color-mix(in srgb, var(--ic) 42%, var(--surface)));
    box-shadow: inset 0 0 0 2px var(--accent);
    opacity: 1;
    animation: proposed 1.1s ease-in-out infinite alternate;
  }
  .block.lifted {
    box-shadow: inset 0 0 0 2px #fff, 0 4px 14px rgba(0, 0, 0, 0.6);
    animation: none;
  }
  @keyframes proposed {
    to {
      box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent) 45%, transparent);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .block.proposed {
      animation: none;
    }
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
