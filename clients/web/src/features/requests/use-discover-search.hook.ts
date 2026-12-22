import type { DiscoverEntry, DiscoverType, TmdbKind } from '@kromatv/client/discovery';
import type { PersonHit, SearchHit } from '@kromatv/client/media';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '@kromatv/core/react';
import { usePermission } from '#web/features/requests/use-permission.hook';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface DiscoverSearchState {
  loading: boolean;
  failed: boolean;
  local: SearchHit[];
  people: PersonHit[];
  discover: DiscoverEntry[];
  canDiscover: boolean;
}

const NO_LOCAL: { results: SearchHit[]; people: PersonHit[] } = { results: [], people: [] };
const NO_DISCOVER: DiscoverEntry[] = [];
const NOTHING_FOUND = {
  failed: false,
  local: NO_LOCAL.results,
  people: NO_LOCAL.people,
  discover: NO_DISCOVER,
};

function narrowLocal(local: SearchHit[], type: DiscoverType): SearchHit[] {
  if (type === 'all') {
    return local;
  }
  return local.filter((h) => (type === 'movie' ? h.type === 'movie' : h.type !== 'movie'));
}

interface SearchAsk {
  client: WebRuntime['client'];
  q: string;
  type: DiscoverType;
  canDiscover: boolean;
}

function searchDiscovery({ client, q, type, canDiscover }: Readonly<SearchAsk>) {
  if (!canDiscover) {
    return Promise.resolve(NO_DISCOVER);
  }
  return client.discovery
    .search(q, { type })
    .then((r) => r.results.filter((entry) => !entry.inLibrary));
}

async function searchEverywhere(ask: Readonly<SearchAsk>) {
  const { client, q, type } = ask;
  const [library, provider] = await Promise.allSettled([
    client.media.search(q, { limit: 24 }),
    searchDiscovery(ask),
  ]);
  const { results, people } = library.status === 'fulfilled' ? library.value : NO_LOCAL;
  return {
    failed: [library, provider].some(({ status }) => status === 'rejected'),
    local: narrowLocal(results, type),
    people,
    discover: provider.status === 'fulfilled' ? provider.value : NO_DISCOVER,
  };
}

/** What the library, and for someone who may request the provider, hold of `query`,
 * asked once the typing pauses. It has `failed` when either could not answer. */
export function useDiscoverSearch(query: string, type: DiscoverType): DiscoverSearchState {
  const { client } = useWebRuntime();
  const canDiscover = usePermission('requests.create');
  const q = useDebouncedValue(query.trim(), 250);
  const searching = q.length > 0;

  const { data, isFetching } = useQuery({
    queryKey: ['discoverSearch', q, type, canDiscover],
    queryFn: () => searchEverywhere({ client, q, type, canDiscover }),
    enabled: searching,
    placeholderData: keepPreviousData,
  });

  return {
    loading: searching && isFetching && data === undefined,
    ...(data ?? NOTHING_FOUND),
    canDiscover,
  };
}

export interface TrendingState {
  loading: boolean;
  error: unknown;
  entries: DiscoverEntry[];
}

/** This week's trending movies + shows, for the browse-first empty state.
 * Fetched once when `enabled` (the user can discover). */
export function useTrending({ enabled }: { enabled: boolean }): TrendingState {
  const webRuntime = useWebRuntime();

  const { data, isFetching, error } = useQuery({
    queryKey: ['discover', 'trending', 'all'],
    queryFn: () => webRuntime.client.discovery.trending(),
    enabled,
    select: (r) => r.results,
  });
  return { loading: enabled && isFetching && data === undefined, error, entries: data ?? [] };
}

export interface TrendingPageState extends TrendingState {
  totalPages: number;
}

/** One page of trending titles for a single kind. It is `loading` until that
 * page arrives, keeping the previous page's total so the pager stays put, and
 * counts up to itself when it cannot be read, so the pager leads back; a
 * refetch of the page already shown is not loading. */
export function useTrendingPage(type: TmdbKind, page: number): TrendingPageState {
  const webRuntime = useWebRuntime();

  const { data, isFetching, isPlaceholderData, error } = useQuery({
    ...webRuntime.queries.discoverQueries.trending(type, page),
    placeholderData: keepPreviousData,
  });
  return {
    loading: isFetching && (data === undefined || isPlaceholderData),
    error,
    entries: data?.results ?? [],
    totalPages: data?.totalPages ?? page,
  };
}
