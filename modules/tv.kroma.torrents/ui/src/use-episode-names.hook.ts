import { useFetch } from '@kromatv/module-sdk';
import { useMemo } from 'react';
import { useTorrentsApi } from './api.hook';
import type { EpisodeInfo } from './schemas';

/** The episodes of one season as the provider knows them, by number. */
export interface SeasonEpisodes {
  season: number | null | undefined;
  byNumber: ReadonlyMap<number, EpisodeInfo>;
}

export const NO_EPISODES: SeasonEpisodes = { season: null, byNumber: new Map() };

/** Episode names for `season` of `tmdbId`, or {@link NO_EPISODES} while they are
 *  unknown. Best-effort by design: a file list reads fine without them, so a
 *  failure is silent rather than an error the operator has to dismiss. */
export function useEpisodeNames(
  tmdbId: number | null | undefined,
  season: number | null | undefined,
): SeasonEpisodes {
  const torrents = useTorrentsApi();
  const known = !!tmdbId && season !== null && season !== undefined;
  const { data } = useFetch(known ? ['admin', 'torrents', 'episodes', tmdbId, season] : null, () =>
    torrents.episodes(tmdbId as number, season as number),
  );
  return useMemo(
    () => (data ? { season, byNumber: new Map(data.map((e) => [e.episode, e])) } : NO_EPISODES),
    [data, season],
  );
}
