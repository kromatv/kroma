import type { ShowId, UpNext } from '@kromatv/client/media';
import {
  type EpisodeProgress,
  useEpisodeProgress,
} from '#tv/features/catalog/detail/use-episode-progress.hook';
import {
  type ShowSeasonsState,
  useShowSeasons,
} from '#tv/features/catalog/detail/use-show-seasons.hook';
import { useUpNext } from '#tv/features/catalog/use-title-targets.hook';

export interface ShowDetailState extends ShowSeasonsState {
  progress: EpisodeProgress;
  upNext: UpNext | null;
}

/** Everything the series screen loads for one show: its seasons, how far the
 * viewer is in each episode and the episode the server continues with. */
export function useShowDetail(showId: ShowId): ShowDetailState {
  const seasons = useShowSeasons(showId);
  const progress = useEpisodeProgress(showId);
  const upNext = useUpNext(showId);
  return { ...seasons, progress, upNext };
}
