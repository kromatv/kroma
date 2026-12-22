import { LedgerEpisode, type LedgerSeason, RequestLedgerView } from '@kromatv/client/requests';

/** Shogun's season `season`: ten episodes, all asked for, none on disk, unless
 *  `fields` says otherwise. */
export function ledgerSeason(season: number, fields: Partial<LedgerSeason> = {}): LedgerSeason {
  return {
    season,
    name: `Season ${season}`,
    airDate: '2024-02-27',
    episodeCount: 10,
    requested: 10,
    onDisk: 0,
    ...fields,
  };
}

/** Episode `episode` of season 1, asked for and not on disk, unless `fields`
 *  says otherwise. */
export function ledgerEpisode(
  episode: number,
  fields: Partial<Record<keyof LedgerEpisode, unknown>> = {},
): LedgerEpisode {
  return LedgerEpisode.parse({
    season: 1,
    episode,
    name: `Part ${episode}`,
    overview: null,
    airDate: '2024-02-27',
    stillUrl: null,
    rating: null,
    onDisk: false,
    wantedId: `w-${episode}`,
    wantedStatus: 'wanted',
    itemId: null,
    video: null,
    durationMs: null,
    ...fields,
  });
}

/** Shogun as TMDB lists it, asked for whole, with one season, unless `fields`
 *  says otherwise. */
export function requestLedger(fields: Partial<RequestLedgerView> = {}): RequestLedgerView {
  return RequestLedgerView.parse({
    kind: 'show',
    tmdbId: 126308,
    title: 'Shogun',
    year: 2024,
    today: '2026-12-11',
    coverage: { seasons: null, episodes: null },
    posterUrl: null,
    backdropUrl: null,
    overview: null,
    seasons: [ledgerSeason(1)],
    localId: null,
    onDisk: false,
    airDate: '2024-02-27',
    ...fields,
  });
}
