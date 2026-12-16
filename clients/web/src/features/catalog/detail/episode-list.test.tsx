// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { SeasonSection } from './episode-list.component';

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ user: null }) }));

afterEach(cleanup);

const SEASON: TitleSeason = {
  number: 1,
  name: null,
  ownName: null,
  overview: null,
  poster: null,
  episodeCount: 1,
  episodesAvailable: 1,
  available: true,
  requested: false,
  airDate: null,
  episodes: [
    mediaItem({
      id: 'e1',
      kind: 'episode',
      showId: 's1',
      season: 1,
      episode: 1,
      episodeTitle: 'Pilot',
    }),
  ],
  missing: [],
  cast: [{ name: 'Rainn Wilson', character: 'Dwight Schrute' }],
};

function Section({ seasons }: Readonly<{ seasons: TitleSeason[] }>) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <WebRuntimeProvider value={createWebTestRuntime({})}>
        <I18nProvider locale="en">
          <SeasonSection
            seasons={seasons}
            discoverTmdbId={null}
            fallbackCast={[]}
            isWatched={() => false}
            toggleWatched={() => {}}
            progressOf={() => null}
            onPlay={() => {}}
            canRequest={false}
            selected={new Set()}
            onToggleEpisode={() => {}}
            onRequestSelected={() => {}}
            onRequestSeason={() => {}}
            onRequestAll={() => {}}
            onClearSelection={() => {}}
            pendingEpisodes={new Set()}
            requestBusy={false}
          />
        </I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>
  );
}

async function section(seasons: TitleSeason[] = [SEASON]) {
  const root = createRootRoute();
  const show = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => <Section seasons={seasons} />,
  });
  const router = createRouter({
    routeTree: root.addChildren([show]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
}

it('lists the episodes before the cast', async () => {
  await section();

  const episode = screen.getByText(/Pilot/);
  const cast = screen.getByRole('heading', { name: 'Cast' });
  expect(episode.compareDocumentPosition(cast) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('counts the episodes of a show with one season, which has no season posters', async () => {
  await section();

  expect(screen.getByText('1 episode')).toBeTruthy();
});

it('leaves the count to the season poster when it says the same', async () => {
  await section([SEASON, { ...SEASON, number: 2, episodeCount: 22 }]);

  expect(screen.getAllByText('1 episode')).toHaveLength(1);
});

it('counts the episodes on hand when the season poster counts more', async () => {
  await section([
    { ...SEASON, episodeCount: 10 },
    { ...SEASON, number: 2, episodeCount: 22 },
  ]);

  expect(screen.getByText('10 episodes')).toBeTruthy();
  expect(screen.getByText('1 episode')).toBeTruthy();
});
