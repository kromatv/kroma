import type {
  ItemId,
  MediaCard,
  MediaItem,
  Season,
  ShowDetail,
  ShowId,
} from '@kromatv/client/media';
import { type QueryClient as Kroma, readsKey } from '@kromatv/client/query';
import type { QueryClient } from '@tanstack/react-query';

/** Where a title page looks when its own read has no answer: the cache, and
 *  the items of the downloads the phone holds. */
export interface KeptSource {
  client: Kroma;
  queryClient: QueryClient;
  downloads: readonly MediaItem[];
}

/** A film as its card knows it: no file, track or credit, which only its own
 *  page reads. */
export function itemFromCard(card: MediaCard): MediaItem {
  return {
    id: card.id,
    title: card.title,
    kind: card.kind,
    year: card.year,
    durationMs: card.durationMs,
    video: card.video,
    library: card.library,
    addedAt: card.addedAt,
    metadata: card.metadata,
    showId: card.showId ?? null,
    container: '',
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    files: [],
    editions: [],
  };
}

function keptShowDetails({ client, queryClient }: KeptSource): ShowDetail[] {
  return queryClient
    .getQueriesData<ShowDetail>({ queryKey: readsKey(client.baseUrl, 'media', 'show') })
    .flatMap(([, detail]) => (detail ? [detail] : []));
}

function heldWhole(source: KeptSource, id: ItemId): MediaItem | undefined {
  const { client, queryClient } = source;
  const byId = (item: { id: string }) => item.id === id;
  const resumed = queryClient.getQueryData(client.query.playback.continueWatching().queryKey);
  const episodes = keptShowDetails(source).flatMap(({ seasons }) =>
    seasons.flatMap((season) => season.episodes),
  );
  const suggested = queryClient.getQueryData(client.query.playback.forYou().queryKey) ?? [];
  return (
    source.downloads.find(byId) ??
    resumed?.find(({ item }) => byId(item))?.item ??
    [...episodes, ...suggested].find(byId)
  );
}

/** The fullest film or episode the phone holds for `id` outside its own read:
 *  a download's, one a list carried whole, else its card. */
export function keptItem(source: KeptSource, id: ItemId): MediaItem | undefined {
  const { client, queryClient } = source;
  const cards = queryClient.getQueryData(client.query.media.movieCards().queryKey) ?? [];
  const card = cards.find((entry) => entry.id === id);
  return heldWhole(source, id) ?? (card ? itemFromCard(card) : undefined);
}

function seasonsOf(episodes: readonly MediaItem[]): Season[] {
  const numbers = [...new Set(episodes.map((episode) => episode.season ?? 0))].sort(
    (a, b) => a - b,
  );
  return numbers.map((number) => ({
    number,
    episodes: episodes
      .filter((episode) => (episode.season ?? 0) === number)
      .sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0)),
  }));
}

/** A show as the phone holds it outside its own read: its card, with the
 *  episodes downloaded on this phone as its seasons. */
export function keptShow(source: KeptSource, id: ShowId): ShowDetail | undefined {
  const { client, queryClient } = source;
  const cards = queryClient.getQueryData(client.query.media.showCards().queryKey) ?? [];
  const show = cards.find((card) => card.id === id);
  if (!show) {
    return undefined;
  }
  const episodes = source.downloads.filter((item) => item.showId === id);
  return { show, seasons: seasonsOf(episodes) };
}
