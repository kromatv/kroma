import type { ShowId } from '@kromatv/client/media';
import { useEpisodeProgress } from '#tv/features/catalog/detail/use-episode-progress.hook';
import type { ShowDetailState } from '#tv/features/catalog/detail/use-show-detail.hook';
import { useShowSeasons } from '#tv/features/catalog/detail/use-show-seasons.hook';
import { useUpNext } from '#tv/features/catalog/use-title-targets.hook';

/** Everything the page of a series loads for one show, on the season it goes on with. */
export function useSeriesPage(showId: ShowId): ShowDetailState {
  const upNext = useUpNext(showId);
  const seasons = useShowSeasons(showId, upNext?.item.season);
  const progress = useEpisodeProgress(showId);
  return { ...seasons, progress, upNext };
}
