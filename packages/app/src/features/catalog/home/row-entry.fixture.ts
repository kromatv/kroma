import { MediaCard, Show } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';
import type { RowEntry } from './row-entry';

const catalog = (id: string, title: string) => ({
  id,
  title,
  year: null,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  metadata: null,
});

export function movieEntry(id: string, title: string): HomeEntry {
  const item = MediaCard.parse({ ...catalog(id, title), kind: 'movie', durationMs: null });
  return { type: 'movie', item };
}

export function showEntry(id: string, title: string, progress?: number): HomeEntry {
  const show = Show.parse({ ...catalog(id, title), seasonCount: 1, episodeCount: 1, progress });
  return { type: 'show', show };
}

export function rowsOf(...entries: HomeEntry[]): RowEntry[] {
  return entries.map((entry, index) => ({ entry, rank: index + 1, note: null }));
}
