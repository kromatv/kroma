import { DiscoverEntry } from '@kromatv/client/discovery';
import type { z } from 'zod';

/** Sintel in a list of the provider, which nobody holds or asked for. */
export const sintel = (over: Partial<z.input<typeof DiscoverEntry>> = {}): DiscoverEntry =>
  DiscoverEntry.parse({
    kind: 'movie',
    tmdbId: 45_745,
    title: 'Sintel',
    year: 2010,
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
  });
