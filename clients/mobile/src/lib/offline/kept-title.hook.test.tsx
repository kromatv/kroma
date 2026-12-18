// @vitest-environment jsdom

import { ItemId, type MediaItem, ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogueClient, filmCard, seriesCard } from './catalogue.fixture';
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

const waiting = {
  data: undefined,
  isError: false,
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

    expect(result.current?.title).toBe('Dune (2021)');
  });

  it('waits for the server while it answers', () => {
    const { result } = renderHook(() => useItemOrKept(DUNE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current).toBeUndefined();
  });

  it('draws what the phone kept with the server out of reach', () => {
    phone.reachable = false;

    const { result } = renderHook(() => useItemOrKept(DUNE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current?.title).toBe('Dune');
  });
});

describe('useShowOrKept', () => {
  it('draws the kept card of a show with the server out of reach', () => {
    phone.reachable = false;

    const { result } = renderHook(() => useShowOrKept(OFFICE, waiting), {
      wrapper: wrapperWithCatalogue(),
    });

    expect(result.current?.show.title).toBe('The Office');
  });
});
