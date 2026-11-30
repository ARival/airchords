import { normalizeSong, serializeSong } from './io';
import type { Song } from './types';

const INDEX = 'chordsong:index';
const LAST = 'chordsong:last';
const songKey = (id: string) => `chordsong:song:${id}`;

export interface LibraryEntry {
  id: string;
  title: string;
  updated: number;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when the browser refused the write (private mode, quota). */
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function listSongs(): LibraryEntry[] {
  try {
    const list = JSON.parse(read(INDEX) ?? '[]');
    return Array.isArray(list) ? list.filter((e) => e && typeof e.id === 'string') : [];
  } catch {
    return [];
  }
}

export function loadSong(id: string): Song | null {
  const text = read(songKey(id));
  if (!text) return null;
  try {
    return normalizeSong(JSON.parse(text));
  } catch {
    return null;
  }
}

export function saveSong(song: Song): boolean {
  const entry = { id: song.id, title: song.title, updated: Date.now() };
  const index = [entry, ...listSongs().filter((e) => e.id !== song.id)];
  return write(songKey(song.id), serializeSong(song)) && write(INDEX, JSON.stringify(index)) && write(LAST, song.id);
}

export function removeSong(id: string): void {
  try {
    localStorage.removeItem(songKey(id));
  } catch {
    /* nothing to remove */
  }
  write(INDEX, JSON.stringify(listSongs().filter((e) => e.id !== id)));
}

export function lastSongId(): string | null {
  return read(LAST);
}
