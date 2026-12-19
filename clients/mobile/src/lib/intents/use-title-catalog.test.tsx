// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListedTitle } from './title-catalog';

const state = vi.hoisted(() => ({
  publish: vi.fn(async () => undefined),
  reindex: vi.fn(async () => undefined),
  keep: vi.fn(async (_posters: Record<string, string>) => 0),
  movies: vi.fn(),
  shows: vi.fn(),
}));

vi.mock('expo-app-intents', () => ({
  setEntityCatalogAsync: state.publish,
  reindexEntitiesAsync: state.reindex,
}));
vi.mock('./spotlight-posters', () => ({ keepPosters: state.keep }));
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

function renderCatalog() {
  const queries = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  return renderHook(() => useTitleCatalog(), { wrapper });
}

beforeEach(() => {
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

  it('keeps the posters of the library and has Spotlight index them once they arrived', async () => {
    state.keep.mockResolvedValue(1);
    state.movies.mockResolvedValue([
      { ...listed('m1', 'Heat'), metadata: { title: 'Heat', posterUrl: '/api/images/a.webp' } },
    ]);
    state.shows.mockResolvedValue([]);

    renderCatalog();

    await waitFor(() => expect(state.reindex).toHaveBeenCalledWith('title'));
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
