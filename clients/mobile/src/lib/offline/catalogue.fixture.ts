import {
  MediaCard,
  MediaItem,
  Season,
  type Show,
  ShowCard,
  ShowDetail,
} from '@kromatv/client/media';
import { createQueryClient, type QueryClient as Kroma } from '@kromatv/client/query';

/** The server every catalogue test client is signed in to. */
export const SERVER = 'https://kroma.test';

const metadataOf = (title: string, originalTitle: string) => ({
  provider: 'tmdb',
  tmdbId: 1,
  title,
  originalTitle,
  overview: null,
  genres: [],
  tmdbUrl: 'https://www.themoviedb.org/movie/1',
});

/** A film of the kept catalogue. */
export const filmCard = (id: string, title: string, originalTitle?: string): MediaCard =>
  MediaCard.parse({
    id,
    title,
    kind: 'movie',
    year: 2021,
    durationMs: 6_000_000,
    video: null,
    library: 'films',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: originalTitle ? metadataOf(title, originalTitle) : null,
  });

/** A show of the kept catalogue. */
export const seriesCard = (id: string, title: string): ShowCard =>
  ShowCard.parse({
    id,
    title,
    year: 2019,
    library: 'series',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    seasonCount: 2,
    episodeCount: 16,
  });

/** Episode `episode` of season `season` of the show `showId`. */
export const episode = (showId: string, season: number, number: number): MediaItem =>
  MediaItem.parse({
    id: `${showId}-s${season}e${number}`,
    title: `Episode ${number}`,
    kind: 'episode',
    year: null,
    library: 'series',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    showId,
    showTitle: 'Show',
    season,
    episode: number,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs: 2_400_000,
    relPath: null,
    video: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
  });

/** A show's own page, with one season holding `episodes`. */
export const showPage = (show: Show, episodes: MediaItem[]): ShowDetail =>
  ShowDetail.parse({ show, seasons: [Season.parse({ number: 1, episodes })] });

/** A client of {@link SERVER} whose requests `answer` replies to by path and
 *  query, `/movies?view=card` say, now or once a promise resolves; a path it
 *  leaves out answers 404. Every path asked lands in `asked`. */
export function catalogueClient(answer: Record<string, unknown> = {}): {
  client: Kroma;
  asked: string[];
} {
  const asked: string[] = [];
  const fetch: typeof globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const path = `${url.pathname.replace(/^\/api/, '')}${url.search}`;
    asked.push(path);
    const json = await answer[path];
    return new Response(json === undefined ? 'missing' : JSON.stringify(json), {
      status: json === undefined ? 404 : 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { client: createQueryClient({ baseUrl: SERVER, fetch }), asked };
}
