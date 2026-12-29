import type { KromaClient } from '@kromatv/client';
import type { DiscoverDetail } from '@kromatv/client/discovery';
import type { Show, ShowDetail, ShowId, UpNext } from '@kromatv/client/media';
import { genreSlugs, tmdbIdOf } from '@kromatv/core';

const RELATED_AT_LEAST = 3;

const SIMILAR_COUNT = 12;

/** Everything the page of a show needs, in one cache entry. It is conditional: what TMDB
 * knows of the show is asked for by an id only the show can tell. */
export interface ShowBundle {
  detail: ShowDetail;
  similarShows: Show[];
  upNext: UpNext | null;
  discover: DiscoverDetail | null;
}

function similarTo(show: Show, shows: readonly Show[]): Show[] {
  const genres = new Set(genreSlugs(show.metadata));
  const others = shows.filter(({ id }) => id !== show.id);
  const related = others.filter((other) =>
    genreSlugs(other.metadata).some((genre) => genres.has(genre)),
  );
  return (related.length >= RELATED_AT_LEAST ? related : others).slice(0, SIMILAR_COUNT);
}

// A viewer without `requests.create` gets a 403.
const overlayOf = (client: KromaClient, tmdbId: number | null): Promise<DiscoverDetail | null> =>
  tmdbId === null ? Promise.resolve(null) : client.discovery.detail('tv', tmdbId).catch(() => null);

export interface AskedShow {
  id: ShowId;
  /** Its TMDB id in a list already here: all is asked for at once when it still stands. */
  listedAs: number | null;
}

/** Reads what the page of a show needs from the server. */
export async function readShowBundle(
  client: KromaClient,
  { id, listedAs }: AskedShow,
): Promise<ShowBundle> {
  const [detail, shows, upNext, overlay] = await Promise.all([
    client.media.show(id),
    client.media.showCards(),
    client.playback.upNext(id).catch(() => null),
    overlayOf(client, listedAs),
  ]);
  const { show } = detail;
  const tmdbId = tmdbIdOf(show.metadata?.tmdbId);
  const discover = tmdbId === listedAs ? overlay : await overlayOf(client, tmdbId);
  return { detail, similarShows: similarTo(show, shows), upNext, discover };
}
