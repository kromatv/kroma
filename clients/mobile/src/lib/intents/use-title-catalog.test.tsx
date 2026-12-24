// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListedTitle } from './title-catalog';

const state = vi.hoisted(() => ({
  quiet: true,
  publish: vi.fn(async () => undefined),
  show: vi.fn(async () => undefined),
  keep: vi.fn(async (_posters: Record<string, string>) => undefined),
  movies: vi.fn(),
  shows: vi.fn(),
}));

vi.mock('#mobile/lib/quiet.hook', () => ({ useQuiet: () => state.quiet }));
vi.mock('expo-app-intents', () => ({ setEntityCatalogAsync: state.publish }));
vi.mock('./app-intents-setup', () => ({ keepPosters: state.keep, showTitles: state.show }));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string) => ({ 'content.film': 'Film', 'content.series': 'Série' })[key] ?? key,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      media: {
        movieCards: () => ({ queryKey: ['movies'], queryFn: state.movies }),
        showCards: () => ({ queryKey: ['shows'], queryFn: state.shows }),
      },
    },
    media: {
      artwork: { resolve: (url: string | null) => (url ? `https://kroma.test${url}` : null) },
    },
  }),
}));

const { useTitleCatalog } = await import('./use-title-catalog.hook');

const listed = (id: string, title: string): ListedTitle => ({ id, title, year: null });

function renderCatalog(queries = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  return renderHook(() => useTitleCatalog(), { wrapper });
}

beforeEach(() => {
  state.quiet = true;
  vi.clearAllMocks();
});

describe('useTitleCatalog', () => {
  it('publishes the library once both lists have arrived', async () => {
    state.movies.mockResolvedValue([listed('m1', 'Heat')]);
    state.shows.mockResolvedValue([listed('s1', 'Dark')]);

    renderCatalog();

    await waitFor(() => expect(state.publish).toHaveBeenCalled());
    expect(state.publish).toHaveBeenCalledWith('title', [
      { id: 'movie:m1', title: 'Heat', subtitle: 'Film', synonyms: [] },
      { id: 'show:s1', title: 'Dark', subtitle: 'Série', synonyms: [] },
    ]);
  });

  it('leaves the page being opened go first', async () => {
    state.quiet = false;
    state.movies.mockResolvedValue([listed('m1', 'Heat')]);
    state.shows.mockResolvedValue([]);
    const view = renderCatalog();
    const before = state.movies.mock.calls.length;

    state.quiet = true;
    view.rerender();

    await waitFor(() => expect(state.publish).toHaveBeenCalled());
    expect(before).toBe(0);
  });

  it('keeps the titles the phone held to itself until then', () => {
    state.quiet = false;
    const queries = new QueryClient();
    queries.setQueryData(['movies'], [listed('m1', 'Heat')]);
    queries.setQueryData(['shows'], []);

    renderCatalog(queries);

    expect(state.publish).not.toHaveBeenCalled();
  });

  it('publishes nothing while a list is still on its way', async () => {
    state.movies.mockResolvedValue([listed('m1', 'Heat')]);
    state.shows.mockReturnValue(new Promise(() => undefined));

    renderCatalog();

    await waitFor(() => expect(state.movies).toHaveBeenCalled());
    expect(state.publish).not.toHaveBeenCalled();
  });

  it('empties the catalog once the account is gone', async () => {
    state.movies.mockResolvedValue([]);
    state.shows.mockResolvedValue([]);
    const view = renderCatalog();
    await waitFor(() => expect(state.publish).toHaveBeenCalled());

    view.unmount();

    await waitFor(() => expect(state.publish).toHaveBeenLastCalledWith('title', []));
    expect(state.keep).toHaveBeenLastCalledWith({});
  });

  it('keeps the catalog through a screen drawn again', async () => {
    state.movies.mockResolvedValue([listed('m1', 'Heat')]);
    state.shows.mockResolvedValue([]);
    const queries = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queries}>{children}</QueryClientProvider>
    );
    const view = renderHook(() => useTitleCatalog(), { wrapper });
    await waitFor(() => expect(state.show).toHaveBeenCalled());

    view.unmount();
    renderHook(() => useTitleCatalog(), { wrapper });

    await waitFor(() => expect(state.show).toHaveBeenCalledTimes(2));
    expect(state.publish).not.toHaveBeenCalledWith('title', []);
  });

  it('keeps the posters of the library before Spotlight shows its titles', async () => {
    state.movies.mockResolvedValue([
      { ...listed('m1', 'Heat'), metadata: { title: 'Heat', posterUrl: '/api/images/a.webp' } },
    ]);
    state.shows.mockResolvedValue([]);

    renderCatalog();

    await waitFor(() => expect(state.show).toHaveBeenCalled());
    expect(Object.values(state.keep.mock.calls[0]?.[0] ?? {})).toEqual([
      'https://kroma.test/api/images/a.webp',
    ]);
  });

  it('keeps going when the system refuses the catalog', async () => {
    state.publish.mockRejectedValue(new Error('no index'));
    state.movies.mockResolvedValue([]);
    state.shows.mockResolvedValue([]);

    renderCatalog();

    await waitFor(() => expect(state.publish).toHaveBeenCalledWith('title', []));
  });
});
