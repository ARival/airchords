import { STYLES, type StyleId } from '../song/types';
import { defaultPatch, normalizePatch, type InstrumentId, type Patch } from './patch';

const PATCHES = 'chordsong:patches';
const PRESETS = 'chordsong:presets';

export interface Preset {
  id: string;
  name: string;
  patch: Patch;
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function loadPatches(): Record<StyleId, Patch> {
  const stored = (read(PATCHES) ?? {}) as Record<string, unknown>;
  return Object.fromEntries(STYLES.map((s) => [s, normalizePatch(stored?.[s], s)])) as Record<StyleId, Patch>;
}

function loadPresets(): Preset[] {
  const stored = read(PRESETS);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    .map((p) => ({ id: p.id, name: p.name, patch: normalizePatch(p.patch, 'house') }));
}

/** The working sound of each style (edited live, saved automatically) and the named presets. */
export const sound = $state({
  patches: loadPatches(),
  presets: loadPresets(),
  saveFailed: false,
});

let timer: ReturnType<typeof setTimeout> | undefined;

function saveSoon(): void {
  clearTimeout(timer);
  timer = setTimeout(() => (sound.saveFailed = !write(PATCHES, $state.snapshot(sound.patches))), 300);
}

export function setParam(style: StyleId, inst: InstrumentId, id: string, value: number | string): void {
  sound.patches[style][inst][id] = value;
  saveSoon();
}

export function resetInstrument(style: StyleId, inst: InstrumentId): void {
  sound.patches[style][inst] = defaultPatch(style)[inst];
  saveSoon();
}

export function resetStyle(style: StyleId): void {
  sound.patches[style] = defaultPatch(style);
  saveSoon();
}

/** Saves the style's current sound under a name, replacing a preset with the same name. */
export function savePreset(name: string, style: StyleId): Preset {
  const clean = name.trim().slice(0, 40) || 'Untitled';
  const preset: Preset = {
    id: sound.presets.find((p) => p.name === clean)?.id ?? `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    patch: $state.snapshot(sound.patches[style]) as Patch,
  };
  sound.presets = [...sound.presets.filter((p) => p.id !== preset.id), preset].sort((a, b) => a.name.localeCompare(b.name));
  sound.saveFailed = !write(PRESETS, $state.snapshot(sound.presets));
  return preset;
}

export function loadPreset(id: string, style: StyleId): boolean {
  const preset = sound.presets.find((p) => p.id === id);
  if (!preset) return false;
  sound.patches[style] = normalizePatch($state.snapshot(preset.patch), style);
  saveSoon();
  return true;
}

export function deletePreset(id: string): void {
  sound.presets = sound.presets.filter((p) => p.id !== id);
  sound.saveFailed = !write(PRESETS, $state.snapshot(sound.presets));
}
