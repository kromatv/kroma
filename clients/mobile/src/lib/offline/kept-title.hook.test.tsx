import { ItemId, type MediaItem, ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogueClient, episode, filmCard, seriesCard } from './catalogue.fixture';
import { itemFromCard } from './kept-title';

const phone = vi.hoisted(() => {
  const entries: { item: MediaItem }[] = [];
  return { reachable: true, entries };
});

vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => ({ entries: phone.entries }) }));
vi.mock('#mobile/lib/session', async () => {
  const fixture = await import('./catalogue.fixture');
  const { client } = fixture.catalogueClient();
  return { useClient: () => client };
});
vi.mock('./offline', () => ({ useServerReachable: () => phone.reachable }));

const { useItemOrKept, useShowOrKept } = await import('./kept-title.hook');

const { client } = catalogueClient();
const DUNE = ItemId.parse('m1');
const OFFICE = ShowId.parse('s1');

function wrapperWithCatalogue() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(client.query.media.movieCards().queryKey, [filmCard('m1', 'Dune')]);
  queryClient.setQueryData(client.query.media.showCards().queryKey, [
    seriesCard('s1', 'The Office'),
  ]);
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

const IDLE = 'idle' as const;

const waiting = {
  data: undefined,
  isError: false,
  error: null,
  fetchStatus: 'fetching' as const,
  refetch: vi.fn(),
};

beforeEach(() => {
  phone.reachable = true;
  phone.entries = [];
});

describe('useItemOrKept', () => {
  it('draws the answer of the page read', () => {
    const answered = { ...waiting, data: itemFromCard(filmCard('m1', 'Dune (2021)')) };

    const { result } = renderHook(() => useItemOrKept(DUNE, answered), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current.title?.title).toBe('Dune (2021)');
  });

  it('draws the card the phone holds while the server is asked for the rest', () => {
    const { result } = renderHook(() => useItemOrKept(DUNE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current.title?.title).toBe('Dune');
    expect(result.current.isAwaited).toBe(true);
  });

  it('draws no card of a film the server refused', () => {
    const refused = { ...waiting, isError: true, error: new Error('gone'), fetchStatus: IDLE };

    const { result } = renderHook(() => useItemOrKept(DUNE, refused), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current).toEqual({ title: undefined, isAwaited: false });
  });

  it('draws what the phone kept with the server out of reach', () => {
    phone.reachable = false;

    const { result } = renderHook(() => useItemOrKept(DUNE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current.title?.title).toBe('Dune');
    expect(result.current.isAwaited).toBe(false);
  });
});

describe('useShowOrKept', () => {
  it('draws the kept card of a show, with what is downloaded, out of reach of the server', () => {
    phone.reachable = false;
    phone.entries = [{ item: episode('s1', 1, 1) }];

    const { result } = renderHook(() => useShowOrKept(OFFICE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current.title?.show.title).toBe('The Office');
    expect(result.current.title?.seasons).toHaveLength(1);
  });

  it('leaves the seasons out while the server is asked for them', () => {
    phone.entries = [{ item: episode('s1', 1, 1) }];

    const { result } = renderHook(() => useShowOrKept(OFFICE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current.title?.show.title).toBe('The Office');
    expect(result.current.title?.seasons).toEqual([]);
    expect(result.current.isAwaited).toBe(true);
  });
});
