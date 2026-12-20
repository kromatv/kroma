// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

const app = vi.hoisted(() => {
  const suggested: MediaItem[] = [];
  return { suggested };
});

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: vi.fn() }) }));
vi.mock('#mobile/lib/use-beyond-library.hook', () => ({
  useBeyondLibrary: () => ({ data: undefined }),
}));
vi.mock('#mobile/lib/library-genres.hook', () => ({
  useLibraryGenres: () => ({ lookup: { data: [] }, genres: [], showcases: new Map() }),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { backdropFor: () => null, posterFor: () => null } },
    query: {
      media: { search: () => ({ queryKey: ['search'], queryFn: () => Promise.resolve(null) }) },
      playback: {
        forYou: () => ({ queryKey: ['forYou'], queryFn: () => Promise.resolve(app.suggested) }),
      },
    },
  }),
}));

const { default: Search } = await import('../app/(app)/(tabs)/search');

const titled = (n: number) => MediaItem.parse({ ...movie([]), id: `i${n}`, title: `Title ${n}` });

function searching() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Search />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  app.suggested = [];
});

describe('the search tab before a query', () => {
  it('suggests titles for the profile', async () => {
    app.suggested = [titled(1), titled(2)];

    searching();

    expect(await screen.findByText('Title 1')).toBeTruthy();
    expect(screen.getByText('content.forYou')).toBeTruthy();
    expect(screen.getByText('Title 2')).toBeTruthy();
  });

  it('suggests twelve titles at most', async () => {
    app.suggested = Array.from({ length: 14 }, (_, n) => titled(n + 1));

    searching();

    expect(await screen.findByText('Title 12')).toBeTruthy();
    expect(screen.queryByText('Title 13')).toBeNull();
  });

  it('draws no suggestions while it has none', () => {
    searching();

    expect(screen.getByText('nav.search')).toBeTruthy();
    expect(screen.queryByText('content.forYou')).toBeNull();
  });
});
