import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { User } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import { Sidebar } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { MyListProvider } from '#web/shared/lib/providers/mylist';
import { showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { ReactionsProvider } from '#web/shared/lib/providers/reactions';
import { WatchedProvider } from '#web/shared/lib/providers/watched';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const VIEWER = User.parse({
  id: 'u1',
  email: 'alice@kroma.test',
  username: 'alice',
  permissions: ['requests.create'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const NOTHING_KNOWN: Record<string, unknown> = {
  'GET /watched': [],
  'GET /my-list': [],
  'GET /reactions': [],
  'GET /progress': [],
};

/** What the server says of a request it has just taken. */
export const TAKEN_REQUEST = {
  id: 'r1',
  kind: 'show',
  tmdbId: 95396,
  title: 'Severance',
  year: 2022,
  posterUrl: null,
  status: 'pending',
  seasons: null,
  episodes: null,
  requestedBy: 'u1',
  requestedByName: 'alice',
  reviewedBy: null,
  note: null,
  createdAt: 1,
  updatedAt: 1,
  progress: null,
  airStatus: null,
  nextAirDate: null,
};

interface Asked {
  call: string;
  body: unknown;
}

function answerTo(answer: unknown): Response {
  if (answer instanceof Response) {
    return answer.clone();
  }
  return answer === undefined ? new Response(null, { status: 204 }) : Response.json(answer);
}

/** Stands in for the server: `answers` holds what it says to a call, written
 * `GET /watched`, as JSON or as a whole `Response`. Anything else gets an empty
 * answer. Hands back every call made, in order. */
export function titleServer(answers: Record<string, unknown> = {}): Asked[] {
  const known = { ...NOTHING_KNOWN, ...answers };
  const asked: Asked[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const call = `${request.method} ${new URL(request.url).pathname.replace('/api', '')}`;
    const sent = await request.text();
    asked.push({ call, body: sent ? JSON.parse(sent) : undefined });
    return answerTo(await known[call]);
  });
  return asked;
}

/** Shows `ui` where a title's page is, signed in as someone who may ask for
 * titles. Hands back the router, for where the page went. */
export function showOnTitlePage(ui: ReactNode, auth: Partial<AuthValue> = {}) {
  const runtime = createWebTestRuntime({});
  const platform = testPlatform({ client: runtime.client });
  return showOnStage(ui, {
    runtime,
    auth: { user: VIEWER, ...auth },
    around: (page) => (
      <AppPlatformContext value={platform}>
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

/** Season `number` of a show, wholly on disk with one episode. */
export function heldSeason(number: number, over: Partial<TitleSeason> = {}): TitleSeason {
  return {
    number,
    name: null,
    ownName: null,
    overview: null,
    poster: null,
    bannerUrl: null,
    episodeCount: 1,
    episodesAvailable: 1,
    available: true,
    requested: false,
    airDate: null,
    episodes: [episodeOf(number, 1)],
    missing: [],
    cast: [],
    ...over,
  };
}

/** Season `number` of a show, listed with `episodeCount` episodes and none on disk. */
export function wantedSeason(number: number, over: Partial<TitleSeason> = {}): TitleSeason {
  return heldSeason(number, {
    episodeCount: 2,
    episodesAvailable: 0,
    available: false,
    episodes: [],
    ...over,
  });
}

export function episodeOf(season: number, episode: number): MediaItem {
  return mediaItem({
    id: `s${season}e${episode}`,
    title: 'Severance',
    kind: 'episode',
    season,
    episode,
    episodeTitle: `Part ${season}.${episode}`,
  });
}

const FACTS: Omit<TitleView, 'kind'> = {
  tmdbId: 438631,
  localId: null,
  inLibrary: false,
  title: 'Dune',
  originalTitle: null,
  year: 2021,
  rating: null,
  ageRating: null,
  overview: null,
  tagline: null,
  genres: [],
  runtimeMin: null,
  poster: '',
  backdrop: null,
  logo: null,
  directors: [],
  cast: [],
  crew: [],
  studios: [],
  countries: [],
  tags: [],
  originalLanguage: null,
  themeUrl: null,
  video: null,
  playable: null,
  playLabel: null,
  seasons: [],
  requestStatus: null,
  requestProgress: null,
  canRequest: true,
  similar: [],
};

/** A film nobody has on disk yet, which the viewer may ask for. */
export const wantedFilm = (over: Partial<TitleView> = {}): TitleView => ({
  ...FACTS,
  kind: 'movie',
  ...over,
});

/** A film in the library. */
export const heldFilm = (over: Partial<TitleView> = {}): TitleView =>
  wantedFilm({
    localId: 'it1',
    inLibrary: true,
    playable: mediaItem(),
    canRequest: false,
    ...over,
  });

/** A show nobody has on disk yet, which the viewer may ask for. */
export const wantedShow = (over: Partial<TitleView> = {}): TitleView => ({
  ...FACTS,
  kind: 'show',
  tmdbId: 95396,
  title: 'Severance',
  year: 2022,
  seasons: [wantedSeason(1), wantedSeason(2)],
  ...over,
});

/** A show in the library, with one season of one episode. */
export const heldShow = (over: Partial<TitleView> = {}): TitleView =>
  wantedShow({
    localId: 'sh1',
    inLibrary: true,
    playable: episodeOf(1, 1),
    seasons: [heldSeason(1)],
    canRequest: false,
    ...over,
  });
