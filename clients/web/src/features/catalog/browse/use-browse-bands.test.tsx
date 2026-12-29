import { saveSession } from '@kromatv/client/accounts';
import { CardSection } from '@kromatv/client/media';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { bandMovie } from '#web/features/catalog/browse/band-movie.fixture';
import { drawFilms, drawShows } from '#web/features/catalog/browse/browse-ahead';
import {
  loadBrowse,
  useBrowseBands,
  viewerDay,
} from '#web/features/catalog/browse/use-browse-bands.hook';
import { person } from '#web/shared/lib/providers/page-stage.fixture';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

vi.mock('#web/features/catalog/browse/browse-ahead', { spy: true });

const view = Array.from({ length: 120 }, (_, i) => ({ id: `t${i}` }));

function mount(sections: unknown[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () =>
      new Response(JSON.stringify(sections), { headers: { 'content-type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fetch);
  const runtime = createWebTestRuntime({});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={runtime.queryClient}>
      <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useBrowseBands('movies', view, 'release'), { wrapper });
  return { fetch, hook };
}

describe('useBrowseBands', () => {
  it('asks for the sections of its page, in its order, for the viewer’s day', async () => {
    const { fetch } = mount([]);

    await waitFor(() => expect(fetch).toHaveBeenCalled());

    const [input] = fetch.mock.calls[0] ?? [];
    const url = new URL(input instanceof Request ? input.url : (input ?? ''));
    expect(url.pathname).toBe('/api/home/bands');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      browse: 'movies',
      view: 'card',
      sort: 'release',
      day: String(viewerDay()),
      utcOffset: String(0 - new Date().getTimezoneOffset()),
    });
  });

  it('lays the sections it is sent across the grid', async () => {
    const title = CardSection.parse({
      id: 'spotlight:0',
      title: 'x',
      layout: 'spotlight',
      items: [bandMovie('t90')],
    });
    const { hook } = mount([title]);

    await waitFor(() => expect(hook.result.current(6)).toHaveLength(1));

    expect(hook.result.current(6).map(({ key, row }) => [key, row])).toEqual([['spotlight:0', 2]]);
  });
});

function serve(refused: string) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string) => {
    const { pathname, searchParams } = new URL(input instanceof Request ? input.url : input);
    asked.push([pathname, searchParams.get('browse'), searchParams.get('sort')].join(' ').trim());
    return Response.json([], { status: pathname === refused ? 500 : 200 });
  });
  return asked;
}

describe('loadBrowse', () => {
  it('reads the films and their sections in the order of the address', async () => {
    saveSession({ accessToken: 'ana-access', user: person('ana') });
    const asked = serve('');

    await loadBrowse(createWebTestRuntime({}), 'movies', { sort: 'release' });

    expect(asked.sort()).toEqual([
      '/api/home/bands movies release',
      '/api/libraries',
      '/api/movies',
    ]);
  });

  it.each([
    ['movies', drawFilms],
    ['shows', drawShows],
  ] as const)('has what the page of %s shows worked out before it opens', async (page, draw) => {
    saveSession({ accessToken: 'ana-access', user: person('ana') });
    serve('');
    const { queries, ...runtime } = createWebTestRuntime({});

    await loadBrowse({ ...runtime, queries }, page, { sort: 'title', genre: 'drama' });

    const { moviesView, showsView } = queries.catalogQueries;
    const { queryKey } = page === 'movies' ? moviesView() : showsView();
    const titles = runtime.queryClient.getQueryData(queryKey);
    expect(draw).toHaveBeenCalledExactlyOnceWith(titles, [], { sort: 'title', genre: 'drama' });
  });

  it.each(['/api/home/bands', '/api/libraries'])('opens the shows without %s', async (refused) => {
    saveSession({ accessToken: 'ana-access', user: person('ana') });
    const asked = serve(refused);

    await loadBrowse(createWebTestRuntime({}), 'shows', {});

    expect(asked.sort()).toEqual(['/api/home/bands shows added', '/api/libraries', '/api/shows']);
  });

  it('says so when the titles cannot be read', async () => {
    saveSession({ accessToken: 'ana-access', user: person('ana') });
    serve('/api/movies');

    await expect(loadBrowse(createWebTestRuntime({}), 'movies', {})).rejects.toThrow();
  });

  it('asks nothing before someone has signed in', async () => {
    const asked = serve('');

    await loadBrowse(createWebTestRuntime({}), 'movies', {});

    expect(asked).toEqual([]);
  });
});

describe('viewerDay', () => {
  it('turns at the viewer’s midnight rather than at the server’s', () => {
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-60);
    const lateInUtc = Date.UTC(2026, 10, 30, 23, 30);

    expect(viewerDay(lateInUtc)).toBe(Math.floor(Date.UTC(2026, 11, 1) / 86_400_000));
  });
});
