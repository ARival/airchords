<script lang="ts">
  /** A small attack-decay-sustain-release graph. Times are in seconds, sustain 0-1. */
  let { attack, decay, sustain, release }: { attack: number; decay: number; sustain: number; release: number } = $props();

  // Each stage gets a width that grows with the log of its time, so 5 ms and 2 s are both readable.
  const width = (t: number) => 6 + 22 * Math.max(0, Math.min(1, Math.log(t / 0.001) / Math.log(4000)));
  const points = $derived.by(() => {
    const a = width(attack);
    const d = a + width(decay);
    const s = d + 22;
    const r = s + width(release);
    const level = 3 + 34 * (1 - sustain);
    return `0,37 ${a},3 ${d},${level} ${s},${level} ${r},37`;
  });
</script>

<svg viewBox="0 0 112 40" preserveAspectRatio="none" aria-hidden="true">
  <polygon {points} />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 56px;
    border-radius: 8px;
    background: var(--bg);
  }
  polygon {
    fill: color-mix(in srgb, var(--accent) 25%, transparent);
    stroke: var(--accent);
    stroke-width: 1.5;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
</style>
