import type { EpisodeRef } from '@kromatv/client/requests';
import { epKey } from '#web/features/catalog/detail/episode-selection';
import { isOpen } from '#web/features/catalog/detail/seasons/season-rows';
import type { TitleView } from '#web/shared/lib/catalog/title-view';

/** What a request asks for: these episodes, these seasons, or with neither the
 * whole title. */
export interface Wish {
  seasons: number[] | null;
  episodes?: EpisodeRef[];
}

/** A request the server took from this page, and where it stands. */
export interface FiledRequest extends Wish {
  status: TitleView['requestStatus'];
}

/** `view` once `filed` was asked for: every season it covers reads as requested. */
export function withRequest(view: TitleView, filed: FiledRequest): TitleView {
  const { status, seasons, episodes = [] } = filed;
  if (episodes.length > 0) {
    return { ...view, requestStatus: status };
  }
  const covers = (season: TitleView['seasons'][number]) =>
    seasons ? seasons.includes(season.number) : isOpen(season);
  return {
    ...view,
    requestStatus: status,
    seasons: view.seasons.map((one) => (covers(one) ? { ...one, requested: true } : one)),
  };
}

/** The keys of every episode asked for one by one. */
export const askedEpisodes = (filed: readonly FiledRequest[]): Set<string> =>
  new Set(
    filed.flatMap(({ episodes = [] }) =>
      episodes.map(({ season, episode }) => epKey(season, episode)),
    ),
  );
