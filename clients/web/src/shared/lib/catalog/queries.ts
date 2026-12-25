import type { DiscoverDetail, DiscoverType } from '@kromatv/client/discovery';
import type {
  BandAsk,
  BandPage,
  ItemId,
  MediaItem,
  SectionLayoutRequest,
  Show,
  ShowDetail,
  ShowId,
  UpNext,
} from '@kromatv/client/media';
import type { QueryClient } from '@kromatv/client/query';
import { genreSlugs, type HomeEntry, tmdbIdOf } from '@kromatv/core';
import { queryOptions } from '@tanstack/react-query';
import {
  type MovieCardView,
  type ShowCardView,
  toMovieCardView,
  toMovieView,
  toShowCardView,
} from '#web/shared/lib/connection/api';

/** Everything the show-detail page needs, in one cache entry. It's inherently
 * two-stage (the TMDB discover overlay keys off the show's tmdbId, known only
 * after the show loads) and conditional, so unlike the movie page it doesn't
 * decompose into independent `useSuspenseQuery` calls. */
export interface ShowBundle {
  detail: ShowDetail;
  similarShows: Show[];
  upNext: UpNext | null;
  discover: DiscoverDetail | null;
}

const HOME_LAYOUTS: readonly SectionLayoutRequest[] = [
  'hero',
  'spotlight',
  'collection',
  'ranked',
  'wide',
];

/** Query factories capture the API client owned by this router. */
export function createQueries(client: QueryClient) {
  const asFilm = (item: MediaItem) => toMovieView(client, item);

  const catalogQueries = {
    moviesView: () =>
      queryOptions({
        queryKey: ['movies', 'view'] as const,
        queryFn: async (): Promise<MovieCardView[]> => {
          const c = client;
          return (await c.media.movieCards()).map((m) => toMovieCardView(c, m));
        },
      }),

    showsView: () =>
      queryOptions({
        queryKey: ['shows', 'view'] as const,
        queryFn: async (): Promise<ShowCardView[]> => {
          const c = client;
          return (await c.media.showCards()).map((s) => toShowCardView(c, s));
        },
      }),

    /** Null on an empty catalogue or an older server. */
    featured: () =>
      queryOptions({
        queryKey: ['featured'] as const,
        queryFn: (): Promise<HomeEntry | null> => client.media.featured().catch(() => null),
      }),

    shows: () => client.query.media.shows(),

    item: (id: ItemId) => client.query.media.item(id),

    show: (id: ShowId) => client.query.media.show(id),

    showBundle: (id: ShowId) =>
      queryOptions({
        queryKey: [...client.query.media.show(id).queryKey, 'bundle'],
        queryFn: async (): Promise<ShowBundle> => {
          const c = client;
          const [detail, shows] = await Promise.all([c.media.show(id), c.media.showCards()]);
          const show = detail.show;
          const tmdbId = tmdbIdOf(show.metadata?.tmdbId);
          // A viewer without `requests.create` gets a 403.
          const [upNext, discover] = await Promise.all([
            c.playback.upNext(show.id).catch(() => null),
            tmdbId != null
              ? c.discovery.detail('tv', tmdbId).catch(() => null)
              : Promise.resolve(null),
          ]);
          const genres = new Set(genreSlugs(show.metadata));
          const others = shows.filter((s) => s.id !== show.id);
          const related = others.filter((s) => genreSlugs(s.metadata).some((g) => genres.has(g)));
          const similarShows = (related.length >= 3 ? related : others).slice(0, 12);
          return { detail, similarShows, upNext, discover };
        },
      }),

    similar: (id: ItemId) =>
      queryOptions({
        queryKey: ['similar', id] as const,
        // A title page renders without its "more like this" rail.
        queryFn: () => client.media.similarCards(id).catch(() => []),
      }),

    personCredits: (person: string) => client.query.media.people(person),

    /** A person's page renders without it. */
    personDetails: (person: string) =>
      queryOptions({
        queryKey: ['person-details', person] as const,
        staleTime: 60 * 60_000,
        queryFn: () =>
          client.media.person(person).catch(() => ({ name: person, person: null, credits: [] })),
      }),

    upNext: (showId: ShowId) => client.query.playback.upNext(showId),

    film: (id: ItemId) => queryOptions({ ...client.query.media.item(id), select: asFilm }),

    following: (id: ItemId) => client.query.playback.following(id),

    /** The title whose Play the viewer last pointed at, which the player's page
     * writes here when it is fetched ahead for it. */
    pointedAt: () =>
      queryOptions({
        queryKey: ['pointed-at'] as const,
        queryFn: (): ItemId | null => null,
        staleTime: 'static',
      }),
  } as const;

  // Only mount once `ready && user`.
  const userQueries = {
    home: () => client.query.media.homeCards({ layouts: HOME_LAYOUTS }),

    bands: (browse: BandPage, ask: BandAsk) => client.query.media.bandCards(browse, ask),

    bandsOf: (browse: BandPage) => client.query.media.bandCards(browse).queryKey,

    continueWatching: () => client.query.playback.continueWatching(),

    reactions: () => client.query.playback.reactions(),

    progress: () => client.query.playback.progress(),

    myRequests: () => client.query.requests.list({ mine: true }),

    missing: () => client.query.requests.missing({ mine: true }),

    sessions: () => client.query.accounts.sessions(),

    passkeys: () => client.query.accounts.passkeys.list(),

    identities: () => client.query.sso.identities(),

    notifications: () => client.query.notifications.list(),

    archivedNotifications: () => client.query.notifications.list({ archived: true }),

    notificationPrefs: () => client.query.notifications.prefs(),

    deliveries: () => client.query.notifications.deliveries(),

    pushKey: () => client.query.notifications.push.key(),

    releases: () => client.query.releases.list(),

    moduleActions: () => ({ ...client.query.ui.actions(), staleTime: 10 * 60_000, retry: false }),
  } as const;

  const serverQueries = {
    health: () => ({ ...client.query.media.health(), staleTime: 5 * 60_000 }),

    splash: () => ({ ...client.query.media.splash(), staleTime: 10 * 60_000 }),

    /** Public `GET /api/auth/config`: how this server signs people in, or that
     * it has no account yet. Fresh for as long as a page takes to open. */
    signIn: () => ({ ...client.query.accounts.config(), staleTime: 10_000, retry: false }),
  } as const;

  const discoverQueries = {
    detail: (kind: 'movie' | 'tv', tmdbId: number) => client.query.discovery.detail(kind, tmdbId),

    season: (tmdbId: number, season: number) => client.query.discovery.season(tmdbId, season),

    trending: (type: DiscoverType, page: number) => client.query.discovery.trending({ type, page }),
  } as const;

  return { catalogQueries, userQueries, serverQueries, discoverQueries };
}
