import type { MediaItem, Season } from '@kromatv/client/media';
import { useSettledValue } from '@kromatv/ui/kit';
import { startTransition, useState } from 'react';
import type { ShowDetailState } from '#tv/features/catalog/detail/use-show-detail.hook';
import { feedLines, heldSeasons, lineAt, openingOf, tellingLine } from './feed-lines';

const REST_MS = 180;

/** What the page tells of beside the list: the season the remote is choosing, or an episode. */
export type Told = 'season' | 'episode';

/** The episodes of every season of a series, the one on screen, and what the remote does to it: the
 *  one the series goes on with, until the remote comes to another. */
export function useEpisodeFeed({ detail, upNext }: Pick<ShowDetailState, 'detail' | 'upNext'>) {
  const [reached, setReached] = useState<string>();
  const [told, setTold] = useState<Told>('episode');
  const all = detail?.seasons ?? [];
  const lines = feedLines(all);
  const at = lineAt(lines, reached ?? upNext?.item.id);
  const settled = useSettledValue(at, REST_MS);

  const onEpisode = ({ id }: MediaItem) => {
    setReached(id);
    setTold('episode');
  };
  const onSeason = ({ number }: Season) => {
    setTold('season');
    startTransition(() => setReached(openingOf(lines, number)));
  };
  const seasons = heldSeasons(all);
  return { lines, seasons, at, told, ...tellingLine(lines, settled, at), onEpisode, onSeason };
}

export type EpisodeFeed = ReturnType<typeof useEpisodeFeed>;
