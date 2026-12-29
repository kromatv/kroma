import type { DiscoverType } from '@kromatv/client/discovery';
import type { SearchHit } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { discoverFilm } from './requests.fixture';

const trending = vi.fn();
const searchLibrary = vi.fn();
const searchProvider = vi.fn();
let permissions: string[] = [];
const trendingQuery = (page?: unknown) => ({
  queryKey: ['discover', 'trending', page],
  queryFn: () => trending(page),
});

vi.mock('#web/shared/lib/connection/api', () => ({
  kromaClient: () => ({ discovery: { trending } }),
}));
vi.mock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const { runtimeModule } = await import('#web/shared/lib/providers/web-runtime.fixture');
  const stubs = {
    media: { search: searchLibrary },
    discovery: { trending, search: searchProvider },
    query: { discovery: { trending: trendingQuery } },
  };
  return runtimeModule(await importOriginal(), stubs);
});

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ user: { permissions } }) }));

const { useDiscoverSearch, useTrending, useTrendingPage } =
  await import('#web/features/requests/use-discover-search.hook');

const ENTRY = discoverFilm({ tmdbId: 603, title: 'The Matrix' });

let queries: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queries}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  trending.mockReset().mockResolvedValue({ results: [ENTRY] });
  permissions = [];
});

const search = (type: DiscoverType = 'all') =>
  renderHook(() => useDiscoverSearch(' dune ', type), { wrapper });

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const queriesOf = (asked: typeof searchLibrary) => asked.mock.calls.map(([query]) => query);

describe('the trending rail', () => {
  it('hands back this week’s titles for a user who can request', async () => {
    const { result } = renderHook(() => useTrending({ enabled: true }), { wrapper });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.entries).toEqual([ENTRY]));

    expect(result.current.loading).toBe(false);
  });

  it('says why it cannot be read', async () => {
    const down = new Error('the provider is down');
    trending.mockRejectedValue(down);

    const { result } = renderHook(() => useTrending({ enabled: true }), { wrapper });

    await waitFor(() => expect(result.current.error).toBe(down));
  });

  it('fetches nothing, and reports neither loading nor entries, when it is off', () => {
    const { result } = renderHook(() => useTrending({ enabled: false }), { wrapper });

    expect(trending).not.toHaveBeenCalled();
    expect(result.current).toEqual({ loading: false, error: null, entries: [] });
  });
});

describe('a page of trending titles', () => {
  it('is loading until its page arrives', async () => {
    trending.mockResolvedValue({ results: [ENTRY], page: 1, totalPages: 8 });

    const { result } = renderHook(() => useTrendingPage('movie', 1), { wrapper });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({
      loading: false,
      error: null,
      entries: [ENTRY],
      totalPages: 8,
    });
  });

  it('keeps the page count of the page it leaves while the next one loads', async () => {
    trending.mockResolvedValueOnce({ results: [ENTRY], page: 1, totalPages: 8 });
    trending.mockReturnValueOnce(new Promise(() => {}));
    const { result, rerender } = renderHook(({ page }) => useTrendingPage('movie', page), {
      wrapper,
      initialProps: { page: 1 },
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ page: 2 });

    await waitFor(() => expect(result.current.loading).toBe(true));
    expect(result.current.totalPages).toBe(8);
  });

  it('is not loading while the page it shows is fetched again', async () => {
    trending.mockResolvedValueOnce({ results: [ENTRY], page: 1, totalPages: 8 });
    trending.mockReturnValueOnce(new Promise(() => {}));
    const { result } = renderHook(() => useTrendingPage('movie', 1), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    void queries.refetchQueries();

    await waitFor(() => expect(trending).toHaveBeenCalledTimes(2));
    expect(result.current).toEqual({
      loading: false,
      error: null,
      entries: [ENTRY],
      totalPages: 8,
    });
  });

  it('stops loading when the page cannot be read, and says why', async () => {
    const down = new Error('the provider is down');
    trending.mockRejectedValue(down);

    const { result } = renderHook(() => useTrendingPage('tv', 3), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({ loading: false, error: down, entries: [], totalPages: 3 });
  });

  it('asks for the kind and the page it shows', async () => {
    trending.mockResolvedValue({ results: [ENTRY], page: 2, totalPages: 8 });

    const { result } = renderHook(() => useTrendingPage('tv', 2), { wrapper });

    await waitFor(() => expect(result.current.entries).toEqual([ENTRY]));
    expect(trending).toHaveBeenCalledWith({ type: 'tv', page: 2 });
  });
});

describe('a search', () => {
  const FILM: SearchHit = { type: 'movie', item: mediaItem({ id: 'm1' }) };
  const EPISODE: SearchHit = { type: 'episode', item: mediaItem({ id: 'e1' }) };

  beforeEach(() => {
    permissions = ['requests.create'];
    searchLibrary.mockReset().mockResolvedValue({ results: [FILM, EPISODE], people: [] });
    searchProvider.mockReset().mockResolvedValue({ results: [ENTRY] });
  });

  it('leaves what the library already holds out of the titles it could request', async () => {
    const owned = discoverFilm({ tmdbId: 438631, title: 'Dune', inLibrary: true });
    const missing = discoverFilm();
    searchProvider.mockResolvedValue({ results: [owned, missing] });

    const { result } = search();

    await waitFor(() => expect(result.current.discover).toEqual([missing]));
  });

  it('finds in the library and at the provider', async () => {
    const { result } = search();
    const { loading, discovering, local, discover } = result.current;

    await waitFor(() => expect(result.current.discovering).toBe(false));

    expect({ loading, discovering, local, discover }).toEqual({
      loading: true,
      discovering: true,
      local: [],
      discover: [],
    });
    expect(result.current).toMatchObject({ local: [FILM, EPISODE], discover: [ENTRY] });
    expect(searchLibrary).toHaveBeenCalledWith('dune', { limit: 24 });
    expect(searchProvider).toHaveBeenCalledWith('dune', { type: 'all' });
  });

  it('shows what the library holds while the provider has yet to answer', async () => {
    searchProvider.mockReturnValue(new Promise(() => {}));

    const { result } = search();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({
      discovering: true,
      failed: false,
      local: [FILM, EPISODE],
      discover: [],
    });
  });

  it('asks the library as the reader types, and the provider once they pause', async () => {
    vi.useFakeTimers();
    const { rerender } = renderHook(({ typed }) => useDiscoverSearch(typed, 'all'), {
      wrapper,
      initialProps: { typed: 'd' },
    });

    rerender({ typed: 'du' });
    await pass(60);
    rerender({ typed: 'dun' });
    await pass(60);
    rerender({ typed: 'dune' });
    await pass(150);

    expect(queriesOf(searchLibrary)).toEqual(['d', 'du', 'dun', 'dune']);
    expect(queriesOf(searchProvider)).toEqual(['d', 'dune']);
  });

  it.each([
    { type: 'movie', kept: [FILM] },
    { type: 'tv', kept: [EPISODE] },
  ] as const)('keeps the kind picked out of the library: $type', async ({ type, kept }) => {
    const { result } = search(type);

    await waitFor(() => expect(result.current.local).toEqual(kept));
  });

  it('asks the library alone for someone who may not request', async () => {
    permissions = [];

    const { result } = search();

    await waitFor(() => expect(result.current.local).toHaveLength(2));
    expect(result.current).toMatchObject({
      discovering: false,
      discover: [],
      canDiscover: false,
    });
    expect(searchProvider).not.toHaveBeenCalled();
  });

  it('has not failed when both answered, whatever they found', async () => {
    searchLibrary.mockResolvedValue({ results: [], people: [] });
    searchProvider.mockResolvedValue({ results: [] });

    const { result } = search();

    await waitFor(() => expect(result.current.discovering).toBe(false));
    expect(result.current).toMatchObject({ loading: false, failed: false });
  });

  it('shows what one of them found when the other cannot answer, and says it failed', async () => {
    searchLibrary.mockRejectedValue(new Error('no catalogue'));

    const { result } = search();

    await waitFor(() => expect(result.current.discover).toEqual([ENTRY]));
    expect(result.current).toMatchObject({ failed: true, local: [], people: [] });
  });

  it('shows the library when the provider cannot answer, and says it failed', async () => {
    searchProvider.mockRejectedValue(new Error('the provider is down'));

    const { result } = search();

    await waitFor(() => expect(result.current.local).toEqual([FILM, EPISODE]));
    expect(result.current).toMatchObject({ failed: true, discover: [] });
  });

  it('asks nothing before anything is typed', () => {
    const { result } = renderHook(() => useDiscoverSearch('  ', 'all'), { wrapper });

    expect(result.current).toMatchObject({ loading: false, local: [], people: [], discover: [] });
    expect(searchLibrary).not.toHaveBeenCalled();
  });
});
