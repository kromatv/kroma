import { ContinueItem, MediaCard, MediaItem, Show } from '@kromatv/client/media';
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

export function movieEntry(id: string, title: string, over: Partial<MediaCard> = {}): HomeEntry {
  const item = MediaCard.parse({ ...catalog(id, title), kind: 'movie', durationMs: null, ...over });
  return { type: 'movie', item };
}

export function showEntry(id: string, title: string, progress?: number): HomeEntry {
  const show = Show.parse({ ...catalog(id, title), seasonCount: 1, episodeCount: 1, progress });
  return { type: 'show', show };
}

export function rowsOf(...entries: HomeEntry[]): RowEntry[] {
  return entries.map((entry, index) => ({ entry, rank: index + 1, note: null }));
}

function mediaItem(id: string, over: Partial<MediaItem>): MediaItem {
  return MediaItem.parse({
    ...catalog(id, id),
    kind: 'movie',
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    files: [],
    ...over,
  });
}

function started(item: MediaItem, positionMs: number, durationMs: number): ContinueItem {
  return ContinueItem.parse({ item, positionMs, durationMs, updatedAt: '2026-01-01T00:00:00Z' });
}

export function startedFilm(id: string, positionMs: number, durationMs: number): ContinueItem {
  return started(mediaItem(id, {}), positionMs, durationMs);
}

export function startedEpisode(id: string, showTitle: string, positionMs: number): ContinueItem {
  const item = mediaItem(id, { kind: 'episode', showTitle, season: 1, episode: 2 });
  return started(item, positionMs, 3_600_000);
}
