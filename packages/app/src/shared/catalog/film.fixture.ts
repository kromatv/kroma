import { MediaItem, Metadata } from '@kromatv/client/media';

function titled(title: string, backdropUrl: string | null) {
  return Metadata.parse({
    provider: 'tmdb',
    tmdbId: 1,
    title,
    overview: null,
    genres: [],
    tmdbUrl: 'https://tmdb.test/1',
    backdropUrl,
  });
}

/** A film called `title`, its art at `/api/images/<id>.webp`, with `over` laid
 *  over it as the server would send it. */
export function film(id: string, title: string, over: Record<string, unknown> = {}): MediaItem {
  return MediaItem.parse({
    id,
    title,
    year: null,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: titled(title, `/api/images/${id}.webp`),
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
