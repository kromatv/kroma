import { DiscoverEntry } from '@kromatv/client/discovery';
import { type CalendarEntry, MediaRequest } from '@kromatv/client/requests';

/** One request a member made for a film, still waiting, unless `fields` says
 * otherwise. */
export function mediaRequest(fields: Partial<Record<keyof MediaRequest, unknown>>): MediaRequest {
  return MediaRequest.parse({
    id: 'r-1',
    kind: 'movie',
    tmdbId: 693134,
    title: 'Dune: Part Two',
    year: 2024,
    posterUrl: null,
    status: 'pending',
    requestedBy: 'u1',
    requestedByName: 'lea',
    reviewedBy: null,
    note: null,
    createdAt: 1_765_000_000,
    updatedAt: 1_765_000_000,
    progress: null,
    airStatus: null,
    nextAirDate: null,
    seasons: null,
    episodes: null,
    ...fields,
  });
}

/** The queue's counts for one request still waiting. */
export const ONE_PENDING = { total: 1, pending: 1, active: 0, available: 0, denied: 0, failed: 0 };

/** A film TMDB found, neither held nor asked for, unless `fields` says
 * otherwise. */
export function discoverEntry(
  fields: Partial<Record<keyof DiscoverEntry, unknown>>,
): DiscoverEntry {
  return DiscoverEntry.parse({
    kind: 'movie',
    tmdbId: 438631,
    title: 'Dune',
    year: 2021,
    posterUrl: null,
    backdropUrl: null,
    overview: null,
    rating: null,
    inLibrary: false,
    localId: null,
    requestId: null,
    requestStatus: null,
    requestProgress: null,
    ...fields,
  });
}

/** TMDB's answer to a search that found `results`. */
export function discovered(results: readonly DiscoverEntry[]) {
  return { results, page: 1, totalPages: 1 };
}

/** An episode the calendar lists with no date yet, unless `fields` says
 * otherwise. */
export function airing(fields: Partial<CalendarEntry>): CalendarEntry {
  return {
    requestId: null,
    tmdbId: 126308,
    kind: 'show',
    title: 'Shogun',
    year: 2024,
    posterUrl: null,
    season: 2,
    episode: 1,
    episodeTitle: null,
    airDate: null,
    status: 'pending',
    ...fields,
  };
}
