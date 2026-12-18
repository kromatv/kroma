import { createKromaClient } from '@kromatv/client';
import { ContinueItem, MediaItem, Metadata } from '@kromatv/client/media';

const MINUTE = 60_000;

export const client = createKromaClient({ baseUrl: 'https://nas.test' });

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

export function episode(id: string, show: string, [season, number]: [number, number]): MediaItem {
  return film(id, `${show} ${season}x${number}`, {
    kind: 'episode',
    showId: `sh_${id}`,
    showTitle: show,
    season,
    episode: number,
  });
}

export function resume(item: MediaItem, minutes: number, of: number): ContinueItem {
  return ContinueItem.parse({
    item,
    positionMs: minutes * MINUTE,
    durationMs: of * MINUTE,
    updatedAt: '2026-12-18T10:00:00Z',
  });
}

export const WATCHING = [
  resume(episode('ep_bear', 'The Bear', [2, 7]), 18, 41),
  resume(film('mv_dune', 'Dune: Part Two'), 72, 166),
  resume(episode('ep_shogun', 'Shogun', [1, 4]), 0, 58),
  resume(film('mv_blade', 'Blade Runner 2049'), 40, 164),
  resume(film('mv_heat', 'Heat'), 30, 170),
];
