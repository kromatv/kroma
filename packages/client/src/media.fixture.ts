import type { z } from 'zod';
import { ContinueItem, MediaCard, MediaItem, Metadata, Show } from './api/media';

const CATALOG = {
  year: null,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  metadata: null,
};

/** What a provider says about a title it matched, naming nothing unless `over` does. */
export const metadata = (over: Partial<z.input<typeof Metadata>> = {}): Metadata =>
  Metadata.parse({
    provider: 'tmdb',
    tmdbId: 1,
    title: null,
    overview: null,
    genres: [],
    tmdbUrl: 'https://tmdb.test/1',
    ...over,
  });

/** A film as a list draws it, titled by its id. */
export const mediaCard = (id: string, over: Partial<z.input<typeof MediaCard>> = {}): MediaCard =>
  MediaCard.parse({ ...CATALOG, id, title: id, kind: 'movie', durationMs: null, ...over });

/** An unprobed film with nothing on disk, titled by its id. */
export const mediaItem = (id: string, over: Partial<z.input<typeof MediaItem>> = {}): MediaItem =>
  MediaItem.parse({
    ...CATALOG,
    id,
    title: id,
    kind: 'movie',
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
    ...over,
  });

/** A series of one season and one episode, titled by its id. */
export const mediaShow = (id: string, over: Partial<z.input<typeof Show>> = {}): Show =>
  Show.parse({ ...CATALOG, id, title: id, seasonCount: 1, episodeCount: 1, ...over });

/** `item` left at `positionMs`. */
export const resumeAt = (
  item: MediaItem,
  positionMs: number,
  durationMs: number | null,
): ContinueItem =>
  ContinueItem.parse({ item, positionMs, durationMs, updatedAt: '2026-01-01T00:00:00Z' });
