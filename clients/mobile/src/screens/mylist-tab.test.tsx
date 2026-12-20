// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

const app = vi.hoisted(() => {
  const listed: string[] = [];
  const movies: MediaItem[] = [];
  return { listed, movies };
});

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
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
  }: {
    header: ReactNode;
    cards: unknown[];
    empty: ReactNode;
  }) => (
    <>
      {header}
      {cards.length === 0 ? empty : null}
    </>
  ),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { posterFor: () => null, showPosterFor: () => null } },
    query: {
      playback: {
        myList: () => ({ queryKey: ['myList'], queryFn: () => Promise.resolve(app.listed) }),
      },
      media: {
        movieCards: () => ({ queryKey: ['movies'], queryFn: () => Promise.resolve(app.movies) }),
        showCards: () => ({ queryKey: ['shows'], queryFn: () => Promise.resolve([]) }),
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
});
