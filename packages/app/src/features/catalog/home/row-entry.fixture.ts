import type { ContinueItem, MediaCard } from '@kromatv/client/media';
import { mediaCard, mediaItem, mediaShow, resumeAt } from '@kromatv/client/test';
import type { HomeEntry } from '@kromatv/core';
import type { RowEntry } from './row-entry';

export function movieEntry(id: string, title: string, over: Partial<MediaCard> = {}): HomeEntry {
  return { type: 'movie', item: mediaCard(id, { title, ...over }) };
}

export function showEntry(id: string, title: string, progress?: number): HomeEntry {
  return { type: 'show', show: mediaShow(id, { title, progress }) };
}

export function rowsOf(...entries: HomeEntry[]): RowEntry[] {
  return entries.map((entry, index) => ({ entry, rank: index + 1, note: null }));
}

export function startedFilm(id: string, positionMs: number, durationMs: number): ContinueItem {
  return resumeAt(mediaItem(id), positionMs, durationMs);
}

export function startedEpisode(id: string, showTitle: string, positionMs: number): ContinueItem {
  const item = mediaItem(id, { kind: 'episode', showTitle, season: 1, episode: 2 });
  return resumeAt(item, positionMs, 3_600_000);
}
