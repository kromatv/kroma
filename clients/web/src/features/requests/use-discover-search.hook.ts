import type { DiscoverEntry, DiscoverType, TmdbKind } from '@kromatv/client/discovery';
import type { PersonHit, SearchHit, SearchResponse } from '@kromatv/client/media';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '@kromatv/core/react';
import { usePermission } from '#web/features/requests/use-permission.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface DiscoverSearchState {
  /** The library has yet to answer. */
  loading: boolean;
  /** The provider has yet to answer. */
  discovering: boolean;
  failed: boolean;
  local: SearchHit[];
  people: PersonHit[];
  discover: DiscoverEntry[];
  canDiscover: boolean;
}

const LIBRARY_PAUSE_MS = 40;
const PROVIDER_PAUSE_MS = 150;
const LIBRARY_LIMIT = 24;

const NO_TITLES = { results: [], people: [] };
const NO_ENTRIES: DiscoverEntry[] = [];

function narrowLocal(local: SearchHit[], type: DiscoverType): SearchHit[] {
  if (type === 'all') {
    return local;
  }
  return local.filter((h) => (type === 'movie' ? h.type === 'movie' : h.type !== 'movie'));
}

/** What `answer` found, or `none` marked as failed when there is no answer. */
const outcomeOf = <T>(answer: Promise<T>, none: T) =>
  answer.then(
    (found) => ({ found, failed: false }),
    () => ({ found: none, failed: true }),
  );

function useLibraryAnswer(typed: string) {
  const { client } = useWebRuntime();
  const q = useDebouncedValue(typed, LIBRARY_PAUSE_MS);
  const { data } = useQuery({
    queryKey: ['librarySearch', q],
    queryFn: () =>
      outcomeOf<Pick<SearchResponse, 'results' | 'people'>>(
        client.media.search(q, { limit: LIBRARY_LIMIT }),
        NO_TITLES,
      ),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
  });
  return data;
}

interface ProviderSearch {
  type: DiscoverType;
  canDiscover: boolean;
}

function useProviderAnswer(typed: string, { type, canDiscover }: ProviderSearch) {
  const { client } = useWebRuntime();
  const q = useDebouncedValue(typed, PROVIDER_PAUSE_MS);
  const search = async () => {
    const { results } = await client.discovery.search(q, { type });
    return results.filter((entry) => !entry.inLibrary);
  };
  const { data } = useQuery({
    queryKey: ['discoverSearch', q, type],
    queryFn: () => outcomeOf(search(), NO_ENTRIES),
    enabled: canDiscover && q.length > 0,
    placeholderData: keepPreviousData,
  });
  return data;
}

/** What the library, and for someone who may request the provider, hold of `query`.
 * Each answers on its own: the library as the reader types, the provider once the
 * typing pauses. It has `failed` when either could not answer. */
export function useDiscoverSearch(query: string, type: DiscoverType): DiscoverSearchState {
  const canDiscover = usePermission('requests.create');
  const typed = query.trim();
  const library = useLibraryAnswer(typed);
  const provider = useProviderAnswer(typed, { type, canDiscover });
  const searching = typed.length > 0;
  const { results, people } = library?.found ?? NO_TITLES;

  return {
    loading: searching && !library,
    discovering: searching && canDiscover && !provider,
    failed: [library, provider].some((answer) => answer?.failed),
    local: narrowLocal(results, type),
    people,
    discover: provider?.found ?? NO_ENTRIES,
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
  const { discoverQueries } = useWebRuntime().queries;

  const { data, isFetching, error } = useQuery({
    ...discoverQueries.trendingNow(),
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
