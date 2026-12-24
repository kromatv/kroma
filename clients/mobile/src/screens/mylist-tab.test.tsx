// @vitest-environment jsdom

import { MediaItem, type Show } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { CardModel } from '#mobile/components/cards';
import { seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

const app = vi.hoisted(() => {
  const listed: string[] = [];
  const movies: MediaItem[] = [];
  const shows: Show[] = [];
  return { listed, movies, shows, recheck: vi.fn(), asks: 0 };
});

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, string | number>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
}));
vi.mock('#mobile/components/poster-grid.component', () => ({
  PosterGrid: ({
    header,
    cards,
    empty,
    onRefresh,
  }: {
    header: ReactNode;
    cards: CardModel[];
    empty: ReactNode;
    onRefresh: () => void;
  }) => (
    <>
      {header}
      {cards.map((card) => (
        <p key={card.key}>{`tile ${card.title}`}</p>
      ))}
      {cards.length === 0 ? empty : null}
      <button type="button" onClick={onRefresh}>
        pulled down
      </button>
    </>
  ),
}));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => true,
  useRecheckServer: () => app.recheck,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { posterFor: () => null, showPosterFor: () => null } },
    query: {
      playback: {
        myList: () => ({
          queryKey: ['myList'],
          queryFn: () => {
            app.asks += 1;
            return Promise.resolve(app.listed);
          },
        }),
      },
      media: {
        movieCards: () => ({ queryKey: ['movies'], queryFn: () => Promise.resolve(app.movies) }),
        showCards: () => ({ queryKey: ['shows'], queryFn: () => Promise.resolve(app.shows) }),
      },
    },
  }),
}));

const { default: MyList } = await import('../app/(app)/(tabs)/mylist');

const titled = (n: number) => MediaItem.parse({ ...movie([]), id: `i${n}`, title: `Title ${n}` });

function opened() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MyList />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  app.listed = [];
  app.movies = [];
  app.shows = [];
  app.asks = 0;
  app.recheck.mockClear();
});

describe('the my list tab', () => {
  it('counts nothing over an empty list, and says it is empty', async () => {
    opened();

    expect(await screen.findByText('content.myListEmpty')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe('nav.myList');
    expect(screen.queryByText(/content\.titleCount/)).toBeNull();
  });

  it('counts the titles it holds under its heading', async () => {
    app.listed = ['i1', 'i2'];
    app.movies = [titled(1), titled(2)];

    opened();

    expect(await screen.findByText('content.titleCount 2')).toBeTruthy();
  });

  it('keeps the order the server gave, films and shows together', async () => {
    app.listed = ['s1', 'gone', 'i1'];
    app.movies = [titled(1)];
    app.shows = [seriesCard('s1', 'The Office')];

    opened();
    await screen.findByText('content.titleCount 2');

    expect(screen.getAllByText(/^tile/).map((tile) => tile.textContent)).toEqual([
      'tile The Office',
      'tile Title 1',
    ]);
  });

  it('waits until the list and both catalogues have answered', () => {
    opened();

    expect(screen.getByText('common.loading')).toBeTruthy();
  });

  it('asks again for the list, and whether the server is there, once pulled down', async () => {
    opened();
    await screen.findByText('content.myListEmpty');

    fireEvent.click(screen.getByText('pulled down'));

    await waitFor(() => expect(app.asks).toBe(2));
    expect(app.recheck).toHaveBeenCalledTimes(1);
  });
});
