import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { User } from '@kromatv/client/accounts';
import { MediaCard, Metadata, ShowCard } from '@kromatv/client/media';
import { Sidebar } from '@kromatv/ui/kit';
import { QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { z } from 'zod';
import type { MovieCardView, ShowCardView } from '#web/shared/lib/connection/api';
import { MyListProvider } from '#web/shared/lib/providers/mylist';
import { sessionOf, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { ReactionsProvider } from '#web/shared/lib/providers/reactions';
import { WatchedProvider } from '#web/shared/lib/providers/watched';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const VIEWER = User.parse({
  id: 'ana',
  email: 'ana@kroma.test',
  username: 'ana',
  permissions: ['library.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const PLATFORM = testPlatform();

const NOTHING_KNOWN: Record<string, unknown> = {
  'GET /watched': [],
  'GET /my-list': [],
  'GET /reactions': [],
  'GET /home/bands': [],
};

async function answerOf(answer: unknown): Promise<Response> {
  const said = await answer;
  return said instanceof Response ? said.clone() : Response.json(said ?? null);
}

/** Answers each `GET /path` as `answers` says, as JSON or as a whole `Response`,
 * now or once a promise of either settles. Hands back every call made, each with
 * the body it carried. */
export function serveCatalog(answers: Record<string, unknown> = {}) {
  const known = { ...NOTHING_KNOWN, ...answers };
  const asked = vi.fn<(call: string, body?: unknown) => void>();
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const { pathname, search } = new URL(url);
    const call = `${init?.method ?? 'GET'} ${pathname.replace('/api', '')}`;
    asked(`${call}${search}`, typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
    return answerOf(known[call]);
  });
  return asked;
}

/** Shows `ui` on a real router to someone who manages the library. Hands back
 * the router, for where the page went. */
export function showInCatalog(ui: ReactNode) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime({}, () => cache);
  return showOnStage(ui, {
    runtime,
    session: sessionOf(runtime.client, { user: VIEWER }),
    around: (page) => (
      <AppPlatformContext value={PLATFORM}>
        <WatchedProvider>
          <MyListProvider>
            <ReactionsProvider>
              <Sidebar.Root>{page}</Sidebar.Root>
            </ReactionsProvider>
          </MyListProvider>
        </WatchedProvider>
      </AppPlatformContext>
    ),
  });
}

const ENTRY = {
  year: 2010,
  library: 'l1',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  metadata: null,
};

/** What TMDB says of a title: its rating and its genres. */
export const metadataOf = (over: Partial<z.input<typeof Metadata>>) =>
  Metadata.parse({
    provider: 'tmdb',
    tmdbId: 1,
    title: 'x',
    overview: '',
    genres: [],
    tmdbUrl: 'https://tmdb.test',
    ...over,
  });

/** A film as the Films page draws it, with no artwork behind it. */
export function filmCard(
  title: string,
  over: Partial<z.input<typeof MediaCard>> = {},
): MovieCardView {
  const card = MediaCard.parse({
    ...ENTRY,
    id: title,
    title,
    kind: 'movie',
    durationMs: null,
    ...over,
  });
  return { ...card, poster: `http://kroma.test/${title}.jpg`, backdrop: null };
}

/** A show as the Series page draws it, with one season. */
export function showCard(
  title: string,
  over: Partial<z.input<typeof ShowCard>> = {},
): ShowCardView {
  const card = ShowCard.parse({
    ...ENTRY,
    id: title,
    title,
    seasonCount: 1,
    episodeCount: 8,
    ...over,
  });
  return { ...card, poster: `http://kroma.test/${title}.jpg`, backdrop: null };
}
