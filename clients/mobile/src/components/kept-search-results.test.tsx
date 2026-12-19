// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogueClient, filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import type { CardModel } from './cards';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@kromatv/app', () => ({ posterWidth: () => 120 }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', async () => {
  const fixture = await import('#mobile/lib/offline/catalogue.fixture');
  const { client } = fixture.catalogueClient();
  return { useClient: () => client };
});
vi.mock('./poster-grid.component', () => ({
  PosterGrid: ({ cards, header }: { cards: CardModel[]; header?: ReactNode }) =>
    createElement('div', null, header, ...cards.map((card) => card.title)),
}));

const { KeptSearchResults } = await import('./kept-search-results.component');

const { client } = catalogueClient();

function searched(query: string) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(client.query.media.movieCards().queryKey, [filmCard('m1', 'Dune')]);
  queryClient.setQueryData(client.query.media.showCards().queryKey, [
    seriesCard('s1', 'The Office'),
  ]);
  render(
    <QueryClientProvider client={queryClient}>
      <KeptSearchResults query={query} />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe('a search with the server out of reach', () => {
  it('shows the kept titles it finds, and says where they come from', () => {
    searched('office');

    expect(screen.getByText(/The Office/)).toBeTruthy();
    expect(screen.queryByText(/Dune/)).toBeNull();
    expect(screen.getByText('offline.searchKept')).toBeTruthy();
  });

  it('says nothing was found among the kept titles', () => {
    searched('alien');

    expect(screen.getByText('search.noResults')).toBeTruthy();
    expect(screen.getByText('offline.searchKept')).toBeTruthy();
  });
});
