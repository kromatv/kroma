import {
  type MediaCard,
  type MediaItem,
  Season,
  type Show,
  type ShowCard,
  ShowDetail,
} from '@kromatv/client/media';
import { createQueryClient, type QueryClient as Kroma } from '@kromatv/client/query';
import { mediaCard, mediaItem, mediaShow, metadata } from '@kromatv/client/test';

/** The server every catalogue test client is signed in to. */
export const SERVER = 'https://kroma.test';

/** A film of the kept catalogue. */
export const filmCard = (id: string, title: string, originalTitle?: string): MediaCard =>
  mediaCard(id, {
    title,
    year: 2021,
    durationMs: 6_000_000,
    library: 'films',
    metadata: originalTitle ? metadata({ title, originalTitle }) : null,
  });

/** A show of the kept catalogue. */
export const seriesCard = (id: string, title: string): ShowCard =>
  mediaShow(id, { title, year: 2019, library: 'series', seasonCount: 2, episodeCount: 16 });

/** Episode `episode` of season `season` of the show `showId`. */
export const episode = (showId: string, season: number, number: number): MediaItem =>
  mediaItem(`${showId}-s${season}e${number}`, {
    title: `Episode ${number}`,
    kind: 'episode',
    library: 'series',
    showId,
    showTitle: 'Show',
    season,
    episode: number,
    durationMs: 2_400_000,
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
