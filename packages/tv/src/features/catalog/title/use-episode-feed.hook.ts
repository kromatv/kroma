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
export function useEpisodeFeed(page: Pick<ShowDetailState, 'seasons' | 'upNext'>) {
  const [reached, setReached] = useState<string>();
  const [told, setTold] = useState<Told>('episode');
  const [chosen, setChosen] = useState(0);
  const lines = feedLines(page.seasons);
  const at = lineAt(lines, reached ?? page.upNext?.item.id);
  const settled = useSettledValue(at, REST_MS);

  const onEpisode = ({ id }: MediaItem) => {
    setReached(id);
    setTold('episode');
  };
  const onSeason = ({ number }: Season) => {
    setTold('season');
    startTransition(() => {
      setReached(openingOf(lines, number));
      setChosen((times) => times + 1);
    });
  };
  const seasons = heldSeasons(page.seasons);
  const line = tellingLine(lines, settled, at);
  return { lines, seasons, at, told, chosen, ...line, onEpisode, onSeason };
}

export type EpisodeFeed = ReturnType<typeof useEpisodeFeed>;
