import type { ItemId, SectionLayoutRequest, ShowId } from '@kromatv/client/media';
import type { QueryClient as Kroma } from '@kromatv/client/query';
import type { QueryClient, QueryExecuteOptions, QueryKey } from '@tanstack/react-query';

const WARM_STALE_MS = 6 * 60 * 60_000;
const MAX_ITEMS = 30;
const MAX_SHOWS = 30;
const MAX_RESUMED = 6;
const AT_ONCE = 4;

/** The client a warm-up asks, the cache it fills, the shows the phone holds
 *  episodes of, and the layouts its home asks for. */
export interface WarmSource {
  client: Kroma;
  queryClient: QueryClient;
  downloadedShows: readonly ShowId[];
  layouts: readonly SectionLayoutRequest[];
}

/** The title pages worth holding before the server goes out of reach. */
export interface DetailTargets {
  items: ItemId[];
  shows: ShowId[];
}

const ignore = () => undefined;

function warm<T, K extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, Error, T, T, K>,
): Promise<void> {
  return queryClient.query({ ...options, staleTime: WARM_STALE_MS }).then(ignore, ignore);
}

function warmLists({ client, queryClient, layouts }: WarmSource): (() => Promise<void>)[] {
  return [
    () => warm(queryClient, client.query.media.homeCards({ layouts })),
    () => warm(queryClient, client.query.media.movieCards()),
    () => warm(queryClient, client.query.media.showCards()),
    () => warm(queryClient, client.query.media.libraries()),
    () => warm(queryClient, client.query.playback.myList()),
    () => warm(queryClient, client.query.playback.continueWatching()),
    () => warm(queryClient, client.query.playback.progress()),
    () => warm(queryClient, client.query.playback.watched()),
    () => warm(queryClient, client.query.playback.forYou()),
    () => warm(queryClient, client.query.playback.reactions()),
    () => warm(queryClient, client.query.notifications.list()),
  ];
}

/** The six titles watched last and the saved films, and the shows saved, being
 *  watched or downloaded, read from what the cache holds: at most thirty of each. */
export function detailTargets({ client, queryClient, downloadedShows }: WarmSource): DetailTargets {
  const { media, playback } = client.query;
  const saved = new Set<string>(queryClient.getQueryData(playback.myList().queryKey) ?? []);
  const movies = queryClient.getQueryData(media.movieCards().queryKey) ?? [];
  const shows = queryClient.getQueryData(media.showCards().queryKey) ?? [];
  const resumed = queryClient.getQueryData(playback.continueWatching().queryKey) ?? [];
  const showIds = [
    ...resumed.map(({ item }) => item.showId).filter((id) => typeof id === 'string'),
    ...downloadedShows,
    ...shows.filter((show) => saved.has(show.id)).map((show) => show.id),
  ];
  return {
    items: [
      ...new Set([
        ...resumed.slice(0, MAX_RESUMED).map(({ item }) => item.id),
        ...movies.filter((movie) => saved.has(movie.id)).map((movie) => movie.id),
      ]),
    ].slice(0, MAX_ITEMS),
    shows: [...new Set(showIds)].slice(0, MAX_SHOWS),
  };
}

function inLanes(tasks: readonly (() => Promise<void>)[], lanes: number): Promise<void> {
  const runs = Array.from({ length: lanes }, (_unused, lane) =>
    tasks
      .filter((_task, at) => at % lanes === lane)
      .reduce((done, task) => done.then(task), Promise.resolve()),
  );
  return Promise.all(runs).then(() => undefined);
}

/** Fetches what the phone needs to stay usable away from its server: every
 *  list a tab draws, one after the other so a page never waits behind them all,
 *  then the pages of the titles most likely opened next.
 *  A read answered less than six hours ago is not asked again. */
export async function warmReads(source: WarmSource): Promise<void> {
  await inLanes(warmLists(source), 1);
  const { client, queryClient } = source;
  const { items, shows } = detailTargets(source);
  await inLanes(
    [
      ...items.map((id) => () => warm(queryClient, client.query.media.item(id))),
      ...shows.map((id) => () => warm(queryClient, client.query.media.show(id))),
      ...shows.map((id) => () => warm(queryClient, client.query.playback.upNext(id))),
    ],
    AT_ONCE,
  );
}
