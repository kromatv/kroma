import type { DiscoverEntry } from '@kromatv/client/discovery';
import { Show } from '@kromatv/client/media';
import { type CalendarEntry, type MediaRequest, RequestId } from '@kromatv/client/requests';

/** An aired episode nobody requested, which a scan of the library found missing. */
export function missingEntry(over: Partial<CalendarEntry> = {}): CalendarEntry {
  return {
    requestId: null,
    tmdbId: 1399,
    kind: 'show',
    title: 'Le Trône de fer',
    year: 2011,
    posterUrl: null,
    season: 1,
    episode: 2,
    episodeTitle: null,
    airDate: null,
    status: 'missing',
    ...over,
  };
}

/** A film nobody requested, which a scan of the library found missing. */
export function missingFilm(over: Partial<CalendarEntry> = {}): CalendarEntry {
  return missingEntry({
    kind: 'movie',
    tmdbId: 693134,
    title: 'Dune',
    year: 2024,
    season: null,
    episode: null,
    ...over,
  });
}

/** A film the reader asked for, which nobody has reviewed yet. */
export function filmRequest(over: Partial<MediaRequest> = {}): MediaRequest {
  return {
    id: RequestId.parse('r1'),
    kind: 'movie',
    tmdbId: 693134,
    title: 'Dune',
    year: 2024,
    posterUrl: null,
    status: 'pending',
    seasons: null,
    episodes: null,
    requestedBy: null,
    requestedByName: null,
    reviewedBy: null,
    note: null,
    createdAt: 0,
    updatedAt: 0,
    progress: null,
    airStatus: null,
    nextAirDate: null,
    ...over,
  };
}

/** A film neither the library holds nor anyone asked for. */
export function discoverFilm(over: Partial<DiscoverEntry> = {}): DiscoverEntry {
  return {
    kind: 'movie',
    tmdbId: 841,
    title: 'Dune (1984)',
    year: 1984,
    posterUrl: null,
    backdropUrl: null,
    overview: null,
    rating: null,
    inLibrary: false,
    localId: null,
    requestId: null,
    requestStatus: null,
    requestProgress: null,
    ...over,
  };
}

/** A show the library holds. */
export function heldShow(): Show {
  return Show.parse({
    id: 's1',
    title: 'Silo',
    year: 2023,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    seasonCount: 2,
    episodeCount: 20,
  });
}
