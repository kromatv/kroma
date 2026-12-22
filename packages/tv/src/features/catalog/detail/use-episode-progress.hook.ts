import type { KromaClient } from '@kromatv/client';
import type { ItemId, ShowId } from '@kromatv/client/media';
import { useState } from 'react';
import { watchedPercents } from '#tv/features/catalog/detail/watched-percents';
import { useAnswer } from '#tv/features/catalog/use-answer.hook';
import { useWatched } from '#tv/shared/providers/watched.component';

export interface EpisodeProgress {
  of: (id: ItemId) => number | null;
  toggleWatched: (id: ItemId) => void;
}

const NO_IDS: ReadonlySet<ItemId> = new Set();

const readPercents = (client: KromaClient) => client.playback.progress().then(watchedPercents);

/** How far the viewer is in each episode, out of 100, read again for each
 * series. Marking one watched forgets its share at once, as the server does. */
export function useEpisodeProgress(showId: ShowId): EpisodeProgress {
  const watched = useWatched();
  const { value: percents } = useAnswer(readPercents, showId);
  const [forgotten, setForgotten] = useState(NO_IDS);
  return {
    of: (id) => (forgotten.has(id) ? null : (percents?.get(id) ?? null)),
    toggleWatched: (id) => {
      if (!watched.has(id)) {
        setForgotten((held) => new Set(held).add(id));
      }
      watched.toggle(id);
    },
  };
}
