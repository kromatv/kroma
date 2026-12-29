import type { KromaClient } from '@kromatv/client';
import type { DiscoverDetail } from '@kromatv/client/discovery';
import type { Show, ShowDetail, ShowId, UpNext } from '@kromatv/client/media';
import { alikeShows, tmdbIdOf } from '@kromatv/core';

/** Everything the page of a show needs, in one cache entry. It is conditional: what TMDB
 * knows of the show is asked for by an id only the show can tell. */
export interface ShowBundle {
  detail: ShowDetail;
  similarShows: Show[];
  upNext: UpNext | null;
  discover: DiscoverDetail | null;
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
  return { detail, similarShows: alikeShows(shows, show), upNext, discover };
}
