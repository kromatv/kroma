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

function Section() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <WebRuntimeProvider value={createWebTestRuntime({})}>
        <I18nProvider locale="en">
          <SeasonSection
            seasons={[SEASON]}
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

async function section() {
  const root = createRootRoute();
  const show = createRoute({ getParentRoute: () => root, path: '/', component: Section });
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
