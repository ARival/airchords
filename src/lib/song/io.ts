import { clampInversion, isQuality } from '../theory/chords';
import { isMode, type KeySig } from '../theory/keys';
import { mod12 } from '../theory/notes';
import { EPM, sortChords } from './time';
import { MAX_INTENSITY, METERS, STYLES, type ChordEvent, type Meter, type Song, type StyleId } from './types';

export const MAX_MEASURES = 256;

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function blankSong(): Song {
  return {
    format: 'chordsong',
    version: 2,
    id: newId(),
    title: 'Untitled',
    tempo: 124,
    meter: '4/4',
    key: { tonic: 9, mode: 'minor' },
    style: 'house',
    measures: 8,
    chords: [],
  };
}

const int = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback;

function parseKey(v: unknown): KeySig | null {
  if (!v || typeof v !== 'object') return null;
  const k = v as Record<string, unknown>;
  if (typeof k.tonic !== 'number' || !isMode(k.mode)) return null;
  return { tonic: mod12(Math.round(k.tonic)), mode: k.mode };
}

/**
 * Turn untrusted parsed JSON into a valid song. Throws when the data is not a
 * song at all; otherwise out-of-range values are clamped and bad chords dropped.
 */
export function normalizeSong(data: unknown): Song {
  if (!data || typeof data !== 'object') throw new Error('Not a song file.');
  const d = data as Record<string, unknown>;
  if (d.format !== 'chordsong') throw new Error('Not a Chordsong file (missing "format": "chordsong").');
  if (d.version !== 1 && d.version !== 2) throw new Error(`Unsupported song version: ${String(d.version)}.`);
  if (!Array.isArray(d.chords)) throw new Error('Song file has no chord list.');

  const base = blankSong();
  const meter: Meter = METERS.includes(d.meter as Meter) ? (d.meter as Meter) : base.meter;
  const measures = int(d.measures, 1, MAX_MEASURES, base.measures);
  const end = measures * EPM[meter];

  const chords: ChordEvent[] = [];
  for (const raw of d.chords) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    if (typeof c.start !== 'number' || typeof c.root !== 'number' || !isQuality(c.quality)) continue;
    const start = Math.round(c.start);
    if (start < 0 || start >= end) continue;
    const chord: ChordEvent = {
      start,
      root: mod12(Math.round(c.root)),
      quality: c.quality,
      inversion: clampInversion(c.quality, int(c.inversion, 0, 9, 0)),
      key: parseKey(c.key),
      rest: c.rest === true,
    };
    if (typeof c.intensity === 'number' && Number.isFinite(c.intensity)) chord.intensity = int(c.intensity, 0, MAX_INTENSITY, 0);
    chords.push(chord);
  }
  const sorted = sortChords(chords);
  if (d.version === 1) {
    // Version 1 stored an intensity on every chord; keep only the ones that change it.
    let level = 0;
    for (const c of sorted) {
      const own = c.intensity ?? 0;
      if (own === level) delete c.intensity;
      level = own;
    }
  }

  return {
    format: 'chordsong',
    version: 2,
    id: typeof d.id === 'string' && d.id ? d.id : base.id,
    title: typeof d.title === 'string' && d.title.trim() ? d.title.trim().slice(0, 80) : base.title,
    tempo: int(d.tempo, 40, 240, base.tempo),
    meter,
    key: parseKey(d.key) ?? base.key,
    style: STYLES.includes(d.style as StyleId) ? (d.style as StyleId) : base.style,
    measures,
    chords: sorted,
  };
}

export function parseSong(text: string): Song {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  return normalizeSong(data);
}

export function serializeSong(song: Song): string {
  return JSON.stringify(song, null, 2);
}

export function fileName(song: Song): string {
  const slug = song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || 'song'}.chordsong.json`;
}
