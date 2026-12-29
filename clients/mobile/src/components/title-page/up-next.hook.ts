import type { ContinueItem, ShowId, UpNext } from '@kromatv/client/media';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { noAnswerOf } from '#mobile/lib/offline/answer';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';

/** What a series goes on with. `next` is the one the phone holds while
 *  `isAwaited`, when it holds one, then the server's. `play` starts the
 *  server's, waiting for it if need be. */
export interface NextEpisode {
  next: UpNext | null | undefined;
  isAwaited: boolean;
  play: () => Promise<void>;
}

const leftOffIn = (resumed: readonly ContinueItem[] | undefined, id: ShowId) => {
  const left = resumed?.find(({ item }) => item.showId === id);
  return left && { item: left.item, resume: left.positionMs > 0 };
};

export function useUpNext(id: ShowId): NextEpisode {
  const { playback } = useClient().query;
  const queryClient = useQueryClient();
  const reachable = useServerReachable();
  const { play } = usePlay();
  const upNext = { ...playback.upNext(id), staleTime: 30_000 };
  const read = useQuery({
    ...upNext,
    placeholderData: () =>
      leftOffIn(queryClient.getQueryData(playback.continueWatching().queryKey), id),
  });
  const answer = read.isPlaceholderData ? undefined : read.data;
  const isAwaited =
    answer === undefined && noAnswerOf([{ ...read, data: answer }], { reachable }) === 'waiting';
  return {
    next: read.data,
    isAwaited,
    play: async () => {
      const said = isAwaited ? await queryClient.query(upNext).catch(() => read.data) : read.data;
      if (said) {
        await play(said.item.id);
      }
    },
  };
}
